// Spring calls for lesson requirements: the only module of the Requirements section that does I/O.
//
// The page passes javaURI and fetchOptions from assets/js/api/config.js (the cookie and CORS
// settings every Spring call uses), so this module keeps ./ imports only. Spring answers every
// refusal with {"error": "..."}; RequirementsApiError carries that text and the status.

const BASE_PATH = "/api/lesson-requirements";

/** Words for refusals that Spring answers without a useful message. */
export const REQUIREMENT_MESSAGES = Object.freeze({
  401: "Sign in to manage lesson requirements.",
  403: "Only teachers and admins can manage lesson requirements.",
  network: "Could not reach the server. Check your connection and try again.",
});

/** Thrown when a request fails; `status` is the HTTP status, or 0 when the server was not reached. */
export class RequirementsApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "RequirementsApiError";
    this.status = status;
  }
}

/** A person as the student picker needs it. */
function toStudent(person) {
  return { id: person.id, uid: person.uid ?? "", name: person.name || person.uid || `#${person.id}` };
}

/**
 * Requests for /api/lesson-requirements, plus the existing person and group searches the student
 * picker reuses (/api/people/search and /api/groups/search). `fetchImpl` is for tests.
 */
export class RequirementsApi {
  #javaURI;
  #fetchOptions;
  #fetch;

  constructor({ javaURI, fetchOptions = {}, fetchImpl = globalThis.fetch }) {
    if (!javaURI) throw new Error("RequirementsApi needs javaURI from config.js");
    this.#javaURI = javaURI;
    this.#fetchOptions = fetchOptions;
    this.#fetch = fetchImpl;
  }

  /** Every requirement, newest first: [{id, unit, requiredCount, dueDate, lessonCount, studentCount, students}]. */
  list() {
    return this.#request("GET", BASE_PATH);
  }

  /** body: {unit, requiredCount, dueDate, studentIds}; resolves to the saved requirement. */
  create(body) {
    return this.#request("POST", BASE_PATH, body);
  }

  update(id, body) {
    return this.#request("PUT", `${BASE_PATH}/${encodeURIComponent(id)}`, body);
  }

  /** Resolves to null once Spring answers 204. */
  remove(id) {
    return this.#request("DELETE", `${BASE_PATH}/${encodeURIComponent(id)}`);
  }

  /** [{personId, uid, name, completedCount, requiredCount, met, lessons: [{assignmentId, name, contentUrl, firstSubmittedAt, late}]}]. */
  progress(id) {
    return this.#request("GET", `${BASE_PATH}/${encodeURIComponent(id)}/progress`);
  }

  /** The units that have lessons, by topic then number: [{unit: "java:1", lessonCount}]. */
  units() {
    return this.#request("GET", `${BASE_PATH}/units`);
  }

  /** People whose name or email contains the text: [{id, uid, name}]. */
  async searchPeople(query) {
    const people = await this.#request("GET", `/api/people/search?query=${encodeURIComponent(query)}`);
    return (Array.isArray(people) ? people : []).filter((person) => person?.id != null).map(toStudent);
  }

  /** Groups (class periods included) whose name contains the text, with their members. */
  async searchGroups(name) {
    const groups = await this.#request("GET", `/api/groups/search?name=${encodeURIComponent(name)}`);
    return (Array.isArray(groups) ? groups : []).filter((group) => group?.id != null).map((group) => ({
      id: group.id,
      name: group.name || `Group ${group.id}`,
      period: group.period ?? null,
      course: group.course ?? null,
      members: (group.members || []).filter((member) => member?.id != null && !member.mentor).map(toStudent),
    }));
  }

  async #request(method, path, body) {
    let response;
    try {
      response = await this.#fetch(`${this.#javaURI}${path}`, {
        ...this.#fetchOptions,
        method,
        cache: "no-store",
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch {
      throw new RequirementsApiError(REQUIREMENT_MESSAGES.network, 0);
    }
    if (response.status === 204) return null;
    let payload = null;
    try {
      payload = await response.json();
    } catch {
      // A proxy error page is not JSON; the status below still explains the failure.
    }
    if (!response.ok) {
      const message = payload?.error || REQUIREMENT_MESSAGES[response.status]
        || `The request failed (HTTP ${response.status}).`;
      throw new RequirementsApiError(message, response.status);
    }
    return payload;
  }
}
