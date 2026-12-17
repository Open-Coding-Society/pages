// The moderators' Captions panel (data/call_panels/captions.yml, aside, Galène only, setting
// captions.enabled): a toggle that turns captions on or off for the whole call (POST
// /api/calls/{id}/captions), a language picker when the school offers more than one
// (captions.languages), and "Show captions on the TV", which makes this moderator's page the one that
// forwards lines to the room TV. The panel follows the envelope's captions key, so every moderator
// sees the same state. On the mesh the panel isn't mounted; the "Not in this call" line names it.
import { CallDom } from './call-dom.js';

/** PanelCaptions.mount(slot, context) -> {update(state), destroy()}. */
export class PanelCaptions {
  constructor(slot, context) {
    this.slot = slot;
    this.context = context;
    this.words = context.text ?? {};
    this.state = null;
    const header = CallDom.el('div', 'ocs__card-header');
    header.appendChild(CallDom.el('h3', 'ocs__section-title', { text: this.words.title }));
    this.toggle = CallDom.button(this.words.turn_on, 'ocs__btn small', { hook: 'captions-toggle', icon: 'fa-closed-captioning' });
    CallDom.setToggle(this.toggle, false);
    this.toggle.addEventListener('click', () => this.send(this.state ? { on: false } : { on: true, ...this.language(), tv: false }));
    this.languages = PanelCaptions.languagesOf(context.settings?.value?.('captions.languages'));
    this.picker = null;
    const parts = [header, CallDom.el('p', 'ocs__text', { text: this.words.hint })];
    if (this.languages.length > 1) {
      const field = CallDom.el('label', 'ocs__field');
      field.appendChild(document.createTextNode(this.words.language ?? ''));
      this.picker = CallDom.el('select', '', { attrs: { 'data-call': 'captions-language' } });
      this.languages.forEach((code) => this.picker.appendChild(CallDom.el('option', '', { text: this.words.languages?.[code] ?? code, attrs: { value: code } })));
      field.appendChild(this.picker);
      parts.push(field);
    }
    // The grammar's switch: a checkbox in an ocs__toggle label.
    const tv = CallDom.el('label', 'ocs__toggle');
    this.tvBox = CallDom.el('input', 'ocs__toggle-input', { attrs: { type: 'checkbox', 'data-call': 'captions-tv' } });
    this.tvBox.disabled = true;
    this.tvBox.addEventListener('change', () => this.send({ on: true, ...this.language(), tv: this.tvBox.checked }));
    tv.append(this.tvBox, CallDom.el('span', 'ocs__toggle-track'), CallDom.el('span', 'ocs__toggle-label', { text: this.words.tv }));
    this.message = CallDom.el('div', 'ocs__stack');
    parts.push(CallDom.links(this.toggle), tv, this.message);
    slot.replaceChildren(...parts);
  }

  static mount(slot, context) {
    const panel = new PanelCaptions(slot, context);
    if (context.state?.section) panel.update(context.state);
    return panel;
  }

  /** captions.languages as a list: an array, or a comma-separated string. */
  static languagesOf(value) {
    const list = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
    return list.map((code) => String(code).trim()).filter(Boolean);
  }

  language() {
    if (this.state?.language) return { language: this.state.language };
    return this.picker ? { language: this.picker.value } : {};
  }

  update(state) {
    const captions = typeof state?.section === 'function' ? state.section('captions') : state?.captions ?? null;
    this.state = captions?.on ? captions : null;
    CallDom.setToggle(this.toggle, Boolean(this.state));
    CallDom.relabel(this.toggle, this.state ? this.words.on ?? '' : this.words.turn_on ?? '');
    this.tvBox.disabled = !this.state;
    this.tvBox.checked = Boolean(this.state?.tv);
    if (this.picker) this.picker.disabled = Boolean(this.state);
    if (this.state?.language && this.picker) this.picker.value = this.state.language;
  }

  async send(body) {
    this.message.replaceChildren();
    try {
      const answer = await this.context.api.request('POST', `/${this.context.room.id}/captions`, body);
      // The envelope follows; until it does, the panel shows what Spring answered.
      this.update({ captions: answer?.on ? answer : null });
    } catch (error) {
      this.message.replaceChildren(CallDom.callout(this.context.reasonWords?.(error?.reason) ?? ''));
      this.update({ captions: this.state });
    }
  }

  destroy() {
    this.slot.replaceChildren();
  }
}
