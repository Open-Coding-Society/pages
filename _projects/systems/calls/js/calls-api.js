// Spring's /api/calls routes (mvc/calls in the Spring repo). Every request carries the sign-in
// cookie and the X-Origin header from config.js's fetchOptions, and every refusal becomes a
// CallsApiError with Spring's {"reason": ...}, so the page decides what to say from one field.

// Spring's path patterns: ids are positive whole numbers, identities [A-Za-z0-9_-]{1,64}
// (CallApiRestController), so nothing else can reach a route.
const IDENTITY = /^[A-Za-z0-9_-]{1,64}$/;
const COURSE = /^[A-Za-z0-9]{1,32}$/;
// A relay channel's name (a CallRelayChannel's on Spring): lowercase words with dashes.
const CHANNEL = /^[a-z][a-z0-9-]{0,31}$/;

/** A refused or failed request: the HTTP status (0 when nothing answered), Spring's reason, and Retry-After seconds. */
export class CallsApiError extends Error {
  constructor(status, reason, retryAfter = null) {
    super(`Calls request failed: ${status}${reason ? ` ${reason}` : ''}`);
    this.name = 'CallsApiError';
    this.status = status;
    this.reason = reason;
    this.retryAfter = retryAfter;
  }
}

/** One client for the calls routes; make it with config.js's javaURI and fetchOptions. */
export class CallsApi {
  /**
   * routeBase and headers are for guest pages (guests-and-play): their mesh routes are
   * routeBase/{join,hello,beat,signal,state,leave} with no call id, and headers carries the guest's
   * key. The defaults keep /api/calls/{id}/mesh/* and the sign-in cookie.
   */
  constructor({ javaURI, fetchOptions, fetch = null, routeBase = null, headers = {} }) {
    if (typeof javaURI !== 'string' || !javaURI) throw new TypeError('CallsApi: javaURI must be config.js\'s javaURI');
    if (!fetchOptions || typeof fetchOptions !== 'object') throw new TypeError('CallsApi: fetchOptions must be config.js\'s fetchOptions');
    this.javaURI = javaURI.replace(/\/+$/, '');
    this.base = `${this.javaURI}/api/calls`;
    this.fetchOptions = fetchOptions;
    if (routeBase !== null && !(typeof routeBase === 'string' && routeBase.startsWith(`${this.base}/`))) {
      throw new TypeError('CallsApi: routeBase must be one of Spring\'s /api/calls routes');
    }
    this.routeBase = routeBase;
    this.headers = { ...headers };
    this.fetch = fetch;
    // Called as a plain function: window.fetch called as a method of this object throws "Illegal invocation".
    this.send = fetch ?? ((url, init) => globalThis.fetch(url, init));
  }

  /** The same client with other mesh routes and headers (a guest page's). */
  with({ routeBase = null, headers = {} }) {
    return new CallsApi({ javaURI: this.javaURI, fetchOptions: this.fetchOptions, fetch: this.fetch, routeBase, headers });
  }

  /** What this school's calls can do: {media, mediaConfigured, feed, features}. CallSettings reads it. */
  settings() {
    return this.request('GET', '/settings');
  }

  /** The same for a signed-out page, Booleans only: {media, features}. */
  publicSettings() {
    return this.request('GET', '/settings/public');
  }

  /** The calls running now that the person may join, [{id, title, contextType, count, oneOnOne}], or one course's. */
  live(course = null) {
    if (course === null) return this.request('GET', '/live');
    if (typeof course !== 'string' || !COURSE.test(course)) throw new TypeError(`CallsApi.live: a course is a class group's name, not ${String(course)}`);
    return this.request('GET', `/live?course=${course.toUpperCase()}`);
  }

  /** Who is signed in (Spring's GET /api/person/get, with id and roles), for Calls home. */
  me() {
    return this.request('GET', `${this.javaURI}/api/person/get`, undefined, { absolute: true });
  }

  /** The groups a person is in (Messages' GET /api/groups/person/{id}), for Calls home's Start a call. */
  groupsOf(personId) {
    return this.request('GET', `${this.javaURI}/api/groups/person/${CallsApi.id(personId)}`, undefined, { absolute: true });
  }

  /** An app message to everyone in the call (or only `to`): POST /api/calls/relay. */
  relay(callId, channel, payload, to = null) {
    if (typeof channel !== 'string' || !CHANNEL.test(channel)) throw new TypeError(`CallsApi.relay: no channel is called ${String(channel)}`);
    const body = { callId: CallsApi.id(callId), channel, payload };
    if (to !== null) body.to = CallsApi.identity(to, 'relay');
    return this.request('POST', '/relay', body);
  }

  /** A moderator puts someone's screen on the room display; they are asked first (ASK_FIRST). */
  show(id, identity) {
    return this.participant(id, identity, 'show');
  }

  /** The same, taking every other screen off. */
  showOnly(id, identity) {
    return this.participant(id, identity, 'show-only');
  }

  /** A moderator takes someone's screen off the room display. */
  hide(id, identity) {
    return this.participant(id, identity, 'hide');
  }

  /** The presenter's Allow: {pass} into the room's screen group under Galène, null under mesh; 404 NOT_ASKED. */
  allowDisplay(id) {
    return this.request('POST', `/${CallsApi.id(id)}/display/allow`);
  }

  /** The presenter's Not now, or Take my screen off. */
  leaveDisplay(id) {
    return this.request('POST', `/${CallsApi.id(id)}/display/leave`);
  }

  /** The room of a group, DM or course, made on first use: POST /api/calls. */
  open({ contextType, contextKey, purpose = null }) {
    const body = { contextType, contextKey };
    if (purpose) body.purpose = purpose;
    return this.request('POST', '', body);
  }

  /** A room the signed-in person may join: GET /api/calls/{id}. */
  get(id) {
    return this.request('GET', `/${CallsApi.id(id)}`);
  }

  /**
   * A pass into the room {url, group, token, expiresIn, canModerate, media, iceServers}: POST
   * /api/calls/{id}/token. media says what carries the video: "mesh" (MeshRoom) or "galene" (CallRoom).
   */
  token(id) {
    return this.request('POST', `/${CallsApi.id(id)}/token`);
  }

  /** A moderator sends someone to their lobby until they are resumed. */
  pause(id, identity) {
    return this.participant(id, identity, 'pause');
  }

  /** A moderator lets a paused person back in; 409 WAITING_FOR_SUPERVISOR while the rules would still keep them waiting. */
  resume(id, identity) {
    return this.participant(id, identity, 'resume');
  }

  /** A moderator sends someone out; they get no new pass until the call ends. */
  remove(id, identity) {
    return this.participant(id, identity, 'remove');
  }

  /** A moderator ends the call for everyone. */
  end(id) {
    return this.request('POST', `/${CallsApi.id(id)}/end`);
  }

  // ---- A mesh call (Spring's calls.media=mesh, MeshRoom): /api/calls/{id}/mesh/* ----

  /**
   * Joins with the pass from token(): {connection, identity, inbox, peers, people, room,
   * heartbeatSeconds}. shareOnly is a person's second connection that only sends a screen.
   */
  meshJoin(id, token, { shareOnly = false } = {}) {
    return this.mesh(id, 'join', shareOnly ? { token, shareOnly: true } : { token });
  }

  /** Asks Spring to answer on this page's inbox, to show the subscription works. */
  meshHello(id, connection) {
    return this.mesh(id, 'hello', { connection });
  }

  /** Says this page is still in the call; 404 NOT_IN_CALL once it isn't. */
  meshBeat(id, connection) {
    return this.mesh(id, 'beat', { connection });
  }

  /** Passes an offer, answer or network candidate to another page in the call. */
  meshSignal(id, connection, to, signal) {
    return this.mesh(id, 'signal', { connection, to, signal });
  }

  /** Tells the others {connection, muted, camera, screen}: whether you are muted and your streams' ids. */
  meshState(id, state) {
    return this.mesh(id, 'state', state);
  }

  /** Leaves the call; keepalive lets it finish while the tab closes. */
  meshLeave(id, connection, { keepalive = false } = {}) {
    return this.mesh(id, 'leave', { connection }, { keepalive });
  }

  // A mesh route: the call's own, or the guest routes this client was made with.
  mesh(id, step, body, options = {}) {
    if (this.routeBase !== null) return this.request('POST', `${this.routeBase}/${step}`, body, { ...options, absolute: true });
    return this.request('POST', `/${CallsApi.id(id)}/mesh/${step}`, body, options);
  }

  participant(id, identity, action) {
    return this.request('POST', `/${CallsApi.id(id)}/participants/${CallsApi.identity(identity, action)}/${action}`);
  }

  async request(method, path, body = undefined, { keepalive = false, absolute = false } = {}) {
    const init = {
      ...this.fetchOptions,
      method,
      headers: { ...this.fetchOptions.headers, ...this.headers },
    };
    if (keepalive) init.keepalive = true;
    if (body !== undefined) init.body = JSON.stringify(body);
    let response;
    try {
      response = await this.send(absolute ? path : `${this.base}${path}`, init);
    } catch (error) {
      throw Object.assign(new CallsApiError(0, 'NETWORK'), { cause: error });
    }
    let text = '';
    try {
      text = await response.text();
    } catch (error) {
      // The connection dropped while the answer was read: like no answer, unless the status already said no.
      if (response.ok) throw Object.assign(new CallsApiError(0, 'NETWORK'), { cause: error });
    }
    if (!response.ok) {
      const seconds = Number.parseInt(response.headers.get('Retry-After') ?? '', 10);
      throw new CallsApiError(response.status, CallsApi.reasonIn(text), Number.isFinite(seconds) ? seconds : null);
    }
    return text ? JSON.parse(text) : undefined;
  }

  /** Spring's {"reason": ...}, or null for an answer that isn't one (a proxy's error page). */
  static reasonIn(text) {
    try {
      const reason = JSON.parse(text)?.reason;
      return typeof reason === 'string' ? reason : null;
    } catch {
      return null;
    }
  }

  static id(value) {
    if (!Number.isSafeInteger(value) || value < 1) throw new TypeError(`CallsApi: a call id must be a positive whole number, not ${String(value)}`);
    return value;
  }

  static identity(value, action) {
    if (typeof value !== 'string' || !IDENTITY.test(value)) {
      throw new TypeError(`CallsApi.${action}: identity must match [A-Za-z0-9_-]{1,64}`);
    }
    return value;
  }
}
