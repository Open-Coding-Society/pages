// The rules for changing classes and assignments, with no DOM and no requests. Every word comes in from data/hub.yml.
import { counted, fromField, toField } from './assignment-words.js';
import { fill } from './dom.js';
import { breakOn, localDay } from './due-weeks.js';

const STAFF_OR_GUEST = ['Admin', 'Teacher', 'Guest'];
const DAYS_TO_PLAY = 7;
const LONGEST_BREAK = 120; // days. The summer is longer in no school calendar
const NAMES_MAX = 5; // in a question

/**
 * The missions as a list box's groups, one for each part of the game, in the game's order. With an `adventure`
 * ({title, mission_ids}), its missions come first, in a group of their own.
 */
export function missionGroups(missions, adventure = null) {
  const groups = new Map();
  const add = (key, label, { id, title }) => {
    if (!groups.has(key)) groups.set(key, { label, options: [] });
    groups.get(key).options.push({ value: id, label: title });
  };
  const isFirst = ({ id }) => Boolean(adventure?.mission_ids.includes(id));
  missions.filter(isFirst).forEach((mission) => add(null, adventure.title, mission));
  missions.filter((mission) => !isFirst(mission)).forEach((mission) => add(mission.module, mission.module_title, mission));
  return [...groups.values()];
}

/**
 * The mission to start with: the first one the class doesn't have yet, or else the first. From an `adventure` it is one of
 * that adventure's, or '' when the server has none of them: another adventure's would be assigned by mistake.
 */
export function firstMission(groups, assignments, adventure = null) {
  const given = new Set(assignments.map(({ mission_id: id }) => id));
  const ids = groups.flatMap(({ options }) => options.map(({ value }) => value))
    .filter((id) => !adventure || adventure.mission_ids.includes(id));
  return ids.find((id) => !given.has(id)) ?? ids[0] ?? '';
}

/**
 * The due date to start with: the end of the day a week from now, on the teacher's own clock. When that is in a break, the
 * first school day after it.
 */
export function dueInAWeek(now = new Date(), breaks = []) {
  const inDays = (count) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + count, 23, 59);
  // Saturday and Sunday are in a break when the Friday before them is.
  const afterFriday = (count) => ({ 6: 1, 0: 2 }[inDays(count).getDay()] ?? 0);
  const isOff = (count) => Boolean(breakOn(breaks, localDay(inDays(count - afterFriday(count)))));
  let days = DAYS_TO_PLAY;
  if (isOff(days)) while (days < LONGEST_BREAK && (isOff(days) || afterFriday(days))) days += 1;
  return inDays(days);
}

/** The accounts that can join a class: active, not staff, not a guest and not in it yet. vr-backend checks again. */
export function canJoin(accounts, inClass) {
  const already = new Set(inClass);
  return accounts.filter(({ uid, role, active }) => active && !STAFF_OR_GUEST.includes(role) && !already.has(uid));
}

/** Whether two choices of students are the same, in any order. null is the whole class. */
function sameLearners(one, other) {
  if (!one || !other) return one === other;
  return one.length === other.length && one.every((uid) => other.includes(uid));
}

/** The field has no seconds. The end of the day is its last one, or a mission finished in that minute would be late. */
const dueFrom = (field) => fromField(field.endsWith('T23:59') ? `${field}:59` : field);

/**
 * An assignment's form as vr-backend takes it, or an Error that says what to fix. For an edit, `was` is the assignment
 * as the dialog opened with it. What wasn't changed is left out: it stays exactly as it is, also when somebody else has
 * changed it meanwhile.
 */
export function assignmentFrom(values, words, { now = Date.now(), was = null } = {}) {
  const given = {};
  const note = values.note.replace(/\t/g, ' ').trim(); // the server refuses a tab, which comes with text from a table
  const needed = values.minScore === '' ? 0 : Number(values.minScore);
  if (!was || note !== was.note) given.note = note;
  if (!was || needed !== was.min_score) given.min_score = needed;
  if (!was || values.due !== toField(was.due_at)) {
    given.due_at = dueFrom(values.due);
    if (given.due_at && Date.parse(given.due_at) <= now) throw new Error(words.assign.past_due);
  }
  const uids = values.who === 'some' ? values.learners : null;
  if (was && sameLearners(uids, was.whole_class ? null : was.learners)) return given;
  if (uids && !uids.length) throw new Error(words.assign.choose_one);
  return { ...given, learners: uids };
}

/**
 * True when a request failed in a way that doesn't say whether it was done: no answer, a server error, or one we can't read.
 * Not when it was never sent (js/hub-data.js #certain).
 */
export const mayBeSaved = ({ status, isUnsent = false }) => !isUnsent && status !== undefined && (status < 400 || status >= 500);

const sameTime = (one, other) => (one && other ? Date.parse(one) === Date.parse(other) : !one === !other);

/** The assignment that was made from `sent`: one with those values whose id wasn't among `known`. */
export function madeAssignment(assignments, known, sent) {
  return assignments.find((row) => !known.has(row.id) && row.mission_id === sent.mission_id && row.note === sent.note
    && row.min_score === sent.min_score && sameTime(row.due_at, sent.due_at)
    && sameLearners(sent.learners, row.whole_class ? null : row.learners));
}

/** The class that was made with this name. An Admin's list has everybody's, so it has to be their own. */
export function madeClass(classes, known, name, uid) {
  const tidy = name.split(/\s+/).filter(Boolean).join(' '); // as the server keeps it
  return classes.find((row) => !known.has(row.id) && row.name === tidy && row.owner?.uid === uid);
}

/** A class's name, with its teacher's when it isn't the reader's own: two teachers can both have a "Period 1". */
export function classLabel({ name, owner }, uid, { classes: words }) {
  return owner && owner.uid !== uid ? fill(words.whose, { name, owner: owner.name }) : name;
}

/** Who is chosen, for a question: the first few names, and how many more. */
export function namesText(people, uids, { classes: words }) {
  const isShared = (name) => people.filter((person) => person.name === name).length > 1;
  const names = people.filter(({ uid }) => uids.includes(uid)).map(({ uid, name }) => (isShared(name) ? `${name} (${uid})` : name));
  const first = names.slice(0, NAMES_MAX).join(', ');
  return names.length > NAMES_MAX ? fill(words.and_more, { names: first, count: names.length - NAMES_MAX }) : first;
}

/** After it stopped partway: whether the rest are in the class. When the last answer was lost, nobody can say. */
const restText = ({ isUnsure }, known, words) => (isUnsure ? words.rest_unsure : known);

/** How many students are out of the class. `parts` ({done, total, isUnsure}) says whether it stopped before all of them. */
export function removedText(count, { classes: words }, { name, parts = {} }) {
  if (!(count < parts.total)) return counted(words.removed, count, { name });
  return `${fill(words.removed_some, { count, total: parts.total })} ${restText(parts, words.removed_rest, words)}`;
}

/**
 * What vr-backend said about the students it was asked to add, in one message. `parts` ({total, isUnsure}) is there when it
 * stopped before all of them.
 */
export function addedText({ added, already, refused }, { classes: words }, parts = null) {
  const reasons = refused.map(({ uid, reason }) => fill(words.refused_one, { uid, reason: reason.replace(/\.$/, '') }));
  return [
    parts ? fill(words.added_some, { count: added.length, total: parts.total }) : counted(words.added, added.length),
    already.length ? fill(words.already, { count: already.length }) : null,
    reasons.length ? fill(words.refused, { list: reasons.join(', ') }) : null,
    parts ? restText(parts, words.added_rest, words) : null,
  ].filter(Boolean).join(' ');
}
