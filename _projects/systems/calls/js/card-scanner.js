// Reading the room's paper answer cards (the Read the cards part of /calls/cards/, js/answer-cards.js).
// It finds the class's call (GET /api/calls/live?course=) and follows its quiz through the motion
// kit's Poller with the last ETag. During a question, each card that has a student gets a row with a
// key per answer: a tap picks the letter the teacher sees on that card, a second tap on it takes it
// back. Where the browser has BarcodeDetector, Scan with the camera starts the camera (only on that
// tap) and fills the rows in from the cards' codes, each by the edge held up (CardModel.choiceFrom);
// a tap fixes one. Nothing is recorded or sent but the letters. Send posts them to
// /api/calls/{id}/quiz/card-answers, where they count as the students' answers. Words: data/quiz.yml
// cards. See docs/quiz.md.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { CallRegistry } from './call-registry.js';
import { CallsApiError } from './calls-api.js';
import { CardModel } from './card-model.js';
import { QuizModel } from './quiz-model.js';

const FOLLOW_MS = 3000;
const FOLLOW_JITTER_MS = 500;
const MAX_WAIT_MS = 30000;
const DETECT_EVERY_MS = 500;

export class CardScanner {
  constructor(slot, {
    api, words, quiz, course, motion = null, registry = {}, holders = [], timers = globalThis, random = Math.random,
    document = globalThis.document, browser = {},
  }) {
    this.slot = slot;
    this.api = api;
    this.words = words;
    this.quiz = quiz;
    this.course = course;
    this.motion = motion;
    this.feedback = motion?.Feedback ?? null;
    this.registry = registry instanceof CallRegistry ? registry : CallRegistry.from(registry ?? {});
    this.holders = holders;
    this.timers = timers;
    this.random = random;
    this.document = document;
    this.BarcodeDetector = Object.hasOwn(browser, 'BarcodeDetector') ? browser.BarcodeDetector : globalThis.BarcodeDetector;
    this.mediaDevices = Object.hasOwn(browser, 'mediaDevices') ? browser.mediaDevices : globalThis.navigator?.mediaDevices;
    this.callId = null;
    this.view = null;
    this.etag = null;
    this.picks = new Map(); // card -> choice
    this.rows = new Map(); // card -> its keys
    this.follower = null;
    this.camera = null; // {stream, detector, video, timer}
    this.listeners = [];
    this.drawn = null;
    this.destroyed = false;
  }

  start() {
    const { Poller } = this.motion ?? {};
    if (typeof Poller !== 'function') throw new TypeError('CardScanner needs the motion kit\'s Poller');
    this.slot.replaceChildren(CallDom.el('p', 'ocs__text', { text: this.words.loading }));
    this.follower = new Poller(() => this.follow(), {
      intervalMs: FOLLOW_MS, jitterMs: FOLLOW_JITTER_MS, maxMs: MAX_WAIT_MS, timers: this.timers, document: this.document, random: this.random,
    });
    this.follower.start();
  }

  /** The class's cards changed (the teacher saved them): their rows follow. */
  setHolders(holders) {
    this.holders = holders;
    this.drawn = null;
    this.draw();
  }

  listen(element, type, handler) {
    element.addEventListener(type, handler);
    this.listeners.push([element, type, handler]);
  }

  // One look for the Poller: the class's call first, then its quiz with the last ETag.
  async follow() {
    if (this.callId === null) {
      const live = await this.api.live(this.course);
      if (this.destroyed) return undefined;
      const call = (Array.isArray(live) ? live : []).find((each) => each?.contextType === 'COURSE' && !each.oneOnOne);
      if (!call) {
        this.say(CallModel.format(this.words.no_call, { course: this.course }));
        return undefined;
      }
      this.callId = call.id;
    }
    const api = this.etag ? this.api.with({ headers: { 'If-None-Match': this.etag } }) : this.api;
    let view;
    try {
      view = await api.request('GET', `/${this.callId}/quiz`);
    } catch (error) {
      if (this.destroyed) return undefined;
      const status = error instanceof CallsApiError ? error.status : 0;
      if (status === 304) return { status };
      if (status === 403 || status === 404 || status === 410) {
        this.callId = null;
        this.etag = null;
        this.say(CallModel.format(this.words.no_call, { course: this.course }));
        return undefined;
      }
      throw error;
    }
    if (this.destroyed || !view || typeof view !== 'object') return undefined;
    this.etag = typeof view.etag === 'string' ? view.etag : null;
    if (this.view?.index !== view.index) this.picks.clear();
    this.view = view;
    this.draw();
    return undefined;
  }

  // The whole reader is one line (no question to read cards for).
  say(text) {
    this.stopCamera();
    this.drawn = null;
    this.rows.clear();
    this.slot.replaceChildren(CallDom.callout(text));
  }

  draw() {
    const view = this.view;
    if (!view || view.state !== 'question') {
      this.say(this.words.no_question);
      return;
    }
    const choices = Array.isArray(view.question?.choices) ? view.question.choices.length : 0;
    const key = `${view.index}:${choices}:${this.holders.map((holder) => `${holder.card}=${holder.uid}`).join(',')}`;
    if (key === this.drawn) return;
    this.drawn = key;
    this.release();
    this.rows.clear();
    const parts = [CallDom.el('p', 'ocs__text', { text: CallModel.format(this.words.question, { n: Number(view.index) + 1, count: Number(view.count) || 0 }) })];
    if (!this.holders.length) {
      parts.push(CallDom.callout(this.words.no_cards));
      this.slot.replaceChildren(...parts);
      return;
    }
    if (typeof this.BarcodeDetector === 'function' && typeof this.mediaDevices?.getUserMedia === 'function') parts.push(this.cameraPart());
    const list = CallDom.el('ul', 'ocs__file-list', { attrs: { 'aria-label': this.words.read_title } });
    this.holders.forEach((holder) => list.appendChild(this.row(holder, choices)));
    this.send = CallDom.button('', 'ocs__btn medium accent fill', { icon: 'fa-paper-plane', attrs: { 'data-quiz': 'send' } });
    this.listen(this.send, 'click', () => this.sendAnswers());
    this.result = CallDom.el('p', 'ocs__text', { attrs: { 'data-quiz': 'result', role: 'status' } });
    parts.push(list, CallDom.links(this.send), this.result);
    this.slot.replaceChildren(...parts);
    this.refresh();
  }

  row(holder, choices) {
    const card = Number(holder.card);
    const item = CallDom.el('li', 'ocs__file', { attrs: { 'data-card': String(card) } });
    const text = CallDom.el('div', 'ocs__file-text');
    text.append(
      CallDom.el('b', 'ocs__file-name', { text: CallModel.format(this.words.card_row, { card }) }),
      CallDom.el('em', 'ocs__file-meta', { text: String(holder.name ?? '') }),
    );
    // Small letter buttons, one row: the cards carry letters, and four pad keys ran past a phone's
    // screen and left the card's number no room.
    const label = CallModel.format(this.words.answers_label, { card });
    const keys = [];
    for (let index = 0; index < Math.min(choices, QuizModel.MAX_CHOICES); index += 1) {
      const letter = QuizModel.choice(index, this.quiz)?.letter ?? String.fromCharCode(65 + index);
      const key = CallDom.el('button', 'ocs__btn medium', {
        text: letter,
        attrs: { type: 'button', 'aria-pressed': 'false', 'aria-label': `${label}: ${letter}`, 'data-call': 'card-key' },
      });
      this.listen(key, 'click', () => this.tap(card, index));
      keys.push(key);
    }
    this.rows.set(card, keys);
    const row = CallDom.links(...keys);
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', label);
    const actions = CallDom.el('div', 'ocs__file-actions');
    actions.appendChild(row);
    item.append(CallDom.el('i', 'fas fa-id-card ocs__file-icon', { attrs: { 'aria-hidden': 'true' } }), text, actions);
    return item;
  }

  // A tap picks a card's letter; the same letter again takes it back.
  tap(card, choice) {
    this.motion?.Haptics?.tap?.();
    if (this.picks.get(card) === choice) this.picks.delete(card);
    else this.picks.set(card, choice);
    this.refresh();
  }

  refresh() {
    this.rows.forEach((keys, card) => keys.forEach((key, index) => {
      // The tapped letter fills, so a glance down the rows shows which cards are read.
      const on = this.picks.get(card) === index;
      key.setAttribute('aria-pressed', String(on));
      key.classList.toggle('accent', on);
      key.classList.toggle('fill', on);
    }));
    if (!this.send) return;
    const count = [...this.picks.keys()].filter((card) => this.rows.has(card)).length;
    CallDom.relabel(this.send, count === 1 ? this.words.send_one : CallModel.format(this.words.send_many, { count }));
    this.send.disabled = count === 0;
  }

  async sendAnswers() {
    const view = this.view;
    const answers = [...this.picks.entries()].filter(([card]) => this.rows.has(card)).sort(([a], [b]) => a - b).map(([card, choice]) => ({ card, choice }));
    if (!answers.length || !view) {
      this.result.textContent = this.words.nothing_to_send;
      return;
    }
    const restore = this.feedback?.pending(this.send, this.words.sending) ?? null;
    let read;
    try {
      read = await this.api.request('POST', `/${this.callId}/quiz/card-answers`, { index: view.index, answers });
    } catch (error) {
      restore?.();
      if (this.destroyed) return;
      const reason = error instanceof CallsApiError ? error.reason : null;
      this.result.textContent = reason === 'QUIZ_CLOSED' ? this.words.closed : (this.registry.reason(reason)?.text ?? this.words.closed);
      return;
    }
    restore?.();
    if (this.destroyed) return;
    const lines = [CallModel.format(this.words.counted, { count: Number(read?.counted) || 0 })];
    if (Array.isArray(read?.unassigned) && read.unassigned.length) lines.push(CallModel.format(this.words.unassigned, { cards: read.unassigned.join(', ') }));
    if (Array.isArray(read?.already) && read.already.length) lines.push(CallModel.format(this.words.already, { cards: read.already.join(', ') }));
    this.picks.clear();
    this.refresh();
    this.result.textContent = lines.join(' ');
    this.feedback?.done?.(this.send, CallModel.format(this.words.counted, { count: Number(read?.counted) || 0 }));
  }

  // ---- the camera ----

  cameraPart() {
    const part = CallDom.el('div', 'ocs__stack');
    this.scanButton = CallDom.button(this.words.scan, 'ocs__btn medium', { icon: 'fa-camera', attrs: { 'data-quiz': 'scan', 'aria-pressed': 'false' } });
    this.listen(this.scanButton, 'click', () => (this.camera ? this.stopCamera() : this.startCamera()));
    this.pane = CallDom.el('figure', 'ocs__pane', { attrs: { hidden: '' } });
    this.video = CallDom.el('video', 'ocs__pane-media', { attrs: { autoplay: '', playsinline: '', muted: '', 'aria-label': this.words.camera_label } });
    this.video.muted = true;
    this.pane.append(this.video, CallDom.el('figcaption', 'ocs__pane-label', { text: this.words.scan_help }));
    part.append(CallDom.links(this.scanButton), this.pane);
    return part;
  }

  async startCamera() {
    let stream;
    let detector;
    try {
      const formats = typeof this.BarcodeDetector.getSupportedFormats === 'function' ? await this.BarcodeDetector.getSupportedFormats() : ['qr_code'];
      if (!formats.includes('qr_code')) throw new Error('This browser\'s BarcodeDetector reads no QR codes');
      detector = new this.BarcodeDetector({ formats: ['qr_code'] });
      stream = await this.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    } catch (error) {
      console.warn('Calls: the camera could not start for the answer cards', error);
      this.result.textContent = this.words.camera_failed;
      return;
    }
    // The reader was redrawn (a new question) or closed while the camera started.
    if (this.destroyed || !this.scanButton) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    this.camera = { stream, detector, timer: null };
    this.video.srcObject = stream;
    this.video.play?.()?.catch?.(() => {});
    this.pane.hidden = false;
    CallDom.relabel(this.scanButton, this.words.stop_scan);
    this.scanButton.setAttribute('aria-pressed', 'true');
    this.detectSoon();
  }

  detectSoon() {
    if (!this.camera) return;
    this.camera.timer = this.timers.setTimeout(() => this.detect(), DETECT_EVERY_MS);
  }

  // One look through the camera: each of this class's cards it reads takes the letter held up.
  async detect() {
    const camera = this.camera;
    if (!camera) return;
    let codes = [];
    try {
      codes = await camera.detector.detect(this.video);
    } catch (error) {
      console.warn('Calls: the answer-card camera could not read a frame', error);
    }
    if (this.camera !== camera) return;
    const choices = Array.isArray(this.view?.question?.choices) ? this.view.question.choices.length : 0;
    let changed = false;
    (Array.isArray(codes) ? codes : []).forEach((code) => {
      const card = CardModel.read(code?.rawValue, this.course);
      const choice = CardModel.choiceFrom(code?.cornerPoints);
      if (card === null || choice === null || choice >= choices || !this.rows.has(card) || this.picks.get(card) === choice) return;
      this.picks.set(card, choice);
      changed = true;
    });
    if (changed) this.refresh();
    this.detectSoon();
  }

  stopCamera() {
    const camera = this.camera;
    if (!camera) return;
    this.camera = null;
    if (camera.timer !== null) this.timers.clearTimeout(camera.timer);
    camera.stream.getTracks().forEach((track) => track.stop());
    if (this.video) this.video.srcObject = null;
    if (this.pane) this.pane.hidden = true;
    if (this.scanButton) {
      CallDom.relabel(this.scanButton, this.words.scan);
      this.scanButton.setAttribute('aria-pressed', 'false');
    }
  }

  release() {
    this.stopCamera();
    this.listeners.forEach(([element, type, handler]) => element.removeEventListener(type, handler));
    this.listeners = [];
    this.send = null;
    this.scanButton = null;
  }

  destroy() {
    this.destroyed = true;
    this.follower?.stop();
    this.follower = null;
    this.release();
  }
}
