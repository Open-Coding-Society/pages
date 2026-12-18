// A mentor call's Next steps lines as GitHub issues (docs/github-loop.md). OCS never writes to GitHub:
// Open as issue opens GitHub's own new-issue page filled in, and the student submits it. The body
// links back to the minutes on the team room and ends with a marker, and nothing else, so no name
// goes to GitHub. Spring's brief finds the marker in the issues it already reads and maps the
// line's key to its issue, which is how the line comes back checked (#12 · closed).
//
// A line's key is the first 10 hex characters of SHA-256 of "<minutes record id>:<line index>:<text>",
// computed in the browser, so every view of the line (the agenda, the team room) agrees. Calls' agenda
// builds the same issues (js/call-agenda-issues.js); calls' tests/fixtures/action_issues.json holds both
// to one answer.

const KEY = /^[0-9a-f]{10}$/;
const OWNER = '[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})';
const NAME = '[A-Za-z0-9._-]{1,100}';
const REPO = new RegExp(`^(${OWNER})/(${NAME})$`);
const TITLE_MAX = 256;
const encoder = new TextEncoder();

const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const fill = (template, values) => String(template ?? '').replace(/\{(\w+)\}/g, (slot, name) => (own(values, name) ? String(values[name]) : slot));

/** ActionIssues.key(recordId, index, text), ActionIssues.url(repo, {title, body}), used like Java's Math. */
export class ActionIssues {
  static TITLE_MAX = TITLE_MAX;

  /** The line's key: 10 hex characters of SHA-256 of "<record id>:<index>:<text>". */
  static async key(recordId, index, text, { subtle = globalThis.crypto?.subtle } = {}) {
    if (!subtle) throw new TypeError('ActionIssues.key needs the browser\'s crypto.subtle (a secure page)');
    const digest = await subtle.digest('SHA-256', encoder.encode(`${recordId}:${index}:${text}`));
    return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('').slice(0, 10);
  }

  /** The marker Spring scans the team's issue bodies for (ActionMarkers). */
  static marker(groupId, key) {
    if (!Number.isSafeInteger(Number(groupId)) || Number(groupId) < 1) throw new TypeError(`ActionIssues.marker: ${String(groupId)} is not a group id`);
    if (!KEY.test(String(key))) throw new TypeError(`ActionIssues.marker: ${String(key)} is not a line's key`);
    return `<!-- ocs-action:${Number(groupId)}:${key} -->`;
  }

  /** The issue's title: the line, trimmed and cut to 256 characters (as a person counts them). */
  static title(text) {
    return [...String(text ?? '').trim()].slice(0, TITLE_MAX).join('');
  }

  /**
   * The issue's body: the template's words ("From the mentor call on {date}: {link}"), a blank line, the
   * marker. date is when the minutes were posted, shown as "Dec 17" in the team's time zone.
   */
  static body({ template, date, link, groupId, key, locale = 'en-US', timeZone }) {
    const day = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', timeZone }).format(date);
    return `${fill(template, { date: day, link })}\n\n${ActionIssues.marker(groupId, key)}`;
  }

  /** GitHub's new-issue page for the repo, filled in; null when the repo isn't exactly owner/name. */
  static url(repo, { title, body }) {
    const match = typeof repo === 'string' ? REPO.exec(repo) : null;
    if (!match || match[2] === '.' || match[2].includes('..')) return null;
    const query = new URLSearchParams({ title: ActionIssues.title(title), body: String(body ?? '') });
    return `https://github.com/${match[1]}/${match[2]}/issues/new?${query}`;
  }

  /**
   * The minutes' entry on the team room timeline (team-timeline.js gives each record the id
   * team-record-<message id>): the team's page from /capstone/teams.json, on this site; null otherwise.
   */
  static recordLink({ origin, baseurl = '', teamUrl, recordId }) {
    if (typeof teamUrl !== 'string' || !teamUrl.startsWith('/') || teamUrl.startsWith('//') || !/^[A-Za-z0-9_-]{1,64}$/.test(String(recordId))) return null;
    const path = teamUrl.split('#')[0];
    return `${origin}${baseurl}${path}#team-record-${recordId}`;
  }

  /** The minutes' Next steps lines: [{ index, text }], index counted among all the minutes' lines. */
  static nextSteps(lines, label) {
    return (Array.isArray(lines) ? lines : [])
      .map((line, index) => ({ index, label: line?.label, text: typeof line?.text === 'string' ? line.text : '' }))
      .filter(line => line.label === label && line.text)
      .map(({ index, text }) => ({ index, text }));
  }

  /** The brief's actions as key -> issue ({ number, title, state, url }). */
  static byKey(actions) {
    const issues = new Map();
    (Array.isArray(actions) ? actions : []).forEach(action => {
      const issue = action?.issue;
      if (!KEY.test(String(action?.key)) || !issue || !Number.isSafeInteger(issue.number) || issue.number < 1) return;
      issues.set(action.key, issue);
    });
    return issues;
  }

  /** An issue as its chip: "#12 · closed" in the good tone, or "#12 · open". */
  static chip(issue, words) {
    const closed = issue?.state === 'closed';
    return {
      text: fill(words.chip, { number: issue?.number ?? '', state: closed ? words.issue_closed : words.issue_open }),
      tone: closed ? 'good' : 'neutral',
    };
  }
}
