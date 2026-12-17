// The booths card on an event page (the event's booths: list): each booth's links, and the printed
// QR cards a teacher hands out. "Open the team page" comes from the Capstone system's teams.json
// (matched by the team's exact group name, only when Capstone is built). "Watch this booth" goes to
// the guests' watch page, only where calls are on and Spring's public settings say guest watching is
// on (calls.guests.watch-enabled). The cards' QR codes open the passport at their booth; they are
// drawn as SVG elements from the vendored qrcode.js when the cards are first opened, never from markup.
const SVG = 'http://www.w3.org/2000/svg';
const QR_SCRIPT = '/assets/js/vendor/qrcode.js';
// Modules of quiet zone round each code.
const QUIET = 2;
// A path on this site: one leading slash, never two (//host is another site), no spaces or backslashes.
const SITE_PATH = /^\/(?![/\\])[^\s\\]*$/;

/** EventBooths.start(article, options) -> {ready, drawn, urlFor(card)}. */
export class EventBooths {
  static start(article, options) {
    return new EventBooths(article, options);
  }

  constructor(article, { texts, baseurl = '', slug, teamsUrl = null, watch = null, fetch = null, origin = null, loadQr = null }) {
    this.article = article;
    this.words = texts ?? {};
    this.baseurl = String(baseurl).replace(/\/+$/, '');
    this.slug = slug;
    this.send = fetch ?? ((url, init) => globalThis.fetch(url, init));
    this.origin = origin ?? globalThis.location?.origin ?? '';
    this.loadQr = loadQr ?? (() => EventBooths.loadQrScript(this.baseurl));
    this.drawn = Promise.resolve();
    this.ready = Promise.all([this.teamPages(teamsUrl), this.watchLinks(watch)]).then(() => undefined);
    this.wirePrint();
  }

  // "Open the team page" for each booth whose team the Capstone system lists.
  async teamPages(teamsUrl) {
    if (!teamsUrl) return;
    try {
      const response = await this.send(teamsUrl, { cache: 'no-cache' });
      const teams = response.ok ? await response.json() : [];
      const pages = new Map((Array.isArray(teams) ? teams : [])
        .filter((team) => typeof team?.group === 'string' && typeof team?.url === 'string' && SITE_PATH.test(team.url))
        .map((team) => [team.group, team.url]));
      this.booths().forEach((booth) => {
        const url = pages.get(booth.getAttribute('data-booth-team'));
        if (url) this.addLink(booth, this.words.team_page, url);
      });
    } catch (error) {
      console.warn('Events: the team pages could not be listed', error);
    }
  }

  // "Watch this booth" for every booth, only when guest watching is on (public settings, Booleans only).
  async watchLinks(watch) {
    if (!watch) return;
    try {
      const response = await this.send(`${String(watch.javaURI).replace(/\/+$/, '')}/api/calls/settings/public`, { ...watch.fetchOptions, method: 'GET' });
      const settings = response.ok ? await response.json() : null;
      if (settings?.features?.['guests.watch-enabled'] !== true) return;
      const url = `${this.baseurl}/calls/watch/?event=${encodeURIComponent(this.slug)}`;
      this.booths().forEach((booth) => this.addLink(booth, this.words.watch, url));
    } catch (error) {
      console.warn('Events: guest watching could not be checked', error);
    }
  }

  booths() {
    return Array.from(this.article.querySelectorAll('[data-booth]'));
  }

  // The links go in the booth's ocs__links row; its plain wrapper is the part that takes [hidden]
  // (the row's own display would beat it).
  addLink(booth, text, href) {
    const wrapper = booth.querySelector('[data-booth-links]');
    const row = wrapper?.querySelector('.ocs__links');
    if (!row) return;
    const link = booth.ownerDocument.createElement('a');
    link.className = 'ocs__btn';
    link.textContent = String(text ?? '');
    link.setAttribute('href', href);
    row.appendChild(link);
    wrapper.hidden = false;
  }

  // The printed cards draw their codes the first time they are opened; Print prints the page.
  wirePrint() {
    const details = this.article.querySelector('[data-booth-print]');
    if (!details) return;
    const draw = () => {
      if (!details.open || this.drawing) return;
      this.drawing = true;
      this.drawn = this.drawCodes(details).catch((error) => {
        this.drawing = false;
        console.warn('Events: the booth cards\' codes could not be drawn', error);
      });
    };
    details.addEventListener('toggle', draw);
    details.querySelector('[data-booth-print-button]')?.addEventListener('click', async () => {
      details.open = true;
      draw();
      await this.drawn;
      (details.ownerDocument.defaultView ?? globalThis.window ?? globalThis).print?.();
    });
  }

  async drawCodes(details) {
    const qrcode = await this.loadQr();
    details.querySelectorAll('[data-booth-card]').forEach((card) => {
      const slot = card.querySelector('[data-booth-qr]');
      if (!slot || slot.firstChild) return;
      const label = String(this.words.code_label ?? '').replace('{n}', card.getAttribute('data-booth-card'));
      slot.appendChild(EventBooths.svg(card.ownerDocument, qrcode, this.urlFor(card), label));
    });
  }

  /** The full address a card's code opens: the passport at its booth, on this site. */
  urlFor(card) {
    const path = card.getAttribute('data-booth-path') ?? '';
    if (!SITE_PATH.test(path.split('#')[0])) throw new TypeError(`Events: a booth card's address must be a path on this site, not ${path}`);
    return `${this.origin}${path}`;
  }

  /** An <svg role="img"> of the code: one path of each row's dark runs, in currentColor. */
  static svg(document, qrcode, url, label) {
    const code = qrcode(0, 'M');
    code.addData(url);
    code.make();
    const count = code.getModuleCount();
    const runs = [];
    for (let row = 0; row < count; row += 1) {
      let column = 0;
      while (column < count) {
        if (!code.isDark(row, column)) {
          column += 1;
        } else {
          const start = column;
          while (column < count && code.isDark(row, column)) column += 1;
          runs.push(`M${start + QUIET} ${row + QUIET}h${column - start}v1h-${column - start}z`);
        }
      }
    }
    const make = (tag) => (typeof document.createElementNS === 'function' ? document.createElementNS(SVG, tag) : document.createElement(tag));
    const svg = make('svg');
    const size = count + QUIET * 2;
    svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', label);
    svg.setAttribute('shape-rendering', 'crispEdges');
    const path = make('path');
    path.setAttribute('fill', 'currentColor');
    path.setAttribute('d', runs.join(''));
    svg.appendChild(path);
    return svg;
  }

  // The vendored classic script that defines window.qrcode, added once.
  static loadQrScript(baseurl) {
    if (typeof globalThis.qrcode === 'function') return Promise.resolve(globalThis.qrcode);
    EventBooths.qrScript ??= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = `${baseurl}${QR_SCRIPT}`;
      script.onload = () => (typeof globalThis.qrcode === 'function' ? resolve(globalThis.qrcode) : reject(new Error(`${script.src} loaded without qrcode`)));
      script.onerror = () => {
        EventBooths.qrScript = null;
        reject(new Error(`Could not load ${script.src}`));
      };
      document.head.appendChild(script);
    });
    return EventBooths.qrScript;
  }
}
