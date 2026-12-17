// Silent Demo Night in a booth's call. GuestCodesPanel (data/call_panels/guest-codes.yml) lets a
// moderator make a door code for an event's booths: this call and the other running calls they tick,
// each of which they must be able to moderate. Spring takes it only with the media-release box ticked
// (RELEASES_REQUIRED otherwise), keeps only a hash, and answers the code once: the panel shows it, its
// watch link (/calls/watch/?event=…#code=…, the code in the fragment) with Copy, and a QR for the door.
// The list shows the codes still open, with Revoke. BoothWatchersBanner (booth-watchers.yml) tells
// everyone in a booth how many guests watch its shared screens, never who. See docs/guests.md.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { CallState } from './call-state.js';
import { GuestModel } from './guest-model.js';
import { StageQr } from './stage-qr.js';

const DEFAULT_HOURS = 2;
const SLUG_LENGTH = 80; // Spring's event slug: [a-z0-9][a-z0-9-]{0,79}

export class GuestCodesPanel {
  static #panels = 0;

  static mount(slot, context) {
    const panel = new GuestCodesPanel(slot, context);
    panel.load();
    return panel;
  }

  /** "Booth Night (test)" -> "booth-night-test": how Spring wants an event named. */
  static slug(text) {
    return String(text ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').slice(0, SLUG_LENGTH).replace(/-+$/, '');
  }

  /** The event a call page came from (/events/booth-night-test/) as a slug, or ''. */
  static eventOf(path) {
    if (typeof path !== 'string') return '';
    const parts = path.split('/').filter(Boolean);
    return parts[0] === 'events' && parts.length > 1 ? GuestCodesPanel.slug(parts.at(-1)) : '';
  }

  /** A door code in groups of four, the way it is read out at a door. */
  static groups(code) {
    return String(code).match(/.{1,4}/g) ?? [];
  }

  constructor(slot, context, { clipboard = globalThis.navigator?.clipboard ?? null, loadQr = null, timeZone = undefined } = {}) {
    GuestCodesPanel.#panels += 1;
    this.id = `guestCode${GuestCodesPanel.#panels}`;
    this.slot = slot;
    this.context = context;
    this.words = context.text ?? {};
    this.room = context.room ?? {};
    this.feedback = context.motion?.Feedback ?? null;
    this.clipboard = clipboard;
    this.loadQr = loadQr ?? ((baseurl) => StageQr.load(baseurl).then((qrcode) => (url, label) => StageQr.svg(qrcode, url, label)));
    this.clock = { locale: 'en-US', timeZone };
    this.listEvent = GuestCodesPanel.eventOf(context.links?.event) || null;
    this.listeners = [];
    this.rowListeners = [];
    this.clearFailure = null;
    this.made = null;
    this.destroyed = false;
    this.max = Number(context.settings?.value?.('guests.code-hours')) || 4;

    const header = CallDom.el('div', 'ocs__card-header');
    header.appendChild(CallDom.el('h3', 'ocs__section-title', { text: this.words.title }));
    this.list = CallDom.el('ul', 'ocs__file-list', { attrs: { 'data-call': 'codes', 'aria-label': this.words.open_codes } });
    this.none = CallDom.el('p', 'ocs__text', { text: this.words.none, attrs: { 'data-call': 'codes-none', hidden: '' } });

    this.form = CallDom.el('form', 'ocs__stack', { attrs: { 'data-call': 'code-form', novalidate: '' } });
    const event = this.field('event', 'text', this.words.event, { maxlength: String(SLUG_LENGTH), autocomplete: 'off', spellcheck: 'false' }, this.words.event_help);
    this.eventField = event.field;
    this.eventInput = event.input;
    this.eventInput.value = this.listEvent ?? '';
    // The booths, as the grammar's switches in one labelled group: this call first, ticked.
    const boothsLabel = CallDom.el('p', 'ocs__label', { text: this.words.booths, attrs: { id: `${this.id}-booths` } });
    this.booths = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call': 'code-booths' } });
    const booths = CallDom.el('div', 'ocs__field', { attrs: { role: 'group', 'aria-labelledby': boothsLabel.id } });
    booths.append(boothsLabel, this.booths);
    this.drawBooths([]);
    const hours = this.field('hours', 'number', this.words.hours, { min: '1', max: String(this.max), step: '1' }, CallModel.format(this.words.hours_help, { max: this.max }));
    this.hours = hours.input;
    this.hours.value = String(Math.min(DEFAULT_HOURS, this.max));
    const releases = CallDom.el('label', 'ocs__toggle');
    this.releases = CallDom.el('input', 'ocs__toggle-input', { attrs: { type: 'checkbox', 'data-call': 'code-releases' } });
    releases.append(this.releases, CallDom.el('span', 'ocs__toggle-track'), CallDom.el('span', 'ocs__toggle-label', { text: this.words.releases }));
    this.create = CallDom.el('button', 'ocs__btn small accent fill', { text: this.words.create, attrs: { type: 'submit', 'data-call': 'code-create' } });
    this.create.disabled = true;
    this.status = CallDom.el('p', 'ocs__text', { attrs: { 'data-call': 'code-status', role: 'status' } });
    this.form.append(event.field, booths, hours.field, releases, CallDom.links(this.create), this.status);
    this.listen(this.form, 'submit', (event) => {
      event?.preventDefault?.();
      this.submit();
    });
    this.listen(this.releases, 'change', () => { this.create.disabled = !this.releases.checked; });
    this.listen(this.eventInput, 'input', () => this.clearEvent());

    this.madeSlot = CallDom.el('div', 'ocs__stack');
    slot.replaceChildren(header, CallDom.el('p', 'ocs__text', { text: this.words.intro }), this.list, this.none, this.madeSlot, this.form);
  }

  // A label, its input and a line of help, in the grammar's field.
  field(key, type, label, attrs, help) {
    const id = `${this.id}-${key}`;
    const field = CallDom.el('div', 'ocs__field');
    const input = CallDom.el('input', 'ocs__input', { attrs: { id, type, name: key, 'data-call': `code-${key}`, 'aria-describedby': `${id}-help`, ...attrs } });
    field.append(CallDom.el('label', 'ocs__label', { text: label, attrs: { for: id } }), input, CallDom.el('small', '', { text: help, attrs: { id: `${id}-help` } }));
    return { field, input };
  }

  listen(element, type, handler) {
    element.addEventListener(type, handler);
    this.listeners.push([element, type, handler]);
  }

  async load() {
    await Promise.all([this.loadCodes(), this.loadBooths()]);
  }

  async loadCodes() {
    try {
      const path = this.listEvent ? `/guest-codes?event=${encodeURIComponent(this.listEvent)}` : '/guest-codes';
      const codes = await this.context.api.request('GET', path);
      if (!this.destroyed) this.drawCodes(Array.isArray(codes) ? codes : []);
    } catch (error) {
      console.warn('Calls: the door codes did not load', error);
      if (!this.destroyed) this.status.textContent = this.words.failed;
    }
  }

  // The other running calls that can be booths: class and group calls, never a direct message.
  async loadBooths() {
    let live = [];
    try {
      const calls = await this.context.api.live();
      live = Array.isArray(calls) ? calls : [];
    } catch (error) {
      console.warn('Calls: the running calls did not load, so only this call can be a booth', error);
    }
    if (!this.destroyed) this.drawBooths(live);
  }

  drawBooths(live) {
    const ticked = new Set((this.boxes ?? []).filter((box) => box.checked).map((box) => box.value));
    const here = String(this.room.id);
    const others = live.filter((call) => Number.isSafeInteger(call?.id) && call.id > 0 && String(call.id) !== here
      && call.contextType !== 'DM' && !call.oneOnOne);
    const title = (call) => call.title || CallModel.format(this.words.untitled, { id: call.id });
    const choices = [
      { id: here, label: CallModel.format(this.words.this_call, { title: title(this.room) }), on: !this.boxes || ticked.has(here) },
      ...others.map((call) => ({ id: String(call.id), label: title(call), on: ticked.has(String(call.id)) })),
    ];
    this.boxes = choices.map((choice) => {
      const label = CallDom.el('label', 'ocs__toggle');
      const box = CallDom.el('input', 'ocs__toggle-input', { attrs: { type: 'checkbox', value: choice.id, 'data-call': 'code-booth' } });
      box.value = choice.id;
      box.checked = choice.on;
      label.append(box, CallDom.el('span', 'ocs__toggle-track'), CallDom.el('span', 'ocs__toggle-label', { text: choice.label }));
      return box;
    });
    this.booths.replaceChildren(...this.boxes.map((box) => box.parentNode));
  }

  drawCodes(codes) {
    this.rowListeners.forEach(([element, handler]) => element.removeEventListener('click', handler));
    this.rowListeners = [];
    this.list.replaceChildren(...codes.map((code) => this.row(code)));
    this.none.hidden = codes.length > 0;
  }

  row(code) {
    const event = String(code.eventSlug ?? '');
    const count = Array.isArray(code.roomIds) ? code.roomIds.length : 0;
    const booths = count === 1 ? this.words.booths_one : CallModel.format(this.words.booths_many, { count });
    const until = CallModel.format(this.words.until, { time: GuestModel.time(code.expiresAt, this.clock) });
    const item = CallDom.el('li', 'ocs__file', { attrs: { 'data-code-id': String(code.id) } });
    const text = CallDom.el('div', 'ocs__file-text');
    text.append(CallDom.el('b', 'ocs__file-name', { text: event, attrs: { title: event } }), CallDom.el('em', 'ocs__file-meta', { text: `${booths} · ${until}` }));
    const revoke = CallDom.button(this.words.revoke, 'ocs__btn small', { hook: 'code-revoke', attrs: { 'aria-label': CallModel.format(this.words.revoke_label, { event }) } });
    const handler = () => this.revoke(code, revoke);
    revoke.addEventListener('click', handler);
    this.rowListeners.push([revoke, handler]);
    // Revoke on a line of its own under the name, so the tools column keeps the booths and the time.
    text.appendChild(CallDom.links(revoke));
    item.append(CallDom.el('i', 'fas fa-door-open ocs__file-icon', { attrs: { 'aria-hidden': 'true' } }), text);
    return item;
  }

  async submit() {
    this.clearEvent();
    this.status.textContent = '';
    const eventSlug = GuestCodesPanel.slug(this.eventInput.value);
    if (!eventSlug) {
      if (this.feedback) {
        this.clearFailure = this.feedback.failed(this.eventField, { message: this.words.event_needed, field: this.eventInput });
        this.feedback.nudge?.(this.eventInput);
      } else {
        this.status.textContent = this.words.event_needed;
      }
      return;
    }
    const roomIds = this.boxes.filter((box) => box.checked).map((box) => Number(box.value));
    if (!roomIds.length) {
      this.status.textContent = this.words.booths_needed;
      return;
    }
    if (!this.releases.checked) return;
    const hours = Math.min(this.max, Math.max(1, Math.round(Number(this.hours.value)) || this.max));
    const restore = this.feedback?.pending(this.create, this.words.creating) ?? null;
    let made;
    try {
      made = await this.context.api.request('POST', '/guest-codes', { eventSlug, roomIds, hours, mediaReleaseOnFile: true });
    } catch (error) {
      restore?.();
      if (!this.destroyed) this.status.textContent = this.context.reasonWords?.(error?.reason) ?? this.words.failed;
      return;
    }
    restore?.();
    if (this.destroyed) return;
    this.eventInput.value = eventSlug;
    this.releases.checked = false;
    this.create.disabled = true;
    if (this.listEvent) this.listEvent = eventSlug;
    this.showCode(made);
    await this.loadCodes();
  }

  clearEvent() {
    this.clearFailure?.();
    this.clearFailure = null;
  }

  // The code, its watch link and a QR, this one time: Spring keeps only a hash of the code.
  showCode(made) {
    this.hideCode();
    const code = String(made.code ?? '');
    const event = String(made.eventSlug ?? '');
    const link = `${this.context.origin ?? ''}${this.context.baseurl ?? ''}/calls/watch/?event=${encodeURIComponent(event)}#code=${encodeURIComponent(code)}`;
    const block = CallDom.el('div', 'ocs__stack ocs__enter', { attrs: { 'data-call': 'code-made' } });
    const letters = CallDom.el('p', 'ocs__code', { attrs: { 'data-call': 'door-code', 'aria-label': CallModel.format(this.words.code_label, { letters: code.split('').join(' ') }) } });
    letters.append(...GuestCodesPanel.groups(code).map((group) => CallDom.el('b', '', { text: group })));
    const input = CallDom.el('input', 'ocs__input', { attrs: { type: 'text', readonly: '', 'data-call': 'code-link', 'aria-label': CallModel.format(this.words.link_label, { event }) } });
    input.value = link;
    const copy = CallDom.button(this.words.copy, 'ocs__btn small accent fill', { hook: 'code-copy', icon: 'fa-copy' });
    const done = CallDom.button(this.words.done, 'ocs__btn small', { hook: 'code-done' });
    const onCopy = () => this.copy(input, copy);
    const onDone = () => this.hideCode();
    copy.addEventListener('click', onCopy);
    done.addEventListener('click', onDone);
    const tile = CallDom.el('span', 'ocs__qr-code');
    const figure = CallDom.el('figure', 'ocs__qr');
    figure.append(tile, CallDom.el('figcaption', '', { text: link.replace(/^https?:\/\//, '').split('#')[0] }));
    block.append(CallDom.el('p', 'ocs__text', { text: this.words.made }), letters, input, CallDom.links(copy, done), figure);
    this.madeSlot.appendChild(block);
    const shown = { block, release: () => { copy.removeEventListener('click', onCopy); done.removeEventListener('click', onDone); } };
    this.made = shown;
    Promise.resolve()
      .then(() => this.loadQr(this.context.baseurl ?? ''))
      .then((draw) => {
        if (this.made !== shown) return;
        const svg = draw(link, this.words.qr_label);
        tile.replaceChildren(...(svg ? [svg] : []));
      })
      .catch((error) => {
        console.warn('Calls: the door code QR was not drawn', error);
        figure.remove();
      });
  }

  hideCode() {
    if (!this.made) return;
    this.made.release();
    this.made.block.remove();
    this.made = null;
  }

  async copy(input, button) {
    try {
      if (!this.clipboard) throw new Error('no clipboard');
      await this.clipboard.writeText(input.value);
      this.feedback?.done(button, this.words.copied);
    } catch {
      input.select?.();
      this.status.textContent = this.words.copy_failed;
    }
  }

  async revoke(code, button) {
    const restore = this.feedback?.pending(button, this.words.revoking) ?? null;
    try {
      await this.context.api.request('DELETE', `/guest-codes/${code.id}`);
    } catch (error) {
      restore?.();
      if (!this.destroyed) this.status.textContent = this.context.reasonWords?.(error?.reason) ?? this.words.failed;
      return;
    }
    restore?.();
    await this.loadCodes();
  }

  update() {}

  destroy() {
    this.destroyed = true;
    this.hideCode();
    this.clearEvent();
    this.listeners.forEach(([element, type, handler]) => element.removeEventListener(type, handler));
    this.rowListeners.forEach(([element, handler]) => element.removeEventListener('click', handler));
    this.listeners = [];
    this.rowListeners = [];
    this.slot.replaceChildren();
  }
}

/** Everyone in a booth: how many Demo Night guests watch its shared screens, from the watchers section. */
export class BoothWatchersBanner {
  static mount(slot, context) {
    const banner = new BoothWatchersBanner(slot, context);
    banner.update(context.state);
    return banner;
  }

  constructor(slot, context) {
    this.slot = slot;
    this.words = context.text ?? {};
    this.count = 0;
  }

  update(state) {
    const count = Math.max(0, Number(CallState.sectionOf(state, 'watchers')?.counts?.guests) || 0);
    if (count === this.count) return;
    this.count = count;
    if (!count) {
      this.slot.replaceChildren();
      return;
    }
    const text = count === 1 ? this.words.one : CallModel.format(this.words.many, { count });
    this.slot.replaceChildren(CallDom.banner(text, { tone: 'live', hook: 'booth-watchers' }));
  }

  destroy() {
    this.slot.replaceChildren();
  }
}
