// What a team's brief says (Spring's GET /api/github/brief/{groupId}, docs/github-loop.md), read for the
// lobby's Previously on and the Repo tab: four chapters (Shipped, In review, From last time, Checks),
// the state a read ended in, and who has been on what. Pure: no DOM, no fetch. Everything it gives
// back is text a view puts in text nodes.

const DAY_MS = 86_400_000;
const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;
const CHECK_TONES = Object.freeze({ passing: 'good', failing: 'bad', pending: 'waiting', none: 'neutral' });
// The refusals a view says in its own way; anything else is a read that failed.
const STATES = Object.freeze({
  GITHUB_NO_REPO: 'no-repo',
  GITHUB_REPO_PRIVATE: 'private',
  GITHUB_NOT_FOUND: 'not-found',
  GITHUB_OFF: 'off',
  NOT_ON_THE_TEAM: 'hidden',
  NOT_A_MENTOR: 'hidden',
});

const list = value => (Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : []);
const count = value => (Number.isSafeInteger(value) && value > 0 ? value : 0);
const text = value => (typeof value === 'string' ? value : '');
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const fill = (template, values) => String(template ?? '').replace(/\{(\w+)\}/g, (slot, name) => (own(values, name) ? String(values[name]) : slot));

/** BriefModel.chapters(brief, words), BriefModel.outcome({ brief, error }), used like Java's Math. */
export class BriefModel {
  static CHAPTERS = Object.freeze(['shipped', 'review', 'actions', 'checks']);

  /**
   * The four chapters, in order: { id, term, figure, note, tone, items: [{ text, url, meta, tone }], news }.
   * figure is what flaps; note sits under it; news says the chapter holds something new since the brief's start.
   */
  static chapters(brief, words = {}) {
    const commits = count(brief?.commits?.count);
    const merged = list(brief?.pulls?.merged);
    const opened = list(brief?.pulls?.opened);
    const waiting = list(brief?.pulls?.waiting);
    const actions = list(brief?.actions).filter(action => action.issue && typeof action.issue === 'object');
    const closed = actions.filter(action => action.issue.state === 'closed').length;
    const checks = brief?.checks && typeof brief.checks === 'object' ? brief.checks : {};
    const state = own(CHECK_TONES, checks.state) ? checks.state : 'none';
    return [
      {
        id: 'shipped',
        term: words.shipped,
        figure: String(merged.length),
        note: merged.length || commits ? BriefModel.commitsWords(commits, words) : words.merged_none,
        tone: null,
        items: merged.map(pull => BriefModel.pullItem(pull, '')),
        news: merged.length > 0 || commits > 0,
      },
      {
        id: 'review',
        term: words.in_review,
        figure: String(waiting.length),
        note: waiting.length ? '' : words.waiting_none,
        tone: null,
        items: waiting.map(pull => BriefModel.pullItem(pull, BriefModel.age(pull.days, words))),
        news: waiting.length > 0 || opened.length > 0,
      },
      {
        id: 'actions',
        term: words.from_last_time,
        figure: actions.length ? fill(words.actions_of, { closed, total: actions.length }) : '0',
        note: actions.length ? words.actions_closed : words.actions_none,
        tone: null,
        items: actions.map(({ issue }) => ({
          text: `#${count(issue.number)} ${text(issue.title)}`,
          url: text(issue.url),
          meta: issue.state === 'closed' ? words.issue_closed : words.issue_open,
          tone: issue.state === 'closed' ? 'good' : 'neutral',
        })),
        news: closed > 0,
      },
      {
        id: 'checks',
        term: words.checks,
        figure: words[`checks_${state}`] ?? state,
        note: '',
        tone: CHECK_TONES[state],
        items: (Array.isArray(checks.failing) ? checks.failing : []).filter(name => typeof name === 'string' && name)
          .map(name => ({ text: name, url: '', meta: '', tone: null })),
        news: state === 'failing',
      },
    ];
  }

  /** The chapter whose edge grows when the brief arrives: the first with something new, or null. */
  static edge(chapters) {
    return chapters.find(chapter => chapter.news)?.id ?? null;
  }

  /** Nothing new since the brief's start: no commits, merges, new pull requests or issue changes. */
  static isQuiet(brief) {
    return count(brief?.commits?.count) === 0 && !list(brief?.pulls?.merged).length && !list(brief?.pulls?.opened).length
      && count(brief?.issues?.closed) === 0 && count(brief?.issues?.opened) === 0;
  }

  /** Quiet, and nothing standing either: no pull request waits, no action item, no failing check. */
  static isEmpty(brief) {
    return BriefModel.isQuiet(brief) && !list(brief?.pulls?.waiting).length && !list(brief?.actions).length
      && !(brief?.checks?.state === 'failing' || brief?.checks?.state === 'pending');
  }

  /**
   * The state a read ended in: filled, quiet, stale (GitHub busy or out of reach, with the last copy),
   * no-repo, private, not-found, off, hidden (not this person's to see) or failed.
   * @returns {{state: string, reason: string|null, brief: object|null, asOf: string|null, retryAfter: number|null}}
   */
  static outcome({ brief = null, error = null } = {}) {
    if (!error) {
      return { state: BriefModel.isQuiet(brief) ? 'quiet' : 'filled', reason: null, brief, asOf: typeof brief?.asOf === 'string' ? brief.asOf : null, retryAfter: null };
    }
    const reason = typeof error.reason === 'string' ? error.reason : null;
    const retryAfter = Number.isFinite(error.retryAfter) ? error.retryAfter : null;
    if (error.copy && typeof error.copy === 'object') {
      return { state: 'stale', reason, brief: { ...error.copy, stale: true }, asOf: typeof error.asOf === 'string' ? error.asOf : null, retryAfter };
    }
    if (reason && own(STATES, reason)) return { state: STATES[reason], reason, brief: null, asOf: null, retryAfter };
    if (error.status === 401 || error.status === 403) return { state: 'hidden', reason, brief: null, asOf: null, retryAfter };
    return { state: 'failed', reason, brief: null, asOf: null, retryAfter };
  }

  /** "Tuesday" within the last week, else "Dec 2", in the reader's time zone; '' for no time. */
  static sinceWords(iso, { now = () => new Date(), locale = 'en-US', timeZone } = {}) {
    const at = new Date(iso);
    if (typeof iso !== 'string' || Number.isNaN(at.getTime())) return '';
    const within = now().getTime() - at.getTime() < 6 * DAY_MS;
    return new Intl.DateTimeFormat(locale, within ? { weekday: 'long', timeZone } : { month: 'short', day: 'numeric', timeZone }).format(at);
  }

  /** Who has been on what: each GitHub login with its commit count and recent first lines, busiest first. */
  static people(brief) {
    return list(brief?.commits?.authors)
      .filter(author => typeof author.login === 'string' && LOGIN.test(author.login))
      .map(author => ({
        login: author.login,
        count: count(author.count),
        recent: (Array.isArray(author.recent) ? author.recent : []).filter(line => typeof line === 'string' && line),
      }))
      .sort((a, b) => b.count - a.count || a.login.localeCompare(b.login));
  }

  /** "1 commit" or "6 commits". */
  static commitsWords(commits, words) {
    return commits === 1 ? words.commits_one : fill(words.commits, { count: commits });
  }

  /** "Today", "1 day" or "16 days". */
  static age(days, words) {
    const value = count(days);
    if (value === 0) return words.today;
    return value === 1 ? words.day_one : fill(words.days, { days: value });
  }

  static pullItem(pull, meta) {
    return { text: `#${count(pull.number)} ${text(pull.title)}`, url: text(pull.url), meta, tone: null };
  }

  /** Whether a word is shaped like a GitHub login (letters, numbers and single inner dashes, up to 39). */
  static isLogin(value) {
    return typeof value === 'string' && LOGIN.test(value);
  }
}
