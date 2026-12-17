// The agenda's board (CallAgenda): the grammar's departure board, a row per section with its
// minutes, its label, its hint (the asks row says how many questions are open) and an end cell:
// Done, the countdown of the section running now, Up next. Under it, while a section runs, the
// time bar (ocs__progress--clock). MOTION-DIRECTION 5.5: agenda timers never flap, so the digits
// just change; the warn and over tints come in once from the grammar; a section that starts
// rises in on the page; reduced motion moves the bar in ten-second steps.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';

const SECOND = 1000;
const REDUCED_STEP = 10; // seconds

/** const board = new CallAgendaBoard({...}); board.render(agenda, {...}); board.tick(serverNow). */
export class CallAgendaBoard {
  constructor({ sections = [], words = {}, motion = null }) {
    this.sections = new Map(sections.map((section) => [section.key, section]));
    this.words = words;
    this.motion = motion;
    this.element = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call': 'agenda-board-wrap' } });
    this.timer = null;
    this.bar = null;
    this.asksWhere = null;
    this.running = null; // {endsAt, seconds}: the section the timer counts down
  }

  /**
   * Draws the agenda: rows before index are done; while it runs the row at index is now (with the
   * countdown) and the one after it is up next. openAsks is the asks row's count, or null.
   * entering marks the new now row's cells changed, so they rise in.
   */
  render(agenda, { openAsks = null, entering = false } = {}) {
    const phase = CallAgendaBoard.phase(agenda);
    const list = CallDom.el('ol', 'ocs__board', { attrs: { 'data-call': 'agenda-board', 'aria-label': this.words.title } });
    this.timer = null;
    this.asksWhere = null;
    this.running = null;
    agenda.sections.forEach((section, at) => {
      const done = phase === 'done' || at < agenda.index;
      const now = phase === 'running' && at === agenda.index;
      const next = phase === 'running' && at === agenda.index + 1;
      list.appendChild(this.row(section, { done, now, next, openAsks, entering: entering && now }));
    });
    const parts = [list];
    if (phase === 'running') {
      const current = agenda.sections[agenda.index];
      this.running = { endsAt: Date.parse(agenda.endsAt), seconds: current.minutes * 60 };
      this.bar = CallDom.el('progress', 'ocs__progress ocs__progress--clock', {
        attrs: { max: String(this.running.seconds), 'aria-label': CallModel.format(this.words.time_used, { label: this.labelOf(current.key) }) },
      });
      parts.push(this.bar);
    } else {
      this.bar = null;
    }
    this.element.replaceChildren(...parts);
  }

  row(section, { done, now, next, openAsks, entering }) {
    const look = ['ocs__board-row', done && 'ocs__board-row--done', now && 'ocs__board-row--now', next && 'ocs__board-row--next'].filter(Boolean).join(' ');
    const row = CallDom.el('li', look, { attrs: now ? { 'aria-current': 'true' } : {} });
    const what = CallDom.el('b', 'ocs__board-what', { text: this.labelOf(section.key) });
    const where = CallDom.el('em', 'ocs__board-where', { text: this.whereOf(section.key, openAsks) });
    if (section.key === 'asks') this.asksWhere = where;
    row.append(CallDom.el('time', 'ocs__board-time', { text: CallModel.format(this.words.minutes_unit, { minutes: section.minutes }), attrs: { datetime: `PT${section.minutes}M` } }), what, where);
    let end = null;
    if (now) {
      end = CallDom.el('time', 'ocs__countdown ocs__board-end', { attrs: { role: 'timer' } });
      this.timer = end;
    } else if (done) {
      end = CallDom.pill(this.words.done, 'neutral');
    } else if (next) {
      end = CallDom.pill(this.words.up_next);
    }
    if (end) {
      end.classList.add('ocs__board-end');
      row.appendChild(end);
    }
    if (entering) [what, end].forEach((cell) => cell?.setAttribute('data-changed', ''));
    return row;
  }

  /** The asks row's count changed (a question was answered): its where cell says so in place. */
  setOpenAsks(count) {
    if (this.asksWhere) this.asksWhere.textContent = this.whereOf('asks', count);
  }

  /**
   * One second passed: the countdown and the bar read Spring's time (serverNow). Gives back
   * {seconds, over} for the section running, or null when none runs.
   */
  tick(serverNow) {
    if (!this.running || !this.timer) return null;
    const left = this.running.endsAt - serverNow;
    const over = left <= 0;
    const seconds = over ? Math.floor(-left / SECOND) : Math.ceil(left / SECOND);
    const warn = !over && seconds < 60;
    this.timer.textContent = CallModel.format(over ? this.words.over : this.words.left, { time: CallAgendaBoard.clock(seconds) });
    this.timer.setAttribute('datetime', `PT${Math.floor(seconds / 60)}M${seconds % 60}S`);
    this.timer.classList.toggle('ocs__countdown--warn', warn);
    this.timer.classList.toggle('ocs__countdown--over', over);
    const elapsed = over ? this.running.seconds : Math.min(this.running.seconds, Math.max(0, this.running.seconds - seconds));
    if (this.bar) this.bar.value = this.motion?.Motion.reduced ? Math.floor(elapsed / REDUCED_STEP) * REDUCED_STEP : elapsed;
    return { seconds, over };
  }

  labelOf(key) {
    return this.sections.get(key)?.label ?? key;
  }

  whereOf(key, openAsks) {
    if (key === 'asks' && Number.isInteger(openAsks) && openAsks > 0) return CallModel.format(this.words.open_asks, { count: openAsks });
    return this.sections.get(key)?.hint ?? '';
  }

  /** "4:05": minutes and seconds, for time left or time over. */
  static clock(seconds) {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  /** 'running', 'stopped' (sections left, no timer) or 'done' (every section done). */
  static phase(agenda) {
    if (agenda.running) return 'running';
    return agenda.index >= agenda.sections.length ? 'done' : 'stopped';
  }
}
