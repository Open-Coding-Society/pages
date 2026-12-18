import { AndonApi, PulseLights } from './team-pulse.js';
import { ReadyAdvice, ShowcaseApi } from './team-ready.js';
import { TeamDates } from './team-records.js';

// The teachers' team pulse wall (pages/pulse.md, /capstone/pulse/): every capstone team's light for
// today (GET /api/andon, or ?course= for a class's teams), blocked first, then stuck, then no light,
// then on track, the longest waiting first in each. A card shows the light as an ocs__signal (shape and
// word), the reason and who set it (Spring sends those to staff only), the team's room and, for a yellow
// or red light a teacher hasn't answered, On my way (POST /api/andon/{groupId}/acknowledge), which the
// team sees in its room on its next read.
//
// The wall reads Spring again every refreshSeconds (capstone.andon.wall-refresh-seconds) with the motion
// kit's Poller, also while the tab is hidden: that is when a light turning red puts "● 1 red · " before
// the title (restored when the tab is back) and, on a device that turned sounds on, knocks once. Every
// word Spring sends is set as text.
//
// With the GitHub showcase's words (options.showcase, data/github_showcase.yml; docs/github-showcase.md)
// staff also see each team's Ready for Night at the Museum score on its card ("Ready 4/6"), read one team
// at a time when the wall opens and every ten minutes after, never on the light reads; and, on a course's
// wall, the switch for that class TV's Built in public slide (GET/PUT /api/github/timelapse/course/{course}).

const REFRESH_MS = 15000;
const JITTER_MS = 2000;
const ROOM_HASH = '#team-room';
const READY_MS = 10 * 60 * 1000;
const SLIDE_HINT_ID = 'pulse-wall-slide-hint';

const fill = (template, values) => String(template ?? '').replace(/\{(\w+)\}/g, (slot, name) => (Object.hasOwn(values, name) ? String(values[name]) : slot));

function make(tag, className = '', text = null) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== null) element.textContent = text;
  return element;
}

/** const wall = PulseWall.start(options); wall.destroy() */
export class PulseWall {
  #root;
  #options;
  #words;
  #lights;
  #pages;
  #document;
  #baseTitle;
  #poller = null;
  #intervalMs = REFRESH_MS;
  #teams = null; // null until the first read
  #canAcknowledge = false;
  #reds = null; // the red lights of the last read, by groupId|setAt; null before the first
  #cards = new Map(); // groupId -> { card, ... }
  #parts = {};
  #features = null; // the GitHub showcase's settings, once staff read them
  #ready = new Map(); // groupId -> {passed, total, stale, asOf}
  #readyAt = null;
  #readingReady = false;
  #onVisibility = () => this.#visibilityChanged();
  #onFirstPress = () => this.#wakeSounds();
  #destroyed = false;

  /**
   * @param {object} options root ([data-pulse-wall]), api ({javaURI, fetchOptions, fetch?}), baseurl,
   *   motion (the kit: Motion, Feedback, Poller, SoundCues), words (capstone_extras.yml wall), lights
   *   (the Pulse section's light words), teamPages ([[team, url]], newest page first), course (or
   *   null), showcase (github_showcase.yml wall, or none); document, timers, now, locale and timeZone
   *   default to the browser's.
   */
  constructor(options) {
    this.#options = options;
    this.#root = options.root;
    this.#words = options.words ?? {};
    this.#lights = options.lights ?? {};
    this.#document = options.document ?? globalThis.document;
    this.#baseTitle = this.#document.title;
    this.#pages = PulseWall.pages(options.teamPages);
  }

  static start(options) {
    const wall = new PulseWall(options);
    wall.#start();
    return wall;
  }

  /** The ?course= the page was opened with: a class group's name (CSA), or null for every team. */
  static course(value) {
    return typeof value === 'string' && /^[A-Za-z0-9]{1,32}$/.test(value) ? value : null;
  }

  /** A team's page: the first (newest) one named for it. */
  static pages(list) {
    const pages = new Map();
    (Array.isArray(list) ? list : []).forEach(pair => {
      if (!Array.isArray(pair) || typeof pair[0] !== 'string' || typeof pair[1] !== 'string') return;
      if (!pages.has(pair[0]) && pair[1].startsWith('/')) pages.set(pair[0], pair[1]);
    });
    return pages;
  }

  /** Blocked, stuck, no light, on track; an unanswered light before an answered one; the longest waiting first. */
  static order(teams) {
    const when = team => {
      const at = Date.parse(team.setAt);
      return Number.isFinite(at) ? at : Infinity;
    };
    return [...teams].sort((a, b) => PulseLights.rank(a.color) - PulseLights.rank(b.color)
      || Number(Boolean(a.acknowledged)) - Number(Boolean(b.acknowledged))
      || when(a) - when(b)
      || String(a.team).localeCompare(String(b.team)));
  }

  destroy() {
    this.#destroyed = true;
    this.#poller?.stop();
    this.#poller = null;
    this.#document.removeEventListener('visibilitychange', this.#onVisibility);
    this.#document.removeEventListener('pointerdown', this.#onFirstPress);
    this.#document.title = this.#baseTitle;
  }

  #start() {
    this.#build();
    this.#drawLoading();
    this.#document.addEventListener('visibilitychange', this.#onVisibility);
    // Browsers start audio only inside a press: with sounds already on, the first press wakes them.
    if (this.#sounds()?.enabled) this.#document.addEventListener('pointerdown', this.#onFirstPress);
    this.#startPolling(REFRESH_MS);
  }

  #sounds() {
    return this.#options.motion?.SoundCues ?? null;
  }

  // ── Reading ────────────────────────────────────────────────────────────────────────

  // document: null keeps the Poller reading while the tab is hidden, when the title says a light went red.
  #startPolling(intervalMs) {
    this.#poller?.stop();
    this.#intervalMs = intervalMs;
    const { Poller } = this.#options.motion;
    this.#poller = new Poller(() => this.#read(), { intervalMs, jitterMs: JITTER_MS, timers: this.#options.timers ?? globalThis, document: null });
    this.#poller.start();
  }

  async #read() {
    const answer = await AndonApi.read(this.#options.api, { course: this.#options.course || undefined });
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
      // Only before the first read: after it the wall keeps the lights it has and reads again.
      if (this.#teams === null) {
        this.#parts.grid.querySelectorAll('[data-loading]').forEach(cell => cell.remove());
        this.#parts.empty.hidden = true;
        this.#showFailed();
      }
      return;
    }
    this.#hideFailed();
    const teams = (Array.isArray(answer.data?.teams) ? answer.data.teams : []).filter(team => team && typeof team.team === 'string');
    this.#canAcknowledge = answer.data?.canAcknowledge === true;
    this.#noticeReds(teams);
    this.#teams = teams;
    this.#draw();
    if (this.#canAcknowledge && this.#options.showcase) this.#readShowcase();
    const refreshMs = Number(answer.data?.refreshSeconds) * 1000;
    if (Number.isFinite(refreshMs) && refreshMs >= 5000 && refreshMs !== this.#intervalMs) this.#startPolling(refreshMs);
  }

  // A red light the last read didn't have (a team turned red, or set red again with a new reason).
  #noticeReds(teams) {
    const reds = new Set(teams.filter(team => team.color === 'RED').map(team => `${team.groupId}|${team.setAt}`));
    const before = this.#reds;
    this.#reds = reds;
    if (before === null || ![...reds].some(key => !before.has(key))) return;
    if (this.#document.visibilityState === 'hidden') {
      const count = teams.filter(team => team.color === 'RED' && !team.acknowledged).length;
      this.#document.title = `${fill(this.#words.title_prefix, { count })}${this.#baseTitle}`;
    }
    const sounds = this.#sounds();
    if (sounds?.enabled) sounds.play('knock');
  }

  // The settings once; then each team's Ready score, one team at a time, at most every ten minutes.
  async #readShowcase() {
    const now = Number(this.#options.now?.() ?? Date.now());
    if (this.#readingReady || (this.#readyAt !== null && now - this.#readyAt < READY_MS)) return;
    this.#readingReady = true;
    this.#readyAt = now;
    if (!this.#features) {
      const settings = await ShowcaseApi.settings(this.#options.api);
      if (this.#destroyed) return;
      if (!settings.ok) {
        this.#readingReady = false; // asked again with the scores' next turn
        return;
      }
      this.#features = ShowcaseApi.features(settings);
      if (this.#features.githubTimelapse === true && this.#options.course) this.#buildSlideSwitch();
    }
    if (this.#features.githubReady === true) {
      for (const team of PulseWall.order(this.#teams ?? [])) {
        // eslint-disable-next-line no-await-in-loop -- one team at a time, so a wall never floods GitHub
        const answer = await ShowcaseApi.ready(this.#options.api, team.groupId);
        if (this.#destroyed) return;
        const checklist = ReadyAdvice.read(answer.ok ? answer.data : answer.data?.copy);
        if (checklist) this.#ready.set(team.groupId, checklist);
        else this.#ready.delete(team.groupId);
        if (this.#cards.has(team.groupId)) this.#drawCard(this.#cards.get(team.groupId).team);
      }
    }
    this.#readingReady = false;
  }

  // The class TV's Built in public slide: a switch, as the knock is, and what it shows under it.
  async #buildSlideSwitch() {
    const words = this.#options.showcase;
    const course = this.#options.course;
    const label = make('label', 'ocs__toggle');
    const input = make('input', 'ocs__toggle-input');
    input.setAttribute('type', 'checkbox');
    input.dataset.showcaseSlide = '';
    input.disabled = true;
    input.setAttribute('aria-describedby', SLIDE_HINT_ID);
    label.append(input, make('span', 'ocs__toggle-track'), make('span', 'ocs__toggle-label', fill(words.slide, { course })));
    this.#parts.controls.appendChild(label);
    const hint = make('p', 'ocs__text', words.slide_hint ?? '');
    hint.id = SLIDE_HINT_ID;
    const note = make('p', 'ocs__text');
    note.setAttribute('role', 'status');
    note.hidden = true;
    this.#root.insertBefore(hint, this.#parts.empty);
    this.#root.insertBefore(note, this.#parts.empty);
    input.addEventListener('change', async () => {
      const wanted = input.checked;
      input.disabled = true;
      const answer = await ShowcaseApi.setSlide(this.#options.api, course, wanted);
      if (this.#destroyed) return;
      input.disabled = false;
      input.checked = answer.ok ? answer.data?.on === true : !wanted;
      note.textContent = answer.ok ? '' : fill(words.slide_failed, { course });
      note.hidden = answer.ok;
    });
    const answer = await ShowcaseApi.slide(this.#options.api, course);
    if (this.#destroyed) return;
    input.checked = answer.ok && answer.data?.on === true;
    input.disabled = !answer.ok;
  }

  #visibilityChanged() {
    if (this.#document.visibilityState !== 'hidden') this.#document.title = this.#baseTitle;
  }

  #wakeSounds() {
    this.#document.removeEventListener('pointerdown', this.#onFirstPress);
    const sounds = this.#sounds();
    if (sounds?.enabled) sounds.enable();
  }

  // ── Drawing ────────────────────────────────────────────────────────────────────────

  #build() {
    const words = this.#words;
    const parts = {};
    parts.course = null;
    if (this.#options.course) {
      parts.course = make('p', 'ocs__text', fill(words.course_line, { course: this.#options.course }));
      const all = make('a', '', words.all_teams ?? '');
      all.setAttribute('href', `${this.#options.baseurl ?? ''}/capstone/pulse/`);
      parts.course.append(' ', all);
    }
    parts.summary = make('p', 'ocs__text');
    parts.summary.dataset.pulseSummary = '';
    parts.summary.setAttribute('role', 'status');
    // The knock is a setting that stays on, so it is a switch, which shows whether it is on.
    parts.controls = make('div', 'ocs__links');
    const knock = make('label', 'ocs__toggle');
    parts.knock = make('input', 'ocs__toggle-input');
    parts.knock.setAttribute('type', 'checkbox');
    parts.knock.checked = Boolean(this.#sounds()?.enabled);
    parts.knock.addEventListener('change', () => this.#toggleKnock());
    knock.append(parts.knock, make('span', 'ocs__toggle-track'), make('span', 'ocs__toggle-label', words.knock ?? ''));
    parts.controls.appendChild(knock);
    parts.empty = make('p', 'ocs__text');
    parts.grid = make('div', 'ocs__grid ocs__grid--card cols-3');
    parts.grid.setAttribute('role', 'list');
    parts.grid.setAttribute('aria-label', words.list ?? '');
    parts.banner = null;
    this.#parts = parts;
    this.#root.replaceChildren(...[parts.course, parts.summary, parts.controls, parts.empty, parts.grid].filter(Boolean));
  }

  #toggleKnock() {
    const sounds = this.#sounds();
    if (!sounds) return;
    if (this.#parts.knock.checked) sounds.enable(); // inside the press, as autoplay rules require
    else sounds.disable();
    this.#document.removeEventListener('pointerdown', this.#onFirstPress);
    this.#parts.knock.checked = Boolean(sounds.enabled);
  }

  // Before the first read: the words, and a flat card with only its name for each team with a page
  // (UI-DIRECTION 6.12), none when the wall shows one course (its teams aren't known yet). No signal:
  // "No light set" would claim what isn't known yet.
  #drawLoading() {
    const parts = this.#parts;
    parts.empty.textContent = this.#words.loading ?? '';
    parts.empty.hidden = false;
    if (this.#options.course) return;
    const names = [...this.#pages.keys()].sort((a, b) => a.localeCompare(b));
    parts.grid.replaceChildren(...names.map(name => {
      const cell = make('div', 'ocs__grid-cell');
      cell.setAttribute('role', 'listitem');
      cell.dataset.team = name;
      cell.dataset.loading = '';
      const header = make('div', 'ocs__card-header');
      header.appendChild(make('strong', '', name));
      cell.appendChild(header);
      return cell;
    }));
  }

  #draw() {
    const parts = this.#parts;
    const words = this.#words;
    const teams = PulseWall.order(this.#teams);
    parts.summary.textContent = this.#summary(teams);
    parts.summary.hidden = !teams.length;
    if (!teams.length) {
      parts.empty.textContent = this.#options.course ? fill(words.empty_course, { course: this.#options.course }) : (words.empty ?? '');
      parts.empty.hidden = false;
    } else {
      parts.empty.hidden = true;
    }
    parts.grid.querySelectorAll('[data-loading]').forEach(cell => cell.remove());
    const wanted = new Set(teams.map(team => team.groupId));
    [...this.#cards.keys()].filter(id => !wanted.has(id)).forEach(id => {
      this.#cards.get(id).cell.remove();
      this.#cards.delete(id);
    });
    teams.forEach(team => this.#drawCard(team));
    const cells = teams.map(team => this.#cards.get(team.groupId).cell);
    const inOrder = cells.every((cell, index) => parts.grid.children[index] === cell);
    if (!inOrder) {
      const place = move => cells.forEach(cell => move(cell, null));
      const { Motion } = this.#options.motion;
      if (typeof Motion?.flip === 'function') Motion.flip(parts.grid, place);
      else place((node, before) => parts.grid.insertBefore(node, before));
    }
  }

  #summary(teams) {
    const words = this.#words;
    const counts = { stop: 0, soon: 0, go: 0, off: 0 };
    teams.forEach(team => { counts[PulseLights.modifier(team.color)] += 1; });
    return ['stop', 'soon', 'go', 'off'].filter(key => counts[key]).map(key => fill(words[`count_${key}`], { count: counts[key] })).join(' · ');
  }

  // A card's title row: the team's name, then its signal (a word with its mark), wrapping under the
  // name on a narrow card.
  #header(name, color) {
    const header = make('div', 'ocs__card-header');
    header.append(make('strong', '', name), ' ', make('p', PulseLights.className(color), PulseLights.word(color, this.#lights)));
    return header;
  }

  // A team's card keeps its element between reads; its contents are drawn again from the light.
  #drawCard(team) {
    let entry = this.#cards.get(team.groupId);
    if (!entry) {
      const cell = make('div', 'ocs__grid-cell');
      cell.setAttribute('role', 'listitem');
      cell.dataset.team = team.team;
      entry = { cell, key: null, note: '' };
      this.#cards.set(team.groupId, entry);
    }
    const key = JSON.stringify([team.team, team.color, team.setAt, team.reason, team.setBy, team.acknowledged, team.acknowledgedBy, this.#canAcknowledge, entry.note, this.#ready.get(team.groupId) ?? null]);
    if (entry.key === key) return;
    entry.key = key;
    entry.team = team;
    entry.cell.dataset.team = team.team;
    entry.cell.replaceChildren(...this.#cardParts(team, entry));
  }

  #cardParts(team, entry) {
    const words = this.#words;
    const { locale, timeZone } = this.#options;
    const timeOf = value => {
      const at = new Date(value);
      return Number.isNaN(at.getTime()) ? '' : TeamDates.time(at, { locale, timeZone });
    };
    const nodes = [];
    if (team.color && typeof team.reason === 'string' && team.reason) nodes.push(make('p', 'ocs__text', team.reason));
    if (team.color && team.setAt) {
      const line = typeof team.setBy === 'string' && team.setBy
        ? fill(words.set_by, { time: timeOf(team.setAt), name: team.setBy })
        : fill(words.set_at, { time: timeOf(team.setAt) });
      nodes.push(make('p', 'ocs__text', line));
    }
    if (team.acknowledged) {
      const line = team.acknowledgedBy
        ? fill(words.acknowledged, { name: team.acknowledgedBy, time: timeOf(team.acknowledgedAt) })
        : fill(words.acknowledged_unnamed, { time: timeOf(team.acknowledgedAt) });
      nodes.push(make('p', 'ocs__text', line));
    }
    if (entry.note) {
      const note = make('p', 'ocs__text', entry.note);
      note.setAttribute('role', 'status');
      nodes.push(note);
    }
    const links = make('div', 'ocs__links');
    const page = this.#pages.get(team.team);
    if (page) {
      const room = make('a', 'ocs__btn small', words.open_room ?? '');
      room.setAttribute('href', `${this.#options.baseurl ?? ''}${page}${ROOM_HASH}`);
      links.appendChild(room);
    }
    if (this.#canAcknowledge && PulseLights.needsReason(team.color) && !team.acknowledged) {
      const button = make('button', 'ocs__btn accent fill small ocs__btn--press', words.on_my_way ?? '');
      button.setAttribute('type', 'button');
      button.addEventListener('click', () => this.#acknowledge(team.groupId, button));
      links.appendChild(button);
    }
    const ready = this.#readyPill(team.groupId);
    if (ready) nodes.push(ready);
    if (links.children.length) nodes.push(links);
    const details = make('div', 'ocs__stack');
    details.append(...nodes);
    return [this.#header(team.team, team.color ?? null), details];
  }

  // "Ready 4/6" as a status pill: good at six of six, to fix below it; a last check says when it was from.
  #readyPill(groupId) {
    const checklist = this.#ready.get(groupId);
    const words = this.#options.showcase;
    if (!checklist || !words) return null;
    const values = { passed: checklist.passed, total: checklist.total };
    const at = new Date(checklist.asOf);
    const time = Number.isNaN(at.getTime()) ? '' : TeamDates.time(at, { locale: this.#options.locale, timeZone: this.#options.timeZone });
    const pill = make('b', `ocs__status-pill ocs__status-pill--${checklist.passed === checklist.total ? 'good' : 'warn'}`,
      checklist.stale ? fill(words.ready_stale, { ...values, time }) : fill(words.ready, values));
    pill.dataset.ready = '';
    pill.setAttribute('aria-label', fill(words.ready_label, values));
    const line = make('p', 'ocs__text');
    line.appendChild(pill);
    return line;
  }

  async #acknowledge(groupId, button) {
    const entry = this.#cards.get(groupId);
    if (!entry || button.disabled) return;
    const { Feedback } = this.#options.motion;
    const restore = Feedback.pending(button, this.#words.sending);
    const answer = await AndonApi.acknowledge(this.#options.api, groupId);
    if (this.#destroyed) return;
    restore();
    if (answer.ok && answer.data) {
      entry.note = '';
      this.#teams = this.#teams.map(team => (team.groupId === groupId ? { ...team, ...answer.data } : team));
      this.#draw();
      return;
    }
    if (answer.reason === 'NOTHING_TO_ACKNOWLEDGE') {
      this.#startPolling(this.#intervalMs); // the light changed meanwhile: read it again now
      return;
    }
    entry.note = this.#words.ack_failed ?? '';
    entry.key = null;
    this.#drawCard(entry.team);
  }

  #showFailed() {
    if (this.#parts.banner) return;
    const banner = make('div', 'ocs__banner ocs__banner--bad');
    banner.setAttribute('role', 'status');
    const retry = make('button', 'ocs__btn small ocs__btn--press ocs__banner-action', this.#words.retry ?? '');
    retry.setAttribute('type', 'button');
    retry.addEventListener('click', () => this.#startPolling(this.#intervalMs));
    banner.append(make('p', 'ocs__banner-text', this.#words.failed ?? ''), retry);
    this.#parts.banner = banner;
    this.#root.insertBefore(banner, this.#root.firstChild);
  }

  #hideFailed() {
    this.#parts.banner?.remove();
    this.#parts.banner = null;
  }
}
