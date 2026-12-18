// The agenda's Next steps as GitHub issues (docs/mentor-hour.md, "Next steps on GitHub"). Once the
// minutes are posted, the agenda reads them back from the team chat (their id is the record's) and
// each Next steps line gets "Not on GitHub yet · Open as issue": a link to GitHub's own new-issue
// page, filled in, that the student submits. OCS never writes to GitHub. The body links back to the
// minutes (the team room, or Messages for a team without one) and ends with a marker Spring's brief
// finds, so the team room and the next call's Previously on show the line as #12 · open, then closed.
//
// Capstone's team room builds the same issues (its js/action-issues.js); a calls module never imports
// another system, so the key, title, body and link are built here too and tests/fixtures/
// action_issues.json holds both to one answer.
import { CallChatReader } from './call-chat-reader.js';
import { CallDom } from './call-dom.js';
import { CallEnding } from './call-ending.js';
import { CallGitHub } from './call-github.js';

const KEY = /^[0-9a-f]{10}$/;
const OWNER = '[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})';
const NAME = '[A-Za-z0-9._-]{1,100}';
const REPO = new RegExp(`^(${OWNER})/(${NAME})$`);
const RECORD_ID = /^[A-Za-z0-9_-]{1,64}$/;
const TITLE_MAX = 256;
// Minutes read back after a post are the ones just posted, not an older call's (with room for a
// browser clock that's off).
const FRESH_MS = 6 * 60 * 60_000;
const encoder = new TextEncoder();

const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const fill = (template, values) => String(template ?? '').replace(/\{(\w+)\}/g, (slot, name) => (own(values, name) ? String(values[name]) : slot));

/** const issues = new CallAgendaIssues({context, words, label}); card.append(issues.element); await issues.posted(). */
export class CallAgendaIssues {
  static TITLE_MAX = TITLE_MAX;

  /** The line's key: 10 hex characters of SHA-256 of "<record id>:<index>:<text>". */
  static async key(recordId, index, text, { subtle = globalThis.crypto?.subtle } = {}) {
    if (!subtle) throw new TypeError('CallAgendaIssues.key needs the browser\'s crypto.subtle (a secure page)');
    const digest = await subtle.digest('SHA-256', encoder.encode(`${recordId}:${index}:${text}`));
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('').slice(0, 10);
  }

  static marker(groupId, key) {
    if (!Number.isSafeInteger(Number(groupId)) || Number(groupId) < 1 || !KEY.test(String(key))) throw new TypeError('CallAgendaIssues.marker: a group id and a line\'s key');
    return `<!-- ocs-action:${Number(groupId)}:${key} -->`;
  }

  /** The issue's title: the line, trimmed and cut to 256 characters (as a person counts them). */
  static title(text) {
    return [...String(text ?? '').trim()].slice(0, TITLE_MAX).join('');
  }

  /** "From the mentor call on Dec 17: <link>", a blank line, and the marker: no names. */
  static body({ template, date, link, groupId, key, locale = 'en-US', timeZone }) {
    const day = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', timeZone }).format(date);
    return `${fill(template, { date: day, link })}\n\n${CallAgendaIssues.marker(groupId, key)}`;
  }

  /** GitHub's new-issue page for a repo, filled in; null for anything that isn't owner/name. */
  static url(repo, { title, body }) {
    const match = typeof repo === 'string' ? REPO.exec(repo) : null;
    if (!match || match[2] === '.' || match[2].includes('..')) return null;
    const query = new URLSearchParams({ title: CallAgendaIssues.title(title), body: String(body ?? '') });
    return `https://github.com/${match[1]}/${match[2]}/issues/new?${query}`;
  }

  /** The minutes on the team room: its page (teams.json's url, site-relative) at #team-record-<id>. */
  static recordLink({ origin, baseurl = '', teamUrl, recordId }) {
    if (typeof teamUrl !== 'string' || !teamUrl.startsWith('/') || teamUrl.startsWith('//') || !RECORD_ID.test(String(recordId))) return null;
    return `${origin}${baseurl}${teamUrl.split('#')[0]}#team-record-${recordId}`;
  }

  /** The minutes in Messages, for a team without a team room. */
  static chatLink({ origin, baseurl = '', groupId, recordId }) {
    if (!Number.isSafeInteger(Number(groupId)) || Number(groupId) < 1 || !RECORD_ID.test(String(recordId))) return null;
    return `${origin}${baseurl}/dm?group=${Number(groupId)}&message=${encodeURIComponent(recordId)}`;
  }

  /** A minutes' lines with the Next steps label: [{index, text}], index counted among all lines. */
  static nextSteps(lines, label) {
    return (Array.isArray(lines) ? lines : [])
      .map((line, index) => ({ index, label: line?.label, text: typeof line?.text === 'string' ? line.text : '' }))
      .filter((line) => line.label === label && line.text)
      .map(({ index, text }) => ({ index, text }));
  }

  constructor({ context, words = {}, label, locale = 'en-US', timeZone, now = () => Date.now() }) {
    this.context = context;
    this.words = words;
    this.label = label;
    this.locale = locale;
    this.timeZone = timeZone;
    this.now = now;
    this.destroyed = false;
    this.element = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call': 'agenda-issues' } });
    this.element.hidden = true;
  }

  /** Whether the GitHub loop is on: the kit (github) and the brief (githubBrief). */
  on() {
    const settings = this.context.settings;
    return CallGitHub.on(settings) && settings?.value?.('githubBrief') === true;
  }

  /** The minutes were posted: read them back and offer each Next steps line as an issue. */
  async posted() {
    if (!this.on() || !this.context.records?.RecordMarkers) return;
    const { api, room, records } = this.context;
    const groupId = Number(room?.contextKey);
    let minutes;
    try {
      ({ minutes } = await CallChatReader.read(api, { groupId, RecordMarkers: records.RecordMarkers }));
    } catch (error) {
      this.context.warn?.('Calls: the posted minutes couldn\'t be read back for their Next steps', error);
      return;
    }
    const lines = minutes && this.now() - minutes.at.getTime() < FRESH_MS ? CallAgendaIssues.nextSteps(minutes.lines, this.label) : [];
    if (!lines.length || this.destroyed) return;
    let repo;
    try {
      repo = (await CallGitHub.get(`/repo/${groupId}`, {}, this.context))?.repo;
    } catch (error) {
      if (error?.reason === 'GITHUB_NO_REPO') return this.show([this.row('no-repo', this.words.issues_no_repo)]);
      if (error?.reason === 'GITHUB_OFF' || error?.status === 401 || error?.status === 403) return undefined;
      repo = error?.copy?.repo;
      if (!repo) return this.show([], { failed: true });
    }
    const teamUrl = await CallEnding.teamRoom({ teamsUrl: this.context.links?.teams, room, fetch: this.context.siteFetch });
    const where = { origin: this.context.origin ?? '', baseurl: this.context.baseurl ?? '', recordId: minutes.id };
    const link = (teamUrl && CallAgendaIssues.recordLink({ ...where, teamUrl })) || CallAgendaIssues.chatLink({ ...where, groupId });
    if (!link) return undefined;
    const rows = await Promise.all(lines.map(async (line) => {
      const key = await CallAgendaIssues.key(minutes.id, line.index, line.text);
      const body = CallAgendaIssues.body({ template: this.words.issue_body, date: minutes.at, link, groupId, key, locale: this.locale, timeZone: this.timeZone });
      return this.lineRow(line, CallAgendaIssues.url(repo, { title: line.text, body }));
    }));
    return this.show(rows);
  }

  show(rows, { failed = false } = {}) {
    if (this.destroyed) return;
    const heading = CallDom.el('h4', 'ocs__section-title', { text: this.words.issues_title });
    const parts = [heading];
    if (rows.length) {
      const list = CallDom.el('ul', 'ocs__tree ocs__tree--timeline', { attrs: { 'aria-label': this.label } });
      list.append(...rows);
      parts.push(list);
    }
    if (failed) parts.push(CallDom.el('p', 'ocs__text', { text: this.words.issues_failed, attrs: { 'data-call': 'agenda-issues-failed' } }));
    else if (rows.some((row) => row.dataset.state === 'missing')) parts.push(CallDom.el('p', 'ocs__text', { text: this.words.issues_hint }));
    this.element.replaceChildren(...parts);
    this.element.hidden = false;
  }

  row(state, text) {
    const row = CallDom.el('li', 'ocs__tree-item', { attrs: { 'data-state': state } });
    row.append(document.createTextNode(text ?? ''));
    return row;
  }

  // Just posted, so no issue carries its marker yet.
  lineRow(line, url) {
    const row = this.row('missing', line.text);
    row.append(' · ', CallDom.el('small', '', { text: this.words.not_on_github }));
    if (url) {
      const link = CallDom.el('a', '', {
        text: this.words.open_as_issue,
        attrs: { href: url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': fill(this.words.open_as_issue_label, { text: line.text }) },
      });
      link.dataset.call = 'open-issue';
      row.append(' · ', link);
    }
    return row;
  }

  destroy() {
    this.destroyed = true;
    this.element.remove();
  }
}
