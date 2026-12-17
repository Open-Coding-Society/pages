// Screens you paired (/calls/screens/): a board of the TVs a teacher paired, each with its room, when it
// stops being paired and how it is doing (from the status the TV sends with each feed poll), and Renew,
// Change (name or room) and Unpair. Unpairing asks first; the TV goes back to its code on its next poll.
// ScreensBoard also formats times and fills templates for the claim page.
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

  /** The TV's health as [words, tone] from its last status, or "Not seen yet". */
  static health(lastStatus, now, words, timeZone = undefined) {
    if (!lastStatus?.at) return [words.never, null];
    if (now - Date.parse(lastStatus.at) > ScreensBoard.OFFLINE_MS) {
      return [ScreensBoard.fill(words.offline, { time: ScreensBoard.time(lastStatus.at, timeZone) }), 'bad'];
    }
    if (lastStatus.status === 'showing') return [words.showing, 'good'];
    if (lastStatus.status === 'starting') return [words.starting, 'warn'];
    return [words.idle, null];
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
    this.board = CallDom.el('ol', 'ocs__board', { attrs: { 'aria-label': this.words.title ?? '' } });
    this.editor = null;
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
    this.root.replaceChildren(this.note, this.board, CallDom.links(CallDom.link(this.words.pair_tv, `${this.baseurl}/calls/display/claim/`, 'ocs__btn accent fill')));
    screens.forEach((screen) => this.board.appendChild(this.row(screen)));
    this.drawEmpty();
  }

  drawEmpty() {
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
    const row = CallDom.el('li', 'ocs__board-row', { attrs: { 'data-screen': String(screen.id) } });
    this.fillRow(row, screen);
    this.rows.set(screen.id, row);
    return row;
  }

  fillRow(row, screen) {
    const expires = CallDom.el('time', 'ocs__board-time', {
      text: ScreensBoard.fill(this.words.expires, { time: ScreensBoard.time(screen.expiresAt, this.timeZone) }),
      attrs: { datetime: String(screen.expiresAt ?? '') },
    });
    const what = CallDom.el('b', 'ocs__board-what', { text: String(screen.name ?? '') });
    const where = CallDom.el('em', 'ocs__board-where', { text: String(screen.room?.title ?? screen.room?.contextKey ?? '') });
    const [health, tone] = ScreensBoard.health(screen.lastStatus, this.now(), this.words.status ?? {}, this.timeZone);
    const end = CallDom.el('p', 'ocs__links ocs__board-end');
    end.appendChild(CallDom.pill(health, tone));
    if (screen.lastStatus?.soundBlocked) end.appendChild(CallDom.pill(this.words.status?.sound_blocked, 'warn'));
    const renew = CallDom.button(this.words.renew, 'ocs__btn small', { attrs: { 'aria-label': `${this.words.renew} ${screen.name ?? ''}`.trim() } });
    const change = CallDom.button(this.words.change, 'ocs__btn small', { attrs: { 'aria-label': `${this.words.change} ${screen.name ?? ''}`.trim() } });
    const unpair = CallDom.button(this.words.unpair, 'ocs__btn small', { attrs: { 'aria-label': `${this.words.unpair} ${screen.name ?? ''}`.trim() } });
    renew.addEventListener('click', () => this.renew(screen, renew));
    change.addEventListener('click', () => this.edit(screen));
    unpair.addEventListener('click', () => this.unpair(screen));
    end.append(renew, change, unpair);
    row.replaceChildren(expires, what, where, end);
    if (this.roomDevice) this.addRoomDevice(end, screen);
  }

  // "Room joins the call" for this TV, only when the site turned calls.room-device.enabled on.
  async addRoomDevice(end, screen) {
    const toggle = await RoomDeviceToggle.button(this.api, screen.id, this.roomDeviceWords);
    if (toggle && end.isConnected !== false) end.insertBefore(toggle, end.lastChild);
  }

  replace(screen) {
    const row = this.rows.get(screen.id);
    if (row) this.fillRow(row, screen);
  }

  say(text) {
    this.note.textContent = text;
  }

  // ---- actions ----

  async renew(screen, button) {
    const restore = this.motion.Feedback.pending(button, this.words.renew);
    try {
      const renewed = await this.api.request('PUT', `/displays/${encodeURIComponent(screen.id)}`, { renew: true });
      restore();
      this.replace(renewed);
      this.say(ScreensBoard.fill(this.words.renewed, { time: ScreensBoard.time(renewed.expiresAt, this.timeZone) }));
    } catch {
      restore();
      this.say(this.words.failed);
    }
  }

  async unpair(screen) {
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

  // Change a screen's name or room in a small form under the board.
  edit(screen) {
    this.editor?.remove();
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
    cancel.addEventListener('click', () => { form.remove(); this.editor = null; });
    form.append(nameField, roomField, CallDom.links(save, cancel));
    form.addEventListener('submit', async (event) => {
      event.preventDefault?.();
      const [contextType, ...key] = String(room.value).split(':');
      const restore = this.motion.Feedback.pending(save, this.words.save);
      try {
        const changed = await this.api.request('PUT', `/displays/${encodeURIComponent(screen.id)}`, { name: name.value.trim(), contextType, contextKey: key.join(':') });
        restore();
        this.replace(changed);
        form.remove();
        this.editor = null;
        this.say(this.words.saved);
      } catch (error) {
        restore();
        this.motion.Feedback.failed(nameField, { message: error?.reason === 'NAME_NOT_VALID' ? this.words.bad_name : this.words.failed, field: name });
      }
    });
    this.editor = form;
    this.root.insertBefore(form, this.board.nextSibling ?? null);
    name.focus?.();
  }
}
