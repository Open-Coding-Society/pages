// The team room's Repo tab (data/team_room_sections/repo.yml, docs/github-loop.md): the team's GitHub repo
// from the kit's repo route (GET /api/github/repo/{groupId}), with its board (from /capstone/teams.json),
// its site and when it was last pushed; the one place to set it (advice's PUT /api/advice/repo, for the
// team's students and staff), with one press for the repo the team's capstone page lists; then what the
// team did on GitHub since its last call, 7 or 30 days (BriefView); then a place for github-showcase's
// demo-ready checklist (TeamRepo.host). Someone the routes turn away never sees the tab.
import { AdviceApi } from './advice-api.js';
import { BriefModel } from './brief-model.js';
import { BriefView } from './brief-view.js';
import { GitHubBrief } from './github-brief.js';
import { LoopDom } from './loop-dom.js';
import { TeamChatAccess } from './team-chat-access.js';

const CHOICES = Object.freeze([['last', 'since_last'], ['7', 'since_7'], ['30', 'since_30']]);
// The repo route's refusals that leave nothing to read: the repo part says them, and no brief is asked.
const NO_BRIEF = new Set(['GITHUB_NO_REPO', 'GITHUB_REPO_PRIVATE', 'GITHUB_NOT_FOUND', 'GITHUB_OFF']);
const HIDDEN = new Set(['NOT_ON_THE_TEAM', 'NOT_A_MENTOR']);
const STANDUP = 'standup';

/** The Repo tab: TeamRepo.mount(slot, context) -> { update, destroy }; TeamRepo.host(groupId) for the checklist. */
export class TeamRepo {
  static TITLE_ID = 'team-room-repo-title';
  static TAB_ID = 'team-room-tab-repo';
  /** Fired on window after the repo changes ({ detail: { groupId, repo } }), so the Advice tab reads it again. */
  static EVENT = 'team-room:repo';
  static #hosts = new Map(); // group id -> the element github-showcase's checklist goes in

  /** Where github-showcase's demo-ready checklist goes in a team's Repo tab, or null without one. */
  static host(groupId) {
    return TeamRepo.#hosts.get(Number(groupId)) ?? null;
  }

  /** Opens the Repo tab: a phone's tab, or the laptop's band, scrolled to and focused. */
  static open(event = null) {
    const find = id => globalThis.document?.body?.querySelector?.(`[id="${id}"]`) ?? null;
    const tab = find(TeamRepo.TAB_ID);
    if (tab && !tab.closest('[hidden]')) {
      event?.preventDefault?.();
      tab.click();
      tab.focus?.();
      return true;
    }
    const title = find(TeamRepo.TITLE_ID);
    if (!title) return false;
    event?.preventDefault?.();
    title.setAttribute('tabindex', '-1');
    title.scrollIntoView?.({ block: 'start' });
    title.focus?.({ preventScroll: true });
    return true;
  }

  static mount(slot, context) {
    const section = new TeamRepo(slot, context);
    section.start();
    return section;
  }

  constructor(slot, context) {
    this.slot = slot;
    this.context = context;
    this.texts = context.texts ?? {};
    this.group = context.group;
    this.viewer = context.viewer;
    this.motion = context.motion ?? null;
    this.connection = GitHubBrief.connection(context.api);
    this.advice = new AdviceApi({ javaURI: context.api?.javaURI, fetchOptions: context.api?.fetchOptions, fetch: context.api?.fetch });
    this.siteFetch = context.siteFetch ?? ((url, init) => globalThis.fetch(url, init));
    this.mentor = TeamChatAccess.isMentor(this.viewer);
    this.staff = TeamChatAccess.isStaff(this.viewer);
    const student = TeamChatAccess.isMember(this.viewer, this.group) && !this.mentor && !this.staff;
    this.audience = { student, mentor: this.mentor, staff: this.staff };
    // Spring's rule for PUT /api/advice/repo: the team's students, or staff.
    this.canSet = student || this.staff;
    this.choice = 'last';
    this.capstone = null;
    this.repo = null;
    this.repoError = null;
    this.changing = false;
    this.phone = false;
    this.outcome = null;
    this.reading = 0;
    this.destroyed = false;
    this.parts = {
      notice: LoopDom.el('div', '', { attrs: { 'data-loop': 'repo-notice' } }),
      repo: LoopDom.el('div', 'ocs__stack', { attrs: { 'data-loop': 'repo' } }),
      brief: LoopDom.el('div', '', { attrs: { 'data-loop': 'repo-brief' } }),
      host: LoopDom.el('div', '', { attrs: { 'data-loop': 'repo-host' } }),
    };
    this.parts.notice.hidden = true;
    TeamRepo.#hosts.set(Number(this.group.id), this.parts.host);
  }

  async start() {
    this.registerStandup();
    this.slot.replaceChildren(LoopDom.skeleton(3));
    this.slot.setAttribute('aria-busy', 'true');
    await this.load();
  }

  update(state = {}) {
    const phone = state.phone === true;
    if (phone === this.phone) return;
    this.phone = phone;
    if (this.outcome) this.drawBrief(this.outcome);
  }

  destroy() {
    this.destroyed = true;
    if (TeamRepo.#hosts.get(Number(this.group.id)) === this.parts.host) TeamRepo.#hosts.delete(Number(this.group.id));
    this.slot.replaceChildren();
  }

  // The standup kind's pill on the timeline (call-standup.js posts the lines).
  registerStandup() {
    const RecordMarkers = this.context.RecordMarkers;
    try {
      if (typeof RecordMarkers?.register === 'function' && !RecordMarkers.registered?.(STANDUP)) RecordMarkers.register(STANDUP, { label: this.texts.record });
    } catch (error) {
      console.warn('Team room: the standup kind could not be registered, so its lines show as plain records', error);
    }
  }

  // The repo route and the team's capstone entry, then the brief when there is a repo to read.
  async load() {
    if (!this.connection) {
      this.context.hide?.(true);
      return;
    }
    const teamsUrl = `${this.context.baseurl ?? ''}/capstone/teams.json`;
    const [team, repo] = await Promise.allSettled([
      GitHubBrief.team({ teamsUrl, group: this.context.groupName ?? this.group.name, fetch: this.siteFetch }),
      GitHubBrief.repo(this.connection, this.group.id),
    ]);
    if (this.destroyed) return;
    this.capstone = team.status === 'fulfilled' ? team.value : null;
    if (repo.status === 'fulfilled') {
      this.repo = repo.value;
      this.repoError = null;
    } else {
      const error = repo.reason;
      if (error?.status === 401 || HIDDEN.has(error?.reason)) {
        this.context.hide?.(true);
        this.slot.replaceChildren();
        return;
      }
      this.repo = error?.copy ? { ...error.copy, stale: true, asOf: error.asOf ?? error.copy.asOf } : null;
      this.repoError = error;
    }
    this.context.hide?.(false);
    this.slot.removeAttribute('aria-busy');
    this.draw();
    if (this.repo) this.readBrief();
  }

  draw() {
    const stack = LoopDom.el('div', 'ocs__stack ocs__stack--wide');
    this.drawRepo();
    stack.append(this.parts.notice, this.parts.repo);
    if (this.repo) stack.append(this.parts.brief);
    stack.append(this.parts.host);
    this.slot.replaceChildren(stack);
  }

  // ── The repo ───────────────────────────────────────────────────────────────────────

  drawRepo() {
    const parts = [];
    if (this.changing) {
      parts.push(...this.field());
    } else if (this.repo) {
      parts.push(...this.known());
    } else {
      parts.push(...this.missing());
    }
    this.parts.repo.replaceChildren(...parts);
  }

  known() {
    const repo = this.repo;
    const href = LoopDom.githubUrl(`https://github.com/${repo.repo}`);
    const line = LoopDom.el('p', 'ocs__text');
    if (href) {
      const link = LoopDom.el('a', '', { attrs: { href, target: '_blank', rel: 'noopener noreferrer', 'data-loop': 'repo-link' } });
      link.append(document.createTextNode(LoopDom.fill(this.texts.repo_link, { repo: repo.repo })));
      line.append(LoopDom.el('i', 'fab fa-github', { attrs: { 'aria-hidden': 'true' } }), document.createTextNode(' '), link);
    } else {
      line.append(document.createTextNode(String(repo.repo ?? '')));
    }
    const parts = [line];
    const facts = [];
    if (typeof repo.defaultBranch === 'string' && repo.defaultBranch) facts.push(LoopDom.fill(this.texts.branch, { branch: repo.defaultBranch }));
    const pushed = this.when(repo.pushedAt);
    if (pushed) facts.push(LoopDom.fill(this.texts.pushed, { when: pushed }));
    if (facts.length) parts.push(LoopDom.el('p', 'ocs__text', { text: facts.join(' · ') }));
    if (repo.stale) parts.push(LoopDom.el('p', 'ocs__text', { text: GitHubBrief.sentence(this.texts.stale, { asOf: repo.asOf }, this.clock()), attrs: { 'data-loop': 'repo-stale' } }));
    const actions = [];
    const board = LoopDom.githubUrl(this.capstone?.board);
    if (board) actions.push(LoopDom.link(this.texts.open_board, board, 'ocs__btn small', { icon: 'fa-table-columns', external: true, hook: 'repo-board' }));
    const site = TeamRepo.siteUrl(repo.homepage);
    if (site) actions.push(LoopDom.link(this.texts.open_site, site, 'ocs__btn small', { icon: 'fa-globe', external: true, hook: 'repo-site' }));
    if (this.canSet) actions.push(this.changeButton());
    if (actions.length) parts.push(LoopDom.links(...actions));
    return parts;
  }

  // No repo to read: why, and for the team the repo its capstone page lists, in one press, and Change.
  missing() {
    const reason = this.repoError?.reason;
    const parts = [];
    if (!reason || reason === 'GITHUB_NO_REPO') {
      parts.push(LoopDom.el('p', 'ocs__text', { text: this.texts.none }));
      if (this.canSet) parts.push(LoopDom.el('p', 'ocs__text', { text: this.texts.none_team }));
    } else {
      const template = this.texts.brief?.reasons?.[reason] ?? this.texts.error;
      parts.push(LoopDom.el('p', 'ocs__text', { text: GitHubBrief.sentence(template, { retryAfter: this.repoError?.retryAfter, asOf: null }, this.clock()) || this.texts.error }));
    }
    if (!reason || NO_BRIEF.has(reason)) {
      if (this.canSet) {
        const actions = [];
        const offered = this.offered();
        if (offered) {
          const offer = LoopDom.button(LoopDom.fill(this.texts.offer, { repo: offered }), 'ocs__btn small accent fill', { icon: 'fa-check', hook: 'repo-offer', attrs: { 'aria-describedby': 'team-repo-offer-hint' } });
          offer.addEventListener('click', () => this.save(offered, offer));
          actions.push(offer);
        }
        // No repo to change yet: the field adds one, beside the offer or on its own.
        actions.push(this.changeButton(offered ? this.texts.add_other : this.texts.add));
        parts.push(LoopDom.links(...actions));
        if (offered) parts.push(LoopDom.el('p', 'ocs__text', { text: this.texts.offer_hint, attrs: { id: 'team-repo-offer-hint' } }));
      }
    } else {
      const retry = LoopDom.button(this.texts.retry, 'ocs__btn small', { icon: 'fa-rotate-right', hook: 'repo-retry' });
      retry.addEventListener('click', () => this.reload());
      parts.push(LoopDom.links(retry));
    }
    return parts;
  }

  // The repo the capstone page lists (teams.json), offered while the team has none set.
  offered() {
    const repo = this.capstone?.repo;
    return typeof repo === 'string' && /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/.test(repo) ? repo : null;
  }

  changeButton(label = this.texts.change) {
    const change = LoopDom.button(label, 'ocs__btn small', { icon: 'fa-pen', hook: 'repo-change' });
    change.addEventListener('click', () => {
      this.changing = true;
      this.drawRepo();
      this.parts.repo.querySelector('input')?.focus?.();
    });
    return change;
  }

  field() {
    const id = `team-repo-input-${this.group.id}`;
    const input = LoopDom.el('input', 'ocs__input', {
      attrs: { id, type: 'text', maxlength: '140', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', 'data-field': 'repo', 'aria-describedby': `${id}-hint` },
    });
    input.value = this.repo?.repo ?? this.offered() ?? '';
    const field = LoopDom.el('div', 'ocs__field');
    field.append(
      LoopDom.el('label', 'ocs__label', { text: this.texts.repo_label, attrs: { for: id } }),
      input,
      LoopDom.el('small', '', { text: this.texts.repo_hint, attrs: { id: `${id}-hint` } }),
    );
    const save = LoopDom.button(this.texts.save, 'ocs__btn small accent', { icon: 'fa-floppy-disk', hook: 'repo-save' });
    const cancel = LoopDom.button(this.texts.cancel, 'ocs__btn small', { hook: 'repo-cancel' });
    save.addEventListener('click', () => this.save(input.value, save, { field, input }));
    input.addEventListener('keydown', event => { if (event.key === 'Enter') this.save(input.value, save, { field, input }); });
    cancel.addEventListener('click', () => {
      this.changing = false;
      this.drawRepo();
    });
    return [field, LoopDom.links(save, cancel)];
  }

  async save(value, button, { field = null, input = null } = {}) {
    if (button.disabled) return;
    const repo = String(value ?? '').trim();
    this.say(null);
    const restore = this.motion?.Feedback?.pending?.(button, this.texts.saving) ?? null;
    button.disabled = true;
    try {
      const saved = await this.advice.setRepo(this.group.id, repo);
      restore?.();
      this.changing = false;
      GitHubBrief.forget(this.connection, this.group.id);
      GitHubBrief.forgetBrief(this.connection, this.group.id);
      if (typeof globalThis.CustomEvent === 'function') {
        globalThis.window?.dispatchEvent?.(new globalThis.CustomEvent(TeamRepo.EVENT, { detail: { groupId: this.group.id, repo: saved?.repo ?? repo } }));
      }
      this.motion?.Toasts?.show?.(this.texts.saved);
      await this.reload();
    } catch (error) {
      restore?.();
      button.disabled = false;
      const message = this.texts.reasons?.[error?.reason] ?? this.texts.error;
      if (field && this.motion?.Feedback?.failed) this.motion.Feedback.failed(field, { message, field: input });
      else this.say(message);
    }
  }

  async reload() {
    this.outcome = null;
    this.choice = 'last';
    await this.load();
  }

  // A refusal while saving, said above the repo; it takes no room while there is nothing to say.
  say(text) {
    if (!text) {
      this.parts.notice.replaceChildren();
      this.parts.notice.hidden = true;
      return;
    }
    this.parts.notice.replaceChildren(LoopDom.banner(text, 'warn', { alert: true, hook: 'repo-refused' }));
    this.parts.notice.hidden = false;
  }

  // ── The brief ──────────────────────────────────────────────────────────────────────

  async readBrief() {
    this.reading += 1;
    const reading = this.reading;
    this.drawBriefFrame(LoopDom.skeleton(3));
    let outcome;
    try {
      const brief = this.choice === 'last'
        ? await GitHubBrief.shared(this.connection, this.group.id)
        : await GitHubBrief.read(this.connection, this.group.id, { since: GitHubBrief.since(this.choice, { now: this.context.now ?? (() => new Date()) }) });
      outcome = BriefModel.outcome({ brief });
    } catch (error) {
      outcome = BriefModel.outcome({ error });
    }
    if (this.destroyed || reading !== this.reading) return;
    this.outcome = outcome;
    this.drawBrief(outcome);
  }

  drawBrief(outcome) {
    const view = BriefView.draw(outcome, {
      words: this.texts.brief ?? {}, audience: this.audience, phone: this.phone, retry: () => this.readBrief(),
      motion: this.motion, now: this.context.now, locale: this.context.locale, timeZone: this.context.timeZone,
    });
    this.drawBriefFrame(view ? view.element : null);
  }

  // The brief's title and its choices, over the body (rows while it loads).
  drawBriefFrame(body) {
    const title = LoopDom.el('h4', 'ocs__section-title', { text: this.texts.brief_title });
    const choices = LoopDom.el('p', 'ocs__links', { attrs: { role: 'group', 'aria-label': this.texts.since_label, 'data-loop': 'since' } });
    CHOICES.forEach(([choice, key]) => {
      const pressed = choice === this.choice;
      const button = LoopDom.button(this.texts[key], pressed ? 'ocs__btn small accent fill' : 'ocs__btn small accent', { attrs: { 'aria-pressed': String(pressed), 'data-since': choice } });
      button.addEventListener('click', () => {
        if (this.choice === choice) return;
        this.choice = choice;
        this.readBrief();
      });
      choices.append(button);
    });
    const parts = [title, choices];
    if (body) parts.push(body);
    this.parts.brief.replaceChildren(LoopDom.group(...parts));
    if (!body?.querySelector) this.parts.brief.setAttribute('aria-busy', 'true');
    else this.parts.brief.removeAttribute('aria-busy');
  }

  // ── Helpers ────────────────────────────────────────────────────────────────────────

  clock() {
    const now = this.context.now ?? (() => new Date());
    return { now: () => now().getTime(), locale: this.context.locale, timeZone: this.context.timeZone };
  }

  when(iso) {
    const at = Date.parse(iso);
    if (Number.isNaN(at)) return '';
    const { now, locale, timeZone } = this.clock();
    return GitHubBrief.when(at, now(), { locale, timeZone });
  }

  /** The team's site: its repo's homepage, when that is an https address. */
  static siteUrl(homepage) {
    if (typeof homepage !== 'string' || !homepage) return null;
    try {
      const url = new URL(homepage);
      return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
    } catch {
      return null;
    }
  }
}
