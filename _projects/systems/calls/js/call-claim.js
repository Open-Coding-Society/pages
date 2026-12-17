// Claim a Screen (/calls/display/claim/, UI-DIRECTION 6.4): the teacher's phone pairs the room TV in
// front of them. The code comes from typing or from the QR's #code= fragment (a fragment never
// reaches a server log, and it leaves the address bar once read). The rooms are the ones the teacher
// moderates (GET /api/calls/displays), grouped Classes then Teams. Pair posts the claim; the button's
// moment becomes the success banner inside an ocs-pair transition (MOTION 5.1, phone side). Every bad
// code gets the same message, so a code can't be probed.
import { CallDom } from './call-dom.js';
import { CallsApi } from './calls-api.js';
import { ScreensBoard } from './call-screens.js';

/** The code on the TV: six letters or digits, shown in two groups of three. */
export class ClaimCode {
  static LENGTH = 6;

  static clean(value) {
    return String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, ClaimCode.LENGTH);
  }

  static show(value) {
    const code = ClaimCode.clean(value);
    return code.length > 3 ? `${code.slice(0, 3)} ${code.slice(3)}` : code;
  }

  static valid(value) {
    return ClaimCode.clean(value).length === ClaimCode.LENGTH;
  }

  /** "#code=K7Q4M2" -> "K7Q4M2"; anything else -> "". */
  static fromHash(hash) {
    const found = /(?:^#|&)code=([^&]*)/.exec(String(hash ?? ''));
    return found ? ClaimCode.clean(decodeURIComponent(found[1])) : '';
  }
}

/** CallClaim.start({root, baseurl, javaURI, fetchOptions, motion, words, location, history}). */
export class CallClaim {
  constructor({ root, baseurl = '', javaURI, fetchOptions, motion, words, location = globalThis.location,
    history = globalThis.history, fetch = null, timeZone = undefined }) {
    this.root = root;
    this.baseurl = baseurl;
    this.motion = motion;
    this.words = words?.claim ?? {};
    this.location = location;
    this.history = history;
    this.timeZone = timeZone;
    this.api = new CallsApi({ javaURI, fetchOptions, fetch });
    this.room = null; // the picked room
    this.rooms = [];
    this.keepPaired = ['TODAY'];
    this.form = null;
  }

  static async start(options) {
    const page = new CallClaim(options);
    await page.load();
    return page;
  }

  async load() {
    const code = ClaimCode.fromHash(this.location?.hash);
    if (this.location?.hash) this.history?.replaceState?.(null, '', `${this.location.pathname}${this.location.search ?? ''}`);
    this.show(CallDom.el('p', 'ocs__text', { text: this.words.loading, attrs: { role: 'status' } }));
    let answer;
    try {
      answer = await this.api.request('GET', '/displays');
    } catch (error) {
      this.refused(error);
      return;
    }
    this.rooms = Array.isArray(answer?.rooms) ? answer.rooms : [];
    this.keepPaired = Array.isArray(answer?.keepPairedOptions) && answer.keepPairedOptions.length ? answer.keepPairedOptions : ['TODAY'];
    if (!this.rooms.length) {
      this.show(CallDom.callout(this.words.no_rooms));
      return;
    }
    this.show(this.drawForm(code));
  }

  show(...parts) {
    this.root.replaceChildren(...parts);
  }

  // Signed out, not a teacher (Spring lists rooms for staff only), pairing off or unreachable before the
  // form: one line in place of it.
  refused(error) {
    if (error?.status === 401) {
      this.show(CallDom.callout(this.words.signed_out), CallDom.links(CallDom.link(this.words.sign_in, `${this.baseurl}/login`)));
    } else if (error?.status === 403) {
      this.show(CallDom.callout(this.words.not_teacher));
    } else if (error?.status === 404) {
      this.show(CallDom.callout(this.words.pairing_off));
    } else {
      this.show(CallDom.callout(this.words.unreachable));
    }
  }

  // ---- the form ----

  drawForm(code) {
    const form = CallDom.el('form', 'ocs__stack', { attrs: { novalidate: '' } });
    this.form = form;
    this.codeField = this.field('claim-code', this.words.code, {
      class: 'ocs__input ocs__code', autocomplete: 'one-time-code', autocapitalize: 'characters', inputmode: 'text',
      spellcheck: 'false', maxlength: '7', 'aria-describedby': 'claim-code-hint',
    }, this.words.code_hint);
    this.codeInput = this.codeField.querySelector('input');
    this.codeInput.value = ClaimCode.show(code);
    this.codeInput.addEventListener('input', () => { this.codeInput.value = ClaimCode.show(this.codeInput.value); });
    const picker = this.drawRooms();
    this.nameField = this.field('claim-name', this.words.name, { class: 'ocs__input', maxlength: '60', placeholder: this.words.name_placeholder });
    this.nameInput = this.nameField.querySelector('input');
    this.button = CallDom.el('button', 'ocs__btn large accent fill', { text: this.words.pair, attrs: { type: 'submit' } });
    form.append(this.codeField, picker, this.nameField, this.drawKeepPaired(), CallDom.el('p', 'ocs__links ocs__links--wide'));
    form.lastChild.appendChild(this.button);
    form.addEventListener('submit', (event) => {
      event.preventDefault?.();
      this.pair();
    });
    if (!code) this.codeInput.focus?.();
    return form;
  }

  field(id, label, attrs, hint = null) {
    const field = CallDom.el('div', 'ocs__field');
    field.appendChild(CallDom.el('label', 'ocs__label', { text: label, attrs: { for: id } }));
    const { class: className, ...rest } = attrs;
    field.appendChild(CallDom.el('input', className, { attrs: { id, type: 'text', ...rest } }));
    if (hint !== null) field.appendChild(CallDom.el('small', '', { text: hint, attrs: { id: `${id}-hint` } }));
    return field;
  }

  // One grid, as on Calls home: your classes, then your teams, each card saying which it is.
  drawRooms() {
    const picker = CallDom.el('div', 'ocs__stack');
    picker.appendChild(CallDom.el('p', 'ocs__label', { text: this.words.show, attrs: { id: 'claim-rooms' } }));
    this.pickerField = picker;
    const grid = CallDom.el('div', 'ocs__hub-grid', { attrs: { role: 'group', 'aria-labelledby': 'claim-rooms' } });
    this.cards = [];
    [['COURSE', this.words.class_room], ['GROUP', this.words.team_room]].forEach(([type, kind]) => {
      this.rooms.filter((room) => room?.contextType === type).forEach((room) => {
        const card = CallDom.el('button', 'ocs__hub-card', { attrs: { type: 'button', 'aria-pressed': 'false' } });
        card.append(CallDom.el('strong', 'ocs__hub-card-title', { text: String(room.title ?? room.contextKey ?? '') }), CallDom.el('p', '', { text: kind ?? '' }));
        card.addEventListener('click', () => this.pick(room, card));
        this.cards.push(card);
        grid.appendChild(card);
      });
    });
    picker.appendChild(grid);
    if (this.rooms.length === 1) this.pick(this.rooms[0], this.cards[0]);
    return picker;
  }

  pick(room, card) {
    this.room = room;
    this.cards.forEach((each) => {
      const on = each === card;
      each.setAttribute('aria-pressed', on ? 'true' : 'false');
      each.classList.toggle('ocs__hub-card--selected', on);
    });
  }

  drawKeepPaired() {
    const names = this.words.keep_options ?? {};
    if (this.keepPaired.length === 1) {
      return CallDom.el('p', 'ocs__text', { text: `${this.words.keep_paired}: ${names[this.keepPaired[0]] ?? this.keepPaired[0]}` });
    }
    const field = CallDom.el('div', 'ocs__field');
    field.appendChild(CallDom.el('label', 'ocs__label', { text: this.words.keep_paired, attrs: { for: 'claim-keep' } }));
    this.keepSelect = CallDom.el('select', 'ocs__input', { attrs: { id: 'claim-keep' } });
    this.keepPaired.forEach((option) => {
      const choice = CallDom.el('option', '', { text: names[option] ?? option, attrs: { value: option } });
      choice.value = option;
      this.keepSelect.appendChild(choice);
      this.keepSelect.add?.(choice);
    });
    this.keepSelect.value = this.keepPaired[0];
    field.appendChild(this.keepSelect);
    return field;
  }

  // ---- pairing ----

  async pair() {
    if (this.button.disabled) return;
    const code = ClaimCode.clean(this.codeInput.value);
    if (!ClaimCode.valid(code)) {
      this.fail(this.codeField, this.codeInput, this.words.bad_code);
      return;
    }
    if (!this.room) {
      this.fail(this.pickerField, this.cards[0], this.words.pick_room);
      return;
    }
    const restore = this.motion.Feedback.pending(this.button, this.words.pairing);
    let screen;
    try {
      screen = await this.api.request('POST', '/displays/claim', {
        code,
        contextType: this.room.contextType,
        contextKey: this.room.contextKey,
        keepPaired: this.keepSelect?.value ?? this.keepPaired[0],
        name: this.nameInput.value.trim() || this.words.name_placeholder,
      });
    } catch (error) {
      restore();
      this.motion.Haptics.error();
      this.claimFailed(error);
      return;
    }
    restore();
    this.motion.Feedback.done(this.button, this.words.paired);
    this.motion.Haptics.success();
    this.motion.Motion.transition(() => this.show(this.success(screen)), { types: ['ocs-pair'] });
  }

  claimFailed(error) {
    const reason = error?.reason;
    if (error?.status === 401) this.refused(error);
    else if (reason === 'pairing_disabled') this.refused(error);
    else if (reason === 'NOT_A_MODERATOR' || reason === 'NOT_YOURS') this.fail(this.pickerField, this.cards[0], this.words.not_teacher);
    else if (reason === 'NAME_NOT_VALID') this.fail(this.nameField, this.nameInput, this.words.bad_name);
    else if (error?.status === 429) this.fail(this.codeField, this.codeInput, this.words.too_many);
    else if (error?.status === 0 || error?.status >= 500) this.fail(this.codeField, this.codeInput, this.words.unreachable);
    else this.fail(this.codeField, this.codeInput, this.words.bad_code); // every other answer about the code reads the same
  }

  fail(control, field, message) {
    this.motion.Feedback.failed(control, { message, field });
    field?.focus?.();
  }

  // The banner that takes the button's place: what the TV shows and until when, then where to go.
  success(screen) {
    const room = screen?.room ?? this.room ?? {};
    const text = ScreensBoard.fill(this.words.success, {
      room: String(room.title ?? room.contextKey ?? ''),
      time: ScreensBoard.time(screen?.expiresAt, this.timeZone),
    });
    const banner = CallDom.banner(text, { tone: 'live' });
    const query = room.contextType === 'GROUP' ? `group=${encodeURIComponent(room.contextKey)}` : `course=${encodeURIComponent(room.contextKey ?? '')}`;
    banner.appendChild(CallDom.links(
      CallDom.link(this.words.screens_link, `${this.baseurl}/calls/screens/`, 'ocs__btn small'),
      CallDom.link(this.words.call_link, `${this.baseurl}/calls/?${query}`, 'ocs__btn small'),
    ));
    return banner;
  }
}
