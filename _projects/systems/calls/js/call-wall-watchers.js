// "Ms. Lee is watching from the wall" (data/call_panels/wall-watchers.yml, header, Galène only): a
// room on a teacher's supervision wall says so with a status pill in the call's header, from the
// envelope's wall section {watching: [names], listening: [names]}. Someone listening is named once,
// as listening. Names are text. With no one on the wall it draws nothing (it never hides its slot:
// the panel host's wrapper is an ocs__stack, whose display beats [hidden]).
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { CallState } from './call-state.js';

/** CallWallWatchers.mount(slot, context) -> {update(state), destroy()}. */
export class CallWallWatchers {
  constructor(slot, context) {
    this.slot = slot;
    this.words = context.text ?? {};
    this.said = null;
  }

  static mount(slot, context) {
    const panel = new CallWallWatchers(slot, context);
    panel.update(context.state);
    return panel;
  }

  static names(list) {
    return Array.isArray(list) ? [...new Set(list.filter((name) => typeof name === 'string' && name.trim()))] : [];
  }

  line(names, one, many) {
    if (!names.length) return null;
    return CallModel.format(names.length === 1 ? this.words[one] ?? '' : this.words[many] ?? '', { names: names.join(this.words.and ?? ' and ') });
  }

  update(state) {
    const wall = CallState.sectionOf(state, 'wall');
    const listening = CallWallWatchers.names(wall?.listening);
    const watching = CallWallWatchers.names(wall?.watching).filter((name) => !listening.includes(name));
    const lines = [this.line(listening, 'listening', 'listening_many'), this.line(watching, 'watching', 'watching_many')].filter(Boolean);
    const said = lines.join('\n');
    if (said === this.said) return;
    this.said = said;
    this.slot.replaceChildren(...lines.map((text) => CallDom.el('b', 'ocs__status-pill', { text, attrs: { 'data-call': 'wall-watchers' } })));
  }

  destroy() {
    this.slot.replaceChildren();
  }
}
