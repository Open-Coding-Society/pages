// The class quiz on the room TV (data/display_modules/quiz.yml), in CallDisplayHost's takeover layer:
// it wants the screen while the TV's feed has a "quiz" section (Spring's CallQuizFeedSection), so the
// layer wipes down over the board when a teacher starts a set and back up a minute after it ends.
// Before the first question: the code for phones (/calls/play/?course=<class>) and where to go. Each
// question: its words at room scale, its code, a read-only pad with each answer's letter and shape,
// and a ring of time on the server's clock beside how many answered (numbers that turn over, never
// names). The reveal rings the right answer, says so in words, stops the ring and puts a bar per
// answer under it. At the end: team totals, as Spring orders them. Text from Spring is set as text.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { StageModel } from './stage-model.js';
import { StageQr } from './stage-qr.js';

// Characters a TV key holds on one line, and on two, when the keys sit two across.
const ONE_LINE = 13;
const TWO_LINES = 26;

const LAST_SECONDS = 10;

/** CallDisplayHost mounts it: DisplayQuiz.mount(layer, context) -> {wants, update, destroy}. */
export class DisplayQuiz {
  static mount(layer, context) {
    return new DisplayQuiz(layer, context);
  }

  constructor(layer, context) {
    this.layer = layer;
    this.context = context;
    this.words = context.text ?? {};
    this.choices = Array.isArray(context.entry?.choices) ? context.entry.choices : [];
    this.motion = context.motion ?? null;
    // Only setInterval-shaped timers replace the page's (the TV page's own {set, clear} are another shape).
    this.timers = typeof context.timers?.setInterval === 'function' ? context.timers : globalThis;
    this.offset = 0;
    this.quiz = null;
    this.drawn = null; // which card is up, so a new count updates it in place
    this.node = null;
    this.parts = null; // {pad, keys, aside, ring, answered, teams}
    this.tick = null;
    this.draws = 0; // so a code that loads late never lands in a newer card
  }

  static quizOf(feed) {
    const quiz = feed?.sections?.quiz;
    return quiz !== null && typeof quiz === 'object' && typeof quiz.state === 'string' ? quiz : null;
  }

  wants(feed) {
    return DisplayQuiz.quizOf(feed) !== null;
  }

  update(feed) {
    if (!feed || typeof feed !== 'object') return;
    if (typeof feed.serverTime === 'string' && Number.isFinite(Date.parse(feed.serverTime))) {
      this.offset = Date.parse(feed.serverTime) - this.now();
    }
    const quiz = DisplayQuiz.quizOf(feed);
    if (!quiz) {
      this.clear();
      return;
    }
    this.quiz = quiz;
    const asking = quiz.state === 'question' || quiz.state === 'revealed';
    const key = asking ? `q:${quiz.index}:${quiz.title}` : `${quiz.state}:${quiz.title}:${quiz.course}:${JSON.stringify(quiz.teams ?? null)}`;
    if (key !== this.drawn) {
      this.clear();
      this.drawn = key;
      this.node = this.cardFor(quiz);
      this.layer.appendChild(this.node);
    }
    if (asking) this.refresh(quiz);
  }

  destroy() {
    this.clear();
  }

  clear() {
    this.stopClock();
    this.node?.remove();
    this.node = null;
    this.parts = null;
    this.drawn = null;
    this.draws += 1;
  }

  now() {
    return typeof this.timers.now === 'function' ? this.timers.now() : Date.now();
  }

  // ---- the cards ----

  cardFor(quiz) {
    const takeover = CallDom.el('div', 'ocs__takeover ocs__takeover--card', { attrs: { 'data-quiz': 'tv' } });
    takeover.appendChild(CallDom.el('p', 'ocs__takeover-bar', { text: CallModel.format(this.words.band, { title: String(quiz.title ?? '') }) }));
    if (quiz.state === 'waiting') takeover.appendChild(this.waiting(quiz));
    else if (quiz.state === 'ended') takeover.appendChild(this.ended(quiz));
    else takeover.appendChild(this.question(quiz));
    return takeover;
  }

  // The code for phones: its address with no scheme, and the QR once the library is in.
  waiting(quiz) {
    const origin = this.context.origin ?? globalThis.location?.origin ?? '';
    const url = `${origin}${this.context.baseurl ?? ''}/calls/play/?course=${encodeURIComponent(String(quiz.course ?? ''))}`;
    const address = url.replace(/^[a-z]+:\/\//i, '');
    const split = CallDom.el('div', 'ocs__screen-fill ocs__split ocs__split--aside-end ocs__enter');
    const words = CallDom.el('div', 'ocs__takeover-card');
    const line = CallDom.el('p');
    const [before, after = ''] = String(this.words.join ?? '').split('{address}');
    line.append(document.createTextNode(before), ...DisplayQuiz.breakable(address), document.createTextNode(after));
    words.append(CallDom.el('h2', '', { text: this.words.get_ready }), line);
    const holder = CallDom.el('div', 'ocs__takeover-card');
    const figure = CallDom.el('figure', 'ocs__qr', { attrs: { 'data-url': url } });
    const tile = CallDom.el('span', 'ocs__qr-code');
    figure.append(tile, CallDom.el('figcaption', '', { text: address }));
    holder.appendChild(figure);
    split.append(words, holder);
    const draw = this.draws;
    StageQr.load(this.context.baseurl ?? '').then((qrcode) => {
      if (draw !== this.draws) return;
      tile.replaceChildren(StageQr.svg(qrcode, url, this.words.qr));
    }).catch(() => {
      // No code without the library: the address under it still says where to go.
    });
    return split;
  }

  // An address as text that may break after each slash: at room size it runs past a line, and the
  // browser otherwise breaks it wherever the line ends, inside a word.
  /**
   * Whether the keys sit one under another. Two across, a key holds about 13 characters a line at room
   * scale, so an answer with a longer word (a line of code) or more than two such lines stacks them.
   */
  static stacked(choices) {
    return choices.some((choice) => {
      const text = String(choice);
      return text.length > TWO_LINES || text.split(/\s+/).some((word) => word.length > ONE_LINE);
    });
  }

  static breakable(address) {
    const nodes = [];
    String(address).split(/(?<=\/)/).forEach((part, index) => {
      if (index > 0) nodes.push(CallDom.el('wbr'));
      nodes.push(document.createTextNode(part));
    });
    return nodes;
  }

  question(quiz) {
    const question = quiz.question ?? {};
    const split = CallDom.el('div', 'ocs__screen-fill ocs__split ocs__split--aside-end ocs__enter');
    const main = CallDom.el('div', 'ocs__stack');
    main.appendChild(CallDom.el('p', 'ocs__text', { text: CallModel.format(this.words.question, { n: Number(quiz.index) + 1, count: Number(quiz.count) || 0 }) }));
    main.appendChild(CallDom.el('h3', '', { text: String(question.text ?? ''), attrs: { 'data-quiz': 'text' } }));
    if (typeof question.code === 'string' && question.code) {
      const pre = CallDom.el('pre');
      pre.appendChild(CallDom.el('code', '', { text: question.code }));
      main.appendChild(pre);
    }
    const choices = Array.isArray(question.choices) ? question.choices : [];
    const pad = CallDom.el('ul', DisplayQuiz.stacked(choices) ? 'ocs__pad ocs__pad--show ocs__pad--column' : 'ocs__pad ocs__pad--show', {
      attrs: { 'aria-label': this.words.answers },
    });
    const keys = choices.map((choice, index) => {
      const shape = this.choices[index] ?? { letter: String(index + 1), icon: 'fa-circle' };
      const key = CallDom.el('button', 'ocs__pad-key', { attrs: { type: 'button', tabindex: '-1' } });
      key.append(CallDom.el('i', `fas fa-fw ${shape.icon}`, { attrs: { 'aria-hidden': 'true' } }), CallDom.el('b', '', { text: shape.letter }), document.createTextNode(String(choice)));
      const item = CallDom.el('li');
      item.appendChild(key);
      pad.appendChild(item);
      return key;
    });
    main.appendChild(pad);
    const aside = CallDom.el('div', 'ocs__stack');
    split.append(main, aside);
    this.parts = { pad, keys, aside, ring: null, answered: null, teams: null, revealed: false };
    return split;
  }

  ended(quiz) {
    const card = CallDom.el('div', 'ocs__takeover-card ocs__screen-fill ocs__enter');
    const readout = CallDom.el('dl', 'ocs__readout ocs__readout--large', { attrs: { 'aria-label': this.words.totals } });
    (Array.isArray(quiz.teams) ? quiz.teams : []).forEach((team) => {
      const points = Number(team?.points) || 0;
      const item = CallDom.el('div', 'ocs__readout-item');
      item.append(
        CallDom.el('dt', '', { text: String(team?.name ?? '') }),
        CallDom.el('dd', '', { text: points === 1 ? this.words.points_one : CallModel.format(this.words.points_many, { count: points }) }),
      );
      readout.appendChild(item);
    });
    card.append(CallDom.el('h2', '', { text: this.words.totals }), readout);
    return card;
  }

  // The parts of a question that change: the counts, the clock, and the reveal.
  refresh(quiz) {
    const parts = this.parts;
    if (!parts) return;
    if (quiz.state === 'revealed') {
      if (!parts.revealed) this.reveal(quiz);
      return;
    }
    if (!parts.ring) {
      parts.ring = CallDom.el('time', 'ocs__countdown ocs__countdown--ring', { attrs: { 'data-quiz': 'left' } });
      parts.answered = CallDom.el('dd', '', { attrs: { 'data-quiz': 'answered' } });
      parts.teams = CallDom.el('dd', '', { attrs: { 'data-quiz': 'teams' } });
      const readout = CallDom.el('dl', 'ocs__readout');
      readout.append(this.readoutItem(this.words.answered, parts.answered), this.readoutItem(this.words.teams, parts.teams));
      parts.aside.replaceChildren(parts.ring, readout);
      if (quiz.open) this.startClock(quiz);
      else this.showTimeUp();
    }
    this.count(parts.answered, String(Number(quiz.answered) || 0));
    this.count(parts.teams, CallModel.format(this.words.teams_of, { answered: Number(quiz.teamsAnswered) || 0, playing: Number(quiz.teamsPlaying) || 0 }));
  }

  readoutItem(term, value) {
    const item = CallDom.el('div', 'ocs__readout-item');
    item.append(CallDom.el('dt', '', { text: term }), value);
    return item;
  }

  // A number that turns over like a departure board when it changes (the kit's Flap).
  count(element, text) {
    if (element.getAttribute('aria-label') === text) return;
    if (typeof this.motion?.Flap?.set === 'function') this.motion.Flap.set(element, text);
    else element.textContent = text;
  }

  // The right answer, ringed and named; the others step back; a bar for each answer's count.
  reveal(quiz) {
    const parts = this.parts;
    parts.revealed = true;
    this.stopClock();
    const right = Number(quiz.reveal?.answer);
    const counts = Array.isArray(quiz.reveal?.counts) ? quiz.reveal.counts.map((value) => Number(value) || 0) : [];
    const total = Number(quiz.answered) || counts.reduce((sum, value) => sum + value, 0);
    parts.keys.forEach((key, index) => {
      if (index === right) {
        key.classList.add('ocs__pad-key--right');
        key.appendChild(document.createTextNode(` · ${this.words.right}`));
      } else {
        key.setAttribute('aria-disabled', 'true');
      }
    });
    const list = CallDom.el('ul', 'ocs__bar-list ocs__enter', { attrs: { 'aria-label': this.words.answers } });
    parts.keys.forEach((key, index) => {
      const shape = this.choices[index] ?? { letter: String(index + 1), icon: 'fa-circle' };
      const count = counts[index] ?? 0;
      const row = CallDom.el('div', 'ocs__bar-row');
      const name = CallDom.el('strong', 'ocs__bar-name');
      name.append(CallDom.el('i', `fas fa-fw ${shape.icon}`, { attrs: { 'aria-hidden': 'true' } }), document.createTextNode(` ${shape.letter}`));
      row.append(
        name,
        CallDom.el('b', 'ocs__bar-value', { text: String(count) }),
        CallDom.el('em', 'ocs__bar-meta', { text: index === right ? this.words.right : '' }),
        CallDom.el('progress', 'ocs__progress', { attrs: { max: String(Math.max(1, total)), value: String(count), 'aria-label': `${shape.letter}: ${count}` } }),
      );
      const item = CallDom.el('li');
      item.appendChild(row);
      list.appendChild(item);
    });
    // The ring stays, stopped, above the bars: a screen's aside is as wide as what it holds, and the
    // bars alone shrank it to a sliver and pulled the question and the pad sideways.
    parts.ring = parts.ring ?? CallDom.el('time', 'ocs__countdown ocs__countdown--ring', { attrs: { 'data-quiz': 'left' } });
    this.showStopped();
    parts.aside.replaceChildren(parts.ring, list);
  }

  // ---- the clock ----

  startClock(quiz) {
    this.stopClock();
    const ends = Date.parse(quiz.endsAt);
    const seconds = Number(quiz.question?.seconds) > 0 ? Number(quiz.question.seconds) : 20;
    const show = () => {
      const ring = this.parts?.ring;
      if (!ring) return false;
      const left = Number.isFinite(ends) ? Math.ceil((ends - (this.now() + this.offset)) / 1000) : 0;
      if (left <= 0) {
        this.showTimeUp();
        return false;
      }
      ring.replaceChildren(document.createTextNode(StageModel.format(left)), CallDom.el('small', '', { text: this.words.left }));
      ring.setAttribute('datetime', `PT${left}S`);
      ring.style.setProperty('--ocs-countdown-left', String(Math.min(1, left / seconds)));
      ring.classList.toggle('ocs__countdown--warn', left <= LAST_SECONDS);
      return true;
    };
    if (show()) this.tick = this.timers.setInterval(() => { if (!show()) this.stopClock(); }, 1000);
  }

  showTimeUp() {
    const ring = this.parts?.ring;
    if (!ring) return;
    ring.replaceChildren(document.createTextNode(StageModel.format(0)), CallDom.el('small', '', { text: this.words.time_up }));
    ring.setAttribute('datetime', 'PT0S');
    ring.style.setProperty('--ocs-countdown-left', '0');
    ring.classList.remove('ocs__countdown--warn');
    ring.classList.add('ocs__countdown--over');
  }

  // The answers are in: zero, in the ring's calm tone (no warning, no "over" beside the right answer).
  showStopped() {
    const ring = this.parts?.ring;
    if (!ring) return;
    ring.replaceChildren(document.createTextNode(StageModel.format(0)), CallDom.el('small', '', { text: this.words.time_up }));
    ring.setAttribute('datetime', 'PT0S');
    ring.style.setProperty('--ocs-countdown-left', '0');
    ring.classList.remove('ocs__countdown--warn', 'ocs__countdown--over');
  }

  stopClock() {
    if (this.tick !== null) this.timers.clearInterval(this.tick);
    this.tick = null;
  }
}
