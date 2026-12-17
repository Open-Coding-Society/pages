// Mentor hours (/calls/mentor-hours/): a mentor's ledger of the minutes they spent in team calls while a
// teacher was in them too, with totals and a printable log; a teacher's queue of hours to approve, with
// Approve with minutes and Reject with a note. Spring writes and checks every hour (docs/mentor-hours.md);
// this page only shows them and sends decisions. Text always goes in as text.
import { CallDom } from './call-dom.js';
import { CallLink } from './call-link.js';
import { CallsApi } from './calls-api.js';

const STAFF = Object.freeze(['ROLE_TEACHER', 'ROLE_ADMIN']);
const FILTERS = Object.freeze(['pending', 'approved', 'rejected', 'all']);
const NOTE_MAX = 500;

/** The mentor hours page: MentorHoursPage.start({ root, javaURI, fetchOptions, words, baseurl, motion }). */
export class MentorHoursPage {
  static FILTERS = FILTERS;

  static async start({ root, api = null, javaURI, fetchOptions, words, baseurl = '', motion = null,
    search = globalThis.location?.search ?? '', print = () => globalThis.print?.(), locale }) {
    const page = new MentorHoursPage({ root, api: api ?? new CallsApi({ javaURI, fetchOptions }), words, baseurl, motion, print, locale });
    await page.load(new URLSearchParams(search).get('log'));
    return page;
  }

  /** The role names a person has, whether Spring sent them as strings or as {name} objects. */
  static roles(person) {
    return (Array.isArray(person?.roles) ? person.roles : [])
      .map(role => (typeof role === 'string' ? role : role?.name)).filter(name => typeof name === 'string');
  }

  static isStaff(person) {
    return MentorHoursPage.roles(person).some(role => STAFF.includes(role));
  }

  static isMentor(person) {
    return MentorHoursPage.roles(person).includes('ROLE_MENTOR') && !MentorHoursPage.isStaff(person);
  }

  static fill(template, values = {}) {
    return String(template ?? '').replace(/\{(\w+)\}/g, (whole, key) => (key in values ? String(values[key]) : whole));
  }

  constructor({ root, api, words, baseurl, motion, print, locale }) {
    this.root = root;
    this.api = api;
    this.words = words;
    this.baseurl = baseurl;
    this.motion = motion;
    this.print = print;
    this.locale = locale;
    this.me = null;
    this.status = 'pending';
    this.editing = null; // the hour the decision editor is open for
    this.parts = {};
  }

  get(path) {
    return this.api.request('GET', `${this.api.javaURI}${path}`, undefined, { absolute: true });
  }

  post(path, body) {
    return this.api.request('POST', `${this.api.javaURI}${path}`, body, { absolute: true });
  }

  async load(logUid = null) {
    try {
      this.me = await this.get('/api/person/get');
    } catch {
      this.me = null;
    }
    if (!this.me?.uid) {
      this.root.replaceChildren(this.notice(this.words.signed_out, CallDom.link(this.words.sign_in, `${this.baseurl}/login`, 'ocs__btn small accent')));
      return;
    }
    const staff = MentorHoursPage.isStaff(this.me);
    if (!staff && !MentorHoursPage.isMentor(this.me)) {
      this.root.replaceChildren(this.notice(this.words.not_for_you));
      return;
    }
    try {
      if (logUid) await this.drawLog(logUid);
      else if (staff) await this.drawQueue(this.status);
      else await this.drawMine();
    } catch (error) {
      this.root.replaceChildren(this.failure(() => this.load(logUid), error));
    }
  }

  // ── A mentor's ledger ─────────────────────────────────────────────────────────────────────────
  async drawMine() {
    const data = await this.get('/api/mentor-hours/mine');
    const totals = data?.totals ?? {};
    const print = CallDom.link(this.words.print_mine, `?log=${encodeURIComponent(this.me.uid)}`, 'ocs__btn small');
    const section = this.section(this.words.mine_title, print);
    section.body.append(this.readout([
      [this.words.month, totals.monthApprovedMinutes],
      [this.words.approved_all, totals.approvedMinutes],
      [this.words.pending, totals.pendingMinutes],
    ]));
    const hours = Array.isArray(data?.hours) ? data.hours : [];
    if (hours.length) {
      const board = CallDom.el('ol', 'ocs__board', { attrs: { 'aria-label': this.words.mine_title } });
      board.append(...hours.map(hour => this.mineRow(hour)));
      section.body.append(board);
    } else {
      section.body.append(CallDom.el('p', 'ocs__text', { text: this.words.empty_mine }));
    }
    this.root.replaceChildren(section);
  }

  mineRow(hour) {
    const row = CallDom.el('li', 'ocs__board-row', { attrs: { 'data-hour': hour.id } });
    row.append(this.dateCell(hour), this.roomCell(hour), CallDom.el('em', 'ocs__board-where', { text: this.detail(hour) }), this.statusPill(hour));
    return row;
  }

  // ── A teacher's queue ─────────────────────────────────────────────────────────────────────────
  async drawQueue(status) {
    this.status = FILTERS.includes(status) ? status : 'pending';
    const data = await this.get(`/api/mentor-hours?status=${encodeURIComponent(this.status)}`);
    const filters = CallDom.el('p', 'ocs__links', { attrs: { role: 'group', 'aria-label': this.words.filter_label } });
    FILTERS.forEach(name => {
      // The filter in use is the filled one, the way Topics shows its OR/AND choice.
      const pressed = name === this.status;
      const button = CallDom.button(this.words[`filter_${name}`], `ocs__btn small accent${pressed ? ' fill' : ''}`, { attrs: { 'aria-pressed': String(pressed) } });
      button.addEventListener('click', () => this.drawQueue(name).catch(error => this.root.replaceChildren(this.failure(() => this.drawQueue(name), error))));
      filters.append(button);
    });
    const section = this.section(this.words.queue_title, filters);
    const hours = Array.isArray(data?.hours) ? data.hours : [];
    this.parts.board = CallDom.el('ol', 'ocs__board', { attrs: { 'aria-label': this.words.queue_title } });
    this.parts.board.append(...hours.map(hour => this.queueRow(hour)));
    this.parts.empty = CallDom.el('p', 'ocs__text', { text: this.status === 'pending' ? this.words.empty_queue : this.words.empty_status });
    // Decide's aria-controls names this slot, which is always in the page and takes no room while closed.
    // A plain div: a grammar class that sets display (ocs__stack) would beat the hidden attribute.
    this.parts.editorSlot = CallDom.el('div', '', { attrs: { id: 'mentor-hours-editor' } });
    this.parts.editorSlot.hidden = true;
    section.body.append(hours.length ? this.parts.board : this.parts.empty, this.parts.editorSlot);
    this.editing = null;
    this.root.replaceChildren(section);
  }

  queueRow(hour) {
    const row = CallDom.el('li', 'ocs__board-row', { attrs: { 'data-hour': hour.id } });
    const who = CallDom.el('a', 'ocs__board-what', { text: hour.mentor?.name ?? hour.mentor?.uid ?? '', attrs: { href: `?log=${encodeURIComponent(hour.mentor?.uid ?? '')}` } });
    // The room links to the call's record, so a teacher can check the call before deciding.
    const where = CallDom.el('em', 'ocs__board-where');
    where.append(this.recordLink(hour), ` · ${this.detail(hour)}`);
    row.append(this.dateCell(hour), who, where);
    if (hour.status === 'pending') {
      const decide = CallDom.button(this.words.decide, 'ocs__btn small accent ocs__board-end', {
        icon: 'fa-scale-balanced',
        attrs: {
          'aria-expanded': 'false', 'aria-controls': 'mentor-hours-editor',
          'aria-label': MentorHoursPage.fill(this.words.decide_label, { name: hour.mentor?.name ?? '', minutes: hour.supervisedMinutes, room: hour.room?.title ?? '' }),
        },
      });
      decide.addEventListener('click', () => this.openEditor(hour, row, decide));
      row.append(decide);
    } else {
      row.append(this.statusPill(hour));
    }
    return row;
  }

  openEditor(hour, row, decide) {
    const open = this.editing?.id === hour.id;
    this.parts.board.querySelectorAll('[aria-expanded="true"]').forEach(button => button.setAttribute('aria-expanded', 'false'));
    if (open) {
      this.closeEditor();
      return;
    }
    decide.setAttribute('aria-expanded', 'true');
    this.editing = { id: hour.id, hour, row, decide };
    const editor = CallDom.el('div', 'ocs__card ocs__stack', { attrs: { role: 'group', 'aria-labelledby': 'mentor-hours-editor-title' } });
    const header = CallDom.el('div', 'ocs__card-header');
    header.append(CallDom.el('h4', 'ocs__section-title', {
      text: MentorHoursPage.fill(this.words.decide_title, { name: hour.mentor?.name ?? '', room: hour.room?.title ?? '', date: this.date(hour.startedAt) }),
      attrs: { id: 'mentor-hours-editor-title' },
    }));
    const minutes = CallDom.el('input', 'ocs__input', { attrs: {
      id: 'mentor-hours-minutes', type: 'number', min: '1', max: String(hour.supervisedMinutes), step: '1',
      inputmode: 'numeric', 'data-field': 'minutes', 'aria-describedby': 'mentor-hours-minutes-hint',
    } });
    minutes.value = String(hour.supervisedMinutes);
    const note = CallDom.el('input', 'ocs__input', { attrs: {
      id: 'mentor-hours-note', type: 'text', maxlength: String(NOTE_MAX), autocomplete: 'off', 'data-field': 'note', 'aria-describedby': 'mentor-hours-note-hint',
    } });
    // A refusal with no field of its own (Spring said no) is said beside the buttons; empty, it takes no room.
    const message = CallDom.el('small', '', { attrs: { role: 'alert', 'data-field': 'message' } });
    const approve = CallDom.button(this.words.approve, 'ocs__btn small accent fill', { icon: 'fa-check', attrs: { 'data-decision': 'approve' } });
    const reject = CallDom.button(this.words.reject, 'ocs__btn small alert-red', { icon: 'fa-xmark', attrs: { 'data-decision': 'reject' } });
    const cancel = CallDom.button(this.words.cancel, 'ocs__btn small', { attrs: { 'data-decision': 'cancel' } });
    approve.addEventListener('click', () => this.decide('approve', approve));
    reject.addEventListener('click', () => this.decide('reject', reject));
    cancel.addEventListener('click', () => this.closeEditor());
    // Minutes take the narrow column beside the note (one column at 768px and below).
    const fields = CallDom.el('div', 'ocs__split ocs__split--aside');
    fields.append(
      this.field(this.words.minutes_label, minutes, 'mentor-hours-minutes-hint', MentorHoursPage.fill(this.words.minutes_hint, { minutes: hour.supervisedMinutes })),
      this.field(this.words.note_label, note, 'mentor-hours-note-hint', this.words.note_hint));
    editor.append(header, fields, CallDom.links(approve, reject, cancel, message));
    Object.assign(this.editing, { minutes, note, message });
    this.parts.editorSlot.replaceChildren(editor);
    this.parts.editorSlot.hidden = false;
    minutes.focus?.();
  }

  closeEditor() {
    const decide = this.editing?.decide;
    this.editing = null;
    this.parts.editorSlot.replaceChildren();
    this.parts.editorSlot.hidden = true;
    decide?.setAttribute('aria-expanded', 'false');
    decide?.focus?.();
  }

  async decide(decision, button) {
    const editing = this.editing;
    if (!editing) return;
    const { hour, minutes, note, message } = editing;
    const text = note.value.trim();
    message.textContent = '';
    editing.clearFailure?.();
    editing.clearFailure = null;
    let body;
    if (decision === 'approve') {
      const value = Number(minutes.value);
      if (!Number.isInteger(value) || value < 1 || value > hour.supervisedMinutes) {
        this.refuse(minutes, message, MentorHoursPage.fill(this.words.bad_minutes, { minutes: hour.supervisedMinutes }));
        return;
      }
      body = { minutes: value, note: text || null };
    } else {
      if (!text) {
        this.refuse(note, message, this.words.note_needed);
        return;
      }
      body = { note: text };
    }
    const restore = this.motion?.Feedback?.pending?.(button, this.words[decision === 'approve' ? 'approving' : 'rejecting']) ?? null;
    try {
      await this.post(`/api/mentor-hours/${encodeURIComponent(hour.id)}/${decision}`, body);
      restore?.();
      this.motion?.Feedback?.done?.(button, this.words[decision === 'approve' ? 'approved' : 'rejected']);
      this.finish(editing);
    } catch (error) {
      restore?.();
      this.refuse(button, message, this.words.reasons?.[error?.reason] ?? this.words.error);
    }
  }

  // A decided hour leaves the queue; focus moves to the next hour's Decide, or the list's heading.
  finish({ row }) {
    this.editing = null;
    this.parts.editorSlot.replaceChildren();
    this.parts.editorSlot.hidden = true;
    const next = row.nextSibling?.querySelector?.('button') ?? row.previousSibling?.querySelector?.('button') ?? null;
    const leave = this.motion?.Motion?.leave;
    if (leave) leave.call(this.motion.Motion, row);
    else row.remove();
    next?.focus?.();
    if (![...this.parts.board.children].some(child => !child.hasAttribute('data-leaving'))) {
      this.parts.board.replaceWith?.(this.parts.empty);
    }
  }

  // A refusal about a field goes under that field the kit's way (its reason tied to the input, which is
  // marked invalid and focused); anything else, or a page without the kit, says it beside the buttons.
  refuse(control, message, text) {
    const field = control.closest?.('.ocs__field');
    if (field && this.editing && this.motion?.Feedback?.failed) {
      this.editing.clearFailure = this.motion.Feedback.failed(field, { message: text, field: control });
      return;
    }
    message.textContent = text;
    if (this.motion?.Feedback?.nudge) this.motion.Feedback.nudge(control);
    control.focus?.();
  }

  // ── The printable log ─────────────────────────────────────────────────────────────────────────
  async drawLog(uid) {
    const data = await this.get(`/api/mentor-hours/log?uid=${encodeURIComponent(uid)}`);
    const sheet = CallDom.el('section', 'ocs__print ocs__stack', { attrs: { 'aria-labelledby': 'mentor-hours-log-title' } });
    const name = data?.mentor?.name ?? data?.mentor?.uid ?? uid;
    sheet.append(
      CallDom.el('h2', 'ocs__section-title', { text: MentorHoursPage.fill(this.words.log_title, { name }), attrs: { id: 'mentor-hours-log-title' } }),
      CallDom.el('p', 'ocs__text', { text: this.words.log_intro }),
      this.readout([[this.words.log_total, data?.totals?.approvedMinutes]]),
    );
    const hours = Array.isArray(data?.hours) ? data.hours : [];
    if (hours.length) {
      const table = CallDom.el('table', 'ocs__table');
      const head = CallDom.el('tr');
      [this.words.log_date, this.words.log_call, this.words.log_minutes, this.words.log_by, this.words.log_note]
        .forEach(label => head.append(CallDom.el('th', '', { text: label, attrs: { scope: 'col' } })));
      const thead = CallDom.el('thead');
      thead.append(head);
      const tbody = CallDom.el('tbody');
      hours.forEach(hour => {
        const tr = CallDom.el('tr');
        [this.date(hour.startedAt), hour.room?.title ?? '', String(hour.approvedMinutes ?? 0), hour.decidedBy?.name ?? '', hour.note ?? '']
          .forEach(value => tr.append(CallDom.el('td', '', { text: value })));
        tbody.append(tr);
      });
      table.append(thead, tbody);
      const wrap = CallDom.el('div', 'ocs__table-wrap');
      wrap.append(table);
      sheet.append(wrap);
    } else {
      sheet.append(CallDom.el('p', 'ocs__text', { text: this.words.log_empty }));
    }
    const print = CallDom.button(this.words.print, 'ocs__btn small accent fill', { icon: 'fa-print', attrs: { 'data-action': 'print' } });
    print.addEventListener('click', () => this.print());
    this.root.replaceChildren(sheet, CallDom.links(print, CallDom.link(this.words.back, '?', 'ocs__btn small')));
  }

  // ── Small builders ────────────────────────────────────────────────────────────────────────────
  // A view: its title row (the title and what acts on it, a card header's row) right above its body. The
  // section itself isn't a stack, so the row's own margin is all that sits between the title and the body.
  section(title, ...actions) {
    const section = CallDom.el('section');
    const header = CallDom.el('div', 'ocs__card-header');
    header.append(CallDom.el('h3', 'ocs__section-title', { text: title }), ...actions);
    section.body = CallDom.el('div', 'ocs__stack');
    section.append(header, section.body);
    return section;
  }

  readout(figures) {
    const list = CallDom.el('dl', 'ocs__readout ocs__readout--large');
    figures.forEach(([label, minutes]) => {
      const item = CallDom.el('div', 'ocs__readout-item');
      item.append(CallDom.el('dt', '', { text: label }), CallDom.el('dd', '', { text: MentorHoursPage.fill(this.words.minutes, { minutes: Number(minutes) || 0 }) }));
      list.append(item);
    });
    return list;
  }

  field(label, control, hintId, hint) {
    const field = CallDom.el('div', 'ocs__field');
    field.append(CallDom.el('label', 'ocs__label', { text: label, attrs: { for: control.getAttribute('id') } }), control,
      CallDom.el('small', '', { text: hint, attrs: { id: hintId } }));
    return field;
  }

  dateCell(hour) {
    return CallDom.el('time', 'ocs__board-time', { text: this.date(hour.startedAt), attrs: { datetime: hour.startedAt ?? '' } });
  }

  // The call's room, linked to its chat in Messages, where the call's record is.
  roomCell(hour) {
    return this.recordLink(hour, 'ocs__board-what', 'b');
  }

  // Without a chat to link to, the title is plain text (a span would take the theme's full text colour).
  recordLink(hour, className = '', plain = null) {
    const href = CallLink.toChat({ contextType: hour.room?.type, contextKey: hour.room?.key }, this.baseurl);
    const title = hour.room?.title ?? '';
    if (href) return CallDom.el('a', className, { text: title, attrs: { href, 'aria-label': `${title}: ${this.words.record}` } });
    return plain ? CallDom.el(plain, className, { text: title }) : document.createTextNode(title);
  }

  detail(hour) {
    if (hour.status === 'approved') return MentorHoursPage.fill(this.words.approved_of, { approved: hour.approvedMinutes ?? 0, minutes: hour.supervisedMinutes });
    if (hour.status === 'rejected' && hour.note) return MentorHoursPage.fill(this.words.rejected_note, { note: hour.note });
    return MentorHoursPage.fill(this.words.supervised, { minutes: hour.supervisedMinutes });
  }

  statusPill(hour) {
    const pill = {
      pending: [this.words.status_pending, 'ocs__status-pill ocs__status-pill--warn ocs__status-pill--waiting'],
      approved: [this.words.status_approved, 'ocs__status-pill ocs__status-pill--good'],
      rejected: [this.words.status_rejected, 'ocs__status-pill ocs__status-pill--bad'],
    }[hour.status] ?? [hour.status, 'ocs__status-pill'];
    return CallDom.el('b', `${pill[1]} ocs__board-end`, { text: pill[0] });
  }

  date(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat(this.locale, { month: 'short', day: 'numeric' }).format(date);
  }

  notice(text, action = null) {
    const stack = CallDom.el('div', 'ocs__stack');
    stack.append(CallDom.el('p', 'ocs__text', { text }));
    if (action) stack.append(CallDom.links(action));
    return stack;
  }

  failure(retryWith, error) {
    const banner = CallDom.el('div', 'ocs__banner ocs__banner--bad', { attrs: { role: 'alert' } });
    const retry = CallDom.button(this.words.retry, 'ocs__btn small ocs__banner-action', { icon: 'fa-rotate-right' });
    retry.addEventListener('click', () => retryWith());
    banner.append(CallDom.el('p', 'ocs__banner-text', { text: this.words.reasons?.[error?.reason] ?? this.words.error }), retry);
    return banner;
  }
}
