// Built in public (docs/github-showcase.md): a team's commits week by week since the term began, as
// plain functions shared by the classroom TV's slide (display-timelapse.js) and the team room's Ready tab
// (team-ready.js). Spring answers a team's history with weeks as {start, commits}
// (GET /api/github/timelapse/{groupId}) and a TV's slide with weeks as counts from `from` (the feed's
// "timelapse" section); both read into {team, since, weeks: [{start, commits}], commits, merged, partial,
// stale}. Dates are calendar days (YYYY-MM-DD, weeks start on Monday in the school's time zone), so
// they are counted and shown as dates, never as instants that a time zone could move a day.

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_WEEKS = 60; // GitHubTimelapseWeeks.MAX_WEEKS in Spring
const TEAM_MAX = 120;
// [start, length] in ms: the bars land in one move ($motion-reveal), then the totals flap ($motion-flap).
// [start, length] in ms from the chart's start: the bars land in one move, the totals flap as they finish.
// enter: a TV slide comes in with the grammar's ocs__enter ($transition-base) before its chart starts.
const BEATS = Object.freeze({ enter: 200, land: Object.freeze([0, 600]), flap: Object.freeze([600, 280]) });

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const count = value => (Number.isInteger(value) && value >= 0 ? value : null);
const day = value => (typeof value === 'string' && DAY.test(value) && !Number.isNaN(Date.parse(`${value}T12:00:00Z`)) ? value : null);

/** TimelapseModel.read(raw), TimelapseModel.bars(weeks), TimelapseModel.slideTeams(feed)... */
export class TimelapseModel {
  static BEATS = BEATS;

  /** A team's history from either answer, or null when it isn't one. */
  static read(raw) {
    if (!isObject(raw) || !Array.isArray(raw.weeks)) return null;
    const since = day(raw.since);
    const commits = count(raw.commits);
    const merged = count(raw.merged ?? 0);
    if (!since || commits === null || merged === null) return null;
    const from = day(raw.from) ?? since;
    const weeks = [];
    for (const [index, week] of raw.weeks.entries()) {
      const read = TimelapseModel.#week(week, from, index);
      if (!read) return null;
      weeks.push(read);
    }
    return {
      team: typeof raw.team === 'string' ? raw.team.trim().slice(0, TEAM_MAX) : '',
      since,
      weeks: weeks.slice(Math.max(0, weeks.length - MAX_WEEKS)),
      commits,
      merged,
      partial: raw.partial === true,
      stale: raw.stale === true,
      asOf: typeof raw.asOf === 'string' ? raw.asOf : null,
    };
  }

  // A week is {start, commits} (a team's history) or a count, week `index` after `from` (a TV's slide).
  static #week(week, from, index) {
    if (count(week) !== null) return { start: TimelapseModel.addDays(from, 7 * index), commits: week };
    if (!isObject(week) || !day(week.start) || count(week.commits) === null) return null;
    return { start: week.start, commits: week.commits };
  }

  /** Each week with its share of the busiest one (0 to 1), which the grammar draws as the bar's height. */
  static bars(weeks) {
    const most = Math.max(0, ...weeks.map(week => week.commits));
    return weeks.map(week => ({ ...week, value: most ? Math.round((week.commits / most) * 1000) / 1000 : 0 }));
  }

  /** The words for one team: its totals' names, the chart's name, and its first and last weeks. */
  static words(team, words = {}, { locale } = {}) {
    const date = TimelapseModel.label(team.since, { locale });
    const fill = (template, values) => TimelapseModel.fill(template, values);
    return {
      commits: fill(words.commits, { date }),
      merged: fill(words.merged, {}),
      chart: fill(words.weeks, { date }),
      first: team.weeks.length ? TimelapseModel.label(team.weeks[0].start, { locale }) : '',
      last: team.weeks.length ? TimelapseModel.label(team.weeks[team.weeks.length - 1].start, { locale }) : '',
    };
  }

  /** One bar's name: "16 in the week of Sep 14". */
  static barLabel(week, words = {}, { locale } = {}) {
    return TimelapseModel.fill(words.week_bar, { count: week.commits, date: TimelapseModel.label(week.start, { locale }) });
  }

  /** "Sep 2": a calendar day, the same day wherever the reader is. */
  static label(date, { locale } = {}) {
    const [year, month, dayOfMonth] = date.split('-').map(Number);
    return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', month: 'short', day: 'numeric' })
      .format(new Date(Date.UTC(year, month - 1, dayOfMonth, 12)));
  }

  /** The calendar day `days` after `date`, both YYYY-MM-DD. */
  static addDays(date, days) {
    const [year, month, dayOfMonth] = date.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, dayOfMonth + days, 12)).toISOString().slice(0, 10);
  }

  /**
   * The classroom TV's teams, in Spring's order: each with a name and at least one commit, since an empty
   * chart on the classroom's screen says nothing a team would want said.
   */
  static slideTeams(feed) {
    if (feed?.kind !== 'paired') return [];
    const teams = feed.sections?.timelapse?.teams;
    return (Array.isArray(teams) ? teams : []).map(TimelapseModel.read).filter(team => team && team.team && team.commits > 0);
  }

  /** Which beats play: none under reduced motion, where the chart and its totals are simply there. */
  static beats({ reduced = false } = {}) {
    return { land: !reduced, flap: !reduced };
  }

  /** The team after `index` in a list of `length`, from the first again after the last. */
  static next(index, length) {
    if (length <= 0) return -1;
    return index + 1 >= length || index < -1 ? 0 : index + 1;
  }

  /** A registry file's seconds, kept between least and most. */
  static seconds(value, { least, most, fallback }) {
    return Number.isFinite(value) ? Math.min(most, Math.max(least, value)) : fallback;
  }

  static fill(template, values) {
    return String(template ?? '').replace(/\{(\w+)\}/g, (slot, name) => (Object.hasOwn(values, name) ? String(values[name]) : slot));
  }
}
