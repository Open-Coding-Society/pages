// Sample mode's source: the same methods and the same answers as js/vr-source.js, worked out here from invented people
// (js/sample-data.js). It sends nothing and stores nothing: a change (js/sample-changes.js) is gone after a reload. The rules are vr-backend's own, so the pages of one learner
// always agree with each other: model/vr_assignment.py (result_of, class_results, learner_assignments) and
// model/training.py (progress).
import { sampleChanges } from './sample-changes.js';
import { sampleRows } from './sample-data.js';
import { SourceError } from './source-error.js';

const RECENT_SESSIONS = 100;

const iso = (moment) => (moment ? moment.toISOString().replace(/\.\d+Z$/, 'Z') : null);
const playedWhen = (session) => session.played_at ?? session.completed_at;
const person = ({ uid, name }) => ({ uid, name });
const byCode = (a, b) => (a < b ? -1 : Number(a > b)); // as Python sorts text
const best = (sessions) => (sessions.length ? Math.max(...sessions.map((session) => session.score)) : null);
const sum = (sessions, field) => sessions.reduce((total, session) => total + session[field], 0);

/**
 * How one learner is doing with one assignment, from their sessions of its mission. Only runs played since it was
 * assigned count, and the first of them that reached min_score decides between done and late.
 */
function resultOf(assignment, sessions, now) {
  const runs = sessions.filter((session) => session.status === 'completed' && playedWhen(session) >= assignment.created_at)
    .sort((a, b) => playedWhen(a) - playedWhen(b) || a.id - b.id);
  const passed = runs.find((session) => session.score >= assignment.min_score);
  let status = 'todo';
  if (passed) status = !assignment.due_at || playedWhen(passed) <= assignment.due_at ? 'done' : 'late';
  else if (runs.length) status = 'below';
  else if (sessions.some((session) => session.started_at >= assignment.created_at)) status = 'started';
  const shown = passed ?? runs.at(-1);
  return {
    assignment_id: assignment.id,
    status,
    overdue: Boolean(assignment.due_at && now > assignment.due_at && !passed),
    score: shown?.score ?? null,
    best_score: best(runs),
    runs: runs.length,
    played_at: iso(shown && playedWhen(shown)),
    saved_at: iso(shown?.completed_at),
  };
}

/** Everything one learner did with one mission. `sessions` are oldest first. */
function moduleLine(module, sessions) {
  const done = sessions.filter((session) => session.status === 'completed');
  return {
    module,
    completed: done.length > 0,
    sessions_started: sessions.length,
    sessions_completed: done.length,
    best_score: best(done),
    last_score: done.at(-1)?.score ?? null,
    attempts: sum(done, 'attempts'),
    best_duration_s: done.length ? Math.min(...done.map((session) => session.duration_s)) : null,
    last_completed_at: done.map((session) => iso(session.completed_at)).sort().at(-1) ?? null,
  };
}

function progressOf(account, sessions) {
  const oldestFirst = [...sessions].sort((a, b) => (playedWhen(a) ?? a.started_at) - (playedWhen(b) ?? b.started_at) || a.id - b.id);
  const done = oldestFirst.filter((session) => session.status === 'completed');
  const modules = [...new Set(oldestFirst.map((session) => session.module))].sort(byCode)
    .map((module) => moduleLine(module, oldestFirst.filter((session) => session.module === module)));
  return {
    learner_id: account.uid,
    name: account.name,
    summary: {
      modules_completed: modules.filter((line) => line.completed).length,
      sessions_started: oldestFirst.length,
      sessions_completed: done.length,
      attempts: sum(done, 'attempts'),
      duration_s: sum(done, 'duration_s'),
    },
    modules,
    recent_sessions: oldestFirst.reverse().slice(0, RECENT_SESSIONS).map(({ id, uid, ...session }) => ({
      session_id: session.session_id,
      learner_id: uid,
      ...session,
      started_at: iso(session.started_at),
      completed_at: iso(session.completed_at),
      played_at: iso(session.played_at),
    })),
  };
}

/** An account as GET /api/id answers it (User.read() in model/user.py, and _ID in api/user.py). */
function accountOf({ id, uid, name, role, active }, now) {
  return {
    id, uid, name, email: `${uid}@example.invalid`, sid: null, role, pfp: '', class: [], grade_data: {}, ap_exam: {},
    school: 'Unknown', game_profile: null, active, last_verified: iso(now).slice(0, -1),
    verification_state: 'active_verified', sections: [], personas: [],
    is_admin: false, is_teacher: role === 'Teacher', limited: false,
  };
}

/**
 * @param {object} options
 * @param {'teacher'|'student'} options.role who is looking. Anything else is refused with a RangeError
 * @param {object} [options.map] data/progress_map.yml, for the missions and their titles
 * @param {Date|number} [options.now] the time every date in the sample counts from
 */
export function createSampleSource({ role, map, now: time = new Date() }) {
  if (role !== 'teacher' && role !== 'student') throw new RangeError(`There is no sample for "${role}"`);
  const now = new Date(Math.floor(new Date(time).getTime() / 1000) * 1000); // whole seconds, as the server has them
  const rows = sampleRows(map, now);
  const { accounts, classes, assignments, sessions, missions, signedIn } = rows;
  const account = (uid) => accounts.find((one) => one.uid === uid);
  const me = account(signedIn[role]);

  // A mission that isn't in the list is shown by its id, as the server does.
  const titleOf = (id) => missions.find((mission) => mission.id === id)?.title ?? id;
  const assignmentsOf = (classId) => assignments.filter((assignment) => assignment.class_id === classId);
  const has = (assignment, uid) => assignment.whole_class || assignment.learners.includes(uid);
  const result = (assignment, uid) => (
    resultOf(assignment, sessions.filter((session) => session.uid === uid && session.module === assignment.mission_id), now)
  );
  const staffOnly = () => {
    if (role !== 'teacher') throw new SourceError('Insufficient permissions. Required roles: Teacher, Admin', 403);
  };
  const learnersOf = (one) => one.learners.map(account).sort((a, b) => byCode(a.name.toLowerCase(), b.name.toLowerCase()) || byCode(a.uid, b.uid));
  /** An assignment as VRAssignment.read() has it, in a class with these learners. */
  const readAssignment = (assignment, learners) => ({
    id: assignment.id,
    mission_id: assignment.mission_id,
    title: titleOf(assignment.mission_id),
    note: assignment.note,
    min_score: assignment.min_score,
    due_at: iso(assignment.due_at),
    whole_class: assignment.whole_class,
    learners: assignment.whole_class ? [] : learners.filter(({ uid }) => assignment.learners.includes(uid)).map(({ uid }) => uid),
    created_at: iso(assignment.created_at),
  });
  /** A class as VRClass.read() has it, which is what a change answers with. */
  const readClass = (one) => {
    const learners = learnersOf(one);
    return {
      id: one.id,
      name: one.name,
      owner: person(account(one.owner)),
      learners: learners.map((learner) => ({ ...person(learner), active: learner.active })),
      assignments: assignmentsOf(one.id).map((assignment) => readAssignment(assignment, learners)),
    };
  };

  return {
    kind: 'sample',

    async me() { return accountOf(me, now); },

    async catalog() { return { missions: missions.map((mission) => ({ ...mission })) }; },

    async mine() {
      const given = classes.filter((one) => one.learners.includes(me.uid))
        .flatMap((one) => assignmentsOf(one.id).filter((assignment) => has(assignment, me.uid)).map((assignment) => ({ assignment, class_name: one.name })));
      // The soonest due first, then those with no due date.
      const order = ({ assignment }) => assignment.due_at?.getTime() ?? Infinity;
      given.sort((a, b) => (order(a) === order(b) ? a.assignment.id - b.assignment.id : order(a) - order(b)));
      return {
        server_time: iso(now),
        assignments: given.map(({ assignment, class_name: className }) => {
          const { status, overdue, score, best_score: bestScore, played_at: playedAt } = result(assignment, me.uid);
          return {
            id: assignment.id,
            class_name: className,
            mission_id: assignment.mission_id,
            title: titleOf(assignment.mission_id),
            note: assignment.note,
            min_score: assignment.min_score,
            due_at: iso(assignment.due_at),
            status,
            overdue,
            score,
            best_score: bestScore,
            played_at: playedAt,
          };
        }),
      };
    },

    async classes() {
      staffOnly();
      return {
        classes: classes.map(({ id, name, owner, learners }) => ({
          id, name, owner: person(account(owner)), learners: learners.length, assignments: assignmentsOf(id).length,
        })),
      };
    },

    async classResults(classId) {
      staffOnly();
      const found = classes.find((one) => String(one.id) === String(classId));
      if (!found) throw new SourceError('No class with that id', 404);
      const learners = learnersOf(found);
      const given = assignmentsOf(found.id);
      return {
        class: { id: found.id, name: found.name },
        assignments: given.map((assignment) => readAssignment(assignment, learners)),
        rows: learners.map((learner) => ({
          ...person(learner),
          active: learner.active,
          results: given.filter((assignment) => has(assignment, learner.uid)).map((assignment) => result(assignment, learner.uid)),
        })),
      };
    },

    async progress(uid) {
      if (role !== 'teacher' && uid !== me.uid) throw new SourceError('You can only see your own progress', 403);
      const learner = account(uid);
      if (!learner) throw new SourceError(`No learner with the id ${uid}`, 404);
      return progressOf(learner, sessions.filter((session) => session.uid === uid));
    },

    ...sampleChanges({ rows, me, now, staffOnly, learnersOf, readAssignment, readClass }),
  };
}
