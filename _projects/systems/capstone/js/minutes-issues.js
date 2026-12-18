import { ActionIssues } from './action-issues.js';
import { BriefModel } from './brief-model.js';
import { GitHubBrief } from './github-brief.js';
import { LoopDom } from './loop-dom.js';
import { TeamRepo } from './team-repo.js';

// A mentor call's minutes on the team room timeline, with each Next steps line's GitHub issue
// (docs/github-loop.md). The issue comes from the brief's action markers: "#12 · closed" links to it.
// A line without one says "Not on GitHub yet · Open as issue" only when the brief read the issues
// from before the minutes (its actionsSince) and is fresh; otherwise it can't say, so the line just
// offers Open as issue. Open as issue is the agenda's own link, to GitHub's filled-in new-issue
// page, which the student submits: OCS never writes to GitHub. Without a repo the minutes say once
// where to set it; with the loop off, or a viewer Spring won't tell, they stay as they were.

const STATES = Object.freeze({ OPEN: 'open', CLOSED: 'closed', MISSING: 'missing', UNKNOWN: 'unknown', NO_REPO: 'no-repo' });

/** new MinutesIssues(sectionContext).attach(minutesNode, entry); destroy() when the timeline goes. */
export class MinutesIssues {
  static STATES = STATES;

  #context;
  #location;
  #connection;
  #loading = null; // this page's one read of the repo and the brief, until the repo changes
  #attached = new Map(); // minutes node -> its entry, to draw again for a new repo
  #onRepo;
  #destroyed = false;

  constructor(context, { location = globalThis.location } = {}) {
    this.#context = context;
    this.#location = context.location ?? location;
    this.#connection = GitHubBrief.connection(context.api);
    this.#onRepo = event => {
      if (String(event?.detail?.groupId) !== String(context.group?.id)) return;
      this.#loading = null;
      this.#attached.forEach((entry, node) => this.#fill(node, entry));
    };
    if (this.#connection) globalThis.window?.addEventListener?.(TeamRepo.EVENT, this.#onRepo);
  }

  /** A minutes record's Next steps lines: [{index, text}], index counted among all its lines. */
  static lines(entry, RecordMarkers, label) {
    if (entry?.record?.kind !== 'minutes' || !label) return [];
    return ActionIssues.nextSteps(RecordMarkers.minutesLines(entry.record.body), label);
  }

  /** Adds the lines under a minutes entry once the repo and the brief are read; nothing else asks. */
  attach(node, entry) {
    const texts = this.#texts();
    if (!this.#connection || !entry?.id || !MinutesIssues.lines(entry, this.#context.RecordMarkers, texts.next_steps_label).length) return;
    this.#attached.set(node, entry);
    this.#fill(node, entry);
  }

  destroy() {
    this.#destroyed = true;
    this.#attached.clear();
    globalThis.window?.removeEventListener?.(TeamRepo.EVENT, this.#onRepo);
  }

  #texts() {
    return this.#context.textsFor?.('repo') ?? {};
  }

  async #fill(node, entry) {
    let found;
    let rows;
    try {
      found = await this.#load();
      rows = found.state === 'ready' ? await this.#rows(entry, found) : null;
    } catch (error) {
      console.warn('Team room: the Next steps lines could not be tied to GitHub', error);
      return;
    }
    if (this.#destroyed || !this.#attached.has(node)) return;
    node.querySelector('[data-loop="minutes-issues"]')?.remove();
    if (found.state === 'no-repo') node.append(this.#list([this.#noRepoRow()]));
    else if (rows?.length) node.append(this.#list(rows));
  }

  #load() {
    if (!this.#loading) {
      this.#loading = this.#read();
      this.#loading.catch(() => { this.#loading = null; });
    }
    return this.#loading;
  }

  // The repo first: without one there's nothing to open, and the brief would say the same.
  async #read() {
    const groupId = this.#context.group?.id;
    let repo;
    try {
      repo = (await GitHubBrief.repo(this.#connection, groupId))?.repo;
    } catch (error) {
      if (error?.reason === 'GITHUB_NO_REPO') return { state: 'no-repo' };
      repo = error?.copy?.repo;
      if (!repo) return { state: 'off' };
    }
    if (typeof repo !== 'string' || !repo) return { state: 'off' };
    let outcome;
    try {
      outcome = BriefModel.outcome({ brief: await GitHubBrief.shared(this.#connection, groupId) });
    } catch (error) {
      outcome = BriefModel.outcome({ error });
    }
    if (outcome.state === 'off' || outcome.state === 'hidden') return { state: 'off' };
    const brief = outcome.brief;
    const reach = brief && !brief.stale ? new Date(brief.actionsSince ?? brief.since) : null;
    return {
      state: 'ready',
      repo,
      actions: ActionIssues.byKey(brief?.actions),
      reach: reach && !Number.isNaN(reach.getTime()) ? reach : null,
    };
  }

  async #rows(entry, { repo, actions, reach }) {
    const { RecordMarkers, group, locale = 'en-US', timeZone } = this.#context;
    const texts = this.#texts();
    const link = ActionIssues.recordLink({
      origin: this.#location?.origin ?? '', baseurl: '', teamUrl: this.#location?.pathname, recordId: entry.id,
    });
    if (!link) return [];
    const seen = reach !== null && entry.at >= reach;
    return Promise.all(MinutesIssues.lines(entry, RecordMarkers, texts.next_steps_label).map(async line => {
      const key = await ActionIssues.key(entry.id, line.index, line.text);
      const issue = actions.get(key);
      if (issue) return this.#issueRow(line, issue);
      const body = ActionIssues.body({ template: texts.issue_body, date: entry.at, link, groupId: group.id, key, locale, timeZone });
      const url = ActionIssues.url(repo, { title: ActionIssues.title(line.text), body });
      return this.#openRow(line, url, seen ? STATES.MISSING : STATES.UNKNOWN);
    }));
  }

  #list(rows) {
    const list = LoopDom.el('ul', 'ocs__tree ocs__tree--timeline ocs__enter', { attrs: { 'data-loop': 'minutes-issues', 'aria-label': this.#texts().next_steps_label } });
    list.append(...rows);
    return list;
  }

  #row(state, text) {
    const row = LoopDom.el('li', 'ocs__tree-item', { attrs: { 'data-state': state } });
    if (text) row.append(document.createTextNode(text));
    return row;
  }

  #issueRow(line, issue) {
    const texts = this.#texts();
    const chip = ActionIssues.chip(issue, { chip: texts.chip, issue_open: texts.brief?.issue_open, issue_closed: texts.brief?.issue_closed });
    const row = this.#row(issue.state === 'closed' ? STATES.CLOSED : STATES.OPEN, line.text);
    const url = LoopDom.githubUrl(issue.url);
    const pill = LoopDom.pill(chip.text, chip.tone);
    if (url) {
      const link = LoopDom.el('a', '', { attrs: { href: url, target: '_blank', rel: 'noopener noreferrer', title: issue.title ?? '' } });
      link.append(pill);
      row.append(' · ', link);
    } else {
      row.append(' · ', pill);
    }
    return row;
  }

  #openRow(line, url, state) {
    const texts = this.#texts();
    const row = this.#row(state, line.text);
    if (state === STATES.MISSING) row.append(' · ', LoopDom.el('small', '', { text: texts.not_on_github }));
    if (!url) return row;
    const link = LoopDom.el('a', '', {
      text: texts.open_as_issue,
      attrs: {
        href: url, target: '_blank', rel: 'noopener noreferrer', 'data-loop': 'open-issue',
        'aria-label': LoopDom.fill(texts.open_as_issue_label, { text: line.text }),
      },
    });
    row.append(' · ', link);
    return row;
  }

  #noRepoRow() {
    const texts = this.#texts();
    const row = this.#row(STATES.NO_REPO, texts.issues_no_repo);
    const link = LoopDom.el('a', '', { text: texts.brief?.open_repo_tab, attrs: { href: `#${TeamRepo.TITLE_ID}`, 'data-loop': 'repo-tab' } });
    link.addEventListener('click', event => TeamRepo.open(event));
    row.append(' ', link);
    return row;
  }
}
