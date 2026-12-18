// The GitHub loop's reads from Spring (docs/github-loop.md): a team's brief (GET /api/github/brief/{groupId}),
// the kit's repo route (GET /api/github/repo/{groupId}) and the mentor's review radar (GET /api/github/radar).
// The browser never asks api.github.com: Spring's GitHubReader does, within its hourly budget. A refusal
// becomes a GitHubBriefError with Spring's reason, its Retry-After and, when GitHub was busy or out of
// reach, the last copy Spring kept and when it was read.
//
// The calls page hands its panels a CallsApi (send), the team room a TeamGroupApi (fetch), and the lounge
// javaURI and fetchOptions; GitHubBrief.connection reads any of them.

// A route under /api/github: lower-case words, then ids; never '.' or '..'.
const PATH = /^\/[a-z][a-z0-9-]*(?:\/[A-Za-z0-9_-]+)*$/;
const SENTENCES = /(?<=[.!?])\s+/;
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/** A refused or failed read: Spring's reason, Retry-After seconds, and the copy it kept (stale), if any. */
export class GitHubBriefError extends Error {
  constructor({ status = 0, reason = null, retryAfter = null, copy = null, asOf = null } = {}) {
    super(`GitHub loop request failed: ${status}${reason ? ` ${reason}` : ''}`);
    this.name = 'GitHubBriefError';
    this.status = status;
    this.reason = reason;
    this.retryAfter = retryAfter;
    this.copy = copy;
    this.asOf = asOf;
  }
}

/** GitHubBrief.read(connection, groupId, { since }), GitHubBrief.repo(...), GitHubBrief.radar(...). */
export class GitHubBrief {
  static #repos = new Map(); // "javaURI|groupId" -> the repo route's promise, for this page's life
  static #briefs = new Map(); // "javaURI|groupId" -> the default brief's promise, for this page's life

  /**
   * { javaURI, fetchOptions, fetch } from a CallsApi (its send), a TeamGroupApi (its fetch) or the
   * page's own values; null when there is no Spring to ask.
   */
  static connection(source) {
    if (!source || typeof source.javaURI !== 'string' || !source.javaURI) return null;
    const fetchOptions = source.fetchOptions && typeof source.fetchOptions === 'object' ? source.fetchOptions : {};
    let fetch;
    if (typeof source.send === 'function') fetch = (url, init) => source.send(url, init);
    else if (typeof source.fetch === 'function') fetch = (url, init) => source.fetch(url, init);
    else fetch = (url, init) => globalThis.fetch(url, init);
    return { javaURI: source.javaURI.replace(/\/+$/, ''), fetchOptions, fetch };
  }

  /** The address of a route under /api/github with its params; anything else throws. */
  static url(javaURI, path, params = {}) {
    if (typeof path !== 'string' || !PATH.test(path)) throw new TypeError(`GitHubBrief: ${String(path)} isn't a route under /api/github`);
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== null && value !== undefined && value !== '') query.append(key, String(value));
    });
    const search = query.toString();
    return `${javaURI}/api/github${path}${search ? `?${search}` : ''}`;
  }

  /** GET a route: its JSON, or a GitHubBriefError (status 0 and NETWORK when nothing answered). */
  static async ask(connection, path, params = {}) {
    if (!connection) throw new GitHubBriefError({ status: 0, reason: 'NETWORK' });
    const url = GitHubBrief.url(connection.javaURI, path, params);
    const init = { ...connection.fetchOptions, method: 'GET', headers: { ...connection.fetchOptions.headers } };
    let response;
    try {
      response = await connection.fetch(url, init);
    } catch (error) {
      throw Object.assign(new GitHubBriefError({ status: 0, reason: 'NETWORK' }), { cause: error });
    }
    let body = null;
    try {
      const text = await response.text();
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    if (!response.ok) {
      const seconds = Number.parseInt(response.headers?.get?.('Retry-After') ?? '', 10);
      const stale = body?.stale === true && body.copy !== undefined && body.copy !== null;
      throw new GitHubBriefError({
        status: response.status,
        reason: typeof body?.reason === 'string' ? body.reason : null,
        retryAfter: Number.isFinite(seconds) ? seconds : null,
        copy: stale ? body.copy : null,
        asOf: stale && typeof body.asOf === 'string' ? body.asOf : null,
      });
    }
    return body;
  }

  /** A team's brief since a time (an ISO string, or null for Spring's default: the last call's end). */
  static read(connection, groupId, { since = null } = {}) {
    return GitHubBrief.ask(connection, `/brief/${GitHubBrief.id(groupId)}`, { since });
  }

  /**
   * The kit's repo route for a team ({repo, languages, ...}). The Repo tab and the stack chips both
   * want it, so one page asks once; forget() after the repo changes.
   */
  static repo(connection, groupId) {
    const key = `${connection?.javaURI}|${GitHubBrief.id(groupId)}`;
    if (!GitHubBrief.#repos.has(key)) {
      const asked = GitHubBrief.ask(connection, `/repo/${GitHubBrief.id(groupId)}`);
      // A refusal isn't kept, so the next look asks again.
      asked.catch(() => GitHubBrief.#repos.delete(key));
      GitHubBrief.#repos.set(key, asked);
    }
    return GitHubBrief.#repos.get(key);
  }

  static forget(connection, groupId) {
    GitHubBrief.#repos.delete(`${connection?.javaURI}|${GitHubBrief.id(groupId)}`);
  }

  /**
   * A team's brief from Spring's default start (its last call's end), asked once per page: the
   * timeline's Next steps lines and the Repo tab's first view share it. forgetBrief() after a change.
   */
  static shared(connection, groupId) {
    const key = `${connection?.javaURI}|${GitHubBrief.id(groupId)}`;
    if (!GitHubBrief.#briefs.has(key)) {
      const asked = GitHubBrief.read(connection, groupId);
      asked.catch(() => GitHubBrief.#briefs.delete(key));
      GitHubBrief.#briefs.set(key, asked);
    }
    return GitHubBrief.#briefs.get(key);
  }

  static forgetBrief(connection, groupId) {
    GitHubBrief.#briefs.delete(`${connection?.javaURI}|${GitHubBrief.id(groupId)}`);
  }

  /**
   * A capstone team's entry in /capstone/teams.json ({group, title, url, repo, board}), found by its exact
   * Messages group name; null without the file (no capstone system), for a group it doesn't list, or on
   * any failure.
   */
  static async team({ teamsUrl, group, fetch = (url, init) => globalThis.fetch(url, init) }) {
    if (!teamsUrl || typeof group !== 'string' || !group) return null;
    try {
      const response = await fetch(teamsUrl, { credentials: 'same-origin' });
      if (!response.ok) return null;
      const teams = JSON.parse(await response.text());
      return (Array.isArray(teams) ? teams : []).find(entry => entry && entry.group === group) ?? null;
    } catch {
      return null;
    }
  }

  /** The mentor's review radar; background reads are the lounge's timed refreshes. */
  static radar(connection, { background = false } = {}) {
    return GitHubBrief.ask(connection, '/radar', { background: background ? 'true' : 'false' });
  }

  /**
   * The brief's start for a choice on the Repo tab: 'last' (Spring's default), or a number of days, cut
   * to the hour so the reads it names stay the same for an hour and Spring's cache answers them.
   */
  static since(choice, { now = () => new Date() } = {}) {
    const days = Number(choice);
    if (choice === 'last' || !Number.isInteger(days) || days < 1) return null;
    const start = now().getTime() - days * DAY_MS;
    return new Date(start - (start % HOUR_MS)).toISOString();
  }

  /**
   * A reason's sentence with {time} (now plus retryAfter) and {asOf} (the copy's time, with its day
   * when that isn't today) filled in. A sentence whose slot has nothing to fill it is left out, so a
   * busy answer with no copy never says what's on screen (as calls' CallGitHub.sentence).
   */
  static sentence(template, { retryAfter = null, asOf = null } = {}, { now = () => Date.now(), locale, timeZone } = {}) {
    const at = Number.isFinite(retryAfter) && retryAfter >= 0 ? now() + retryAfter * 1000 : null;
    const copyTime = typeof asOf === 'string' ? Date.parse(asOf) : Number.NaN;
    const values = {
      time: at === null ? null : GitHubBrief.clock(at, { locale, timeZone }),
      asOf: Number.isNaN(copyTime) ? null : GitHubBrief.when(copyTime, now(), { locale, timeZone }),
    };
    return String(template ?? '').split(SENTENCES)
      .filter(part => !Object.keys(values).some(key => values[key] === null && part.includes(`{${key}}`)))
      .map(part => part.replace(/\{(time|asOf)\}/g, (slot, key) => values[key]))
      .join(' ');
  }

  static clock(ms, { locale, timeZone } = {}) {
    return new Date(ms).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit', timeZone });
  }

  /** A time as a clock time today, else with its day. */
  static when(ms, now, { locale, timeZone } = {}) {
    const day = when => new Date(when).toLocaleDateString(locale, { timeZone });
    if (day(ms) === day(now)) return GitHubBrief.clock(ms, { locale, timeZone });
    return new Date(ms).toLocaleString(locale, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone });
  }

  static id(value) {
    const id = Number(value);
    if (!Number.isSafeInteger(id) || id < 1) throw new TypeError(`GitHubBrief: a group id is a positive whole number, not ${String(value)}`);
    return id;
  }
}
