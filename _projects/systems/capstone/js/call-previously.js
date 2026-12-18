// Previously on (data/call_panels/previously.yml, docs/github-loop.md): in a capstone team's lobby, under
// mentor-hour's briefing, what the team did on GitHub since its last call, from Spring's brief
// (GET /api/github/brief/{groupId}, its default start being the end of the team's last call): what
// shipped, what waits for review, last call's action items and the checks (BriefView). Board calls and
// the team's own calls (a group /capstone/teams.json lists); any other group's call takes the panel out
// of the lobby and asks Spring nothing. Mentors and staff on a laptop also see who has been on what.
//
// MOTION 5.11 plays once per person per call (sessionStorage), never under reduced motion; a TV never
// mounts call panels (it runs display modules), so it never plays there.
import { BriefModel } from './brief-model.js';
import { BriefView } from './brief-view.js';
import { GitHubBrief } from './github-brief.js';
import { LoopDom } from './loop-dom.js';

const PHONE = '(max-width: 767px)';
const STAFF_ROLES = Object.freeze(['ROLE_TEACHER', 'ROLE_ADMIN']);
const roleNames = person => (Array.isArray(person?.roles) ? person.roles : []).map(role => (typeof role === 'string' ? role : role?.name)).filter(Boolean);

/** CallPreviously.mount(slot, context) gives { ready, update(), destroy() } (calls' README, "Call panels"). */
export class CallPreviously {
  static STORAGE_PREFIX = 'ocs-previously:';

  static mount(slot, context) {
    const panel = new CallPreviously(slot, context);
    panel.ready = panel.start();
    return { ready: panel.ready, update() {}, destroy: () => panel.destroy() };
  }

  /** Who is reading, from /api/person/get: a team student, a mentor or staff. */
  static audience(person) {
    if (!person) return { student: false, mentor: false, staff: false };
    const roles = roleNames(person);
    const mentor = roles.includes('ROLE_MENTOR');
    const staff = roles.some(role => STAFF_ROLES.includes(role));
    return { student: !mentor && !staff, mentor, staff };
  }

  /** The team room's Repo tab, from the team's capstone page address (site-relative only). */
  static repoHref(team, baseurl = '') {
    const url = team?.url;
    if (typeof url !== 'string' || !url.startsWith('/') || url.startsWith('//')) return null;
    return `${String(baseurl ?? '').replace(/\/+$/, '')}${url.split('#')[0]}#team-room-repo-title`;
  }

  constructor(slot, context) {
    this.slot = slot;
    this.context = context;
    this.words = context.text ?? {};
    this.room = context.room ?? {};
    this.groupId = Number(this.room.contextKey);
    this.connection = GitHubBrief.connection(context.api);
    this.motion = context.motion ?? null;
    this.now = context.now ?? (() => Date.now());
    this.destroyed = false;
    this.team = null;
    this.person = null;
    this.box = null;
    this.body = null;
  }

  async start() {
    if (this.room.contextType !== 'GROUP' || !Number.isSafeInteger(this.groupId) || this.groupId <= 0 || !this.connection) {
      this.slot.remove();
      return;
    }
    this.team = await GitHubBrief.team({ teamsUrl: this.context.links?.teams, group: this.room.title, fetch: this.context.siteFetch ?? undefined });
    if (this.destroyed) return;
    // A board call is a capstone team's by definition; another call is the team's own when its group is listed.
    if (this.room.purpose !== 'board' && !this.team) {
      this.slot.remove();
      return;
    }
    this.build();
    const [person] = await Promise.allSettled([this.context.api.me(), this.read()]);
    if (person.status === 'fulfilled') this.person = person.value;
    if (!this.destroyed && this.outcome) this.draw(this.outcome);
  }

  destroy() {
    this.destroyed = true;
  }

  // The card: its static title, then rows standing in for the chapters while the brief loads.
  build() {
    const name = this.team?.title || this.room.title;
    this.box = LoopDom.el('div', 'ocs__callout', { attrs: { 'data-loop': 'previously', 'aria-busy': 'true' } });
    this.stack = LoopDom.el('div', 'ocs__stack');
    this.stack.append(LoopDom.el('h4', 'ocs__section-title', { text: name ? LoopDom.fill(this.words.title, { team: name }) : this.words.title_plain }));
    this.loading = LoopDom.skeleton(3);
    this.stack.append(this.loading);
    this.box.append(this.stack);
    this.slot.replaceChildren(this.box);
  }

  // The brief since the last call, shared with the standup panel (one read per page).
  async read() {
    try {
      this.outcome = BriefModel.outcome({ brief: await GitHubBrief.shared(this.connection, this.groupId) });
    } catch (error) {
      this.outcome = BriefModel.outcome({ error });
    }
    return this.outcome;
  }

  async retry() {
    this.body?.remove();
    this.body = null;
    this.box.setAttribute('aria-busy', 'true');
    this.stack.append(this.loading);
    await this.read();
    if (!this.destroyed) this.draw(this.outcome);
  }

  draw(outcome) {
    const view = BriefView.draw(outcome, {
      words: this.words.brief ?? {},
      audience: CallPreviously.audience(this.person),
      phone: Boolean(globalThis.matchMedia?.(PHONE)?.matches),
      repoHref: CallPreviously.repoHref(this.team, this.context.baseurl),
      reasonFor: code => this.context.reason?.(code)?.text ?? this.words.brief?.reasons?.[code] ?? null,
      retry: () => this.retry(),
      motion: this.motion,
      timers: this.context.timers ?? globalThis,
      now: this.now,
      locale: this.context.locale,
      timeZone: this.context.timeZone,
    });
    if (!view) {
      // Spring says this isn't the reader's team to see: the lobby keeps no empty card.
      this.slot.remove();
      return;
    }
    this.loading.remove();
    this.box.removeAttribute('aria-busy');
    this.body?.remove();
    this.body = view.element;
    const plays = this.firstLook(outcome);
    // The chapters land on their own the first time; any other time the body rises in where the rows were.
    if (!plays) this.body.classList.add('ocs__enter');
    this.stack.append(this.body);
    if (plays) view.play();
  }

  // MOTION 5.11 once per person per call: the key names the room, the reader and the call's start (the
  // brief's since, the last call's end), so the next call plays it again.
  firstLook(outcome) {
    if (!this.motion || this.motion.Motion?.reduced === true || !outcome?.brief) return false;
    const key = `${CallPreviously.STORAGE_PREFIX}${this.room.id}:${this.person?.uid ?? ''}:${outcome.brief.since ?? ''}`;
    try {
      const storage = globalThis.sessionStorage;
      if (!storage || storage.getItem(key)) return false;
      storage.setItem(key, '1');
      return true;
    } catch {
      return false;
    }
  }
}
