// Asks Flask for an answer, on a site that runs without Spring (`spring: false`). Flask already
// has a route that takes instructions and text (POST /api/gemini) and answers when it is done.
import { AiError, PageAi } from './page-ai.js';

const REASONS = { 401: 'signed_out', 403: 'signed_out', 429: 'limit', 503: 'busy' };

export class FlaskPageAi extends PageAi {
  #url;
  #options;
  #fetch;
  #longestMs;

  constructor({ pythonURI, fetchOptions, fetchImpl = (...args) => globalThis.fetch(...args), longestMs = 100000 }) {
    super();
    this.#url = `${String(pythonURI).replace(/\/+$/, '')}/api/gemini`;
    this.#options = fetchOptions;
    this.#fetch = fetchImpl;
    this.#longestMs = longestMs;
  }

  async ask(kind, instructions, text, { signal } = {}) {
    const limit = AbortSignal.timeout(this.#longestMs);
    const fetchImpl = this.#fetch; // called unbound: window.fetch refuses another `this`
    let response;
    let json;
    try {
      response = await fetchImpl(this.#url, {
        ...this.#options, method: 'POST', credentials: 'include', body: JSON.stringify({ prompt: instructions, text }),
        signal: signal ? AbortSignal.any([signal, limit]) : limit,
      });
      json = await response.json();
    } catch (error) {
      if (signal && signal.aborted) throw signal.reason;
      if (limit.aborted) throw new AiError('timeout', error);
      throw new AiError(response ? 'unavailable' : 'network', error);
    }
    if (!response.ok) throw new AiError(REASONS[response.status] || 'unavailable');
    if (!json || typeof json.text !== 'string' || !json.text.trim()) throw new AiError('unavailable');
    // The way out the instructions give it. Spring reads this itself (UiBuilderAiService).
    if (/"declined"\s*:/.test(json.text) && !/"(?:sections|made_up)"\s*:/.test(json.text)) throw new AiError('declined');
    return json.text;
  }
}
