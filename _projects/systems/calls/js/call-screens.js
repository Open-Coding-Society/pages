// Room TVs (/calls/screens/): a board of the TVs a teacher paired, each with its room, when it
// stops being paired and how it is doing (from the status the TV sends with each feed poll). A TV's name
// opens its dialog (the grammar's modal) with Renew, Change (name or room), Room joins the call when the
// site turned that on, and Unpair, so a row keeps to the board's four cells at every width. Unpairing asks
// first; the TV goes back to its code on its next poll. ScreensBoard also formats times and fills
// templates for the claim page.
import { CallConfirm } from './call-confirm.js';
import { CallDom } from './call-dom.js';
import { CallsApi } from './calls-api.js';
import { RoomDeviceToggle } from './room-device.js';

/** Plain helpers for the screens board and the claim page. */
export class ScreensBoard {
  static NARROW_SPACE = String.fromCharCode(0x202f);
  static OFFLINE_MS = 30_000; // six missed feed polls

  /** "4:00 PM" in the phone's own time (or timeZone), or "" for a bad time. */
  static time(iso, timeZone = undefined) {
    const at = Date.parse(iso ?? '');
    if (!Number.isFinite(at)) return '';
    const text = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone }).format(new Date(at));
    return text.split(ScreensBoard.NARROW_SPACE).join(' ');
  }

  static fill(template, values) {
    return String(template ?? '').replace(/\{(\w+)\}/g, (whole, key) => (key in values ? String(values[key]) : whole));
  }

  /** The TV's health as [words, tone] from its last status, or "Not connected yet". */
  static health(lastStatus, now, words, timeZone = undefined) {
    if (!lastStatus?.at) return [words.never, null];
    if (now - Date.parse(lastStatus.at) > ScreensBoard.OFFLINE_MS) {
      return [ScreensBoard.fill(words.offline, { time: ScreensBoard.time(lastStatus.at, timeZone) }), 'bad'];
    }
    if (lastStatus.status === 'showing') return [words.showing, 'good'];
    if (lastStatus.status === 'starting') return [words.starting, 'warn'];
    return [words.idle, null];
  }

  static roomTitle(screen) {
    return String(screen?.room?.title ?? screen?.room?.contextKey ?? '');
  }

  /** True when the TV polled lately, so it is online. */
  static online(lastStatus, now) {
    return Boolean(lastStatus?.at) && now - Date.parse(lastStatus.at) <= ScreensBoard.OFFLINE_MS;
  }

  /** The TV's health as a pill, like a receiver list: a TV icon when it's online, a warning sign when not. */
  static statusPill(lastStatus, now, statusWords, timeZone = undefined) {
    const [health, tone] = ScreensBoard.health(lastStatus, now, statusWords ?? {}, timeZone);
    return CallDom.iconPill(health, ScreensBoard.online(lastStatus, now) ? 'fa-tv' : 'fa-exclamation-triangle', tone);
  }

  /** How a TV is doing as status pills: its health, then Sound blocked when it can't play sound. */
  static pills(screen, now, words, timeZone = undefined) {
    const pills = [ScreensBoard.statusPill(screen.lastStatus, now, words.status, timeZone)];
    if (screen.lastStatus?.soundBlocked) pills.push(CallDom.iconPill(words.status?.sound_blocked, 'fa-volume-mute', 'warn'));
    return pills;
  }
}

/** CallScreens.start({root, baseurl, javaURI, fetchOptions, motion, words}). */
export class CallScreens {
  constructor({ root, baseurl = '', javaURI, fetchOptions, motion, words, fetch = null, now = () => Date.now(), timeZone = undefined }) {
    this.root = root;
    this.baseurl = baseurl;
    this.motion = motion;
    this.words = words?.screens ?? {};
    this.roomDeviceWords = words?.screens_room_device ?? {};
    this.roomDevice = false;
    this.now = now;
    this.timeZone = timeZone;
    this.api = new CallsApi({ javaURI, fetchOptions, fetch });
    this.confirm = new CallConfirm({ root, strings: { text: { cancel: this.words.cancel } } });
    this.rows = new Map(); // screen id -> row
    this.rooms = [];
    this.note = CallDom.el('p', 'ocs__text', { attrs: { role: 'status' } });
    // A plain table (the site's themed table, like a list of receivers): TV, its status, how long it stays paired.
    this.board = CallDom.el('table', '', { attrs: { 'aria-label': this.words.title ?? '' } });
    const head = CallDom.el('tr', '');
    [this.words.column_tv, this.words.column_status, this.words.column_until]
      .forEach((label) => head.appendChild(CallDom.el('th', '', { text: String(label ?? ''), attrs: { scope: 'col' } })));
    this.board.appendChild(CallDom.el('thead', '')).appendChild(head);
    this.body = this.board.appendChild(CallDom.el('tbody', ''));
    this.dialog = null; // the TV dialog on screen: {element, body, note, screen, opener}
  }

  static async start(options) {
    const page = new CallScreens(options);
    await page.load();
    return page;
  }

  async load() {
    this.root.replaceChildren(CallDom.el('p', 'ocs__text', { text: this.words.loading, attrs: { role: 'status' } }));
    let answer;
    try {
      answer = await this.api.request('GET', '/displays');
    } catch (error) {
      if (error?.status === 401) {
        this.root.replaceChildren(CallDom.callout(this.words.signed_out), CallDom.links(CallDom.link(this.words.sign_in, `${this.baseurl}/login`)));
      } else {
        this.root.replaceChildren(CallDom.callout(error?.status === 404 ? this.words.pairing_off : this.words.unreachable));
      }
      return;
    }
    this.rooms = Array.isArray(answer?.rooms) ? answer.rooms : [];
    const screens = Array.isArray(answer?.screens) ? answer.screens : [];
    try {
      this.roomDevice = (await this.api.publicSettings())?.features?.['room-device.enabled'] === true;
    } catch {
      this.roomDevice = false;
    }
    // Pair a TV comes first, as the page's one main action; the TVs follow.
    this.root.replaceChildren(CallDom.links(CallDom.link(this.words.pair_tv, `${this.baseurl}/calls/display/claim/`, 'ocs__btn accent fill')), this.note, this.board);
    screens.forEach((screen) => this.body.appendChild(this.row(screen)));
    this.drawEmpty();
  }

  drawEmpty() {
    this.board.hidden = this.rows.size === 0; // no empty table, only the sentence saying how to pair one
    if (this.rows.size === 0 && !this.empty) {
      this.empty = CallDom.el('p', 'ocs__text', { text: this.words.empty });
      this.root.insertBefore(this.empty, this.board);
    } else if (this.rows.size > 0 && this.empty) {
      this.empty.remove();
      this.empty = null;
    }
  }

  // ---- a row ----

  row(screen) {
    const row = CallDom.el('tr', '', { attrs: { 'data-screen': String(screen.id) } });
    this.fillRow(row, screen);
    this.rows.set(screen.id, row);
    return row;
  }

  fillRow(row, screen) {
    const expires = CallDom.el('time', '', {
      text: ScreensBoard.fill(this.words.expires, { time: ScreensBoard.time(screen.expiresAt, this.timeZone) }),
      attrs: { datetime: String(screen.expiresAt ?? ''), 'data-screen-until': '' },
    });
    // The name opens the TV's dialog (Renew, Change, Unpair).
    const what = CallDom.el('a', '', {
      text: String(screen.name ?? ''),
      attrs: { href: `#screen-${encodeURIComponent(String(screen.id))}`, 'aria-haspopup': 'dialog', 'data-screen-name': '' },
    });
    what.addEventListener('click', (event) => {
      event.preventDefault?.();
      this.manage(screen, what);
    });
    // A TV is named after its room unless someone renamed it, so the room only shows when it differs.
    const room = ScreensBoard.roomTitle(screen);
    const tv = CallDom.el('td', '');
    tv.appendChild(what);
    if (room && room !== String(screen.name ?? '')) {
      tv.appendChild(CallDom.el('p', 'ocs__text', { text: ScreensBoard.fill(this.words.in_room, { room }), attrs: { 'data-screen-room': '' } }));
    }
    const status = CallDom.el('td', '');
    status.appendChild(CallDom.el('p', 'ocs__links')).append(...ScreensBoard.pills(screen, this.now(), this.words, this.timeZone));
    const until = CallDom.el('td', '');
    until.appendChild(expires);
    row.replaceChildren(tv, status, until);
  }

  // "Room joins the call" for this TV, only when the site turned calls.room-device.enabled on. It lands
  // before Unpair once Spring says where it stands, if the dialog is still up.
  async addRoomDevice(buttons, screen) {
    const toggle = await RoomDeviceToggle.button(this.api, screen.id, this.roomDeviceWords, 'ocs__btn');
    if (toggle && this.dialog?.buttons === buttons) buttons.insertBefore(toggle, buttons.lastChild);
  }

  replace(screen) {
    const row = this.rows.get(screen.id);
    if (row) this.fillRow(row, screen);
  }

  say(text) {
    this.note.textContent = text;
  }

  // ---- a TV's dialog ----

  // The grammar's modal with Cancel-like Close last and Escape as Close, as CallConfirm does; focus goes
  // to Renew and back to the TV's name when it closes.
  manage(screen, opener) {
    this.closeDialog();
    const element = CallDom.el('div', 'ocs__modal', { attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'screenDialogTitle' } });
    const card = CallDom.el('div', 'ocs__modal-card ocs__stack');
    const header = CallDom.el('div', 'ocs__modal-header');
    header.appendChild(CallDom.el('h3', 'ocs__modal-title', { text: String(screen.name ?? ''), attrs: { id: 'screenDialogTitle' } }));
    const body = CallDom.el('div', 'ocs__stack');
    const note = CallDom.el('p', 'ocs__text', { attrs: { role: 'status' } });
    const close = CallDom.button(this.words.close, 'ocs__btn');
    close.addEventListener('click', () => this.closeDialog());
    const actions = CallDom.el('div', 'ocs__modal-actions');
    actions.appendChild(close);
    card.append(header, body, note, actions);
    element.appendChild(card);
    element.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') this.closeDialog();
    });
    this.dialog = { element, body, note, screen, opener, buttons: null };
    this.root.appendChild(element);
    this.drawActions(screen);
  }

  drawActions(screen) {
    const renew = CallDom.button(this.words.renew, 'ocs__btn accent fill');
    const change = CallDom.button(this.words.change, 'ocs__btn');
    const unpair = CallDom.button(this.words.unpair, 'ocs__btn alert-red');
    renew.addEventListener('click', () => this.renew(screen, renew));
    change.addEventListener('click', () => this.edit(screen));
    unpair.addEventListener('click', () => this.unpair(screen));
    const buttons = CallDom.links(renew, change, unpair);
    this.dialog.buttons = buttons;
    this.dialog.body.replaceChildren(
      CallDom.el('p', 'ocs__text', { text: ScreensBoard.fill(this.words.manage_text, { room: ScreensBoard.roomTitle(screen), time: ScreensBoard.time(screen.expiresAt, this.timeZone) }) }),
      CallDom.links(...ScreensBoard.pills(screen, this.now(), this.words, this.timeZone)),
      buttons,
    );
    if (this.roomDevice) this.addRoomDevice(buttons, screen);
    renew.focus?.();
  }

  closeDialog() {
    const dialog = this.dialog;
    this.dialog = null;
    if (!dialog) return;
    dialog.element.remove();
    dialog.opener?.focus?.();
  }

  // ---- actions ----

  async renew(screen, button) {
    const restore = this.motion.Feedback.pending(button, this.words.renew);
    try {
      const renewed = await this.api.request('PUT', `/displays/${encodeURIComponent(screen.id)}`, { renew: true });
      restore();
      this.replace(renewed);
      this.closeDialog();
      this.say(ScreensBoard.fill(this.words.renewed, { time: ScreensBoard.time(renewed.expiresAt, this.timeZone) }));
    } catch {
      restore();
      if (this.dialog) this.dialog.note.textContent = this.words.failed ?? '';
    }
  }

  async unpair(screen) {
    this.closeDialog();
    const yes = await this.confirm.ask({
      title: ScreensBoard.fill(this.words.unpair_title, { name: screen.name ?? '' }),
      text: this.words.unpair_text,
      confirm: this.words.unpair,
    });
    if (!yes) return;
    try {
      await this.api.request('DELETE', `/displays/${encodeURIComponent(screen.id)}`);
    } catch {
      this.say(this.words.failed);
      return;
    }
    const row = this.rows.get(screen.id);
    this.rows.delete(screen.id);
    if (row) this.motion.Motion.leave(row);
    this.say(this.words.unpaired);
    this.drawEmpty();
  }

  // Change a screen's name or room in a small form in its dialog; Cancel goes back to its actions.
  edit(screen) {
    if (!this.dialog) return;
    const form = CallDom.el('form', 'ocs__stack', { attrs: { 'aria-label': `${this.words.change} ${screen.name ?? ''}`.trim(), novalidate: '' } });
    const nameField = CallDom.el('div', 'ocs__field');
    nameField.appendChild(CallDom.el('label', 'ocs__label', { text: this.words.name, attrs: { for: 'screen-name' } }));
    const name = CallDom.el('input', 'ocs__input', { attrs: { id: 'screen-name', type: 'text', maxlength: '60' } });
    name.value = String(screen.name ?? '');
    nameField.appendChild(name);
    const roomField = CallDom.el('div', 'ocs__field');
    roomField.appendChild(CallDom.el('label', 'ocs__label', { text: this.words.room, attrs: { for: 'screen-room' } }));
    const room = CallDom.el('select', 'ocs__input', { attrs: { id: 'screen-room' } });
    const rooms = this.rooms.length ? this.rooms : [screen.room].filter(Boolean);
    rooms.forEach((each) => {
      const value = `${each.contextType}:${each.contextKey}`;
      const option = CallDom.el('option', '', { text: String(each.title ?? each.contextKey ?? ''), attrs: { value } });
      option.value = value;
      room.appendChild(option);
      room.add?.(option);
    });
    room.value = `${screen.room?.contextType}:${screen.room?.contextKey}`;
    roomField.appendChild(room);
    const save = CallDom.el('button', 'ocs__btn accent fill', { text: this.words.save, attrs: { type: 'submit' } });
    const cancel = CallDom.button(this.words.cancel, 'ocs__btn');
    cancel.addEventListener('click', () => this.drawActions(screen));
    form.append(nameField, roomField, CallDom.links(save, cancel));
    form.addEventListener('submit', async (event) => {
      event.preventDefault?.();
      const [contextType, ...key] = String(room.value).split(':');
      const restore = this.motion.Feedback.pending(save, this.words.save);
      try {
        const changed = await this.api.request('PUT', `/displays/${encodeURIComponent(screen.id)}`, { name: name.value.trim(), contextType, contextKey: key.join(':') });
        restore();
        this.replace(changed);
        this.closeDialog();
        this.say(this.words.saved);
      } catch (error) {
        restore();
        this.motion.Feedback.failed(nameField, { message: error?.reason === 'NAME_NOT_VALID' ? this.words.bad_name : this.words.failed, field: name });
      }
    });
    this.dialog.buttons = null;
    this.dialog.body.replaceChildren(form);
    name.focus?.();
  }
}
