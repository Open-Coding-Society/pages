import { TeamChatAccess } from './team-chat-access.js';
import { TeamDates } from './team-records.js';

// Team pulse (Spring's capstone/andon, docs/andon.md): each capstone team's light for the school day,
// on track, stuck but it can wait, or blocked. This file holds what the Team Room's Pulse section, the
// teachers' wall (pulse-wall.js) and the room TV (display-pulse.js) share: the lights' shapes and
// words, and the JSON requests to Spring, plus the Pulse section itself.
//
// Pulse (data/team_room_sections/pulse.yml): three ocs__signal buttons (go a circle, soon a triangle,
// stop a square) in an ocs__hub-grid picker, a reason box for yellow and red that only teachers read,
// and Set our light. A mentor sees the light and can't set it, as Spring rules. The light is read again
// every refreshSeconds by the motion kit's Poller (paused while the page is hidden), so a teacher's
// "On my way" shows here. The andon routes ride on the calls API: with calls off (no callLink) the
// section steps aside and asks Spring nothing. Every word is text, never markup.

const COLORS = Object.freeze(['GREEN', 'YELLOW', 'RED']);
const MODIFIERS = Object.freeze({ GREEN: 'go', YELLOW: 'soon', RED: 'stop' });
const RANKS = Object.freeze({ RED: 0, YELLOW: 1, GREEN: 3 }); // no light between stuck and on track
const REASON_MAX = 200; // AndonService's limit
const REFRESH_MS = 15000; // capstone.andon.wall-refresh-seconds until Spring says otherwise
const JITTER_MS = 2000;

const fill = (template, values) => String(template ?? '').replace(/\{(\w+)\}/g, (slot, name) => (Object.hasOwn(values, name) ? String(values[name]) : slot));

function make(tag, className = '', text = null) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== null) element.textContent = text;
  return element;
}

/** The three lights and "no light": a shape (the signal's modifier), a word and where it sorts. */
export class PulseLights {
  static COLORS = COLORS;

  /** go, soon or stop for a light, off for none (or anything Spring doesn't send). */
  static modifier(color) {
    return Object.hasOwn(MODIFIERS, color ?? '') ? MODIFIERS[color] : 'off';
  }

  /**
   * The light's word from a section's or a page's words ({go, soon, stop, unset}). No light's word is
   * unset, not off: YAML reads a key named off as false.
   */
  static word(color, words = {}) {
    const modifier = PulseLights.modifier(color);
    return words[modifier === 'off' ? 'unset' : modifier] ?? '';
  }

  /** Blocked first, then stuck, then no light, then on track. */
  static rank(color) {
    return Object.hasOwn(RANKS, color ?? '') ? RANKS[color] : 2;
  }

  static className(color) {
    return `ocs__signal ocs__signal--${PulseLights.modifier(color)}`;
  }

  /** Yellow and red carry a reason; green keeps none. */
  static needsReason(color) {
    return color === 'YELLOW' || color === 'RED';
  }
}

/**
 * JSON to and from Spring with the site's fetch options (the sign-in cookie and X-Origin), from a
 * TeamGroupApi or anything with javaURI, fetchOptions and fetch. Answers { ok, status, data, reason }
 * like TeamGroupApi.request, with status 0 when Spring never answered.
 */
export class SpringJson {
  /** A path with its query, leaving out empty values. */
  static path(base, query = {}) {
    const pairs = Object.entries(query).filter(([, value]) => value !== undefined && value !== null && value !== '');
    if (!pairs.length) return base;
    return `${base}?${pairs.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join('&')}`;
  }

  static async send(api, method, path, body) {
    const fetch = api.fetch ?? ((url, init) => globalThis.fetch(url, init));
    const init = { ...api.fetchOptions, method };
    if (body !== undefined) init.body = JSON.stringify(body);
    let response;
    try {
      response = await fetch(`${api.javaURI}${path}`, init);
    } catch {
      return { ok: false, status: 0, data: null, reason: '' };
    }
    let data = null;
    try {
      data = await response.json();
    } catch {
      if (response.ok) return { ok: false, status: response.status, data: null, reason: '' };
    }
    const reason = !response.ok && typeof data?.reason === 'string' ? data.reason : '';
    return { ok: response.ok, status: response.status, data, reason };
  }
}

/**
 * Who writes a team's light, handoff and reflections, as Spring's CapstoneTeams.canWrite: staff, or a
 * student on the team. A mentor is in the team's group but only reads.
 */
export class TeamWriters {
  static canWrite(viewer, group) {
    if (TeamChatAccess.isStaff(viewer)) return true;
    return TeamChatAccess.isMember(viewer, group) && !TeamChatAccess.isMentor(viewer)
      && TeamChatAccess.roleNames(viewer).includes('ROLE_STUDENT');
  }
}

/** Spring's andon routes. */
export class AndonApi {
  /** GET /api/andon: one team (group), a course's teams (course), or every team a person may read. */
  static read(api, { group, course } = {}) {
    return SpringJson.send(api, 'GET', SpringJson.path('/api/andon', { group, course }));
  }

  /** PUT /api/andon/{groupId}: a student on the team, or staff. */
  static setLight(api, groupId, { color, reason = null }) {
    return SpringJson.send(api, 'PUT', `/api/andon/${encodeURIComponent(groupId)}`, { color, reason });
  }

  /** POST /api/andon/{groupId}/acknowledge: staff's "On my way". */
  static acknowledge(api, groupId) {
    return SpringJson.send(api, 'POST', `/api/andon/${encodeURIComponent(groupId)}/acknowledge`);
  }
}

/** The Team Room's Pulse section: TeamPulse.mount(slot, context) gives { update(state), destroy() }. */
export class TeamPulse {
  #slot;
  #context;
  #texts;
  #groupId;
  #canSet;
  #light; // undefined until Spring answers, then the team's light ({color, setAt, ...})
  #readFailed = false;
  #choice = null; // the picked colour
  #dirty = false; // picked but not set yet: a read leaves it alone
  #saving = false;
  #clearFailure = null;
  #parts = {};
  #poller = null;
  #intervalMs = REFRESH_MS;
  #destroyed = false;

  constructor(slot, context) {
    this.#slot = slot;
    this.#context = context;
    this.#texts = context.texts ?? {};
    this.#groupId = context.group?.id;
    this.#canSet = TeamPulse.canSet(context.viewer, context.group);
  }

  static mount(slot, context) {
    const pulse = new TeamPulse(slot, context);
    pulse.#start();
    return { update: () => {}, destroy: () => pulse.#destroy() };
  }

  /** Spring's rule, until Spring answers (TeamWriters). */
  static canSet(viewer, group) {
    return TeamWriters.canWrite(viewer, group);
  }

  #start() {
    if (!this.#context.callLink) {
      this.#context.hide(true);
      return;
    }
    this.#build();
    this.#render();
    this.#startPolling(REFRESH_MS);
  }

  #destroy() {
    this.#destroyed = true;
    this.#poller?.stop();
    this.#poller = null;
    this.#slot.replaceChildren();
  }

  // ── Reading ────────────────────────────────────────────────────────────────────────

  #startPolling(intervalMs) {
    this.#poller?.stop();
    this.#intervalMs = intervalMs;
    const { Poller } = this.#context.motion;
    this.#poller = new Poller(() => this.#read(), {
      intervalMs, jitterMs: JITTER_MS, timers: this.#context.timers ?? globalThis, document: globalThis.document,
    });
    this.#poller.start();
  }

  // One read for the Poller: its status paces the next one (status 0 is thrown, as the Poller reads it).
  async #read() {
    const answer = await AndonApi.read(this.#context.api, { group: this.#groupId });
    if (!this.#destroyed) this.#took(answer);
    if (answer.status === 0) {
      const offline = new Error('Team pulse: Spring did not answer');
      offline.status = 0;
      throw offline;
    }
    return { status: answer.status };
  }

  #took(answer) {
    if (!answer.ok) {
      // A light already on screen stays; the Poller tries again. Only a first read that fails says so.
      if (this.#light === undefined && !this.#readFailed) {
        this.#readFailed = true;
        this.#render();
      }
      return;
    }
    const teams = Array.isArray(answer.data?.teams) ? answer.data.teams : [];
    const team = teams.find(candidate => candidate?.groupId === this.#groupId) ?? teams[0] ?? null;
    this.#readFailed = false;
    this.#light = team ?? { color: null };
    if (typeof team?.canSet === 'boolean' && team.canSet !== this.#canSet) {
      this.#canSet = team.canSet;
      this.#build();
    }
    if (!this.#dirty) this.#choice = this.#light.color ?? null;
    this.#render();
    const refreshMs = Number(answer.data?.refreshSeconds) * 1000;
    if (Number.isFinite(refreshMs) && refreshMs >= 5000 && refreshMs !== this.#intervalMs) this.#startPolling(refreshMs);
  }

  #retryRead() {
    this.#readFailed = false;
    this.#render();
    this.#startPolling(this.#intervalMs);
  }

  // ── Drawing ────────────────────────────────────────────────────────────────────────

  #build() {
    const texts = this.#texts;
    const parts = { buttons: [] };
    parts.banner = null;
    if (this.#canSet) {
      parts.pickerField = make('div', 'ocs__field');
      // Three choices side by side (one column on a phone): the hub grid's three-across modifier.
      parts.picker = make('div', 'ocs__hub-grid ocs__hub-grid--three');
      parts.picker.setAttribute('role', 'group');
      parts.picker.setAttribute('aria-label', texts.picker ?? '');
      COLORS.forEach(color => {
        const button = make('button', 'ocs__hub-card');
        button.setAttribute('type', 'button');
        button.setAttribute('aria-pressed', 'false');
        button.dataset.color = color;
        button.appendChild(make('b', PulseLights.className(color), PulseLights.word(color, texts)));
        button.addEventListener('click', () => this.#pick(color));
        parts.buttons.push(button);
        parts.picker.appendChild(button);
      });
      parts.pickerField.appendChild(parts.picker);

      const id = `team-pulse-reason-${this.#groupId}`;
      parts.reasonField = make('div', 'ocs__field');
      const label = make('label', 'ocs__label', texts.reason ?? '');
      label.setAttribute('for', id);
      parts.reason = make('textarea', 'ocs__input');
      parts.reason.id = id;
      parts.reason.setAttribute('rows', '2');
      parts.reason.setAttribute('maxlength', String(REASON_MAX));
      const hint = make('small', '', texts.reason_hint ?? '');
      hint.id = `${id}-hint`;
      parts.reason.setAttribute('aria-describedby', hint.id);
      parts.reasonField.append(label, parts.reason, hint);
      // ocs__field lays itself out, which outranks hidden, so a plain box is what hides it.
      parts.reasonBox = make('div');
      parts.reasonBox.appendChild(parts.reasonField);

      parts.actions = make('div', 'ocs__links');
      parts.set = make('button', 'ocs__btn accent fill ocs__btn--press', texts.set ?? '');
      parts.set.setAttribute('type', 'button');
      parts.set.addEventListener('click', () => this.#set());
      parts.actions.appendChild(parts.set);
    } else {
      parts.signal = make('p', PulseLights.className(null), PulseLights.word(null, texts));
      // In a row, so the signal keeps its own width instead of stretching across the stack.
      parts.signalRow = make('div', 'ocs__links');
      parts.signalRow.appendChild(parts.signal);
      parts.note = make('p', 'ocs__text', texts.read_only ?? '');
    }
    parts.status = make('p', 'ocs__text');
    parts.status.setAttribute('role', 'status');
    parts.reasonLine = make('p', 'ocs__text');
    this.#parts = parts;
    this.#place();
  }

  #place() {
    const parts = this.#parts;
    // What the light is (and whether a teacher is coming) first, then the way to change it.
    const nodes = this.#canSet
      ? [parts.banner, parts.status, parts.reasonLine, parts.pickerField, parts.reasonBox, parts.actions]
      : [parts.banner, parts.signalRow, parts.status, parts.reasonLine, parts.note];
    this.#slot.replaceChildren(...nodes.filter(Boolean));
  }

  #render() {
    const texts = this.#texts;
    const parts = this.#parts;
    const light = this.#light;
    if (this.#canSet) {
      parts.buttons.forEach(button => {
        const chosen = button.dataset.color === this.#choice;
        button.setAttribute('aria-pressed', String(chosen));
        button.classList.toggle('ocs__hub-card--selected', chosen);
      });
      parts.reasonBox.hidden = !PulseLights.needsReason(this.#choice);
    } else {
      const color = light?.color ?? null;
      parts.signal.className = PulseLights.className(color);
      if (parts.signal.textContent !== PulseLights.word(color, texts)) parts.signal.textContent = PulseLights.word(color, texts);
    }
    const line = this.#statusLine();
    if (parts.status.textContent !== line) parts.status.textContent = line;
    const reason = light?.color && typeof light.reason === 'string' && light.reason ? fill(texts.reason_line, { reason: light.reason }) : '';
    parts.reasonLine.textContent = reason;
    parts.reasonLine.hidden = !reason;
    const readBanner = parts.banner?.dataset.kind === 'read';
    if (this.#readFailed && !readBanner) this.#showBanner({ kind: 'read', text: texts.read_failed, retry: () => this.#retryRead() });
    else if (!this.#readFailed && readBanner) this.#showBanner(null);
  }

  // What the team's light says: none yet today, or the light, since when, and whether a teacher is coming.
  // Beside a signal (someone who only watches it) the line leaves the light's word to the signal.
  #statusLine() {
    const light = this.#light;
    const texts = this.#texts;
    if (light === undefined) return '';
    if (!light.color) return texts.none ?? '';
    const { locale, timeZone } = this.#context;
    const at = new Date(light.setAt);
    const time = Number.isNaN(at.getTime()) ? '' : TeamDates.time(at, { locale, timeZone });
    const parts = [this.#canSet ? fill(texts.since, { light: PulseLights.word(light.color, texts), time }) : fill(texts.since_time, { time })];
    if (light.acknowledged) parts.push(light.acknowledgedBy ? fill(texts.on_my_way, { name: light.acknowledgedBy }) : texts.teacher_on_way);
    return parts.join(' ');
  }

  // A server failure: an ocs__banner--bad (a status, never an alert) with Try again; null takes it away.
  #showBanner(banner) {
    const parts = this.#parts;
    if (!banner) {
      if (parts.banner) {
        parts.banner.remove();
        parts.banner = null;
      }
      return;
    }
    const box = make('div', 'ocs__banner ocs__banner--bad');
    box.setAttribute('role', 'status');
    box.dataset.kind = banner.kind;
    const retry = make('button', 'ocs__btn small ocs__btn--press ocs__banner-action', this.#texts.retry ?? '');
    retry.setAttribute('type', 'button');
    retry.addEventListener('click', banner.retry);
    box.append(make('p', 'ocs__banner-text', banner.text ?? ''), retry);
    parts.banner?.remove();
    parts.banner = box;
    this.#slot.insertBefore(box, this.#slot.firstChild);
  }

  // ── Setting ────────────────────────────────────────────────────────────────────────

  #pick(color) {
    this.#choice = color;
    this.#dirty = true;
    this.#clearFailure?.();
    this.#clearFailure = null;
    this.#render();
  }

  async #set() {
    if (this.#saving) return;
    const { Feedback } = this.#context.motion;
    const parts = this.#parts;
    this.#clearFailure?.();
    this.#clearFailure = null;
    const color = this.#choice;
    if (!color) {
      this.#clearFailure = Feedback.failed(parts.pickerField, { message: this.#texts.pick_first });
      Feedback.nudge(parts.picker);
      return;
    }
    const reason = PulseLights.needsReason(color) ? (parts.reason.value.trim() || null) : null;
    this.#saving = true;
    const restore = Feedback.pending(parts.set, this.#texts.setting);
    const answer = await AndonApi.setLight(this.#context.api, this.#groupId, { color, reason });
    restore();
    this.#saving = false;
    if (this.#destroyed) return;
    if (answer.ok) {
      this.#showBanner(null);
      this.#light = answer.data ?? { color };
      this.#choice = this.#light.color ?? color;
      this.#dirty = false;
      parts.reason.value = '';
      this.#render();
      Feedback.done(parts.set, this.#texts.set_done);
      return;
    }
    if (answer.reason === 'REASON_TOO_LONG') {
      this.#clearFailure = Feedback.failed(parts.reasonField, { message: this.#texts.too_long, field: parts.reason });
      return;
    }
    this.#showBanner({ kind: 'set', text: this.#texts.failed, retry: () => this.#set() });
  }
}
