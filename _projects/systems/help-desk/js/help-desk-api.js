// Spring calls for the Help Desk (/api/help-desk, mvc/helpdesk): the only module in this
// project that fetches. The page passes javaURI and fetchOptions from assets/js/api/config.js,
// so this module keeps ./ imports only. The student is always the signed-in account.

/** A refusal from Spring: `status` says what kind, `reason` names a mentor-rule refusal. */
export class HelpDeskApiError extends Error {
  /**
   * @param {string} message what Spring said, worded for the student
   * @param {number} status the HTTP status, 0 when Spring didn't answer
   * @param {string} [reason] Spring's refusal code, such as mentor_no_direct_messages
   */
  constructor(message, status, reason = '') {
    super(message);
    this.name = 'HelpDeskApiError';
    this.status = status;
    this.reason = reason;
  }
}

/** The Help Desk's requests to Spring. Each resolves to Spring's JSON. */
export class HelpDeskApi {
  static PATH = '/api/help-desk';
  static UNAVAILABLE = 'The Help Desk isn’t running on this site’s server yet. Ask your teacher to update the backend.';

  #javaURI;
  #fetchOptions;
  #fetch;

  /**
   * @param {object} options
   * @param {string} options.javaURI Spring's address
   * @param {object} options.fetchOptions the cookie and CORS settings every Spring call uses
   * @param {Function} [options.fetchImpl] fetch, or a stand-in for tests
   */
  constructor({ javaURI, fetchOptions, fetchImpl = globalThis.fetch }) {
    if (!javaURI) throw new Error('HelpDeskApi needs javaURI from config.js');
    this.#javaURI = javaURI;
    this.#fetchOptions = fetchOptions || {};
    // Called as a plain function: the browser's fetch refuses to run as another object's method
    // ("Illegal invocation"), which is how a stored this.#fetch(...) would call it.
    this.#fetch = (...args) => fetchImpl.call(globalThis, ...args);
  }

  /** @returns {Promise<object>} the signed-in person; rejects 401 when nobody is signed in */
  me() {
    return this.#request('GET', '/api/person/get', undefined, { absolute: true });
  }

  /**
   * The board.
   * @param {{status?: string, course?: string, lesson?: string}} [filters]
   */
  board({ status = 'open', course = '', lesson = '' } = {}) {
    const query = new URLSearchParams({ status });
    if (course) query.set('course', course);
    if (lesson) query.set('lesson', lesson);
    return this.#request('GET', `/requests?${query}`);
  }

  /** @returns {Promise<{requested: object[], helping: object[]}>} */
  mine() {
    return this.#request('GET', '/requests/mine');
  }

  /** @param {{lessonUrl, lessonTitle, course, part, description, urgency}} request */
  ask(request) {
    return this.#request('POST', '/requests', request);
  }

  /** Matches you as the helper; the answer carries the conversation to open. */
  volunteer(id) {
    return this.#request('POST', `/requests/${encodeURIComponent(id)}/volunteer`);
  }

  resolve(id) {
    return this.#request('POST', `/requests/${encodeURIComponent(id)}/resolve`);
  }

  /** Puts a matched request back on the board. */
  release(id) {
    return this.#request('POST', `/requests/${encodeURIComponent(id)}/release`);
  }

  /** Takes back an open request of your own. */
  withdraw(id) {
    return this.#request('DELETE', `/requests/${encodeURIComponent(id)}`);
  }

  profile() {
    return this.#request('GET', '/profile');
  }

  /** @param {{bio?, expertise?, courses?, available?}} profile */
  saveProfile(profile) {
    return this.#request('PUT', '/profile', profile);
  }

  /** Students available to help, optionally in one course. */
  helpers(course = '') {
    return this.#request('GET', `/helpers${course ? `?course=${encodeURIComponent(course)}` : ''}`);
  }

  /** The help line of a course ('' for every course): GET /api/calls/help-line/queue. */
  helpLine(course = '') {
    const query = course ? `?course=${encodeURIComponent(course)}` : '';
    return this.#request('GET', `/api/calls/help-line/queue${query}`, undefined, { absolute: true });
  }

  /** Puts the student's own request on their team's help line: POST .../requests/{id}/team. */
  linkTeam(requestId, groupId) {
    return this.#request('POST', `/api/calls/help-line/requests/${encodeURIComponent(requestId)}/team`, { groupId },
      { absolute: true });
  }

  /** The team's mentor answers a ticket: POST .../requests/{id}/visit. */
  visit(requestId) {
    return this.#request('POST', `/api/calls/help-line/requests/${encodeURIComponent(requestId)}/visit`, {},
      { absolute: true });
  }

  /** The groups a person is in, with their members: GET /api/groups/person/{id}. */
  groupsOf(personId) {
    return this.#request('GET', `/api/groups/person/${encodeURIComponent(personId)}`, undefined, { absolute: true });
  }

  /** A mentor's own hours: GET /api/mentor-hours/mine. */
  mentorHours() {
    return this.#request('GET', '/api/mentor-hours/mine', undefined, { absolute: true });
  }

  /** The live calls this person may join: GET /api/calls/live. */
  liveCalls() {
    return this.#request('GET', '/api/calls/live', undefined, { absolute: true });
  }

  async #request(method, path, body, { absolute = false } = {}) {
    const url = `${this.#javaURI}${absolute ? '' : HelpDeskApi.PATH}${path}`;
    let response;
    try {
      response = await this.#fetch(url, {
        ...this.#fetchOptions,
        method,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch (error) {
      throw new HelpDeskApiError('Could not reach the Help Desk. Check your connection and try again.', 0);
    }
    let payload = null;
    try {
      const text = await response.text();
      payload = text ? JSON.parse(text) : null;
    } catch {
      // A proxy's error page isn't JSON; the status below still says what failed.
    }
    // Spring's own 404 for a route it doesn't have ({status, error: "Not Found", path}), unlike the Help Desk's
    // "No such help request": the server hasn't been updated with the Help Desk.
    if (response.status === 404 && !absolute && (!payload?.error || payload.error === 'Not Found' || payload.path)) {
      throw new HelpDeskApiError(HelpDeskApi.UNAVAILABLE, 404, 'unavailable');
    }
    if (!response.ok) {
      throw new HelpDeskApiError(payload?.error || `The Help Desk answered HTTP ${response.status}.`,
        response.status, typeof payload?.reason === 'string' ? payload.reason : '');
    }
    return payload;
  }
}
