// The student TV station, in a group's call (UI-DIRECTION 6.14, data/call_panels/station.yml). A
// student asks a teacher to put a card or their screen on the school's TVs: what to show, its title
// (and a card's line), how many minutes and which screens. The request then says where it is:
// waiting, approved, on air, declined. Nothing goes on until a teacher approves it on the broadcast
// console, and a screen goes only when the student presses Share my screen after that, sent over the
// call's own share-only connection with the segment's pass. A screen needs Galène; a card works on
// any call setup. Spring: POST /api/calls/broadcasts/requests and GET /requests/mine (the poll that
// keeps an approved screen segment on), /requests/{id}/cancel and /requests/{id}/pass.
import { BroadcastModel } from './broadcast-model.js';
import { BroadcastSources } from './broadcast-sources.js';
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';

// While a request is waiting or on, the panel asks about it every 5 s, and keeps asking in a hidden
// tab while the student's screen is on the TVs (those questions keep the segment going).
const POLL_MS = 5000;
const ACTIVE = Object.freeze(['WAITING', 'APPROVED', 'LIVE']);
const MINUTES = Object.freeze([1, 2, 3, 5, 10, 15, 20, 30]);

/** StationRequest.mount(slot, context) → {update, destroy}: the call page's panel host mounts it. */
export class StationRequest {
  static mount(slot, context) {
    const station = new StationRequest(slot, context);
    station.start();
    return { update: () => {}, destroy: () => station.destroy() };
  }

  constructor(slot, context) {
    this.slot = slot;
    this.context = context;
    this.text = context.text;
    this.api = context.api;
    this.motion = context.motion;
    this.navigator = context.navigator ?? globalThis.navigator;
    this.MediaStream = context.MediaStream ?? globalThis.MediaStream;
    const settings = context.settings;
    const number = (key, fallback) => {
      const value = Number(settings?.value?.(key));
      return Number.isInteger(value) && value > 0 ? value : fallback;
    };
    this.limits = {
      titleLength: number('broadcasts.title-length', 40),
      cardLength: number('broadcasts.card-length', 90),
      maxMinutes: number('broadcasts.station-max-minutes', 10),
    };
    this.draft = { kind: 'CARD', title: '', body: '', minutes: Math.min(2, this.limits.maxMinutes), screens: 'SCHOOL' };
    this.request = null;
    this.share = null; // the share-only connection sending this student's screen
    this.stream = null;
    this.poller = null;
    this.awake = false;
    this.destroyed = false;
    this.card = CallDom.el('section', 'ocs__card ocs__stack', { attrs: { 'data-call': 'station', 'aria-labelledby': 'station-title' } });
    this.body = CallDom.el('div', 'ocs__stack');
    this.card.append(CallDom.el('h3', 'ocs__section-title', { text: this.text.station_title, attrs: { id: 'station-title' } }), this.body);
    slot.appendChild(this.card);
  }

  get galene() {
    return this.context.room?.media === 'galene';
  }

  get groupId() {
    return Number(this.context.room?.contextKey);
  }

  // A request from before (the page was reloaded) is picked up; otherwise the form.
  async start() {
    this.drawForm();
    const requests = await this.mine();
    if (this.destroyed || !requests) return;
    const active = requests.find((item) => ACTIVE.includes(item.state));
    if (active) this.follow(active);
  }

  async mine() {
    try {
      const answer = await this.api.request('GET', '/broadcasts/requests/mine');
      return Array.isArray(answer?.requests) ? answer.requests : [];
    } catch (error) {
      if (this.destroyed) return null;
      if (error?.status === 404 && error?.reason === 'BROADCASTS_OFF') {
        this.stop();
        this.card.remove();
        return null;
      }
      throw error;
    }
  }

  // ---- the form ----

  drawForm() {
    const text = this.text;
    this.request = null;
    this.stop();
    const kinds = CallDom.el('div', 'ocs__hub-grid', { attrs: { role: 'group', 'aria-label': text.station_kind } });
    kinds.append(this.kindButton('CARD', text.station_card, null), this.kindButton('SCREEN', text.station_screen, this.galene ? null : text.needs_media_server));
    const parts = [CallDom.el('p', '', { text: text.station_intro }), kinds, this.field('title', text.card_title, 'input', this.limits.titleLength)];
    if (this.draft.kind === 'CARD') parts.push(this.field('body', text.card_body, 'textarea', this.limits.cardLength));
    parts.push(this.select('minutes', text.station_minutes, this.minuteChoices(), String(this.draft.minutes)));
    parts.push(this.select('where', text.station_where, [['SCHOOL', text.station_school], ['COURSE', text.station_course]], this.draft.screens));
    this.send = CallDom.button(text.station_send, 'ocs__btn medium accent fill', { attrs: { 'data-station': 'send', 'aria-describedby': 'station-why' } });
    this.send.addEventListener('click', () => this.ask());
    this.why = CallDom.el('small', '', { attrs: { id: 'station-why', 'data-station': 'why' } });
    parts.push(CallDom.links(this.send), this.why);
    this.body.replaceChildren(...parts);
    this.ready();
  }

  kindButton(kind, label, unavailable) {
    const pressed = this.draft.kind === kind;
    const button = CallDom.el('button', pressed ? 'ocs__hub-card ocs__hub-card--selected' : 'ocs__hub-card', {
      attrs: { type: 'button', 'data-station': `kind-${kind}`, 'aria-pressed': pressed ? 'true' : 'false' },
    });
    button.appendChild(CallDom.el('strong', 'ocs__hub-card-title', { text: label }));
    if (unavailable) {
      button.setAttribute('aria-disabled', 'true');
      button.appendChild(CallDom.el('small', '', { text: unavailable }));
    }
    button.addEventListener('click', () => {
      if (unavailable || this.draft.kind === kind) return;
      this.draft.kind = kind;
      this.drawForm();
    });
    return button;
  }

  field(name, label, tag, limit) {
    const id = `station-${name}`;
    const field = CallDom.el('div', 'ocs__field');
    const control = CallDom.el(tag, 'ocs__input', { attrs: { id, 'data-station': name, 'aria-describedby': `${id}-count`, autocomplete: 'off' } });
    if (tag === 'textarea') control.setAttribute('rows', '3');
    control.value = this.draft[name];
    const count = CallDom.el('small', '', { attrs: { id: `${id}-count`, 'data-station': `${name}-count` } });
    const counted = () => {
      count.textContent = BroadcastModel.count(control.value, limit);
      const over = BroadcastModel.clean(control.value).length > limit;
      if (over) {
        field.setAttribute('data-state', 'failed');
        control.setAttribute('aria-invalid', 'true');
      } else {
        field.removeAttribute('data-state');
        control.removeAttribute('aria-invalid');
      }
    };
    control.addEventListener('input', () => {
      this.draft[name] = String(control.value ?? '');
      counted();
      this.ready();
    });
    counted();
    field.append(CallDom.el('label', 'ocs__label', { text: label, attrs: { for: id } }), control, count);
    return field;
  }

  select(name, label, choices, value) {
    const id = `station-${name}`;
    const field = CallDom.el('div', 'ocs__field');
    const control = CallDom.el('select', 'ocs__input', { attrs: { id, 'data-station': name } });
    choices.forEach(([choice, words]) => {
      const option = CallDom.el('option', '', { text: words, attrs: { value: choice } });
      if (choice === value) option.setAttribute('selected', '');
      control.appendChild(option);
    });
    control.value = value;
    control.addEventListener('change', () => {
      this.draft[name === 'where' ? 'screens' : name] = name === 'minutes' ? Number(control.value) : String(control.value);
    });
    field.append(CallDom.el('label', 'ocs__label', { text: label, attrs: { for: id } }), control);
    return field;
  }

  // 1, 2, 3, 5 and 10 minutes up to the school's longest segment, which is always offered.
  minuteChoices() {
    const max = this.limits.maxMinutes;
    const choices = MINUTES.filter((minutes) => minutes <= max);
    if (!choices.includes(max)) choices.push(max);
    return choices.map((minutes) => [String(minutes), CallModel.format(this.text.station_minutes_value, { minutes })]);
  }

  // Ask a teacher is on only with a title that fits (and a line that fits); the reason sits under it.
  ready() {
    const issues = BroadcastModel.cardIssues({ title: this.draft.title, body: this.draft.kind === 'CARD' ? this.draft.body : '' }, this.limits);
    let reason = null;
    if (issues.title === 'needs_title') reason = this.text.station_why_title;
    else if (issues.title || issues.body) reason = this.text.station_why_long;
    this.send.disabled = reason !== null;
    this.why.textContent = reason ?? '';
    return reason;
  }

  async ask() {
    if (this.send.disabled || this.ready() !== null) return;
    const title = BroadcastModel.clean(this.draft.title);
    const body = {
      groupId: this.groupId, kind: this.draft.kind, title,
      card: this.draft.kind === 'CARD' ? { title, body: BroadcastModel.clean(this.draft.body) } : null,
      minutes: Number(this.draft.minutes), screens: this.draft.screens,
    };
    const restore = this.motion.Feedback.pending(this.send, this.text.station_sending);
    let answer;
    try {
      answer = await this.api.request('POST', '/broadcasts/requests', body);
    } catch (error) {
      restore();
      this.why.textContent = this.refusalLine(error);
      console.warn('Calls: the station request was refused', error?.reason ?? error?.status);
      return;
    }
    if (this.destroyed) return;
    this.draft.title = '';
    this.draft.body = '';
    this.follow(answer.request);
  }

  // ---- the request ----

  follow(request) {
    this.request = request;
    this.drawRequest();
    this.poll();
  }

  // Polls while the request can still change; stops once it is over.
  poll() {
    const on = this.request && ACTIVE.includes(this.request.state);
    const awake = Boolean(this.share);
    if (!on) {
      this.stop();
      return;
    }
    if (this.poller && this.awake === awake) return;
    this.poller?.stop();
    this.awake = awake;
    const options = { intervalMs: POLL_MS, jitterMs: 500 };
    if (awake) options.document = null;
    this.poller = new this.motion.Poller(() => this.refresh(), options);
    this.poller.start();
  }

  stop() {
    this.poller?.stop();
    this.poller = null;
  }

  async refresh() {
    const requests = await this.mine();
    if (this.destroyed || !requests || !this.request) return { status: 200 };
    const now = requests.find((item) => item.id === this.request.id);
    const state = now?.state ?? 'ENDED';
    if (now && now.state === this.request.state) {
      this.request = now;
      return { status: 200 };
    }
    this.request = now ?? { ...this.request, state };
    if (!ACTIVE.includes(state)) this.unshare();
    this.drawRequest();
    this.poll();
    return { status: 200 };
  }

  drawRequest() {
    const text = this.text;
    const request = this.request;
    const header = CallDom.el('div', 'ocs__card-header');
    const pill = CallDom.pill(text.states?.[request.state] ?? request.state, BroadcastModel.requestTone(request.state));
    pill.setAttribute('data-station', 'state');
    header.append(CallDom.el('strong', '', { text: request.title }), pill);
    const parts = [header];
    if (request.card?.body) parts.push(CallDom.el('p', '', { text: request.card.body }));
    this.line = CallDom.el('p', '', { text: this.lineFor(request), attrs: { 'data-station': 'line', role: 'status' } });
    parts.push(this.line);
    const actions = [];
    if (ACTIVE.includes(request.state)) {
      if (request.kind === 'SCREEN' && request.state !== 'WAITING' && !this.share && this.galene) {
        const share = CallDom.button(text.station_share, 'ocs__btn medium accent fill', { attrs: { 'data-station': 'share' } });
        share.addEventListener('click', () => this.shareScreen(share));
        actions.push(share);
      }
      const back = CallDom.button(text.station_take_back, 'ocs__btn medium', { attrs: { 'data-station': 'take-back' } });
      back.addEventListener('click', () => this.takeBack(back));
      actions.push(back);
    } else {
      const again = CallDom.button(text.station_ask_again, 'ocs__btn medium', { attrs: { 'data-station': 'again' } });
      again.addEventListener('click', () => this.drawForm());
      actions.push(again);
    }
    parts.push(CallDom.links(...actions));
    this.body.replaceChildren(...parts);
  }

  lineFor(request) {
    if (request.kind === 'SCREEN' && ACTIVE.includes(request.state) && request.state !== 'WAITING') {
      if (this.share) return this.text.station_sharing;
      if (this.blocked) return this.text.station_share_blocked;
      if (this.galene) return request.state === 'LIVE' ? this.text.station_share_now : this.text.station_approved_screen;
    }
    return BroadcastModel.requestLine(request.state, { text: this.text });
  }

  // A refused ask in the station's own words for the reasons a student can meet; anything else
  // (the network, a server that is down) is the plain "try again".
  refusalLine(error) {
    const text = this.text;
    if (error?.reason === 'BAD_BROADCAST') return text.station_refused_bad;
    if (error?.reason === 'NOT_ALLOWED') return text.station_refused_member;
    if (error?.reason === 'BROADCASTS_OFF') return text.station_off;
    return text.station_failed;
  }

  async takeBack(button) {
    if (button.disabled || !this.request) return;
    const restore = this.motion.Feedback.pending(button, this.text.station_taking_back);
    let answer;
    try {
      answer = await this.api.request('POST', `/broadcasts/requests/${this.request.id}/cancel`);
    } catch (error) {
      restore();
      this.line.textContent = this.text.station_failed;
      return;
    }
    this.unshare();
    this.request = answer?.request ?? { ...this.request, state: 'CANCELLED' };
    this.drawRequest();
    this.poll();
  }

  // ---- sharing the screen ----

  // The screen is asked for first, straight from the click (browsers want the click for it), then
  // the segment's pass, then the call's share-only connection sends it.
  async shareScreen(button) {
    if (button.disabled || this.share || !this.request) return;
    const request = this.request;
    button.disabled = true;
    this.blocked = false;
    let stream;
    try {
      stream = await BroadcastSources.capture('SCREEN', this.navigator?.mediaDevices, { audio: false, MediaStream: this.MediaStream });
    } catch (error) {
      console.warn('Calls: the browser didn\'t share the screen for the station', error?.name);
      this.blocked = true;
      this.drawRequest();
      return;
    }
    if (this.destroyed || this.request !== request) {
      BroadcastSources.stop(stream);
      return;
    }
    try {
      const pass = await this.api.request('POST', `/broadcasts/requests/${request.id}/pass`);
      this.stream = stream;
      this.share = await this.context.openShareOnly(stream, pass);
    } catch (error) {
      console.warn('Calls: the station screen could not reach the media server', error?.reason ?? error);
      BroadcastSources.stop(stream);
      this.stream = null;
      this.share = null;
      if (this.destroyed) return;
      this.drawRequest();
      this.line.textContent = this.text.station_failed;
      return;
    }
    if (this.destroyed) {
      this.unshare();
      return;
    }
    // The browser's "Stop sharing" takes the segment off the TVs, so none keeps a frozen picture.
    const track = stream.getVideoTracks()[0];
    if (track) track.onended = () => this.screenStopped();
    this.drawRequest();
    this.poll();
  }

  async screenStopped() {
    if (!this.share || !this.request) return;
    this.unshare();
    try {
      const answer = await this.api.request('POST', `/broadcasts/requests/${this.request.id}/cancel`);
      this.request = answer?.request ?? { ...this.request, state: 'CANCELLED' };
    } catch (error) {
      console.warn('Calls: the station segment could not be taken back', error?.reason ?? error);
    }
    if (this.destroyed) return;
    this.drawRequest();
    this.poll();
  }

  unshare() {
    const share = this.share;
    const stream = this.stream;
    this.share = null;
    this.stream = null;
    stream?.getVideoTracks().forEach((track) => { track.onended = null; });
    share?.disconnect?.();
    if (stream) BroadcastSources.stop(stream);
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.stop();
    this.unshare();
    this.card.remove();
  }
}
