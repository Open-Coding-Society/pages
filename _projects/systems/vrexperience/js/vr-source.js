// Where the hub's facts come from: vr-backend, the server the game reports to. This is the only file that knows its
// routes, so another game can bring its own source with the same methods. js/sample-source.js is one with made-up people.
import { fill } from './dom.js';
import { SourceError } from './source-error.js';

const TIME_LIMIT_MS = 20_000; // a server that never answers must not leave the page on "Loading"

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

  async function send(method, path, body, more = {}) {
    let response;
    let text;
    try {
      response = await fetch(`${baseUrl}${path}`, {
        ...fetchOptions,
        method,
        signal: AbortSignal.timeout(TIME_LIMIT_MS),
        cache: 'no-store', // names and scores aren't left in the cache of a shared Chromebook
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        ...more,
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

  async function read(method, path, body) {
    const { answer, status } = await send(method, path, body);
    // Such as the sign-in page of a school's Wi-Fi, which answers 200 to everything.
    if (answer === null || typeof answer !== 'object') throw new SourceError(problems.unreadable, status);
    return answer;
  }

  // A sign-out takes the cookie away when its answer arrives. Anything sent before that would still be the last
  // person's, and a new sign-in would lose its cookie to it, so every other request waits.
  async function ask(method, path, body) {
    await leaving.catch(() => {});
    return read(method, path, body);
  }

  /**
   * vr-backend's own website has a sign-in too, which its API asks first and this sign-out doesn't end. So "done" isn't
   * enough: only when the server no longer knows anybody here are they signed out. `keepalive`: somebody who closes the
   * tab right after pressing Sign out is signed out too.
   */
  async function leave() {
    try {
      await send('DELETE', '/api/authenticate', undefined, { keepalive: true });
      await read('GET', '/api/id');
    } catch (error) {
      if (error.status === 401) return;
      throw error;
    }
    throw new SourceError(problems.still_signed_in, 200);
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

    // What a teacher changes. vr-backend checks again whose class it is.
    addClass: (name) => ask('POST', '/api/vr/classes', { name }),
    renameClass: (classId, name) => ask('PUT', `/api/vr/classes/${part(classId)}`, { name }),
    deleteClass: (classId) => ask('DELETE', `/api/vr/classes/${part(classId)}`),
    addLearners: (classId, uids) => ask('POST', `/api/vr/classes/${part(classId)}/learners`, { uids }),
    removeLearner: (classId, uid) => ask('DELETE', `/api/vr/classes/${part(classId)}/learners/${part(uid)}`),
    addAssignment: (classId, assignment) => ask('POST', `/api/vr/classes/${part(classId)}/assignments`, assignment),
    editAssignment: (id, changes) => ask('PUT', `/api/vr/assignments/${part(id)}`, changes),
    deleteAssignment: (id) => ask('DELETE', `/api/vr/assignments/${part(id)}`),
    // Whom a teacher can add to a class. js/hub-data.js people() drops what the picker doesn't show.
    accounts: () => ask('GET', '/api/admin/accounts'),
    sections: () => ask('GET', '/api/section'),

    signIn: (uid, password) => ask('POST', '/api/authenticate', { uid, password }),
    /**
     * Resolves with nothing once the server knows nobody in this browser. The server refuses it with a 401 when the
     * sign-in is already over: that counts as done. A 403 is an account that may not be used: nobody can see anything
     * with it, but the browser keeps its cookie until the next sign-in.
     */
    signOut() {
      leaving = leave();
      return leaving;
    },
  };
}
