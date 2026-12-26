// What a teacher changes in sample mode. It changes the sample's own rows in memory, so everything can be tried and a
// reload brings the first sample back. The refusals are vr-backend's (api/vr_class_api.py), so trying it out shows
// what the real page would say.
import { SourceError } from './source-error.js';

const STAFF = ['Teacher', 'Admin'];
const nextId = (rows) => Math.max(0, ...rows.map(({ id }) => id)) + 1;
const drop = (rows, row) => { rows.splice(rows.indexOf(row), 1); };

function refuse(message, status = 400) {
  throw new SourceError(message, status);
}

function readName(text) {
  const name = String(text ?? '').split(/\s+/).filter(Boolean).join(' ');
  if (name.length < 2 || name.length > 80) refuse('Give the class a name of 2 to 80 characters');
  return name;
}

/** Why this account can't be added to a class, or null: can_learn() in model/vr_assignment.py. */
function whyNot(account) {
  if (!account) return 'No account has this user id.';
  if (STAFF.includes(account.role)) return 'This is a teacher or admin account.';
  return account.active ? null : 'This account is not active.';
}

/** The changing half of js/sample-source.js, which passes in its rows and how it reads them. */
export function sampleChanges({ rows, me, now, staffOnly, learnersOf, readAssignment, readClass }) {
  const { accounts, sections, classes, assignments, missions } = rows;

  function classOf(classId) {
    staffOnly();
    return classes.find((one) => String(one.id) === String(classId)) ?? refuse('No class with that id', 404);
  }

  function assignmentOf(id) {
    staffOnly();
    return assignments.find((one) => String(one.id) === String(id)) ?? refuse('No assignment with that id', 404);
  }

  /** The fields that were sent, checked and as the rows have them. Nothing is changed until all of them are read. */
  function readFields(body, { learners: inClass }) {
    const fields = {};
    if ('note' in body) fields.note = String(body.note ?? '').trim();
    if (fields.note?.length > 280 || /[^\P{Cc}\n]/u.test(fields.note ?? '')) refuse('The note must be plain text of at most 280 characters');
    if ('min_score' in body) fields.min_score = body.min_score ?? 0;
    if ('min_score' in body && !(Number.isInteger(fields.min_score) && fields.min_score >= 0 && fields.min_score <= 100)) {
      refuse('The score needed must be a whole number from 0 to 100');
    }
    if ('due_at' in body) fields.due_at = body.due_at === null ? null : new Date(body.due_at);
    if ('learners' in body) {
      const uids = body.learners;
      const missing = (uids ?? []).filter((uid) => !inClass.includes(uid));
      if (missing.length) refuse(`Not in this class: ${missing.slice(0, 5).join(', ')}`);
      Object.assign(fields, { whole_class: uids === null, learners: [...(uids ?? [])] });
    }
    return fields;
  }

  const saved = (assignment) => ({ assignment: readAssignment(assignment, learnersOf(classOf(assignment.class_id))) });

  return {
    async addClass(name) {
      staffOnly();
      const made = { id: nextId(classes), name: readName(name), owner: me.uid, learners: [] };
      classes.push(made);
      return { class: readClass(made) };
    },

    async renameClass(classId, name) {
      const found = classOf(classId);
      found.name = readName(name);
      return { class: readClass(found) };
    },

    async deleteClass(classId) {
      const found = classOf(classId);
      drop(classes, found);
      // Its number can be given to a new class here, which must not find these.
      assignments.filter((one) => one.class_id === found.id).forEach((one) => drop(assignments, one));
      return { message: `${found.name} is deleted` };
    },

    async addLearners(classId, uids) {
      const found = classOf(classId);
      const answer = { added: [], already: [], refused: [] };
      for (const uid of uids) {
        const reason = whyNot(accounts.find((one) => one.uid === uid));
        if (found.learners.includes(uid)) answer.already.push(uid);
        else if (reason) answer.refused.push({ uid, reason });
        else {
          found.learners.push(uid);
          answer.added.push(uid);
        }
      }
      return answer;
    },

    async removeLearner(classId, uid) {
      const found = classOf(classId);
      if (!found.learners.includes(uid)) refuse(`${uid} is not in this class`, 404);
      drop(found.learners, uid); // what they were assigned is kept, for if they come back
      return { message: `${uid} is no longer in ${found.name}` };
    },

    async addAssignment(classId, body) {
      const found = classOf(classId);
      if (!missions.some(({ id }) => id === body.mission_id)) refuse('Choose a mission from the list');
      const made = {
        id: nextId(assignments), class_id: found.id, mission_id: body.mission_id, note: '', min_score: 0, due_at: null,
        whole_class: true, learners: [], created_at: now, ...readFields(body, found),
      };
      assignments.push(made);
      return saved(made);
    },

    async editAssignment(id, changes) {
      const found = assignmentOf(id);
      Object.assign(found, readFields(changes, classOf(found.class_id)));
      return saved(found);
    },

    async deleteAssignment(id) {
      const found = assignmentOf(id);
      const { assignment: { title } } = saved(found);
      drop(assignments, found);
      return { message: `${title} is no longer assigned` };
    },

    /** As GET /api/admin/accounts has them. The sample can't change an account, so it lists no actions. */
    async accounts() {
      const seen = STAFF.includes(me.role) ? accounts : [me];
      return {
        accounts: seen.map(({ id, uid, name, role, active, sections: own }) => ({
          id, uid, name, email: `${uid}@example.invalid`, role, active, verification_state: 'active_verified', pfp: '', sections: [...own], actions: {},
        })),
        is_staff: STAFF.includes(me.role),
        is_admin: false,
        role_options: [],
        guest_window: { closes_at: null, max_minutes: 0 },
      };
    },

    async sections() { return sections.map((section) => ({ ...section })); },
  };
}
