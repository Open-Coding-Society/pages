// The hub's addresses. Pure functions: an address goes in and params come out, or the other way round.
//
//   #today  #students  #calendar  #adventures
//   #classes/<id>         Students, with that class chosen
//   #classes/<id>/<uid>   that learner, in the details pane
//
// params are { tab, classId, uid }. classId is a number and uid is text; both are null when the address has none.

/** The tabs each kind of visitor has, in order. Signed out, "today" is where the sign-in form is. */
export const TABS = Object.freeze({
  teacher: Object.freeze(['today', 'students', 'calendar', 'adventures']),
  student: Object.freeze(['today', 'calendar', 'adventures']),
  guest: Object.freeze(['today', 'adventures']),
  out: Object.freeze(['adventures', 'today']),
});

const PLACES = new Set(TABS.teacher);
const place = (tab, classId = null, uid = null) => ({ tab, classId, uid });

function decoded(text) {
  try {
    return decodeURIComponent(text);
  } catch (_) {
    return ''; // a broken % code
  }
}

/** The params an address stands for, or null when it isn't one of the hub's. */
export function readAddress(hash) {
  const [head, id, name, ...rest] = String(hash ?? '').replace(/^#/, '').split('/');
  if (id === undefined) {
    if (head === 'classes') return place('students'); // the old VR site's address for its class list
    return PLACES.has(head) ? place(head) : null;
  }
  // At most 9 digits, so the id is always a number vr-backend can hold.
  if (head !== 'classes' || rest.length || !/^[1-9]\d{0,8}$/.test(id)) return null;
  if (name === undefined || name === '') return place('students', Number(id));
  const uid = decoded(name);
  return uid.trim() ? place('students', Number(id), uid) : null;
}

/** The address of a place in the hub. */
export function writeAddress({ tab, classId = null, uid = null }) {
  if (tab !== 'students' || classId === null) return `#${tab}`;
  return uid === null ? `#classes/${classId}` : `#classes/${classId}/${encodeURIComponent(uid)}`;
}

/**
 * Where `hash` leads for this kind of visitor ("teacher", "student", "guest" or "out"). An address that is unknown,
 * or that they have no view for, leads to Today, or to Adventures when signed out. A visitor who is signed out
 * and opens a teacher's or the calendar's address gets the sign-in there, but never with a learner's id in it.
 */
export function placeFor(hash, visitor) {
  const found = readAddress(hash);
  if (visitor === 'out') return found ? { ...found, uid: null } : place('adventures');
  return found && TABS[visitor].includes(found.tab) ? found : place('today');
}

/** Which kind of visitor an account from /api/id is. vr-backend checks every request again; this only picks the view. */
export function visitorOf(person) {
  if (!person) return 'out';
  if (person.is_teacher || person.is_admin) return 'teacher';
  return person.limited || person.role === 'Guest' ? 'guest' : 'student';
}

/** The tab to mark as current. Signed out, every place but Adventures is the sign-in. */
export function tabFor({ tab }, visitor) {
  return TABS[visitor].includes(tab) ? tab : 'today';
}
