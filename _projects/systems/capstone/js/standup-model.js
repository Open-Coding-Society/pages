// A student's standup for the team's call (docs/github-loop.md), drafted from their own commits in the
// team's brief, and the mentor's board of the standups posted since the team's last call. A standup is
// three record lines in the team chat, "[[standup]] Did: …", "[[standup]] Next: …" and
// "[[standup]] Blocked: …": the chat's author is the person, so no name goes in the words. Pure: no
// DOM, no fetch; the words are put in text nodes by the panel and escaped into the chat's HTML here.

const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;
const KIND = 'standup';
const FIELDS = Object.freeze(['did', 'next', 'blocked']);
const DAY_MS = 86_400_000;
const MAX = 500; // a line's words; Spring's chat keeps far more, a standup line stays readable
const ESCAPES = Object.freeze({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' });
const ENTITIES = Object.freeze({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' });

const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const oneLine = text => String(text ?? '').replace(/\s+/g, ' ').trim();
const escapeHtml = text => text.replace(/[&<>"]/g, character => ESCAPES[character]);
const sameLogin = (a, b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();
const authorsOf = brief => (Array.isArray(brief?.commits?.authors) ? brief.commits.authors : [])
  .filter(author => author && typeof author.login === 'string' && LOGIN.test(author.login));

/** StandupModel.prefill(brief, login), StandupModel.lines(fields, words), used like Java's Math. */
export class StandupModel {
  static KIND = KIND;
  static FIELDS = FIELDS;
  static MAX = MAX;

  /** The person's GitHub login when their uid is login-shaped and among the authors, as GitHub spells it. */
  static loginFromUid(uid, authors) {
    if (typeof uid !== 'string' || !LOGIN.test(uid)) return null;
    const author = (Array.isArray(authors) ? authors : []).find(candidate => sameLogin(candidate?.login, uid));
    return author && LOGIN.test(author.login) ? author.login : null;
  }

  /**
   * Who the person is on GitHub: a login they picked in this browser, else their uid when the brief
   * knows it, else nobody yet, with the brief's authors to choose from.
   * @returns {{login: string|null, source: 'stored'|'uid'|null, choices: string[]}}
   */
  static pick({ uid, authors, stored }) {
    const choices = (Array.isArray(authors) ? authors : []).map(author => author?.login).filter(login => typeof login === 'string' && LOGIN.test(login));
    if (typeof stored === 'string' && LOGIN.test(stored)) return { login: stored, source: 'stored', choices };
    const login = StandupModel.loginFromUid(uid, authors);
    return login ? { login, source: 'uid', choices } : { login: null, source: null, choices };
  }

  /**
   * What the standup starts with: Did is the person's own commits' first lines, Next the team's open
   * action items. commits is how many the person made since the brief's start.
   */
  static prefill(brief, login) {
    const author = authorsOf(brief).find(candidate => sameLogin(candidate.login, login));
    const did = (Array.isArray(author?.recent) ? author.recent : []).filter(line => typeof line === 'string' && line.trim()).map(oneLine).join('; ');
    const next = (Array.isArray(brief?.actions) ? brief.actions : [])
      .filter(action => action?.issue?.state === 'open' && typeof action.issue.title === 'string' && action.issue.title.trim())
      .map(action => oneLine(action.issue.title)).join('; ');
    return { did, next, commits: Number.isSafeInteger(author?.count) && author.count > 0 ? author.count : 0 };
  }

  /** Which field stops a Post: 'did' or 'next' when empty or too long, 'blocked' when too long, else null. */
  static problem({ did = '', next = '', blocked = '' } = {}) {
    const words = { did: oneLine(did), next: oneLine(next), blocked: oneLine(blocked) };
    if (!words.did || words.did.length > MAX) return 'did';
    if (!words.next || words.next.length > MAX) return 'next';
    if (words.blocked.length > MAX) return 'blocked';
    return null;
  }

  /** The record lines Post sends, in order, each one message: Blocked only when there is something. */
  static lines(fields, words = {}) {
    return FIELDS.map(field => ({ field, text: oneLine(fields?.[field]) }))
      .filter(({ field, text }) => text || field !== 'blocked')
      .map(({ field, text }) => `[[${KIND}]] ${escapeHtml(`${StandupModel.label(field, words)}: ${text}`)}`);
  }

  /** A standup line's body ("Did: …", as RecordMarkers gives it) as { field, text }, or null. */
  static parse(body, words = {}) {
    const plain = StandupModel.plain(body);
    const colon = plain.indexOf(': ');
    if (colon < 1) return null;
    const label = plain.slice(0, colon);
    const field = FIELDS.find(candidate => StandupModel.label(candidate, words) === label);
    return field ? { field, text: plain.slice(colon + 2).trim() } : null;
  }

  /** Where the board starts: the end of the team's last call (from its record), else a day ago. */
  static boardSince(messages, { RecordMarkers, groupId, now = () => new Date() }) {
    let since = null;
    (Array.isArray(messages) ? messages : []).forEach(raw => {
      const record = RecordMarkers.parse(raw?.message);
      if (record?.kind !== 'call:ended' || record.call?.contextType !== 'GROUP' || record.call.contextKey !== String(groupId)) return;
      const ended = record.call.endedAt;
      if (ended instanceof Date && (!since || ended > since)) since = ended;
    });
    return since ?? new Date(now().getTime() - DAY_MS);
  }

  /**
   * One row per person who posted a standup after since: { author, did, next, blocked, at }, each field
   * their newest line. Rows with something blocked come first, then the newest standups.
   */
  static board(messages, { RecordMarkers, since, words = {} }) {
    const rows = new Map();
    (Array.isArray(messages) ? messages : [])
      .map(raw => ({ raw, at: new Date(raw?.date) }))
      .filter(({ at }) => !Number.isNaN(at.getTime()) && (!since || at > since))
      .sort((a, b) => a.at - b.at)
      .forEach(({ raw, at }) => {
        const record = RecordMarkers.parse(raw.message);
        if (record?.kind !== KIND || typeof raw.author !== 'string' || !raw.author) return;
        const line = StandupModel.parse(record.body, words);
        if (!line) return;
        const row = rows.get(raw.author) ?? { author: raw.author, did: '', next: '', blocked: '', at };
        row[line.field] = line.text;
        row.at = at;
        rows.set(raw.author, row);
      });
    return [...rows.values()].sort((a, b) => Number(Boolean(b.blocked)) - Number(Boolean(a.blocked)) || b.at - a.at);
  }

  /** A field's label in the record line: the words' did_label, next_label or blocked_label. */
  static label(field, words = {}) {
    const fallback = { did: 'Did', next: 'Next', blocked: 'Blocked' }[field];
    const label = words[`${field}_label`];
    return typeof label === 'string' && label.trim() ? oneLine(label).replace(/:/g, '') : fallback;
  }

  // A chat body as its words: tags dropped and entities read (the result only ever goes in a text node).
  static plain(body) {
    return String(body ?? '')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]*>/g, '')
      .replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]+);/gi, (entity, name) => {
        if (name[0] === '#') {
          const code = name[1].toLowerCase() === 'x' ? Number.parseInt(name.slice(2), 16) : Number.parseInt(name.slice(1), 10);
          return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
        }
        return own(ENTITIES, name.toLowerCase()) ? ENTITIES[name.toLowerCase()] : entity;
      })
      .replace(/\s+/g, ' ')
      .trim();
  }
}
