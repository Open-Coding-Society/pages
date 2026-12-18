// GitHub in calls: Spring's /api/github routes asked the way calls-api.js asks the calls routes, each
// refusal turned into its reason file's sentence (data/reasons/GITHUB_*.yml), and a registry of openers
// so each feature opens the GitHub links it knows (a file, a pull request, a team's site) without
// editing another's code. The browser never asks api.github.com for calls: Spring's GitHubReader does,
// within one hourly budget (Spring's docs/github.md). A calls module never imports another system, so
// Messages' GitHubLinks parser comes in through the page's context (context.records.GitHubLinks).

// A route under /api/github: lower-case words, then checked parts; '.' and '..' never.
const PATH = /^\/[a-z][a-z0-9-]*(?:\/[A-Za-z0-9._-]+)*$/;
const KINDS = Object.freeze(['blob', 'pull', 'repo', 'issue', 'pages']);
const OPEN_ON_GITHUB = 'open-on-github';
const SENTENCES = /(?<=[.!?])\s+/;

/** A refused or failed GitHub request, with its reason's sentence and the copy Spring kept, if any. */
export class CallGitHubError extends Error {
  constructor({ status = 0, reason = null, retryAfter = null, copy = null, asOf = null, text = '', tone = 'warn' } = {}) {
    super(`GitHub request failed: ${status}${reason ? ` ${reason}` : ''}`);
    this.name = 'CallGitHubError';
    this.status = status;
    this.reason = reason;
    this.retryAfter = retryAfter;
    this.copy = copy;
    this.asOf = asOf;
    this.text = text;
    this.tone = tone;
  }
}

/**
 * CallGitHub.get(path, params, context) asks Spring; CallGitHub.register(kind, opener) and
 * CallGitHub.open(url, context) open links; on(settings) and live(settings) read the two switches.
 * context is a call panel's (api, settings, reason, toasts, records), or the same keys from any page.
 */
export class CallGitHub {
  static KINDS = KINDS;
  static #openers = new Map();

  /** Whether GitHub reads may happen: the calls settings' github switch. */
  static on(settings) {
    return settings?.value?.('github') === true;
  }

  /** Whether background reads (ship moments, the radar, the timelapse) run too: githubLive. */
  static live(settings) {
    return settings?.value?.('githubLive') === true;
  }

  /** The address of a route under /api/github, with its params as a query; a path that isn't one throws. */
  static url(javaURI, path, params = {}) {
    if (typeof path !== 'string' || !PATH.test(path) || path.split('/').some((part) => part === '.' || part === '..')) {
      throw new TypeError(`CallGitHub: ${String(path)} isn't a route under /api/github`);
    }
    const query = new URLSearchParams();
    Object.entries(params ?? {}).forEach(([key, value]) => {
      if (value === null || value === undefined) return;
      if (!['string', 'number', 'boolean'].includes(typeof value)) throw new TypeError(`CallGitHub: param ${key} must be text, a number or true/false`);
      query.append(key, String(value));
    });
    const search = query.toString();
    return `${String(javaURI).replace(/\/+$/, '')}/api/github${path}${search ? `?${search}` : ''}`;
  }

  /**
   * GET /api/github<path>: the answer, or a CallGitHubError with the reason's sentence. With context.settings
   * saying GitHub is off (or unread), nothing is asked.
   */
  static async get(path, params = {}, context = {}) {
    const api = context.api;
    if (!api || typeof api.javaURI !== 'string' || typeof api.send !== 'function') {
      throw new TypeError('CallGitHub.get needs the page\'s CallsApi as context.api');
    }
    const url = CallGitHub.url(api.javaURI, path, params);
    if (context.settings !== undefined && !CallGitHub.on(context.settings)) {
      throw CallGitHub.refusal({ status: 404, reason: 'GITHUB_OFF' }, context);
    }
    const init = { ...api.fetchOptions, method: 'GET', headers: { ...api.fetchOptions?.headers } };
    let response;
    try {
      response = await api.send(url, init);
    } catch (error) {
      throw Object.assign(CallGitHub.refusal({ status: 0, reason: 'NETWORK' }, context), { cause: error });
    }
    let text = '';
    try {
      text = await response.text();
    } catch (error) {
      if (response.ok) throw Object.assign(CallGitHub.refusal({ status: 0, reason: 'NETWORK' }, context), { cause: error });
    }
    const body = CallGitHub.#json(text);
    if (!response.ok) {
      const seconds = Number.parseInt(response.headers.get('Retry-After') ?? '', 10);
      throw CallGitHub.refusal({
        status: response.status,
        reason: typeof body?.reason === 'string' ? body.reason : null,
        retryAfter: Number.isFinite(seconds) ? seconds : null,
        copy: body?.stale === true && body.copy !== undefined ? body.copy : null,
        asOf: body?.stale === true && typeof body.asOf === 'string' ? body.asOf : null,
      }, context);
    }
    return body ?? undefined;
  }

  /** A CallGitHubError for a reason, its sentence filled in from the reason's file. */
  static refusal({ status, reason, retryAfter = null, copy = null, asOf = null }, context = {}) {
    const entry = reason ? context.reason?.(reason) ?? null : null;
    return new CallGitHubError({
      status, reason, retryAfter, copy, asOf,
      text: CallGitHub.words(reason, { retryAfter, asOf }, context),
      tone: entry?.tone === 'bad' ? 'bad' : 'warn',
    });
  }

  /** A reason's sentence: its file's text (or the glossary's line) with {time} and {asOf} filled in. */
  static words(code, { retryAfter = null, asOf = null } = {}, context = {}) {
    if (!code) return context.reasonWords?.(code) ?? '';
    const template = context.reason?.(code)?.text ?? context.reasonWords?.(code) ?? '';
    return CallGitHub.sentence(template, { retryAfter, asOf }, context);
  }

  /**
   * Fills {time} (now plus retryAfter seconds, as a clock time) and {asOf} (the copy's time, with its day when
   * it isn't today). A sentence whose slot has nothing to fill it is left out, so a busy answer with no copy
   * never says what's on screen.
   */
  static sentence(template, { retryAfter = null, asOf = null } = {}, { now = () => Date.now(), locale, timeZone } = {}) {
    const at = Number.isFinite(retryAfter) && retryAfter >= 0 ? now() + retryAfter * 1000 : null;
    const copyTime = typeof asOf === 'string' ? Date.parse(asOf) : Number.NaN;
    const values = {
      time: at === null ? null : CallGitHub.#clock(at, { locale, timeZone }),
      asOf: Number.isNaN(copyTime) ? null : CallGitHub.#since(copyTime, now(), { locale, timeZone }),
    };
    return String(template ?? '').split(SENTENCES)
      .filter((part) => !Object.keys(values).some((key) => values[key] === null && part.includes(`{${key}}`)))
      .map((part) => part.replace(/\{(time|asOf)\}/g, (slot, key) => values[key]))
      .join(' ');
  }

  /**
   * Opens one kind of GitHub link (blob, pull, repo, issue, pages) with opener(link, context). The newest
   * opener of a kind is the one used; the function it gives back lets go of the kind, and only if this opener
   * still holds it, so a panel leaving never takes a newer panel's opener.
   */
  static register(kind, opener) {
    if (!KINDS.includes(kind)) throw new TypeError(`CallGitHub.register: ${String(kind)} isn't one of ${KINDS.join(', ')}`);
    if (typeof opener !== 'function') throw new TypeError('CallGitHub.register: an opener is a function (link, context)');
    CallGitHub.#openers.set(kind, opener);
    return () => {
      if (CallGitHub.#openers.get(kind) === opener) CallGitHub.#openers.delete(kind);
    };
  }

  /**
   * A GitHub link someone gave in a call: its kind's opener opens it. A link OCS doesn't open says so; a
   * kind nobody opens here (or an opener that fails) shows one toast with Open on GitHub.
   * @returns {Promise<{opened: boolean, reason: string|null, link: object|null}>}
   */
  static async open(url, context = {}) {
    const link = context.records?.GitHubLinks?.parse?.(url) ?? null;
    if (!link) {
      CallGitHub.#toast(context, CallGitHub.words('GITHUB_LINK_NOT_ALLOWED', {}, context), CallGitHub.#tone('GITHUB_LINK_NOT_ALLOWED', context), null);
      return { opened: false, reason: 'GITHUB_LINK_NOT_ALLOWED', link: null };
    }
    const opener = CallGitHub.#openers.get(link.kind);
    if (opener) {
      try {
        await opener(link, context);
        return { opened: true, reason: null, link };
      } catch (error) {
        if (error instanceof CallGitHubError) {
          CallGitHub.#toast(context, error.text, error.tone, CallGitHub.#openOnGitHub(link, context));
          return { opened: false, reason: error.reason, link };
        }
        (context.warn ?? console.warn)('Calls: a GitHub opener failed', error);
      }
    }
    CallGitHub.#toast(context, CallGitHub.words('GITHUB_NO_OPENER', {}, context), CallGitHub.#tone('GITHUB_NO_OPENER', context),
      CallGitHub.#openOnGitHub(link, context));
    return { opened: false, reason: 'GITHUB_NO_OPENER', link };
  }

  // The toast's action: the link as the parser rebuilt it, on github.com (or the team's site), in a new tab.
  static #openOnGitHub(link, context) {
    const action = context.reason?.('GITHUB_NO_OPENER')?.action;
    if (action?.id !== OPEN_ON_GITHUB || !action.label) return null;
    const openWindow = context.openWindow ?? ((url) => globalThis.open?.(url, '_blank', 'noopener,noreferrer'));
    return { label: action.label, run: () => openWindow(link.url) };
  }

  static #toast(context, text, tone, action) {
    if (typeof context.toasts?.show === 'function' && text) context.toasts.show(text, { tone, action });
  }

  static #tone(code, context) {
    return context.reason?.(code)?.tone === 'bad' ? 'bad' : 'warn';
  }

  static #json(text) {
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  }

  static #clock(ms, { locale, timeZone }) {
    return new Date(ms).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit', timeZone });
  }

  // The copy's time; with its day when that isn't today.
  static #since(ms, now, { locale, timeZone }) {
    const day = (when) => new Date(when).toLocaleDateString(locale, { timeZone });
    if (day(ms) === day(now)) return CallGitHub.#clock(ms, { locale, timeZone });
    return new Date(ms).toLocaleString(locale, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone });
  }
}
