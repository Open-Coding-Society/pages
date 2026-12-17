// The asks section's open questions (CallAgenda), read from the team chat by CallChatReader: each
// with who asked it and, for the team, Answered, which posts Messages' [[ask:answered|<id>]] mark
// (AgendaNotes, handed in by the page) to the team chat; the row then fades out. A question's
// words are text, never HTML.
import { CallDom } from './call-dom.js';
import { CallsApi } from './calls-api.js';

/** const asks = new CallAgendaAsks({...}); asks.set(openAsks); card.append(asks.element). */
export class CallAgendaAsks {
  constructor({ api, groupId, words = {}, AgendaNotes = null, canAnswer = false, motion = null, onChange = () => {}, onError = () => {} }) {
    this.api = api;
    this.groupId = groupId;
    this.words = words;
    this.AgendaNotes = AgendaNotes;
    this.canAnswer = canAnswer && typeof AgendaNotes?.answered === 'function';
    this.motion = motion;
    this.onChange = onChange;
    this.onError = onError;
    this.asks = [];
    this.list = CallDom.el('ul', 'ocs__tree ocs__tree--timeline');
    this.element = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call': 'agenda-asks' } });
    this.heading = CallDom.el('h4', 'ocs__section-title', { text: words.asks_title });
    this.empty = CallDom.el('p', 'ocs__text', { text: words.no_asks });
    this.handlers = [];
  }

  get count() {
    return this.asks.length;
  }

  /** The open questions, oldest first ({id, text, author}). */
  set(asks) {
    this.release();
    this.asks = [...asks];
    this.list.replaceChildren(...this.asks.map((ask) => this.row(ask)));
    this.element.replaceChildren(this.heading, this.asks.length ? this.list : this.empty);
  }

  row(ask) {
    const item = CallDom.el('li', 'ocs__tree-item');
    const by = CallDom.links(CallDom.el('em', '', { text: ask.author }));
    item.append(CallDom.el('p', 'ocs__text', { text: ask.text, attrs: { 'data-call': 'ask-text' } }), by);
    if (this.canAnswer) {
      const answered = CallDom.button(this.words.answered, 'ocs__btn small', { hook: 'ask-answered' });
      const run = () => this.answer(ask, item, answered);
      answered.addEventListener('click', run);
      this.handlers.push([answered, run]);
      by.appendChild(answered);
    }
    return item;
  }

  async answer(ask, item, button) {
    const restore = this.motion?.Feedback ? this.motion.Feedback.pending(button, this.words.answering) : () => {};
    try {
      await this.api.request('POST', `${this.api.javaURI}/api/groups/chat/${CallsApi.id(this.groupId)}/messages`, { message: this.AgendaNotes.answered(ask.id), image: null }, { absolute: true });
      this.asks = this.asks.filter((other) => other.id !== ask.id);
      this.onChange(this.asks.length);
      if (this.motion) this.motion.Motion.leave(item).then(() => { if (!this.asks.length) this.element.replaceChildren(this.heading, this.empty); });
      else item.remove();
    } catch (error) {
      restore();
      this.onError(error);
    }
  }

  release() {
    this.handlers.splice(0).forEach(([button, run]) => button.removeEventListener('click', run));
  }

  destroy() {
    this.release();
    this.element.remove();
  }
}
