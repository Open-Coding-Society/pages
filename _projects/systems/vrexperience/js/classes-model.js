// The rules for changing classes and assignments, with no DOM and no requests. Every word comes in from data/hub.yml.
import { counted, fromField, toField } from './assignment-words.js';
import { fill } from './dom.js';

const STAFF_OR_GUEST = ['Admin', 'Teacher', 'Guest'];
const DAYS_TO_PLAY = 7;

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

/** The mission to start with: the first one the class doesn't have yet, or else the first. */
export function firstMission(groups, assignments) {
  const given = new Set(assignments.map(({ mission_id: id }) => id));
  const ids = groups.flatMap(({ options }) => options.map(({ value }) => value));
  return ids.find((id) => !given.has(id)) ?? ids[0];
}

/** The due date to start with: the end of the day a week from now, on the teacher's own clock. */
export function dueInAWeek(now = new Date()) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + DAYS_TO_PLAY, 23, 59);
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

/**
 * An assignment's form as vr-backend takes it, or an Error that says what to fix. For an edit, `was` is the assignment
 * as it is now: a due date and students that weren't changed are left out, so they stay exactly as they are.
 */
export function assignmentFrom(values, words, { now = Date.now(), was = null } = {}) {
  const given = { note: values.note.trim(), min_score: values.minScore === '' ? 0 : Number(values.minScore) };
  if (!was || values.due !== toField(was.due_at)) {
    given.due_at = fromField(values.due);
    if (given.due_at && Date.parse(given.due_at) <= now) throw new Error(words.assign.past_due);
  }
  const uids = values.who === 'some' ? values.learners : null;
  if (was && sameLearners(uids, was.whole_class ? null : was.learners)) return given;
  if (uids && !uids.length) throw new Error(words.assign.choose_one);
  return { ...given, learners: uids };
}

/** What vr-backend said about the students it was asked to add, in one message. */
export function addedText({ added, already, refused }, { classes: words }) {
  const reasons = refused.map(({ uid, reason }) => fill(words.refused_one, { uid, reason: reason.replace(/\.$/, '') }));
  return [
    counted(words.added, added.length),
    already.length ? fill(words.already, { count: already.length }) : null,
    reasons.length ? fill(words.refused, { list: reasons.join(', ') }) : null,
  ].filter(Boolean).join(' ');
}
