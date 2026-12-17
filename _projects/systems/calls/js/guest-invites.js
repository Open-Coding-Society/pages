// The Guest speakers panel for a call's moderators (data/call_panels/guest-invites.yml): invite someone
// from outside the school to speak, for one talk. Spring takes the guest's name, an organization, the
// start and the minutes (up to calls.guests.max-invite-minutes) only with the media-release box ticked
// (RELEASES_REQUIRED otherwise), and hands back the invite's token once: the panel shows the link
// (/calls/guest/#invite=…) that one time, with Copy. The list shows each invite still to come or under
// way, with Revoke, and the room's guests section says who is in the call now. See docs/guests.md.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { CallState } from './call-state.js';
import { GuestModel } from './guest-model.js';

// An invite's state as a pill's tone: open is the one a guest can use now.
const TONES = Object.freeze({ waiting: 'neutral', open: 'good', used: 'neutral' });

const FIVE_MINUTES = 5 * 60 * 1000;
const DEFAULT_MINUTES = 45;

export class GuestInvitesPanel {
  static #panels = 0;

  static mount(slot, context) {
    const panel = new GuestInvitesPanel(slot, context);
    panel.load();
    panel.update(context.state?.get?.() ?? null);
    return panel;
  }

  constructor(slot, context, { now = () => Date.now(), clipboard = globalThis.navigator?.clipboard ?? null, timeZone = undefined } = {}) {
    GuestInvitesPanel.#panels += 1;
    this.id = `guestInvite${GuestInvitesPanel.#panels}`;
    this.slot = slot;
    this.context = context;
    this.words = context.text ?? {};
    this.room = context.room ?? {};
    this.feedback = context.motion?.Feedback ?? null;
    this.now = now;
    this.clipboard = clipboard;
    this.clock = { locale: 'en-US', timeZone };
    this.listeners = [];
    this.rowListeners = [];
    this.clearFailure = null;
    this.made = null;
    const max = Number(context.settings?.value?.('guests.max-invite-minutes')) || 90;

    const header = CallDom.el('div', 'ocs__card-header');
    header.appendChild(CallDom.el('h3', 'ocs__section-title', { text: this.words.title }));
    this.here = CallDom.el('p', 'ocs__text', { attrs: { 'data-call': 'guests-here', role: 'status', hidden: '' } });
    this.list = CallDom.el('ul', 'ocs__file-list', { attrs: { 'data-call': 'invites' } });
    this.none = CallDom.el('p', 'ocs__text', { text: this.words.none, attrs: { 'data-call': 'invites-none', hidden: '' } });

    this.form = CallDom.el('form', 'ocs__stack', { attrs: { 'data-call': 'invite-form', novalidate: '' } });
    const name = this.field('name', 'text', this.words.name, { maxlength: '80', autocomplete: 'off', required: '' });
    const organization = this.field('organization', 'text', this.words.organization, { maxlength: '80', autocomplete: 'off' }, this.words.organization_help);
    const starts = this.field('starts', 'datetime-local', this.words.starts, {});
    const minutes = this.field('minutes', 'number', this.words.minutes, { min: '5', max: String(max), step: '5' }, CallModel.format(this.words.minutes_help, { max }));
    this.nameField = name.field;
    this.name = name.input;
    this.organization = organization.input;
    this.starts = starts.input;
    this.minutes = minutes.input;
    this.starts.value = GuestInvitesPanel.localInput(Math.ceil(this.now() / FIVE_MINUTES) * FIVE_MINUTES);
    this.minutes.value = String(Math.min(DEFAULT_MINUTES, max));
    // The grammar's switch: the box Spring requires before it makes an invite.
    const toggle = CallDom.el('label', 'ocs__toggle');
    this.releases = CallDom.el('input', 'ocs__toggle-input', { attrs: { type: 'checkbox', 'data-call': 'invite-releases' } });
    toggle.append(this.releases, CallDom.el('span', 'ocs__toggle-track'), CallDom.el('span', 'ocs__toggle-label', { text: this.words.releases }));
    this.create = CallDom.el('button', 'ocs__btn small accent fill', { text: this.words.create, attrs: { type: 'submit', 'data-call': 'invite-create' } });
    this.create.disabled = true;
    this.status = CallDom.el('p', 'ocs__text', { attrs: { 'data-call': 'invite-status', role: 'status' } });
    this.form.append(name.field, organization.field, starts.field, minutes.field, toggle, CallDom.links(this.create), this.status);
    this.listen(this.form, 'submit', (event) => {
      event?.preventDefault?.();
      this.submit();
    });
    this.listen(this.releases, 'change', () => { this.create.disabled = !this.releases.checked; });
    this.listen(this.name, 'input', () => this.clearName());

    this.madeSlot = CallDom.el('div', 'ocs__stack');
    slot.replaceChildren(header, CallDom.el('p', 'ocs__text', { text: this.words.intro }), this.here, this.list, this.none, this.madeSlot, this.form);
  }

  // A label, its input and an optional line of help, in the grammar's field.
  field(key, type, label, attrs, help = null) {
    const id = `${this.id}-${key}`;
    const field = CallDom.el('div', 'ocs__field');
    const input = CallDom.el('input', 'ocs__input', { attrs: { id, type, name: key, 'data-call': `invite-${key}`, ...attrs } });
    field.append(CallDom.el('label', 'ocs__label', { text: label, attrs: { for: id } }), input);
    if (help) {
      const small = CallDom.el('small', '', { text: help, attrs: { id: `${id}-help` } });
      input.setAttribute('aria-describedby', small.id);
      field.appendChild(small);
    }
    return { field, input };
  }

  listen(element, type, handler) {
    element.addEventListener(type, handler);
    this.listeners.push([element, type, handler]);
  }

  /** "2026-12-17T14:05" in this browser's clock, for a datetime-local input. */
  static localInput(ms) {
    const date = new Date(ms);
    const two = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}T${two(date.getHours())}:${two(date.getMinutes())}`;
  }

  async load() {
    try {
      const invites = await this.context.api.request('GET', `/${this.room.id}/invites`);
      this.draw(Array.isArray(invites) ? invites : []);
    } catch (error) {
      console.warn('Calls: the guest invites did not load', error);
      this.status.textContent = this.words.failed;
    }
  }

  draw(invites) {
    this.rowListeners.forEach(([element, handler]) => element.removeEventListener('click', handler));
    this.rowListeners = [];
    this.list.replaceChildren(...invites.map((invite) => this.row(invite)));
    this.none.hidden = invites.length > 0;
  }

  row(invite) {
    const name = GuestModel.label(invite, this.words);
    const item = CallDom.el('li', 'ocs__file', { attrs: { 'data-invite': String(invite.id) } });
    const text = CallDom.el('div', 'ocs__file-text');
    text.append(
      CallDom.el('b', 'ocs__file-name', { text: name, attrs: { title: name } }),
      CallDom.el('em', 'ocs__file-meta', { text: GuestModel.whenShort(invite, this.words, this.clock) }),
    );
    const revoke = CallDom.button(this.words.revoke, 'ocs__btn small', { hook: 'invite-revoke', attrs: { 'aria-label': CallModel.format(this.words.revoke_label, { name }) } });
    const handler = () => this.revoke(invite, revoke);
    revoke.addEventListener('click', handler);
    this.rowListeners.push([revoke, handler]);
    // Where it stands and Revoke on a line of their own under the name: the tools column is about 250px
    // wide, and at the row's end they left the guest's name a few letters.
    text.appendChild(CallDom.links(CallDom.pill(this.words[invite.state] ?? this.words.open, TONES[invite.state] ?? 'neutral'), revoke));
    item.append(CallDom.el('i', 'fas fa-user-tie ocs__file-icon', { attrs: { 'aria-hidden': 'true' } }), text);
    return item;
  }

  async submit() {
    const guestName = this.name.value.trim();
    if (!guestName) {
      this.clearName();
      if (this.feedback) this.clearFailure = this.feedback.failed(this.nameField, { message: this.words.name_needed, field: this.name });
      else this.status.textContent = this.words.name_needed;
      this.feedback?.nudge?.(this.name);
      return;
    }
    if (!this.releases.checked) return;
    const startsAt = Date.parse(this.starts.value);
    const body = {
      guestName,
      organization: this.organization.value.trim(),
      startsAt: Number.isNaN(startsAt) ? null : new Date(startsAt).toISOString(),
      minutes: Number(this.minutes.value) || DEFAULT_MINUTES,
      releasesOnFile: true,
    };
    const restore = this.feedback?.pending(this.create, this.words.creating) ?? null;
    this.status.textContent = '';
    let made;
    try {
      made = await this.context.api.request('POST', `/${this.room.id}/invites`, body);
    } catch (error) {
      restore?.();
      this.status.textContent = this.context.reasonWords?.(error?.reason) ?? this.words.failed;
      return;
    }
    restore?.();
    this.name.value = '';
    this.organization.value = '';
    this.releases.checked = false;
    this.create.disabled = true;
    this.showLink(made);
    await this.load();
  }

  clearName() {
    this.clearFailure?.();
    this.clearFailure = null;
  }

  // The invite's link, this one time: Spring keeps only a hash of the token.
  showLink(made) {
    this.hideLink();
    const name = GuestModel.label(made, this.words);
    const link = `${this.context.origin ?? ''}${this.context.baseurl ?? ''}/calls/guest/#invite=${encodeURIComponent(made.token)}`;
    const block = CallDom.el('div', 'ocs__stack ocs__enter', { attrs: { 'data-call': 'invite-made' } });
    const input = CallDom.el('input', 'ocs__input', { attrs: { type: 'text', readonly: '', 'data-call': 'invite-link', 'aria-label': CallModel.format(this.words.link_label, { name }) } });
    input.value = link;
    const copy = CallDom.button(this.words.copy, 'ocs__btn small accent fill', { hook: 'invite-copy', icon: 'fa-copy' });
    const done = CallDom.button(this.words.done, 'ocs__btn small', { hook: 'invite-done' });
    const onCopy = () => this.copy(input, copy);
    const onDone = () => this.hideLink();
    copy.addEventListener('click', onCopy);
    done.addEventListener('click', onDone);
    block.append(CallDom.el('p', 'ocs__text', { text: CallModel.format(this.words.made, { name }) }), input, CallDom.links(copy, done));
    this.madeSlot.appendChild(block);
    this.made = { block, release: () => { copy.removeEventListener('click', onCopy); done.removeEventListener('click', onDone); } };
  }

  hideLink() {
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

  async revoke(invite, button) {
    const restore = this.feedback?.pending(button, this.words.revoking) ?? null;
    try {
      await this.context.api.request('DELETE', `/invites/${invite.id}`);
    } catch (error) {
      restore?.();
      this.status.textContent = this.context.reasonWords?.(error?.reason) ?? this.words.failed;
      return;
    }
    restore?.();
    await this.load();
  }

  /** Who is in the call now, from the room's guests section (CallGuestSection). */
  update(state) {
    const guests = CallState.sectionOf(state, 'guests');
    const names = guests && typeof guests === 'object'
      ? Object.values(guests).map((guest) => String(guest?.label || guest?.name || '').trim()).filter(Boolean)
      : [];
    this.here.hidden = names.length === 0;
    this.here.textContent = names.length ? CallModel.format(this.words.here, { names: names.join(', ') }) : '';
  }

  destroy() {
    this.hideLink();
    this.clearName();
    this.listeners.forEach(([element, type, handler]) => element.removeEventListener(type, handler));
    this.rowListeners.forEach(([element, handler]) => element.removeEventListener('click', handler));
    this.listeners = [];
    this.rowListeners = [];
    this.slot.replaceChildren();
  }
}
