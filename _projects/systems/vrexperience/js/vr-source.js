// Where the hub's facts come from: vr-backend, the server the game reports to. This is the only file that knows its
// routes, so another game can bring its own source with the same methods. js/sample-source.js is one with made-up people.
import { fill } from './dom.js';
import { SourceError } from './source-error.js';

const TIME_LIMIT_MS = 20_000; // a server that never answers must not leave the page on "Loading"
const WHO_LIMIT_MS = 8000; // everything waits for who it is, and vr-backend itself gives up on OCS after 4 seconds

/** The answer's JSON, or undefined when it is anything else, such as an error page. */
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
 * @param {object} options.fetchOptions the site's own (assets/js/api/config.js), which send the OCS sign-in cookie. The
 *   header added to them asks vr-backend to go by that cookie and by no other sign-in
 * @param {object} options.words every word the hub shows; this reads sign_in.problems
 * @param {Function} [options.fetch] the browser's fetch, unless a test brings its own
 */
export function createVrSource({ baseUrl, fetchOptions, words, fetch = (...request) => globalThis.fetch(...request) }) {
  const { problems } = words.sign_in;
  const headers = { ...fetchOptions.headers, 'X-OCS-Account': '1' };
  let expected = {}; // the header that says whom the page is for

  async function send(method, path, { body, limit = TIME_LIMIT_MS, about = expected } = {}) {
    let response;
    let text;
    try {
      response = await fetch(`${baseUrl}${path}`, {
        ...fetchOptions,
        headers: { ...headers, ...about },
        method,
        signal: AbortSignal.timeout(limit),
        cache: 'no-store', // names and scores aren't left in the cache of a shared Chromebook
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      text = await response.text(); // the connection can still drop here
    } catch (cause) {
      throw new SourceError(problems.no_answer, 0, { cause });
    }
    const answer = parse(text);
    if (!response.ok) {
      const said = typeof answer?.message === 'string' ? answer.message.trim() : '';
      throw new SourceError(said || fill(problems.refused, { status: response.status }), response.status, {
        isSomebodyElse: response.status === 409 && answer?.changed_person === true, hasReason: Boolean(said),
      });
    }
    // Such as the sign-in page of a school's Wi-Fi, which answers 200 to everything.
    if (answer === null || typeof answer !== 'object') throw new SourceError(problems.unreadable, response.status);
    return answer;
  }

  /** A 403 without a reason, such as a proxy's page, doesn't come from vr-backend. So it says nothing about the account. */
  async function me() {
    try {
      const person = await send('GET', '/api/id', { limit: WHO_LIMIT_MS, about: {} });
      if (person.uid) return person;
    } catch (error) {
      if (error.status !== 403 || error.hasReason) throw error;
      throw new SourceError(error.message, 0, { cause: error });
    }
    throw new SourceError(problems.unreadable, 200);
  }

  const ask = (method, path, body) => send(method, path, { body });
  const part = encodeURIComponent;
  return {
    kind: 'vr',
    me,
    /** Whom the page is for: the uid from me(), or null. The server refuses a request that names somebody else than the cookie. */
    expect(uid) { expected = uid === null ? {} : { 'X-VR-Person': part(uid) }; },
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
  };
}
