// The room TV's pairing layer (data/display_modules/pairing.yml, the scheduled layer): while the TV
// has no room it shows its code (ocs__code at figure size, two groups of three), a QR of the claim
// page with the code in its #fragment (a fragment never reaches a server, so no log holds a code),
// the steps and a countdown to the next code (UI-DIRECTION 6.3). When a teacher claims it, the pair
// moment (MOTION 5.1, TV half): the code flaps to PAIRED, the room's name rises at title size, a
// two-second hold, then the layer leaves and the idle board takes over. A TV starts no view
// transition: only flaps and the grammar's enter and leave.
const SVG = 'http://www.w3.org/2000/svg';
const SHUFFLE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const RISE_AT_MS = 600;
const HOLD_MS = 2000;
const LEAVE_MS = 200;

/** The claim page's address for a code, and the vendored QR encoder drawn as one SVG path. */
export class PairingQr {
  static PATH = '/assets/js/vendor/qrcode.js';

  static ready = Promise.resolve();

  /** The claim page with the code in its fragment. */
  static address(claimUrl, code) {
    return `${claimUrl}#code=${encodeURIComponent(code)}`;
  }

  /** What people type: the claim page's address without its scheme or last slash. */
  static shown(claimUrl) {
    return String(claimUrl).replace(/^[a-z]+:\/\//i, '').replace(/\/+$/, '');
  }

  /** The vendored qrcode-generator (MIT, assets/js/vendor/qrcode.js), loaded once with a <script>. */
  static load(baseurl = '') {
    if (typeof globalThis.window?.qrcode === 'function') return Promise.resolve(globalThis.window.qrcode);
    const src = `${baseurl}${PairingQr.PATH}`;
    PairingQr.ready = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = () => (typeof globalThis.window.qrcode === 'function' ? resolve(globalThis.window.qrcode) : reject(new Error(`${src} loaded without qrcode`)));
      script.onerror = () => reject(new Error(`Could not load ${src}`));
      document.head.appendChild(script);
    });
    return PairingQr.ready;
  }

  /** <svg> of the QR: one path of dark modules in currentColor (the grammar's white tile makes it black). */
  static svg(qrcode, text, label) {
    const code = qrcode(0, 'M');
    code.addData(text);
    code.make();
    const size = code.getModuleCount();
    const steps = [];
    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        if (code.isDark(row, col)) steps.push(`M${col} ${row}h1v1h-1z`);
      }
    }
    const svg = PairingQr.node('svg');
    svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', label);
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('fill', 'currentColor');
    const path = PairingQr.node('path');
    path.setAttribute('d', steps.join(''));
    svg.appendChild(path);
    return svg;
  }

  static node(tag) {
    return typeof document.createElementNS === 'function' ? document.createElementNS(SVG, tag) : document.createElement(tag);
  }
}

/** DisplayPairing.mount(layer, context) -> {wants(feed), update(feed), destroy()}. */
export class DisplayPairing {
  constructor(layer, context) {
    this.layer = layer;
    this.context = context;
    this.words = context.text ?? {};
    this.motion = context.motion;
    this.clock = context.clock;
    this.timers = context.timers ?? globalThis;
    this.code = null; // {value, expiresAt} on screen now
    this.moment = 'none'; // none | running | done
    this.timersSet = new Set();
    this.ticker = null;
    this.parts = {};
    layer.classList.add('ocs__screen', 'ocs__screen--compact');
    layer.setAttribute('aria-labelledby', 'display-pairing-title');
    this.build();
  }

  static mount(layer, context) {
    return new DisplayPairing(layer, context);
  }

  // The host asks before it updates: a claim that lands while a code is up keeps the screen for
  // the moment, which starts in update().
  wants(feed) {
    if (feed?.kind === 'unpaired' || feed?.kind === 'pairing-ended') return true;
    return feed?.kind === 'paired' && (this.moment === 'running' || (this.moment === 'none' && this.code !== null));
  }

  update(feed) {
    if (!feed) return;
    if (feed.kind === 'unpaired') {
      this.moment = 'none';
      if (feed.code) this.showCode(feed.code);
      else this.showProblem(feed.problem === 'busy' ? this.words.busy : DisplayPairing.fill(this.words.unreachable, { seconds: feed.retryInSeconds ?? 15 }));
    } else if (feed.kind === 'pairing-ended') {
      this.moment = 'none';
      this.showProblem(DisplayPairing.fill(this.words.ended, { time: this.clock.time(feed.endedAt) }));
    } else if (feed.kind === 'paired' && this.code && this.moment === 'none') {
      this.pairMoment(typeof feed.room?.name === 'string' ? feed.room.name : '');
    }
  }

  destroy() {
    this.stopClock?.();
    this.stopTicker();
    this.timersSet.forEach((timer) => this.timers.clearTimeout(timer));
    this.timersSet.clear();
    this.layer.replaceChildren();
  }

  // ---- what it shows ----

  build() {
    const header = this.el('div', 'ocs__card-header');
    this.parts.title = this.el('h2', 'ocs__section-title', this.context.siteTitle ?? '');
    this.parts.title.id = 'display-pairing-title';
    this.parts.clock = this.el('time', 'ocs__clock');
    header.append(this.parts.title, this.parts.clock);
    this.parts.body = this.el('div', 'ocs__split ocs__split--aside-end');
    this.layer.replaceChildren(header, this.parts.body);
    this.stopClock = this.clock.onMinute(() => this.drawClock());
    this.drawClock();
  }

  drawClock() {
    const now = this.clock.now();
    this.parts.clock.textContent = this.clock.time(now);
    this.parts.clock.setAttribute('datetime', new Date(now).toISOString());
  }

  // The steps, the code and its countdown on the left; the QR on the right (a phone stacks them).
  showCode(code) {
    const fresh = !this.code || !this.parts.code || !this.layer.contains(this.parts.code);
    if (fresh) this.drawCodeBlock();
    const groups = [code.value.slice(0, 3), code.value.slice(3)];
    this.parts.code.setAttribute('aria-label', DisplayPairing.fill(this.words.code_label, { code: [...code.value].join(' ') }));
    // Flap turns over only the characters that changed, once and with no shuffle.
    groups.forEach((group, index) => this.motion.Flap.set(this.parts.groups[index], group, { label: '' }));
    this.parts.code.setAttribute('aria-label', DisplayPairing.fill(this.words.code_label, { code: [...code.value].join(' ') }));
    if (this.code?.value !== code.value) this.drawQr(code.value);
    this.code = code;
    this.startTicker();
  }

  drawCodeBlock() {
    const steps = this.el('div', 'ocs__stack');
    const heading = this.el('h3', '', this.words.title);
    this.parts.code = this.el('p', 'ocs__code');
    this.parts.groups = [this.el('b', ''), this.el('b', '')];
    this.parts.code.append(...this.parts.groups);
    this.parts.steps = this.el('p', '', DisplayPairing.fill(this.words.steps, { address: PairingQr.shown(this.context.claimUrl) }));
    this.parts.countdownLine = this.el('p', 'ocs__board-more', `${this.words.new_code_in} `);
    this.parts.countdown = this.el('time', 'ocs__countdown');
    this.parts.countdownLine.appendChild(this.parts.countdown);
    steps.append(heading, this.parts.code, this.parts.steps, this.parts.countdownLine);
    this.parts.qr = this.el('figure', 'ocs__qr');
    this.parts.qrTile = this.el('span', 'ocs__qr-code');
    this.parts.qr.append(this.parts.qrTile, this.el('figcaption', '', PairingQr.shown(this.context.claimUrl)));
    this.parts.body.replaceChildren(steps, this.parts.qr);
    this.code = null;
  }

  // A new QR fades in over the tile (ocs__enter); drawn at once when the encoder is already here.
  drawQr(value) {
    const tile = this.parts.qrTile;
    const draw = (qrcode) => {
      if (!this.layer.contains(tile)) return;
      const svg = PairingQr.svg(qrcode, PairingQr.address(this.context.claimUrl, value), this.words.qr_label);
      if (tile.firstChild) svg.classList?.add('ocs__enter');
      tile.replaceChildren(svg);
    };
    if (typeof globalThis.window?.qrcode === 'function') {
      draw(globalThis.window.qrcode);
      return;
    }
    PairingQr.load(this.context.baseurl)
      .then((qrcode) => { if (this.code?.value === value) draw(qrcode); })
      .catch((error) => console.warn('Calls: the pairing QR could not be drawn', error));
  }

  showProblem(words) {
    this.stopTicker();
    this.code = null;
    const block = this.el('div', 'ocs__stack');
    block.append(this.el('h3', '', this.words.title), this.el('p', '', words));
    this.parts.body.replaceChildren(block);
    this.parts.code = null;
  }

  showGettingCode() {
    this.stopTicker();
    this.code = null;
    const block = this.el('div', 'ocs__stack');
    block.append(this.el('h3', '', this.words.title), this.el('p', '', this.words.getting_code));
    this.parts.body.replaceChildren(block);
    this.parts.code = null;
  }

  // "New code in 8:12", each second; at zero the code goes before Spring sends the next one.
  startTicker() {
    this.stopTicker();
    const tick = () => {
      const left = Date.parse(this.code?.expiresAt) - this.clock.now();
      if (!Number.isFinite(left) || left <= 0) {
        this.showGettingCode();
        return;
      }
      this.parts.countdown.textContent = DisplayPairing.countdown(left);
      this.ticker = this.timers.setTimeout(tick, 1000 - (left % 1000 || 0) || 1000);
    };
    tick();
  }

  stopTicker() {
    if (this.ticker !== null) this.timers.clearTimeout(this.ticker);
    this.ticker = null;
  }

  // ---- the pair moment ----

  pairMoment(room) {
    this.moment = 'running';
    this.stopTicker();
    const { Motion, Flap } = this.motion;
    this.parts.code.setAttribute('aria-label', DisplayPairing.fill(this.words.paired_label, { room }));
    [this.parts.steps, this.parts.countdownLine, this.parts.qr].forEach((part) => Motion.leave(part));
    if (Motion.reduced) {
      this.parts.code.replaceChildren();
      Flap.set(this.parts.code, DisplayPairing.fill(this.words.paired_reduced, { room }), { unit: 'word', label: DisplayPairing.fill(this.words.paired_label, { room }) });
    } else {
      const word = String(this.words.paired_word ?? '');
      const shuffle = Motion.tier === 'lite' ? 0 : 2;
      [word.slice(0, 3), word.slice(3)].forEach((part, index) => {
        Flap.set(this.parts.groups[index], part, { label: '', shuffle, alphabet: SHUFFLE, stagger: 30 });
      });
      this.later(RISE_AT_MS, () => {
        this.layer.classList.remove('ocs__screen--compact');
        this.parts.title.textContent = room;
        this.parts.title.classList.add('ocs__enter');
      });
    }
    this.later(RISE_AT_MS + HOLD_MS, () => {
      const block = this.parts.body;
      if (!Motion.reduced) block.setAttribute('data-leaving', '');
      this.later(Motion.reduced ? 0 : LEAVE_MS, () => {
        this.moment = 'done';
        this.context.refresh?.();
        this.reset();
      });
    });
  }

  // Once the board has the screen, the hidden layer goes back to how a new code finds it.
  reset() {
    this.code = null;
    this.parts.code = null;
    this.parts.title.textContent = this.context.siteTitle ?? '';
    this.parts.title.classList.remove('ocs__enter');
    this.layer.classList.add('ocs__screen--compact');
    this.parts.body.removeAttribute('data-leaving');
    this.parts.body.replaceChildren();
  }

  later(ms, fn) {
    const timer = this.timers.setTimeout(() => {
      this.timersSet.delete(timer);
      fn();
    }, ms);
    this.timersSet.add(timer);
  }

  el(tag, className, text = null) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== null) node.textContent = text;
    return node;
  }

  static countdown(ms) {
    const seconds = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  static fill(template, values) {
    return String(template ?? '').replace(/\{(\w+)\}/g, (match, key) => (Object.hasOwn(values, key) ? String(values[key]) : match));
  }
}
