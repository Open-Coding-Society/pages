// What the site knows about the signed-in person that a page can use: a first name, their GitHub
// name (the user ID they signed up with) and their classes, from Flask's /api/id. The screen shows
// each with a switch, and only what stays on is sent to the AI. Email, student ID and the rest of
// that answer are never read.

const GITHUB = /^[a-z0-9](?:[a-z0-9-]{0,38})$/i;
const TIMEOUT_MS = 8000;

export class AiPerson {
  // id: their user ID, to keep one person's form apart from the next one's. Never sent to the AI.
  constructor({ id = '', name = '', github = '', courses = [] } = {}) {
    this.id = id;
    this.name = name;
    this.github = github;
    this.courses = courses;
  }

  // body: /api/id's answer. courses: the registry's [{value, label}].
  static from(body, courses) {
    const text = (value) => (typeof value === 'string' ? value.trim() : '');
    const uid = text(body && body.uid);
    const codes = new Set((Array.isArray(body && body.class) ? body.class : []).map((code) => String(code).toLowerCase()));
    return new AiPerson({
      id: uid,
      name: text(body && body.name).split(/\s+/)[0],
      github: GITHUB.test(uid) ? uid : '',
      courses: courses.filter((course) => codes.has(course.value)),
    });
  }

  // Nobody signed in, or Flask can't say: a person with nothing to offer.
  static async read({ pythonURI, fetchOptions, courses, fetchImpl = (...args) => globalThis.fetch(...args) }) {
    try {
      const response = await fetchImpl(`${String(pythonURI).replace(/\/+$/, '')}/api/id`, { ...fetchOptions, method: 'GET', credentials: 'include', signal: AbortSignal.timeout(TIMEOUT_MS) });
      return response.ok ? AiPerson.from(await response.json(), courses) : new AiPerson();
    } catch (_) {
      return new AiPerson();
    }
  }
}
