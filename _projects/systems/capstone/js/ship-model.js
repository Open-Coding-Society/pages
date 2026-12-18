// What a ship moment says and when it shows (docs/github-showcase.md, MOTION-DIRECTION 5.10): plain
// functions over Spring's "ship" sections, shared by the call's banner (call-ship.js), the team's room TV
// (display-ship.js) and the classroom TV's pulse row (display-pulse.js). Spring's GitHubShipWatcher keeps
// one banner per 20 seconds per call and folds a burst into one ("2 pull requests merged"); here a page
// shows each new seq once and never replays an old one when it first reads the section. The words are the
// registry files'; a title is returned as the characters it is, for the page to set as text.

// The beats, [start, length] in ms (MOTION 5.10): the banner rises, its edge grows, the number flaps.
// Leaving (150ms) is the kit's. All three end before 600ms.
const BEATS = Object.freeze({ rise: Object.freeze([0, 240]), edge: Object.freeze([80, 200]), flap: Object.freeze([120, 280]) });
const KINDS = Object.freeze(['merge', 'push', 'checks']);
const HOLD = Object.freeze({ least: 2, most: 30, fallback: 6 }); // seconds; calls.github.ship-hold-seconds
const ROW = Object.freeze({ least: 10, most: 600, fallback: 60 }); // seconds; calls.github.ship-row-seconds
// A pull request, a commit list or a repo on github.com: the only links a moment opens.
const GITHUB = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.\-/]*)?$/;
const TEAM_MAX = 120;
const TEXT_MAX = 200;

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const count = value => (Number.isInteger(value) && value > 0 ? value : null);
const text = value => (typeof value === 'string' && value.trim() ? value.trim().slice(0, TEXT_MAX) : null);
const clamp = (value, { least, most, fallback }) => (Number.isFinite(value) ? Math.min(most, Math.max(least, value)) : fallback);

/** ShipModel.read(section), ShipModel.line(event, words), ShipModel.fresh(lastSeq, section)... */
export class ShipModel {
  static BEATS = BEATS;

  /** The room state's "ship" section ({seq, holdSeconds, banner, events}), checked, or null. */
  static read(section) {
    if (!isObject(section) || !Number.isInteger(section.seq)) return null;
    const events = (Array.isArray(section.events) ? section.events : []).map(ShipModel.event).filter(Boolean);
    return { seq: section.seq, holdSeconds: section.holdSeconds, banner: ShipModel.event(section.banner), events };
  }

  /** One moment, checked: {kind, count, number, title, url, branch, state, at}, or null. */
  static event(raw) {
    if (!isObject(raw) || !KINDS.includes(raw.kind)) return null;
    return {
      kind: raw.kind,
      count: count(raw.count) ?? 1,
      number: count(raw.number),
      title: text(raw.title),
      url: ShipModel.safeUrl(raw.url),
      branch: text(raw.branch),
      state: raw.state === 'passing' || raw.state === 'failing' ? raw.state : null,
      at: typeof raw.at === 'string' ? raw.at : null,
    };
  }

  /** The banner to show now: the section's, when its seq is new to this page (never on the first read). */
  static fresh(lastSeq, section) {
    if (!section || lastSeq === null || lastSeq === undefined || section.seq === lastSeq) return null;
    return section.banner;
  }

  /**
   * What a moment says: {lead, number, title, text}. A merge leads with "Merged", then its number and
   * title; a burst, a push and checks are one line with no number. text is the whole line, for a label.
   */
  static line(event, words = {}) {
    const fill = (template, values) => ShipModel.fill(template, values);
    if (event.kind === 'merge' && event.count > 1) return ShipModel.#only(fill(words.merges, { count: event.count }));
    if (event.kind === 'merge') {
      const number = event.number === null ? null : fill(words.number, { number: event.number });
      const parts = [words.merged, number, event.title].filter(part => typeof part === 'string' && part);
      return { lead: words.merged ?? '', number, title: event.title, text: parts.join(` ${words.separator ?? '·'} `) };
    }
    if (event.kind === 'push') {
      const template = event.count === 1 ? words.push_one : words.push_many;
      return ShipModel.#only(fill(template, { count: event.count, branch: event.branch ?? '' }));
    }
    return ShipModel.#only(event.state === 'passing' ? (words.checks_passing ?? '') : fill(words.checks_failing, { branch: event.branch ?? '' }));
  }

  static #only(lead) {
    return { lead, number: null, title: null, text: lead };
  }

  /** How long a banner holds: the section's holdSeconds, kept between 2 and 30 seconds. */
  static holdMs(section) {
    return clamp(section?.holdSeconds, HOLD) * 1000;
  }

  /** Which beats play: none under reduced motion, where the banner appears and goes still. */
  static beats({ reduced = false } = {}) {
    return { rise: !reduced, edge: !reduced, flap: !reduced };
  }

  /** A github.com link over https, or null: a moment never opens anything else. */
  static safeUrl(url) {
    return typeof url === 'string' && GITHUB.test(url) && !url.includes('..') ? url : null;
  }

  /**
   * The classroom TV's teams that shipped within calls.github.ship-row-seconds, from the feed's "ship"
   * section ({rowSeconds, teams: [{team, number, title, at}]}): team name to {number, title, at}, newest first.
   */
  static shippedTeams(feed) {
    const rows = new Map();
    if (feed?.kind !== 'paired') return rows;
    const teams = feed.sections?.ship?.teams;
    (Array.isArray(teams) ? teams : []).forEach(row => {
      const team = typeof row?.team === 'string' ? row.team.trim().slice(0, TEAM_MAX) : '';
      const number = count(row?.number);
      if (!team || number === null || rows.has(team)) return;
      rows.set(team, { number, title: text(row.title), at: typeof row.at === 'string' ? row.at : null });
    });
    return rows;
  }

  /** How long a team's row says SHIPPED: the section's rowSeconds, between 10 seconds and 10 minutes. */
  static rowMs(feed) {
    return clamp(feed?.sections?.ship?.rowSeconds, ROW) * 1000;
  }

  /** The pulse row's word ("SHIPPED · #42"), or null when the board has no word for it. */
  static rowWord(row, words = {}) {
    return typeof words.shipped === 'string' && words.shipped ? ShipModel.fill(words.shipped, { number: row.number }) : null;
  }

  static fill(template, values) {
    return String(template ?? '').replace(/\{(\w+)\}/g, (slot, name) => (Object.hasOwn(values, name) ? String(values[name]) : slot));
  }
}
