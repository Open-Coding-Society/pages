// Asks Spring for an answer (/api/ui-builder/ai/answers). Spring writes it in the background,
// because it can take longer than the server keeps a request open: this starts it, asks how it is
// going, and stops it when the person cancels. config.js gives javaURI and fetchOptions, whose
// headers Spring's request guard needs.
import { AiError, PageAi } from './page-ai.js';

const PATH = '/api/ui-builder/ai/answers';
const REFUSALS = { 401: 'signed_out', 409: 'still_writing', 429: 'limit', 503: 'busy' };
const PATIENCE = 3; // checks in a row that may fail (a Wi-Fi drop, a restart) before giving up
const REASONS = new Set(['declined', 'unavailable', 'unreadable']);

const wait = (ms, signal) => new Promise((resolve, reject) => {
  const stop = () => { clearTimeout(timer); reject(signal.reason); };
  const timer = setTimeout(() => { if (signal) signal.removeEventListener('abort', stop); resolve(); }, ms);
  if (signal) signal.addEventListener('abort', stop, { once: true });
});

export class SpringPageAi extends PageAi {
  #url;
  #options;
  #fetch;
  #everyMs;
  #longestMs;
  #requestMs;

  // requestMs: how long one request may take. Each is short, so a longer one is a stalled connection.
  constructor({ javaURI, fetchOptions, fetchImpl = (...args) => globalThis.fetch(...args), everyMs = 1000, longestMs = 240000, requestMs = 15000 }) {
    super();
    this.#url = `${String(javaURI).replace(/\/+$/, '')}${PATH}`;
    this.#options = fetchOptions;
    this.#fetch = fetchImpl;
    this.#everyMs = everyMs;
    this.#longestMs = longestMs;
    this.#requestMs = requestMs;
  }

  async ask(kind, instructions, text, { signal } = {}) {
    const started = Date.now();
    let answer = await this.#request('POST', '', { signal, body: { kind, instructions, text } });
    try {
      while (answer.state === 'writing') {
        if (Date.now() - started > this.#longestMs) throw new AiError('timeout');
        await wait(this.#everyMs, signal);
        answer = await this.#progress(answer, { signal });
      }
    } catch (error) {
      // Nobody waits for it any more: Spring stops, and the next page can start.
      this.#request('DELETE', `/${encodeURIComponent(answer.id)}`, { keepalive: true }).catch(() => {});
      throw error;
    }
    if (answer.state === 'ready') return answer.answer;
    throw new AiError(REASONS.has(answer.reason) ? answer.reason : 'unavailable');
  }

  // How it is going now, or `answer` as it was when this check didn't get through.
  async #progress(answer, { signal }) {
    try {
      const now = await this.#request('GET', `/${encodeURIComponent(answer.id)}`, { signal });
      return { ...now, missed: 0 };
    } catch (error) {
      const missed = (answer.missed || 0) + 1;
      if (missed >= PATIENCE || !(error instanceof AiError) || !['network', 'unavailable'].includes(error.reason)) throw error;
      return { ...answer, missed };
    }
  }

  async #request(method, path, { body, signal, keepalive = false } = {}) {
    const fetchImpl = this.#fetch; // called unbound: window.fetch refuses another `this`
    const limit = AbortSignal.timeout(this.#requestMs);
    let response;
    let json;
    try {
      response = await fetchImpl(`${this.#url}${path}`, { ...this.#options, method, credentials: 'include', cache: 'no-store', signal: signal ? AbortSignal.any([signal, limit]) : limit, keepalive, ...(body ? { body: JSON.stringify(body) } : {}) });
      const text = await response.text();
      json = text ? JSON.parse(text) : {};
    } catch (error) {
      if (signal && signal.aborted) throw signal.reason;
      throw new AiError(response ? 'unavailable' : 'network', error);
    }
    if (!response.ok) throw new AiError(REFUSALS[response.status] || 'unavailable');
    return json;
  }
}
