// Spring's match night routes (/api/matching/{event}, docs/match-night.md in Spring), made with the page's
// javaURI and fetchOptions. A refusal throws MatchApiError with Spring's reason.

export class MatchApiError extends Error {
  constructor(status, reason) {
    super(`Match night request failed: ${status}${reason ? ` ${reason}` : ''}`);
    this.name = 'MatchApiError';
    this.status = status;
    this.reason = reason;
  }
}

/** One client for one event's match night: new MatchApi({ javaURI, fetchOptions, event }). */
export class MatchApi {
  static EVENT = /^[a-z0-9][a-z0-9-]{0,63}$/;

  constructor({ javaURI, fetchOptions, event, fetch = (url, init) => globalThis.fetch(url, init) }) {
    this.javaURI = String(javaURI ?? '').replace(/\/+$/, '');
    this.base = `${this.javaURI}/api/matching/${encodeURIComponent(event)}`;
    this.fetchOptions = fetchOptions ?? {};
    this.send = fetch;
  }

  me() {
    return this.request('GET', `${this.javaURI}/api/person/get`);
  }

  groupsOf(personId) {
    return this.request('GET', `${this.javaURI}/api/groups/person/${encodeURIComponent(personId)}`);
  }

  candidates() {
    return this.request('GET', `${this.base}/candidates`);
  }

  sheet(project = null) {
    return this.request('GET', `${this.base}/sheet${project ? `?project=${encodeURIComponent(project)}` : ''}`);
  }

  saveSheet(ranking, project = null) {
    return this.request('PUT', `${this.base}/sheet`, project ? { project, ranking } : { ranking });
  }

  proposal() {
    return this.request('GET', `${this.base}/proposal`);
  }

  confirm(pairs) {
    return this.request('POST', `${this.base}/confirm`, { pairs });
  }

  async request(method, url, body = undefined) {
    const init = { ...this.fetchOptions, method, headers: { ...(this.fetchOptions.headers ?? {}) } };
    if (body !== undefined) init.body = JSON.stringify(body);
    let response;
    try {
      response = await this.send(url, init);
    } catch (error) {
      throw Object.assign(new MatchApiError(0, 'NETWORK'), { cause: error });
    }
    const text = await response.text().catch(() => '');
    if (!response.ok) {
      let reason = null;
      try {
        reason = JSON.parse(text)?.reason ?? null;
      } catch {
        reason = null;
      }
      throw new MatchApiError(response.status, typeof reason === 'string' ? reason : null);
    }
    return text ? JSON.parse(text) : null;
  }
}
