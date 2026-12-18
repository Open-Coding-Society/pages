import { TimelapseChart } from './display-timelapse.js';
import { TeamChatAccess } from './team-chat-access.js';
import { SpringJson } from './team-pulse.js';
import { TimelapseModel } from './timelapse-model.js';

// The Team Room's Ready tab (data/team_room_sections/ready.yml; docs/github-showcase.md): "Ready for
// Night at the Museum? 4 of 6", six checks a team fixes on GitHub, read from GitHub's own fields by
// Spring (GET /api/github/ready/{groupId}) when the tab first comes into view, again when it comes back
// after a minute, and on Check again. Each check is a board row saying exactly what to do; the first
// thing to fix carries the now edge. When GitHub is busy the last check shows with the time it is from.
// Under it, built in public: the team's commits week by week (GET /api/github/timelapse/{groupId}), the
// chart the classroom TV shows. Staff read why live ship moments are off when the server has no GitHub
// token. With calls off it steps aside and asks nothing; with GitHub off it asks only the settings.
// Every word GitHub gave (a check's name) is set as text. In a room with github-loop's Repo tab it sits at
// the end of that tab (TeamRepo.host) under its own heading, and its own tab steps aside.

const REFRESH_MS = 60000; // coming back into view reads again after a minute
const FRESH_MS = 1200; // $motion-fresh: a row that changed keeps its tint this long
const ITEMS = Object.freeze(['readme', 'description', 'homepage', 'checks', 'pushed', 'pulls']);
const HIDE = new Set(['NOT_ON_THE_TEAM', 'GITHUB_OFF']);
const NOTES = Object.freeze({ GITHUB_NO_REPO: 'no_repo', GITHUB_REPO_PRIVATE: 'private', GITHUB_NOT_FOUND: 'not_found' });
const BUSY = new Set(['GITHUB_BUSY', 'GITHUB_UNREACHABLE']);

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const fill = (template, values = {}) => String(template ?? '').replace(/\{(\w+)\}/g, (slot, name) => (Object.hasOwn(values, name) ? String(values[name]) : slot));

/** Spring's showcase routes, for the team room and the teachers' pulse wall. */
export class ShowcaseApi {
  /** GET /api/calls/settings: which GitHub features this school has on. */
  static settings(api) {
    return SpringJson.send(api, 'GET', '/api/calls/settings');
  }

  /** GET /api/github/ready/{groupId}: the team's six checks. */
  static ready(api, groupId) {
    return SpringJson.send(api, 'GET', `/api/github/ready/${encodeURIComponent(groupId)}`);
  }

  /** GET /api/github/timelapse/{groupId}: the team's commits week by week. */
  static timelapse(api, groupId) {
    return SpringJson.send(api, 'GET', `/api/github/timelapse/${encodeURIComponent(groupId)}`);
  }

  /** GET /api/github/timelapse/course/{course}: whether the class's TV shows the slide (staff). */
  static slide(api, course) {
    return SpringJson.send(api, 'GET', `/api/github/timelapse/course/${encodeURIComponent(course)}`);
  }

  /** PUT /api/github/timelapse/course/{course}: turns the class's TV slide on or off (staff). */
  static setSlide(api, course, on) {
    return SpringJson.send(api, 'PUT', `/api/github/timelapse/course/${encodeURIComponent(course)}`, { on: Boolean(on) });
  }

  /** The features of a settings answer, or none when it isn't one. */
  static features(answer) {
    const features = answer?.ok ? answer.data?.features : null;
    return isObject(features) ? features : {};
  }
}

/** What each check says: ReadyAdvice.read(view), ReadyAdvice.row(item, words). */
export class ReadyAdvice {
  static ITEMS = ITEMS;

  /** Spring's checklist ({passed, total, items, asOf, stale}), in the six checks' order, or null. */
  static read(view) {
    if (!isObject(view) || !Array.isArray(view.items)) return null;
    const byId = new Map(view.items.filter(item => isObject(item) && ITEMS.includes(item.id)).map(item => [item.id, item]));
    if (byId.size !== ITEMS.length) return null;
    const items = ITEMS.map(id => ({ id, ok: byId.get(id).ok === true, detail: isObject(byId.get(id).detail) ? byId.get(id).detail : {} }));
    const passed = items.filter(item => item.ok).length;
    return { passed, total: items.length, items, asOf: typeof view.asOf === 'string' ? view.asOf : null, stale: view.stale === true };
  }

  /** A row: {what, where, tone, status}; tone is the status pill's (good, warn or waiting). */
  static row(item, words = {}) {
    const what = words[item.id] ?? item.id;
    const where = ReadyAdvice.#where(item, words);
    if (item.id === 'checks' && !item.ok && item.detail.state === 'pending') return { what, where, tone: 'waiting', status: words.running ?? '' };
    return item.ok ? { what, where, tone: 'good', status: words.ok ?? '' } : { what, where, tone: 'warn', status: words.not_ok ?? '' };
  }

  static #where(item, words) {
    const detail = item.detail;
    switch (item.id) {
      case 'checks': {
        const branch = typeof detail.branch === 'string' && detail.branch ? detail.branch : null;
        if (detail.state === 'passing') return fill(words.checks_passing, { branch });
        if (detail.state === 'pending') return fill(words.checks_pending, { branch });
        if (detail.state === 'failing') {
          const names = (Array.isArray(detail.failing) ? detail.failing : []).filter(name => typeof name === 'string' && name);
          return names.length ? fill(words.checks_failing, { branch, names: names.join(', ') }) : fill(words.checks_failing_unnamed, { branch });
        }
        return branch ? fill(words.checks_none, { branch }) : (words.checks_none_yet ?? '');
      }
      case 'pushed': {
        const days = Number.isInteger(detail.days) ? detail.days : null;
        if (!item.ok) return days === null ? (words.pushed_never ?? '') : fill(words.pushed_fix, { days });
        if (days === 0) return words.pushed_today ?? '';
        return days === 1 ? (words.pushed_one ?? '') : fill(words.pushed_days, { days });
      }
      case 'pulls': {
        if (item.ok) return words.pulls_ok ?? '';
        const count = Number.isInteger(detail.count) ? detail.count : 1;
        const values = { number: detail.number, days: detail.days, more: count - 1 };
        return count > 1 ? fill(words.pulls_fix_more, values) : fill(words.pulls_fix, values);
      }
      default:
        return item.ok ? '' : (words[`${item.id}_fix`] ?? '');
    }
  }
}

/** The Ready tab: TeamReady.mount(slot, context) gives { update(state), destroy() }. */
export class TeamReady {
  #slot;
  #context;
  #words;
  #api;
  #motion;
  #timers;
  #features = {};
  #checklist = null; // the last checklist drawn
  #chartKey = null; // the chart drawn, so an unchanged one isn't drawn again
  #readAt = -Infinity;
  #loading = false;
  #destroyed = false;
  #watch = null;
  #parts = {};
  #importRepo;
  #hosted = false; // drawn in the Repo tab's place for it rather than in its own tab

  constructor(slot, context, importRepo) {
    this.#slot = slot;
    this.#context = context;
    this.#words = context.texts ?? {};
    this.#api = context.api;
    this.#motion = context.motion ?? null;
    this.#timers = context.timers ?? globalThis;
    this.#importRepo = importRepo;
  }

  /** The room calls mount(slot, context); importRepo stands in for the Repo tab's module in tests. */
  static mount(slot, context, { importRepo = () => import('./team-repo.js') } = {}) {
    const section = new TeamReady(slot, context, importRepo);
    section.#start();
    return { update: () => {}, destroy: () => section.#destroy() };
  }

  // The Repo tab's place for this team's checklist (github-loop's TeamRepo.host), or null to keep its own
  // tab. The room has a Repo tab only when its registry lists one, so a room without one never asks for a
  // module it doesn't have. The Repo tab mounts first (order 65), so its place is there by now.
  static async #repoPlace(context, importRepo) {
    if (!Object.keys(context.textsFor?.('repo') ?? {}).length) return null;
    try {
      const { TeamRepo } = await importRepo();
      return TeamRepo?.host?.(context.group?.id) ?? null;
    } catch (error) {
      console.warn('Team room: the Repo tab could not be loaded, so Ready keeps its own tab', error);
      return null;
    }
  }

  async #start() {
    if (!this.#context.callLink) {
      this.#context.hide?.(true);
      return;
    }
    const place = await TeamReady.#repoPlace(this.#context, this.#importRepo);
    if (this.#destroyed) return;
    if (place) this.#moveTo(place);
    this.#build();
    const settings = await ShowcaseApi.settings(this.#api);
    if (this.#destroyed) return;
    this.#features = ShowcaseApi.features(settings);
    if (this.#features.githubReady !== true) {
      this.#stepAside();
      return;
    }
    if (TeamChatAccess.isStaff(this.#context.viewer) && this.#features.githubShip !== true) {
      this.#slot.insertBefore(this.#make('div', 'ocs__callout', this.#words.ship_off ?? ''), this.#parts.body);
    }
    this.#watchView();
  }

  // Into the Repo tab: a stack of its own at the end of that tab, named by a heading (the tab's title was
  // the band's), and its own tab steps aside.
  #moveTo(place) {
    const box = place.ownerDocument.createElement('section');
    box.className = 'ocs__stack';
    box.dataset.readyPlace = '';
    box.setAttribute('aria-labelledby', `team-room-ready-title-${this.#context.group.id}`);
    place.replaceChildren(box);
    this.#context.hide?.(true);
    this.#hosted = true;
    this.#slot = box;
  }

  // Nothing to show: its own tab steps aside, or in the Repo tab only its own place there hides.
  #stepAside() {
    if (this.#hosted) this.#slot.hidden = true;
    else this.#context.hide?.(true);
  }

  // GitHub is read when the tab comes into view (a phone's tab opening, a laptop scrolling to it), and
  // again when it comes back after a minute. Without IntersectionObserver it reads at once.
  #watchView() {
    const Observer = this.#context.IntersectionObserver;
    if (!Observer) {
      this.#load();
      return;
    }
    this.#watch = new Observer(entries => {
      if (entries.some(entry => entry.isIntersecting) && this.#now() - this.#readAt >= REFRESH_MS) this.#load();
    });
    this.#watch.observe(this.#slot);
  }

  #now() {
    return Number(this.#context.now?.() ?? Date.now());
  }

  async #load({ asked = false } = {}) {
    if (this.#loading || this.#destroyed) return;
    this.#loading = true;
    this.#readAt = this.#now();
    const button = this.#parts.button;
    const restore = asked ? this.#motion?.Feedback?.pending?.(button, this.#words.checking ?? '') : null;
    const [ready, timelapse] = await Promise.all([
      ShowcaseApi.ready(this.#api, this.#context.group.id),
      this.#features.githubTimelapse === true ? ShowcaseApi.timelapse(this.#api, this.#context.group.id) : Promise.resolve(null),
    ]);
    this.#loading = false;
    if (this.#destroyed) return;
    if (ready.status === 401 || HIDE.has(ready.reason)) {
      this.#stepAside();
      return;
    }
    const shown = this.#drawReady(ready);
    this.#drawTimelapse(shown && !NOTES[ready.reason] ? timelapse : null);
    if (!asked) return;
    if (shown) this.#motion?.Feedback?.done?.(button, this.#words.checked_done ?? '');
    else restore?.();
  }

  // ---- drawing ----

  #make(tag, className = '', text = null) {
    const element = this.#slot.ownerDocument.createElement(tag);
    if (className) element.className = className;
    if (text !== null && text !== undefined) element.textContent = String(text);
    return element;
  }

  #build() {
    const words = this.#words;
    this.#parts.body = this.#make('div', 'ocs__stack');
    this.#parts.status = this.#make('p', 'ocs__text', words.loading);
    this.#parts.status.setAttribute('role', 'status');
    this.#parts.body.appendChild(this.#parts.status);
    this.#parts.button = this.#make('button', 'ocs__btn small ocs__btn--press', words.check_again);
    this.#parts.button.type = 'button';
    this.#parts.button.dataset.readyCheck = '';
    this.#parts.button.addEventListener('click', () => this.#load({ asked: true }));
    this.#parts.checked = this.#make('small', 'ocs__text');
    this.#parts.foot = this.#make('div', 'ocs__links');
    if (!this.#hosted) {
      this.#slot.replaceChildren(this.#parts.body);
      return;
    }
    const title = this.#make('h4', 'ocs__section-title', words.title);
    title.dataset.readyTitle = '';
    title.setAttribute('id', this.#slot.getAttribute('aria-labelledby'));
    this.#slot.replaceChildren(title, this.#parts.body);
  }

  // The checklist, a note (no repo, private, not found, busy with nothing kept) or the failure. True when
  // the answer was drawn as a checklist or a note, false when it failed.
  #drawReady(answer) {
    const words = this.#words;
    const copy = !answer.ok && BUSY.has(answer.reason) ? ReadyAdvice.read(answer.data?.copy) : null;
    const checklist = answer.ok ? ReadyAdvice.read(answer.data) : copy;
    if (checklist) {
      this.#drawChecklist(checklist, copy ? fill(words.stale, { time: this.#time(answer.data?.asOf ?? checklist.asOf) }) : null);
      return true;
    }
    const note = NOTES[answer.reason] ?? (BUSY.has(answer.reason) ? 'busy' : null);
    if (note) {
      this.#show([this.#note(words[note])], note === 'busy');
      return true;
    }
    this.#showFailure();
    return false;
  }

  #note(text) {
    const note = this.#make('p', 'ocs__text', text);
    note.dataset.readyNote = '';
    return note;
  }

  // Puts the body's parts in, the foot (the check time and Check again) after them when asked.
  #show(parts, withFoot) {
    this.#checklist = null;
    this.#parts.board = null;
    this.#parts.foot.replaceChildren(this.#parts.button);
    this.#parts.button.classList.remove('ocs__banner-action');
    this.#parts.body.replaceChildren(...parts, ...(withFoot ? [this.#parts.foot] : []));
  }

  #showFailure() {
    const banner = this.#make('div', 'ocs__banner ocs__banner--bad');
    banner.setAttribute('role', 'alert');
    banner.appendChild(this.#make('p', 'ocs__banner-text', this.#words.failed));
    this.#parts.button.classList.add('ocs__banner-action');
    banner.appendChild(this.#parts.button);
    this.#checklist = null;
    this.#parts.board = null;
    this.#parts.body.replaceChildren(banner);
  }

  #drawChecklist(checklist, staleLine) {
    const words = this.#words;
    const before = this.#checklist;
    const parts = before && this.#parts.board ? this.#parts : this.#buildChecklist();
    const score = fill(words.score, checklist);
    if (!before) parts.score.textContent = score;
    else if (parts.score.textContent !== score && parts.score.getAttribute('aria-label') !== score) this.#flap(parts.score, score);
    parts.bar.setAttribute('value', String(checklist.passed));
    parts.bar.setAttribute('max', String(checklist.total));
    parts.bar.setAttribute('aria-label', fill(words.progress, checklist));
    const left = checklist.total - checklist.passed;
    parts.summary.textContent = left === 0 ? (words.all_ready ?? '') : fill(left === 1 ? words.to_fix_one : words.to_fix_many, { count: left });
    const now = checklist.items.find(item => !item.ok && !(item.id === 'checks' && item.detail.state === 'pending'))?.id ?? null;
    checklist.items.forEach(item => this.#drawRow(parts.rows.get(item.id), item, now, before?.items.find(old => old.id === item.id)));
    parts.stale.hidden = !staleLine;
    parts.stale.textContent = staleLine ?? '';
    this.#parts.checked.textContent = staleLine ? '' : fill(words.checked, { time: this.#time(checklist.asOf) });
    this.#parts.foot.replaceChildren(...(staleLine ? [] : [this.#parts.checked]), this.#parts.button);
    this.#parts.button.classList.remove('ocs__banner-action');
    this.#checklist = checklist;
  }

  #buildChecklist() {
    const words = this.#words;
    const readout = this.#make('dl', 'ocs__readout');
    const item = this.#make('div', 'ocs__readout-item');
    const score = this.#make('dd');
    item.append(this.#make('dt', '', words.score_label), score);
    readout.appendChild(item);
    const bar = this.#make('progress', 'ocs__progress');
    const summary = this.#make('p', 'ocs__text');
    summary.setAttribute('role', 'status');
    const stale = this.#make('p', 'ocs__text');
    const board = this.#make('ol', 'ocs__board');
    board.setAttribute('aria-label', words.title ?? '');
    const rows = new Map();
    ITEMS.forEach(id => {
      const row = this.#make('li', 'ocs__board-row');
      row.dataset.check = id;
      const status = this.#make('b', 'ocs__status-pill ocs__board-end');
      row.append(this.#make('strong', 'ocs__board-what'), this.#make('em', 'ocs__board-where'), status);
      rows.set(id, row);
      board.appendChild(row);
    });
    Object.assign(this.#parts, { score, bar, summary, stale, board, rows });
    this.#parts.body.replaceChildren(readout, bar, summary, stale, board, this.#parts.foot);
    return this.#parts;
  }

  #drawRow(row, item, now, before) {
    const { what, where, tone, status } = ReadyAdvice.row(item, this.#words);
    row.querySelector('.ocs__board-what').textContent = what;
    // An empty cell stays in its column, so the board's columns hold and every pill lines up at the end.
    row.querySelector('.ocs__board-where').textContent = where;
    const pill = row.querySelector('.ocs__status-pill');
    pill.className = `ocs__status-pill ocs__status-pill--${tone} ocs__board-end`;
    pill.textContent = status;
    row.classList.toggle('ocs__board-row--done', item.ok);
    row.classList.toggle('ocs__board-row--now', item.id === now);
    if (item.id === now) row.setAttribute('aria-current', 'step');
    else row.removeAttribute('aria-current');
    if (before && before.ok !== item.ok) {
      row.dataset.fresh = '';
      this.#timers.setTimeout(() => { delete row.dataset.fresh; }, FRESH_MS);
    }
  }

  #flap(element, text) {
    const { Flap, Motion } = this.#motion ?? {};
    if (!Flap || Motion?.reduced) element.textContent = text;
    else Flap.set(element, text, { unit: 'word', label: text });
  }

  #time(iso) {
    const at = Date.parse(iso);
    if (!Number.isFinite(at)) return '';
    return new Intl.DateTimeFormat(this.#context.locale, { timeZone: this.#context.timeZone, hour: 'numeric', minute: '2-digit' }).format(new Date(at));
  }

  // Built in public: drawn once per change of the team's counts, landing as it comes in.
  #drawTimelapse(answer) {
    const raw = answer?.ok ? answer.data : (BUSY.has(answer?.reason) ? answer?.data?.copy : null);
    const team = TimelapseModel.read(raw);
    if (!team) {
      this.#parts.timelapse?.remove();
      this.#parts.timelapse = null;
      this.#chartKey = null;
      return;
    }
    const key = JSON.stringify([team.since, team.weeks, team.commits, team.merged, team.partial]);
    if (key === this.#chartKey && this.#parts.timelapse) return;
    this.#chartKey = key;
    const words = this.#words;
    const block = this.#make('div', 'ocs__stack');
    block.dataset.readyTimelapse = '';
    block.appendChild(this.#make('h4', 'ocs__section-title', words.timelapse_title));
    if (team.commits === 0 || !team.weeks.length) {
      block.appendChild(this.#make('p', 'ocs__text', fill(words.timelapse_empty, { date: TimelapseModel.label(team.since, { locale: this.#context.locale }) })));
    } else {
      const { columns, axis, totals } = TimelapseChart.parts(this.#slot.ownerDocument, team, words, { locale: this.#context.locale, motion: this.#motion });
      block.append(columns, axis, totals);
      if (team.partial) block.appendChild(this.#make('p', 'ocs__text', words.timelapse_partial));
    }
    if (this.#parts.timelapse) this.#parts.timelapse.replaceWith(block);
    else this.#slot.appendChild(block);
    this.#parts.timelapse = block;
  }

  #destroy() {
    this.#destroyed = true;
    this.#watch?.disconnect();
    this.#watch = null;
    if (this.#hosted) this.#slot.remove();
    else this.#slot.replaceChildren();
  }
}
