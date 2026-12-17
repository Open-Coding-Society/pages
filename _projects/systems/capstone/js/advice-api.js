// Spring's advice receipts routes (/api/advice, docs/advice-receipts.md in Spring), made with the team
// room's javaURI and fetchOptions. A refusal throws AdviceApiError with Spring's reason and, for a 503,
// the seconds its Retry-After asks to wait.

export class AdviceApiError extends Error {
  constructor(status, reason, retryAfter = null) {
    super(`Advice request failed: ${status}${reason ? ` ${reason}` : ''}`);
    this.name = 'AdviceApiError';
    this.status = status;
    this.reason = reason;
    this.retryAfter = retryAfter;
  }
}

/** One client for /api/advice: new AdviceApi({ javaURI, fetchOptions, fetch }). */
export class AdviceApi {
  constructor({ javaURI, fetchOptions, fetch = (url, init) => globalThis.fetch(url, init) }) {
    this.base = `${String(javaURI ?? '').replace(/\/+$/, '')}/api/advice`;
    this.fetchOptions = fetchOptions ?? {};
    this.send = fetch;
  }

  /** A team's advice with its receipts, its repo and, for a mentor, whether they opted in. */
  read(groupId) {
    return this.request('GET', `?groupId=${encodeURIComponent(groupId)}`);
  }

  optIn(on) {
    return this.request('PUT', '/me/opt-in', { optIn: Boolean(on) });
  }

  add(groupId, text) {
    return this.request('POST', '', { groupId, text });
  }

  setRepo(groupId, repo) {
    return this.request('PUT', '/repo', { groupId, repo });
  }

  refresh(groupId) {
    return this.request('POST', '/refresh', { groupId });
  }

  receipt(adviceId, url) {
    return this.request('POST', `/${encodeURIComponent(adviceId)}/receipt`, { url });
  }

  async request(method, path, body = undefined) {
    const init = { ...this.fetchOptions, method, headers: { ...(this.fetchOptions.headers ?? {}) } };
    if (body !== undefined) init.body = JSON.stringify(body);
    let response;
    try {
      response = await this.send(`${this.base}${path}`, init);
    } catch (error) {
      throw Object.assign(new AdviceApiError(0, 'NETWORK'), { cause: error });
    }
    let text = '';
    try {
      text = await response.text();
    } catch {
      text = '';
    }
    if (!response.ok) {
      let reason = null;
      try {
        reason = JSON.parse(text)?.reason ?? null;
      } catch {
        reason = null;
      }
      const seconds = Number.parseInt(response.headers?.get?.('Retry-After') ?? '', 10);
      throw new AdviceApiError(response.status, typeof reason === 'string' ? reason : null, Number.isFinite(seconds) ? seconds : null);
    }
    return text ? JSON.parse(text) : null;
  }
}
