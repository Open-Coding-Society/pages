// Waiting on you (docs/github-loop.md), the mentor lounge's first section: the open pull requests in the
// mentor's teams' repos that ask for the mentor's review by GitHub login or carry the review label
// (calls.github.review-label), oldest first. Spring (GET /api/github/radar) answers every open pull
// request that asks anyone or carries the label; the mentor's login never leaves this browser (the
// lounge keeps it in localStorage ocs-github-login, as the standup does), so the page picks the rows.
//
// It reads once as ASKED when the lounge opens, then as BACKGROUND every calls.github.radar-minutes
// while Spring says background reads are allowed (the answer's live and refreshMinutes). Each row opens
// the pull request on GitHub, or asks for the team's board call with ?walk=<pull request>, so the call
// can walk through it (calls' CallGitHub.open, when code-together registered the opener).
import { GitHubBrief } from './github-brief.js';
import { LoopDom } from './loop-dom.js';

const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;
const PULL = /^https:\/\/github\.com\/[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}\/pull\/[1-9]\d{0,8}$/;
const CHECK_TONES = Object.freeze({ passing: 'good', failing: 'bad', pending: 'warn', none: 'neutral' });
const STORAGE_KEY = 'ocs-github-login';
const MINUTE_MS = 60_000;

const sameLogin = (a, b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();

/** GitHubRadar.mount(container, options) draws the section; the statics are its rules, used like Java's Math. */
export class GitHubRadar {
  static STORAGE_KEY = STORAGE_KEY;

  /** The rows for this login (or, with none, only the labelled ones), oldest first. */
  static rows(radar, login) {
    const rows = Array.isArray(radar?.rows) ? radar.rows : [];
    return rows
      .filter(row => row && Number.isSafeInteger(row.number) && row.number > 0 && typeof row.url === 'string')
      .filter(row => row.labelled === true || (login && Array.isArray(row.reviewers) && row.reviewers.some(reviewer => sameLogin(reviewer, login))))
      .sort((a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0) || a.number - b.number);
  }

  /** The mentor's login: one set on the lounge (this browser), else their uid when it is login-shaped. */
  static loginFor(uid, stored) {
    if (typeof stored === 'string' && LOGIN.test(stored)) return stored;
    return typeof uid === 'string' && LOGIN.test(uid) ? uid : null;
  }

  static isLogin(value) {
    return typeof value === 'string' && LOGIN.test(value);
  }

  /** "Today", "1 day", "16 days". */
  static age(days, words) {
    const value = Number.isSafeInteger(days) && days > 0 ? days : 0;
    if (value === 0) return words.age_new;
    return value === 1 ? words.age_one : LoopDom.fill(words.age, { days: value });
  }

  /** The team's board call with the pull request to walk through, or null for anything but a pull request on github.com. */
  static walkHref(row, baseurl = '') {
    if (!PULL.test(String(row?.url)) || !Number.isSafeInteger(row?.groupId) || row.groupId < 1) return null;
    const query = new URLSearchParams({ group: String(row.groupId), purpose: 'board', walk: row.url });
    return `${baseurl}/calls/?${query}`;
  }

  /** One pull request as a board row: its age, its title (opening it on GitHub), its team and why, its checks and Walk. */
  static rowNode(row, { words, login, label, baseurl = '' }) {
    const item = LoopDom.el('li', 'ocs__board-row', { attrs: { 'data-pull': row.url } });
    const age = LoopDom.el('time', 'ocs__board-time', { text: GitHubRadar.age(row.days, words), attrs: { datetime: typeof row.createdAt === 'string' ? row.createdAt : null } });
    const href = LoopDom.githubUrl(row.url);
    const title = href
      ? LoopDom.el('a', 'ocs__board-what', { attrs: { href, target: '_blank', rel: 'noopener noreferrer', 'data-loop': 'radar-open' } })
      : LoopDom.el('b', 'ocs__board-what');
    title.append(document.createTextNode(`#${row.number} ${typeof row.title === 'string' ? row.title : ''}`));
    if (href) title.append(document.createTextNode(' '), LoopDom.el('i', 'fas fa-arrow-up-right-from-square', { attrs: { 'aria-hidden': 'true' } }));
    const asksYou = login && Array.isArray(row.reviewers) && row.reviewers.some(reviewer => sameLogin(reviewer, login));
    const why = asksYou ? words.asked_you : LoopDom.fill(words.labeled, { label });
    const where = LoopDom.el('em', 'ocs__board-where', { text: `${typeof row.team === 'string' ? row.team : ''} · ${why}` });
    const end = LoopDom.el('div', 'ocs__links ocs__board-end');
    const state = Object.prototype.hasOwnProperty.call(CHECK_TONES, row.checks?.state) ? row.checks.state : 'none';
    end.append(LoopDom.pill(words[`checks_${state}`], CHECK_TONES[state], { hook: 'radar-checks' }));
    const walk = GitHubRadar.walkHref(row, baseurl);
    if (walk) {
      end.append(LoopDom.link(words.walk, walk, 'ocs__btn small', {
        icon: 'fa-person-chalkboard', hook: 'radar-walk', attrs: { 'aria-label': LoopDom.fill(words.walk_label, { team: row.team ?? '', number: row.number }) },
      }));
    }
    item.append(age, title, where, end);
    return item;
  }

  static mount(container, options) {
    const radar = new GitHubRadar(container, options);
    radar.start();
    return radar;
  }

  /**
   * @param {HTMLElement} container the lounge's section body
   * @param {object} options connection ({javaURI, fetchOptions, fetch}), words (github_loop.yml radar),
   *   reasons (github_loop.yml reasons), uid (the mentor's), baseurl, motion, storage (localStorage),
   *   timers, now, locale, timeZone, hide (takes the section away when GitHub or the radar is off; by
   *   default the container's section leaves the page, since a grammar section's display beats hidden)
   */
  constructor(container, { connection, words = {}, reasons = {}, uid = null, baseurl = '', motion = null, storage = GitHubRadar.storage(), timers = globalThis, now = () => Date.now(), locale, timeZone, hide = null, warn = (message, error) => console.warn(message, error) }) {
    Object.assign(this, { container, connection, words, reasons, uid, baseurl, motion, storage, timers, now, locale, timeZone, warn });
    this.hide = typeof hide === 'function' ? hide : () => this.container.closest?.('section')?.remove();
    this.answer = null;
    this.timer = null;
    this.changing = false;
    this.destroyed = false;
    this.login = GitHubRadar.loginFor(uid, this.stored());
    this.parts = {
      who: LoopDom.el('div', 'ocs__stack', { attrs: { 'data-loop': 'radar-login' } }),
      body: LoopDom.el('div', 'ocs__stack', { attrs: { 'data-loop': 'radar-body', 'aria-live': 'polite', 'aria-busy': 'true' } }),
    };
    this.container.append(this.parts.who, this.parts.body);
  }

  start() {
    this.drawWho();
    this.parts.body.replaceChildren(LoopDom.skeleton(3));
    this.read(false);
  }

  destroy() {
    this.destroyed = true;
    if (this.timer !== null) this.timers.clearTimeout(this.timer);
    this.timer = null;
  }

  async read(background) {
    if (this.destroyed) return;
    try {
      const answer = await GitHubBrief.radar(this.connection, { background });
      if (this.destroyed) return;
      this.answer = answer;
      this.drawRows();
      this.schedule(answer);
    } catch (error) {
      if (this.destroyed) return;
      this.failed(error, background);
    }
  }

  // The next background read, while Spring allows them (live), every refreshMinutes.
  schedule(answer) {
    if (this.timer !== null) this.timers.clearTimeout(this.timer);
    this.timer = null;
    const minutes = Number(answer?.refreshMinutes);
    if (answer?.live !== true || !Number.isFinite(minutes) || minutes < 1) return;
    this.timer = this.timers.setTimeout(() => {
      this.timer = null;
      if (globalThis.document?.visibilityState === 'hidden') this.schedule(this.answer);
      else this.read(true);
    }, minutes * MINUTE_MS);
  }

  failed(error, background) {
    this.parts.body.removeAttribute('aria-busy');
    if (error?.reason === 'GITHUB_OFF' || error?.reason === 'NOT_A_MENTOR') {
      this.destroy();
      this.hide();
      return;
    }
    // A background read that fails keeps what is on screen; the next one tries again.
    if (background && this.answer) {
      this.schedule(this.answer);
      return;
    }
    const template = this.reasons[error?.reason] ?? this.words.error;
    const text = GitHubBrief.sentence(template, { retryAfter: error?.retryAfter, asOf: null }, { now: this.now, locale: this.locale, timeZone: this.timeZone });
    this.parts.body.replaceChildren(LoopDom.banner(text || this.words.error, 'warn', {
      alert: true, hook: 'radar-failed', action: { label: this.words.retry, run: () => this.retry() },
    }));
  }

  retry() {
    this.parts.body.setAttribute('aria-busy', 'true');
    this.parts.body.replaceChildren(LoopDom.skeleton(3));
    this.read(false);
  }

  drawRows() {
    const label = typeof this.answer?.label === 'string' ? this.answer.label : '';
    const rows = GitHubRadar.rows(this.answer, this.login);
    this.parts.body.removeAttribute('aria-busy');
    const parts = [];
    if (rows.length) {
      // Each row ends in a checks pill and Walk, so a folded row gives them their own line (ocs__board--actions).
      const board = LoopDom.el('ol', 'ocs__board ocs__board--actions', { attrs: { 'aria-label': this.words.title, 'data-loop': 'radar-rows' } });
      board.append(...rows.map(row => GitHubRadar.rowNode(row, { words: this.words, login: this.login, label, baseurl: this.baseurl })));
      parts.push(board);
    } else {
      parts.push(LoopDom.el('p', 'ocs__text', { text: LoopDom.fill(this.words.empty, { label }), attrs: { 'data-loop': 'radar-empty' } }));
    }
    const notes = [];
    if (this.answer?.stale === true) {
      notes.push(GitHubBrief.sentence(this.words.stale, { asOf: this.answer.asOf }, { now: this.now, locale: this.locale, timeZone: this.timeZone }));
    }
    if (Number.isSafeInteger(this.answer?.unread) && this.answer.unread > 0) notes.push(LoopDom.fill(this.words.unread, { count: this.answer.unread }));
    notes.filter(Boolean).forEach(note => parts.push(LoopDom.el('p', 'ocs__text', { text: note, attrs: { 'data-loop': 'radar-note' } })));
    this.parts.body.replaceChildren(...parts);
    this.drawWho();
  }

  // Who the rows are for: the login, with Change; or, with none (or while changing), the field.
  drawWho() {
    const label = typeof this.answer?.label === 'string' ? this.answer.label : '';
    if (this.login && !this.changing) {
      const change = LoopDom.button(this.words.login_change, 'ocs__btn small', { icon: 'fa-pen', hook: 'radar-change' });
      change.addEventListener('click', () => {
        this.changing = true;
        this.drawWho();
        this.parts.who.querySelector('input')?.focus?.();
      });
      const line = LoopDom.el('p', 'ocs__text', { text: LoopDom.fill(this.words.login_is, { login: this.login, label: label || '' }) });
      this.parts.who.replaceChildren(line, LoopDom.links(change));
      return;
    }
    const id = 'github-radar-login';
    const input = LoopDom.el('input', 'ocs__input', { attrs: { id, type: 'text', maxlength: '39', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', 'aria-describedby': `${id}-hint` } });
    input.value = this.login ?? '';
    const field = LoopDom.el('div', 'ocs__field');
    field.append(
      LoopDom.el('label', 'ocs__label', { text: this.words.login_label, attrs: { for: id } }),
      input,
      LoopDom.el('small', '', { text: this.words.login_hint, attrs: { id: `${id}-hint` } }),
    );
    const save = LoopDom.button(this.words.login_save, 'ocs__btn small accent', { icon: 'fa-check', hook: 'radar-save' });
    const submit = () => this.saveLogin(input, field, save);
    save.addEventListener('click', submit);
    input.addEventListener('keydown', event => { if (event.key === 'Enter') submit(); });
    const parts = [];
    if (!this.login) parts.push(LoopDom.el('p', 'ocs__text', { text: LoopDom.fill(this.words.no_login, { label: label || '' }) }));
    parts.push(field, LoopDom.links(save));
    this.parts.who.replaceChildren(...parts);
  }

  saveLogin(input, field, button) {
    const value = String(input.value ?? '').trim();
    if (!GitHubRadar.isLogin(value)) {
      this.motion?.Feedback?.failed?.(field, { message: this.words.bad_login, field: input });
      return;
    }
    try {
      this.storage?.setItem(STORAGE_KEY, value);
    } catch (error) {
      this.warn('GitHub loop: the login could not be kept in this browser, so it lasts until the page closes', error);
    }
    this.login = value;
    this.changing = false;
    this.motion?.Feedback?.done?.(button, this.words.refreshed);
    if (this.answer) this.drawRows();
    else this.drawWho();
    this.parts.who.querySelector('button')?.focus?.();
  }

  stored() {
    try {
      return this.storage?.getItem(STORAGE_KEY) ?? null;
    } catch {
      return null;
    }
  }

  static storage() {
    try {
      return globalThis.localStorage ?? null;
    } catch {
      return null;
    }
  }
}
