// Your standup (data/call_panels/standup.yml, docs/github-loop.md): in a capstone team's lobby, a student on
// the team gets a standup drafted from the team's brief: Did from their own commits since the last call
// (their GitHub login is their uid when the brief knows it, else the author they pick, kept in this
// browser as ocs-github-login), Next from the team's open action items, Blocked optional, with one press
// to set the team light to yellow (capstone's andon, PUT /api/andon/{groupId}). Every field can be
// changed. Post sends three record lines to the team chat, one message each ("[[standup]] Did: …").
// Mentors and staff get the team's standups since the last call instead, one row per person, blocked
// first, read again every 20 seconds. Board calls and the team's own calls only (LobbyTeam).
import { AndonApi } from './team-pulse.js';
import { BriefModel } from './brief-model.js';
import { GitHubBrief } from './github-brief.js';
import { GitHubRadar } from './github-radar.js';
import { LobbyTeam } from './lobby-team.js';
import { LoopDom } from './loop-dom.js';
import { StandupModel } from './standup-model.js';

const STAFF_ROLES = Object.freeze(['ROLE_TEACHER', 'ROLE_ADMIN']);
const BOARD_MS = 20_000;
const BOARD_JITTER_MS = 3_000;
const REASON_MAX = 200; // Spring's andon reason limit
const roleNames = person => (Array.isArray(person?.roles) ? person.roles : []).map(role => (typeof role === 'string' ? role : role?.name)).filter(Boolean);

/** CallStandup.mount(slot, context) gives { ready, update(), destroy() } (calls' README, "Call panels"). */
export class CallStandup {
  static mount(slot, context) {
    const panel = new CallStandup(slot, context);
    panel.ready = panel.start();
    return { ready: panel.ready, update() {}, destroy: () => panel.destroy() };
  }

  constructor(slot, context) {
    this.slot = slot;
    this.context = context;
    this.words = context.text ?? {};
    this.api = context.api;
    this.connection = GitHubBrief.connection(context.api);
    this.motion = context.motion ?? null;
    this.now = context.now ?? (() => Date.now());
    this.RecordMarkers = context.records?.RecordMarkers ?? null;
    this.destroyed = false;
    this.groupId = null;
    this.person = null;
    this.brief = null;
    this.login = null;
    this.picking = false;
    this.sent = 0; // lines of the current standup already in the chat, so Try again sends only the rest
    this.poller = null;
    this.parts = {};
  }

  async start() {
    const lobby = this.connection ? await LobbyTeam.find(this.context) : null;
    if (this.destroyed) return;
    if (!lobby) {
      this.slot.remove();
      return;
    }
    this.groupId = lobby.groupId;
    this.registerKind();
    try {
      this.person = await this.api.me();
    } catch (error) {
      console.warn('Capstone: the standup couldn\'t tell who you are, so it stays out of the lobby', error);
      this.slot.remove();
      return;
    }
    if (this.destroyed) return;
    const roles = roleNames(this.person);
    if (roles.includes('ROLE_MENTOR') || roles.some(role => STAFF_ROLES.includes(role))) this.startBoard();
    else await this.startForm();
  }

  destroy() {
    this.destroyed = true;
    this.poller?.stop();
  }

  // The chat in the call shows a standup line under its own pill.
  registerKind() {
    const RecordMarkers = this.RecordMarkers;
    try {
      if (typeof RecordMarkers?.register === 'function' && !RecordMarkers.registered?.(StandupModel.KIND)) {
        RecordMarkers.register(StandupModel.KIND, { label: this.words.record });
      }
    } catch (error) {
      console.warn('Capstone: the standup kind could not be registered', error);
    }
  }

  // ── The student's standup ─────────────────────────────────────────────────────────

  async startForm() {
    this.card(this.words.title, 'standup');
    this.stack.append(LoopDom.skeleton(3));
    let outcome;
    try {
      outcome = BriefModel.outcome({ brief: await GitHubBrief.shared(this.connection, this.groupId) });
    } catch (error) {
      outcome = BriefModel.outcome({ error });
    }
    if (this.destroyed) return;
    this.brief = outcome.brief ?? null;
    const stored = CallStandup.storage()?.getItem(GitHubRadar.STORAGE_KEY) ?? null;
    const choice = StandupModel.pick({ uid: this.person?.uid, authors: this.brief?.commits?.authors, stored });
    this.login = choice.login;
    this.choices = choice.choices;
    this.picking = Boolean(this.brief) && !this.login && this.choices.length > 0;
    this.drawForm();
  }

  card(title, hook) {
    this.box = LoopDom.el('div', 'ocs__callout', { attrs: { 'data-loop': hook } });
    this.stack = LoopDom.el('div', 'ocs__stack');
    this.stack.append(LoopDom.el('h4', 'ocs__section-title', { text: title }));
    this.box.append(this.stack);
    this.slot.replaceChildren(this.box);
  }

  drawForm() {
    const draft = this.brief && this.login ? StandupModel.prefill(this.brief, this.login) : { did: '', next: this.brief ? StandupModel.prefill(this.brief, null).next : '', commits: 0 };
    const parts = [this.lead(draft)];
    const login = this.loginPart();
    if (login) parts.push(login);
    this.fields = {
      did: this.field('did', draft.did),
      next: this.field('next', draft.next),
      blocked: this.field('blocked', ''),
    };
    // A plain wrapper: the notice takes no room until there is something to say.
    this.parts.notice = LoopDom.el('div', '', { attrs: { 'data-loop': 'standup-notice' } });
    this.parts.notice.hidden = true;
    const andon = LoopDom.button(this.words.andon, 'ocs__btn small', { icon: 'fa-triangle-exclamation', hook: 'standup-andon' });
    andon.addEventListener('click', () => this.setYellow(andon));
    this.fields.blocked.box.append(LoopDom.links(andon));
    const post = LoopDom.button(this.words.post, 'ocs__btn accent fill', { icon: 'fa-paper-plane', hook: 'standup-post' });
    post.addEventListener('click', () => this.post(post));
    this.stack.replaceChildren(this.stack.firstChild, ...parts, this.fields.did.box, this.fields.next.box, this.fields.blocked.box, this.parts.notice, LoopDom.links(post));
  }

  // What the draft came from, in one line.
  lead(draft) {
    const since = this.brief ? BriefModel.sinceWords(this.brief.since, { now: () => new Date(this.now()), locale: this.context.locale, timeZone: this.context.timeZone }) : '';
    let text = this.words.no_brief;
    if (this.brief && this.login) text = LoopDom.fill(draft.commits > 0 ? this.words.drafted : this.words.no_commits, { since });
    else if (this.brief && !this.picking) text = LoopDom.fill(this.words.no_commits, { since });
    return LoopDom.el('p', 'ocs__text', { text, attrs: { 'data-loop': 'standup-lead' } });
  }

  // Who you are on GitHub: the login with Not you?, or the brief's authors to pick from.
  loginPart() {
    if (!this.brief) return null;
    const part = LoopDom.el('div', '', { attrs: { 'data-loop': 'standup-login' } });
    if (this.picking) {
      const choices = this.choices.map(login => {
        const button = LoopDom.button(login, 'ocs__btn small');
        button.addEventListener('click', () => this.choose(login));
        return button;
      });
      const none = LoopDom.button(this.words.pick_none, 'ocs__btn small');
      none.addEventListener('click', () => this.choose(null));
      part.append(LoopDom.el('p', 'ocs__text', { text: this.words.pick_title }), LoopDom.links(...choices, none), LoopDom.el('small', '', { text: this.words.pick_hint }));
      return part;
    }
    if (!this.login) {
      // None of these, for now: the choice stays one press away.
      if (!this.choices.length) return null;
      const pick = LoopDom.button(this.words.pick_again, 'ocs__btn small', { icon: 'fa-user-pen' });
      pick.addEventListener('click', () => {
        this.picking = true;
        this.drawForm();
      });
      part.append(LoopDom.links(pick));
      return part;
    }
    const change = LoopDom.button(this.words.login_change, 'ocs__btn small');
    change.addEventListener('click', () => {
      this.picking = this.choices.length > 0;
      this.drawForm();
    });
    const line = LoopDom.el('p', 'ocs__links');
    line.append(LoopDom.el('b', '', { text: LoopDom.fill(this.words.login_is, { login: this.login }) }), change);
    part.append(line);
    return part;
  }

  choose(login) {
    this.login = login;
    this.picking = false;
    if (login) {
      try {
        CallStandup.storage()?.setItem(GitHubRadar.STORAGE_KEY, login);
      } catch {
        // A browser that keeps nothing still drafts this standup.
      }
    }
    this.drawForm();
  }

  field(name, value) {
    const id = `call-standup-${name}`;
    const input = LoopDom.el('textarea', 'ocs__input', {
      attrs: { id, rows: '2', maxlength: String(StandupModel.MAX), 'data-field': name, 'aria-describedby': `${id}-hint` },
    });
    input.value = value;
    input.addEventListener('input', () => { this.sent = 0; });
    const box = LoopDom.el('div', 'ocs__field');
    box.append(
      LoopDom.el('label', 'ocs__label', { text: this.words[`${name}_label`], attrs: { for: id } }),
      input,
      LoopDom.el('small', '', { text: this.words[`${name}_hint`], attrs: { id: `${id}-hint` } }),
    );
    return { box, input };
  }

  values() {
    return { did: this.fields.did.input.value, next: this.fields.next.input.value, blocked: this.fields.blocked.input.value };
  }

  async post(button) {
    if (button.disabled) return;
    this.say(null);
    const values = this.values();
    const problem = StandupModel.problem(values);
    if (problem) {
      const message = problem === 'did' && values.did.trim() ? this.words.too_long
        : problem === 'next' && values.next.trim() ? this.words.too_long
          : problem === 'blocked' ? this.words.too_long : this.words[`missing_${problem}`];
      const target = this.fields[problem];
      if (this.motion?.Feedback?.failed) this.motion.Feedback.failed(target.box, { message, field: target.input });
      else this.say(message);
      target.input.focus?.();
      return;
    }
    const lines = StandupModel.lines(values, this.words);
    const restore = this.motion?.Feedback?.pending?.(button, this.words.posting) ?? null;
    button.disabled = true;
    try {
      const url = `${this.api.javaURI}/api/groups/chat/${encodeURIComponent(this.groupId)}/messages`;
      for (; this.sent < lines.length; this.sent += 1) {
        await this.api.request('POST', url, { message: lines[this.sent], image: null }, { absolute: true });
      }
    } catch (error) {
      restore?.();
      button.disabled = false;
      console.warn('Capstone: a standup line wasn\'t posted', error);
      this.failed(button);
      return;
    }
    restore?.();
    this.sent = 0;
    if (!this.destroyed) this.drawPosted();
  }

  failed(button) {
    const retry = { label: this.words.try_again, run: () => this.post(button), icon: 'fa-rotate-right' };
    const banner = LoopDom.banner(this.words.post_failed, 'warn', { alert: true, action: retry, hook: 'standup-failed' });
    banner.querySelector('button')?.setAttribute('data-loop', 'standup-retry');
    this.say(banner);
  }

  // The notice above Post: text, a banner, or nothing (then it takes no room).
  say(content) {
    const notice = this.parts.notice;
    if (!notice) return;
    if (!content) {
      notice.replaceChildren();
      notice.hidden = true;
      return;
    }
    notice.replaceChildren(typeof content === 'string' ? LoopDom.banner(content, 'warn', { alert: true }) : content);
    notice.hidden = false;
  }

  drawPosted() {
    const time = GitHubBrief.clock(this.now(), { locale: this.context.locale, timeZone: this.context.timeZone });
    const again = LoopDom.button(this.words.post_again, 'ocs__btn small', { icon: 'fa-pen', hook: 'standup-again' });
    again.addEventListener('click', () => this.drawForm());
    const line = LoopDom.el('p', 'ocs__text', { text: LoopDom.fill(this.words.posted_line, { time }), attrs: { role: 'status', 'data-loop': 'standup-posted' } });
    this.stack.replaceChildren(this.stack.firstChild, line, LoopDom.links(again));
    this.motion?.Toasts?.show?.(this.words.posted);
  }

  // One press: the team's light goes yellow, with what's in the way as the reason only staff read.
  async setYellow(button) {
    if (button.disabled) return;
    const reason = [...this.fields.blocked.input.value.replace(/\s+/g, ' ').trim()].slice(0, REASON_MAX).join('') || null;
    const restore = this.motion?.Feedback?.pending?.(button, this.words.andon_pending) ?? null;
    button.disabled = true;
    const answer = await AndonApi.setLight({ javaURI: this.connection.javaURI, fetchOptions: this.connection.fetchOptions, fetch: this.connection.fetch }, this.groupId, { color: 'YELLOW', reason });
    restore?.();
    if (this.destroyed) return;
    if (!answer.ok) {
      button.disabled = false;
      this.say(this.words.andon_failed);
      return;
    }
    this.say(null);
    button.replaceChildren(LoopDom.el('i', 'fas fa-check', { attrs: { 'aria-hidden': 'true' } }), document.createTextNode(this.words.andon_done));
  }

  // ── The mentor's board ────────────────────────────────────────────────────────────

  startBoard() {
    this.card(this.words.board_title, 'standup-board');
    this.list = LoopDom.el('div');
    this.stack.append(this.list);
    const Poller = this.motion?.Poller;
    if (typeof Poller === 'function') {
      this.poller = new Poller(() => this.readBoard(), { intervalMs: BOARD_MS, jitterMs: BOARD_JITTER_MS });
      this.poller.start();
    } else {
      this.readBoard();
    }
  }

  async readBoard() {
    let messages;
    try {
      messages = await this.api.request('GET', `${this.api.javaURI}/api/groups/chat/${encodeURIComponent(this.groupId)}/messages`, undefined, { absolute: true });
    } catch (error) {
      if (!this.destroyed && !this.drawn) this.list.replaceChildren(LoopDom.el('p', 'ocs__text', { text: this.words.board_failed }));
      return { ok: false, status: error?.status ?? 0 };
    }
    if (this.destroyed || typeof this.RecordMarkers?.parse !== 'function') return { ok: true, status: 200 };
    const since = StandupModel.boardSince(messages, { RecordMarkers: this.RecordMarkers, groupId: this.groupId, now: () => new Date(this.now()) });
    this.drawBoard(StandupModel.board(messages, { RecordMarkers: this.RecordMarkers, since, words: this.words }));
    return { ok: true, status: 200 };
  }

  drawBoard(rows) {
    const signature = JSON.stringify(rows.map(row => [row.author, row.did, row.next, row.blocked]));
    if (signature === this.drawn) return;
    const first = this.drawn === undefined;
    this.drawn = signature;
    if (!rows.length) {
      this.list.replaceChildren(LoopDom.el('p', 'ocs__text', { text: this.words.board_empty }));
      return;
    }
    const list = LoopDom.el('ol', `ocs__tree ocs__tree--timeline${first ? ' ocs__enter' : ''}`, { attrs: { 'aria-label': this.words.board_title } });
    rows.forEach(row => {
      const item = LoopDom.el('li', 'ocs__tree-item', { attrs: { 'data-standup': row.author } });
      const head = LoopDom.el('div');
      head.append(LoopDom.el('strong', '', { text: row.author }));
      if (row.blocked) head.append(document.createTextNode(' '), LoopDom.pill(this.words.board_blocked, 'warn'));
      head.append(document.createTextNode(' '), LoopDom.el('small', '', { text: GitHubBrief.clock(row.at.getTime(), { locale: this.context.locale, timeZone: this.context.timeZone }) }));
      item.append(head);
      [['blocked', this.words.board_blocked], ['did', this.words.board_did], ['next', this.words.board_next]].forEach(([field, label]) => {
        if (!row[field]) return;
        const line = LoopDom.el('div');
        line.append(LoopDom.el('b', '', { text: label }), document.createTextNode(`: ${row[field]}`));
        item.append(line);
      });
      list.append(item);
    });
    this.list.replaceChildren(list);
  }

  static storage() {
    try {
      return globalThis.localStorage ?? null;
    } catch {
      return null;
    }
  }
}
