// Where the hub's facts come from: vr-backend, the server the game reports to. This is the only file that knows its
// routes, so another game can bring its own source with the same methods. js/sample-source.js is one with made-up people.
import { fill } from './dom.js';

const TIME_LIMIT_MS = 20_000; // a server that never answers must not leave the page on "Loading"

/** A request that didn't work. `message` is ready to show, and `status` is the HTTP status, 0 when no answer arrived. */
export class SourceError extends Error {
  constructor(message, status = 0, options = {}) {
    super(message, options);
    this.name = 'SourceError';
    this.status = status;
  }
}

/** The answer's JSON, or undefined when it is anything else, such as the plain text of a sign-out or an error page. */
function parse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * vr-backend as a source. Every method resolves with the server's JSON unchanged, or rejects with a SourceError.
 *
 * @param {object} options
 * @param {string} options.baseUrl vr-backend's address, with no slash at its end
 * @param {object} options.fetchOptions the site's own (assets/js/api/config.js), which send the sign-in cookie
 * @param {object} options.words every word the hub shows; this reads sign_in.problems
 * @param {Function} [options.fetch] the browser's fetch, unless a test brings its own
 */
export function createVrSource({ baseUrl, fetchOptions, words, fetch = (...request) => globalThis.fetch(...request) }) {
  const { problems } = words.sign_in;
  let leaving = Promise.resolve(); // settles when the last sign-out is over

  async function send(method, path, body) {
    let response;
    let text;
    try {
      response = await fetch(`${baseUrl}${path}`, {
        ...fetchOptions,
        method,
        signal: AbortSignal.timeout(TIME_LIMIT_MS),
        cache: 'no-store', // names and scores aren't left in the cache of a shared Chromebook
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      text = await response.text(); // the connection can still drop here
    } catch (cause) {
      throw new SourceError(problems.no_answer, 0, { cause });
    }
    const answer = parse(text);
    if (response.ok) return { answer, status: response.status };
    const said = typeof answer?.message === 'string' ? answer.message.trim() : '';
    throw new SourceError(said || fill(problems.refused, { status: response.status }), response.status);
  }

  // A sign-out takes the cookie away when its answer arrives. Anything sent before that would still be the last
  // person's, and a new sign-in would lose its cookie to it, so every other request waits.
  async function ask(method, path, body) {
    await leaving.catch(() => {});
    const { answer, status } = await send(method, path, body);
    // Such as the sign-in page of a school's Wi-Fi, which answers 200 to everything.
    if (answer === null || typeof answer !== 'object') throw new SourceError(problems.unreadable, status);
    return answer;
  }

  const part = encodeURIComponent;
  return {
    kind: 'vr',
    me: () => ask('GET', '/api/id'),
    catalog: () => ask('GET', '/api/vr/missions'),
    mine: () => ask('GET', '/api/vr/assignments'),
    classes: () => ask('GET', '/api/vr/classes'),
    classResults: (classId) => ask('GET', `/api/vr/classes/${part(classId)}/results`),
    progress: (uid) => ask('GET', `/api/learners/${part(uid)}/progress`),
    signIn: (uid, password) => ask('POST', '/api/authenticate', { uid, password }),
    /** Resolves with nothing. The server refuses it with a 401 when the sign-in is already over: that counts as done. */
    signOut() {
      leaving = send('DELETE', '/api/authenticate').then(() => {}, (error) => {
        if (error.status !== 401) throw error;
      });
      return leaving;
    },
  };
}
