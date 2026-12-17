import { HandoffApi } from './team-handoff.js';
import { TeamWriters } from './team-pulse.js';
import { TeamDates } from './team-records.js';

// The Team Room's Trimester (data/team_room_sections/trimester.yml): a capstone team's look back,
// drawn from the records the room already read, so it asks Spring nothing to show. Calls per week as
// ocs__bar-list rows (Monday to Sunday where the reader is, from the week of the first record to this
// one, the last 13 weeks at most), the totals as an ocs__readout (calls, time in calls, mentor hours
// counted from the calls made for one, reflections), and the calls, minutes, handoffs and
// reflections week by week on an ocs__tree timeline, oldest first, each linked to its chat line.
//
// The team's students and teachers get a Reflection box: Post reflection sends the words to Spring
// (POST /api/capstone/handoff/{id}/reflection), which puts "[[reflection]] <words>" in the team chat;
// the room reads the chat again and the reflection lands here and on the timeline. Everything people
// wrote is set as text. With calls off the section steps aside.

const WEEKS = 13; // a trimester, at most
const MAX_REFLECTION = 2000;
const RECORD_KIND = 'reflection';
const LOOK_BACK = new Set(['call:ended', 'minutes', 'handoff', 'reflection']);

const fill = (template, values) => String(template ?? '').replace(/\{(\w+)\}/g, (slot, name) => (Object.hasOwn(values, name) ? String(values[name]) : slot));

function make(tag, className = '', text = null) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== null) element.textContent = text;
  return element;
}

/**
 * Weeks as calendar dates: a week is the Monday (YYYY-MM-DD) it starts on where the reader is, and
 * the next week is seven calendar days on, so a week holds seven days when the clocks change.
 */
export class TrimesterWeeks {
  static weekOf(at, { timeZone } = {}) {
    return TrimesterWeeks.mondayOf(TeamDates.dayKey(at, { timeZone }));
  }

  static mondayOf(day) {
    const [year, month, date] = day.split('-').map(Number);
    const weekday = new Date(Date.UTC(year, month - 1, date)).getUTCDay(); // 0 is Sunday
    return TeamDates.addDays(day, -((weekday + 6) % 7));
  }

  /** The Mondays from one week to another, oldest first; the newest `limit` of them when given. */
  static mondays(first, last, limit = Infinity) {
    const weeks = [];
    for (let week = first; week <= last; week = TeamDates.addDays(week, 7)) weeks.push(week);
    return weeks.slice(Math.max(0, weeks.length - limit));
  }

  /** "Dec 14": a Monday's date, the same calendar day wherever the reader is. */
  static label(monday, { locale } = {}) {
    const [year, month, date] = monday.split('-').map(Number);
    return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', month: 'short', day: 'numeric' })
      .format(new Date(Date.UTC(year, month - 1, date, 12)));
  }

  /**
   * The trimester from the records: its weeks, oldest first ({ monday, calls, ms, entries }), and the
   * totals ({ calls, ms, mentorHours, reflections }) over those weeks.
   */
  static tally(records, { now = new Date(), timeZone, limit = WEEKS } = {}) {
    const entries = records?.entries ?? [];
    if (!entries.length) return { weeks: [], totals: { calls: 0, ms: 0, mentorHours: 0, reflections: 0 } };
    const last = TrimesterWeeks.weekOf(now, { timeZone });
    const first = TrimesterWeeks.weekOf(entries[0].at, { timeZone });
    const weeks = TrimesterWeeks.mondays(first <= last ? first : last, last, limit).map(monday => ({ monday, calls: 0, ms: 0, entries: [] }));
    const byMonday = new Map(weeks.map(week => [week.monday, week]));
    const totals = { calls: 0, ms: 0, mentorHours: 0, reflections: 0 };
    entries.forEach(entry => {
      const week = byMonday.get(TrimesterWeeks.weekOf(entry.at, { timeZone }));
      if (!week) return;
      const { kind } = entry.record;
      if (LOOK_BACK.has(kind)) week.entries.push(entry);
      if (kind === 'call:ended') {
        const { startedAt, endedAt, purpose } = entry.record.call;
        const ms = Math.max(0, endedAt - startedAt);
        week.calls += 1;
        week.ms += ms;
        totals.calls += 1;
        totals.ms += ms;
        if (purpose === 'board') totals.mentorHours += 1;
      }
      if (kind === 'reflection') totals.reflections += 1;
    });
    return { weeks, totals };
  }
}

/** TeamTrimester.mount(slot, context) → { update(state), destroy() } */
export class TeamTrimester {
  #slot;
  #context;
  #registration = null;
  #view; // the bars, totals and week list
  #reflect = null; // the Reflection box's nodes, for those who write
  #postBanner = null;
  #failure = null;
  #destroyed = false;

  constructor(slot, context) {
    this.#slot = slot;
    this.#context = context;
  }

  static mount(slot, context) {
    const section = new TeamTrimester(slot, context);
    section.#start();
    return section;
  }

  update(state = {}) {
    if (!this.#view) return;
    const { texts } = this.#context;
    if (state.records === null || state.records === undefined) {
      if (!this.#view.childNodes.length) this.#view.replaceChildren(make('p', 'ocs__text', texts.loading ?? ''));
      return;
    }
    if (state.records === false) {
      this.#view.replaceChildren(TeamTrimester.#makeBanner(texts.read_failed, texts.retry, () => this.#context.refresh?.()));
      return;
    }
    this.#draw(state.records);
  }

  destroy() {
    this.#destroyed = true;
    if (this.#registration && this.#context.RecordMarkers.registered(RECORD_KIND) === this.#registration) {
      this.#context.RecordMarkers.unregister(RECORD_KIND);
    }
    this.#slot.replaceChildren();
  }

  #start() {
    const { RecordMarkers, texts, viewer, group } = this.#context;
    // The timeline names the chat's [[reflection]] lines, wherever calls are.
    RecordMarkers.register(RECORD_KIND, { label: texts.record });
    this.#registration = RecordMarkers.registered(RECORD_KIND);
    if (!this.#context.callLink) {
      this.#context.hide(true);
      return;
    }
    // Blocks (the totals, the bars, the weeks, the Reflection box) sit further apart than a heading
    // from what it titles.
    const root = make('div', 'ocs__stack ocs__stack--wide');
    this.#view = make('div', 'ocs__stack ocs__stack--wide');
    root.appendChild(this.#view);
    if (TeamWriters.canWrite(viewer, group)) root.appendChild(this.#buildReflect());
    else root.appendChild(make('p', 'ocs__text', texts.read_only ?? ''));
    this.#slot.replaceChildren(root);
  }

  // ── The look back ──────────────────────────────────────────────────────────────────

  #draw(records) {
    const { texts, now, timeZone } = this.#context;
    const { weeks, totals } = TrimesterWeeks.tally(records, { now: now(), timeZone });
    if (!totals.calls && !weeks.some(week => week.entries.length)) {
      this.#view.replaceChildren(make('p', 'ocs__text', texts.empty ?? ''));
      return;
    }
    // The tab already says Trimester, so the totals need no heading of their own.
    this.#view.replaceChildren(
      this.#totals(totals),
      this.#titled(texts.weeks, this.#bars(weeks)),
      this.#titled(texts.by_week, this.#weekList(weeks)),
    );
  }

  // A heading kept with what it titles, so the stack's wider gap falls between blocks.
  #titled(words, body) {
    const block = make('div');
    block.append(make('h4', 'ocs__section-title', words ?? ''), body);
    return block;
  }

  #totals(totals) {
    const { texts, RecordMarkers } = this.#context;
    const time = totals.ms ? RecordMarkers.duration(new Date(0), new Date(totals.ms)) : texts.time_none;
    const readout = make('dl', 'ocs__readout');
    [[texts.calls, totals.calls], [texts.time, time], [texts.mentor_hours, totals.mentorHours], [texts.reflections, totals.reflections]]
      .forEach(([term, value]) => {
        const item = make('div', 'ocs__readout-item');
        item.append(make('dt', '', term ?? ''), make('dd', '', String(value)));
        readout.appendChild(item);
      });
    return readout;
  }

  #bars(weeks) {
    const { texts, locale, RecordMarkers } = this.#context;
    const most = Math.max(1, ...weeks.map(week => week.calls));
    const list = make('ul', 'ocs__bar-list');
    weeks.forEach(week => {
      const date = TrimesterWeeks.label(week.monday, { locale });
      const calls = week.calls === 0 ? texts.week_none : week.calls === 1 ? texts.week_one : fill(texts.week_many, { count: week.calls });
      const row = make('div', 'ocs__bar-row');
      const bar = make('progress', 'ocs__progress', calls);
      bar.setAttribute('max', String(most));
      bar.setAttribute('value', String(week.calls));
      bar.setAttribute('aria-label', fill(texts.week_bar, { calls: week.calls ? calls : fill(texts.week_many, { count: 0 }), date }));
      row.append(
        make('strong', 'ocs__bar-name', fill(texts.week_of, { date })),
        make('b', 'ocs__bar-value', calls ?? ''),
        make('em', 'ocs__bar-meta', week.ms ? RecordMarkers.duration(new Date(0), new Date(week.ms)) : ''),
        bar,
      );
      const item = make('li');
      item.appendChild(row);
      list.appendChild(item);
    });
    return list;
  }

  // The weeks that have records, oldest first, each record as the timeline draws one.
  #weekList(weeks) {
    const { texts, locale, timeZone, RecordMarkers, group, baseurl = '' } = this.#context;
    const list = make('ol', 'ocs__tree ocs__tree--timeline');
    list.setAttribute('aria-label', texts.by_week ?? '');
    const when = new Intl.DateTimeFormat(locale, { timeZone, weekday: 'short', hour: 'numeric', minute: '2-digit' });
    weeks.filter(week => week.entries.length).forEach(week => {
      const day = make('li', 'ocs__tree-day');
      const time = make('time', '', fill(texts.week_of, { date: TrimesterWeeks.label(week.monday, { locale }) }));
      time.setAttribute('datetime', week.monday);
      day.appendChild(time);
      list.appendChild(day);
      week.entries.forEach(entry => {
        const item = make('li', 'ocs__tree-item');
        item.dataset.record = entry.record.kind;
        const stamp = make('time', '', when.format(entry.at));
        stamp.setAttribute('datetime', entry.at.toISOString());
        if (entry.id) {
          const link = make('a');
          link.setAttribute('href', `${baseurl}/dm?group=${encodeURIComponent(group.id)}&message=${encodeURIComponent(entry.id)}`);
          link.appendChild(stamp);
          item.appendChild(link);
        } else {
          item.appendChild(stamp);
        }
        const call = entry.record.kind === 'call:ended';
        const label = call ? RecordMarkers.callLabel(entry.record) : RecordMarkers.labelOf(entry.record);
        const words = RecordMarkers.describe(entry.record);
        const rest = words.startsWith(label) ? words.slice(label.length) : ` · ${words}`;
        item.append(' ', make('strong', '', label), rest);
        if (!call && entry.author) item.append(` · ${entry.author}`);
        list.appendChild(item);
      });
    });
    return list;
  }

  // ── Reflecting ─────────────────────────────────────────────────────────────────────

  #buildReflect() {
    const { texts, group } = this.#context;
    const id = `team-trimester-${group.id}-reflection`;
    const block = make('div', 'ocs__stack');
    const field = make('div', 'ocs__field');
    const label = make('label', 'ocs__label', texts.reflect ?? '');
    label.setAttribute('for', id);
    const area = make('textarea', 'ocs__input');
    area.id = id;
    area.setAttribute('rows', '4');
    area.setAttribute('maxlength', String(MAX_REFLECTION));
    area.setAttribute('aria-describedby', `${id}-hint`);
    const hint = make('small', '', texts.reflect_hint ?? '');
    hint.id = `${id}-hint`;
    area.addEventListener('input', () => this.#clearFailure());
    field.append(label, area, hint);
    const actions = make('div', 'ocs__links');
    const post = make('button', 'ocs__btn accent fill ocs__btn--press', texts.post ?? '');
    post.setAttribute('type', 'button');
    post.addEventListener('click', () => this.#post());
    actions.appendChild(post);
    block.append(field, actions);
    this.#reflect = { block, field, area, post };
    return block;
  }

  async #post() {
    const { texts, api, group, motion } = this.#context;
    const { block, field, area, post } = this.#reflect;
    if (post.disabled) return;
    const words = area.value.trim();
    if (!words) return this.#fail(texts.write_first);
    if (words.length > MAX_REFLECTION) return this.#fail(texts.too_long);
    this.#hideBanner();
    const restore = motion.Feedback.pending(post, texts.posting);
    const answer = await HandoffApi.reflect(api, group.id, words);
    if (this.#destroyed) return;
    restore();
    if (answer.ok) {
      area.value = '';
      motion.Feedback.done(post, texts.posted);
      this.#context.refresh?.();
      return;
    }
    if (answer.reason === 'EMPTY_REFLECTION') return this.#fail(texts.write_first);
    if (answer.reason === 'REFLECTION_TOO_LONG') return this.#fail(texts.too_long);
    // The chat couldn't take it, or Spring didn't answer: the words stay to send again.
    const refused = answer.status === 403;
    this.#postBanner = TeamTrimester.#makeBanner(refused ? texts.read_only : texts.failed, texts.retry, refused ? null : () => this.#post());
    block.insertBefore(this.#postBanner, field);
    return undefined;
  }

  // A server error's banner (MOTION 7.3: no nudge), with Try again when trying again can help.
  static #makeBanner(words, again, retry) {
    const banner = make('div', 'ocs__banner ocs__banner--bad');
    banner.setAttribute('role', 'status');
    banner.appendChild(make('p', 'ocs__banner-text', words ?? ''));
    if (retry) {
      const button = make('button', 'ocs__btn small ocs__btn--press ocs__banner-action', again ?? '');
      button.setAttribute('type', 'button');
      button.addEventListener('click', () => {
        banner.remove();
        retry();
      });
      banner.appendChild(button);
    }
    return banner;
  }

  #fail(message) {
    const { field, area } = this.#reflect;
    this.#clearFailure();
    const { Feedback } = this.#context.motion;
    this.#failure = Feedback.failed(field, { message, field: area });
    Feedback.nudge(field);
  }

  #clearFailure() {
    this.#failure?.();
    this.#failure = null;
  }

  #hideBanner() {
    this.#postBanner?.remove();
    this.#postBanner = null;
  }
}
