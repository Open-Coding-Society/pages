// Loads what the Grades overview needs. I/O only: the shaping is in grade-summary.js and
// deadlines.js. Every address comes from the page's start-up script, so this module never
// imports config.js.

/** Thrown when Spring says nobody is signed in, so pages can show a sign-in prompt instead of an error. */
export class SignedOutError extends Error {
  constructor() {
    super("Not signed in");
    this.name = "SignedOutError";
  }
}

async function getJson(url, fetchOptions, label) {
  const response = await fetch(url, fetchOptions);
  if (response.status === 401 || response.status === 403) throw new SignedOutError();
  if (!response.ok) throw new Error(`${label}: HTTP ${response.status}`);
  return response.json();
}

/**
 * The signed-in person, their submissions and the assignment list (points, dueDate,
 * contentUrl) from Spring. Throws SignedOutError when nobody is signed in.
 */
export async function loadGrades({ javaURI, fetchOptions }) {
  const info = await getJson(`${javaURI}/api/assignment-submission-view/user-info`, fetchOptions, "Who is signed in");
  if (!info?.username) throw new SignedOutError();
  const [person, submissions, assignments] = await Promise.all([
    getJson(`${javaURI}/api/person/uid/${encodeURIComponent(info.username)}`, fetchOptions, "Your account"),
    getJson(`${javaURI}/api/assignment-submission-view/list`, fetchOptions, "Your submissions"),
    // The only assignment list that includes contentUrl and dueDate; View Grades already used it.
    getJson(`${javaURI}/api/assignments/debug`, fetchOptions, "Assignments"),
  ]);
  return {
    personId: person?.id ?? null,
    submissions: Array.isArray(submissions) ? submissions : [],
    assignments: Array.isArray(assignments) ? assignments : [],
  };
}

/**
 * The student's courses from Flask, lowercase, as the navbar reads them. Null when they
 * cannot be loaded, which callers treat as "every course".
 */
export async function loadCourses({ pythonURI, fetchOptions }) {
  try {
    const response = await fetch(`${pythonURI}/api/user/class`, fetchOptions);
    if (!response.ok) {
      console.warn(`Grades overview: courses unavailable (HTTP ${response.status}); showing every course`);
      return null;
    }
    const data = await response.json();
    const classes = Array.isArray(data?.class) ? data.class : [data?.class].filter(Boolean);
    return classes.map((course) => String(course).trim().toLowerCase()).filter(Boolean);
  } catch (error) {
    console.warn("Grades overview: courses unavailable; showing every course", error);
    return null;
  }
}

/** The site's assignment pages with their courses and weeks (assets/data/assignment-course-manifest.json). */
export async function loadManifest(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Assignment list: HTTP ${response.status}`);
  const manifest = await response.json();
  return Array.isArray(manifest) ? manifest : [];
}

/** The school weeks (_data/school_calendar.yml) that index.md wrote as #gradesSchoolWeeks, or {} without them. */
export function readSchoolWeeks(doc = document) {
  const node = doc.getElementById("gradesSchoolWeeks");
  if (!node) return {};
  try {
    return JSON.parse(node.textContent) || {};
  } catch (error) {
    console.warn("Grades overview: school weeks are not valid JSON", error);
    return {};
  }
}
