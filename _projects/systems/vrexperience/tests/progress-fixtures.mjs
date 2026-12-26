// Shared by the tests of Today, Students and the summary: invented people, and a small stand-in for HubData.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { window } from './helpers.mjs';

window.scrollTo = () => {}; // the table keeps the page where it is
window.scrollX = 0;
window.scrollY = 0;

export const HTML = '<img src=x onerror=alert(1)>';

/** A small map with the real one's shape: a mission with its own topic, a topic with no lesson, and a loose fit. */
export const map = {
  stars: { one: 0, two: 80, three: 100 },
  topics: [
    { id: 'internet', title: '4.1 The Internet', number: '4.1', lesson: { title: 'Network Stack', url: '/network/stack' } },
    { id: 'faults', title: '4.2 Fault Tolerance', number: '4.2', note: 'A loose fit.' },
  ],
  modules: [{
    id: 'net', title: 'Build a Network', topic: 'internet', adventure: '/vrexperience/adventures/build-a-network',
    missions: [
      { id: 'net.switch', title: 'Add a switch' },
      { id: 'net.router', title: 'Add a router' },
      { id: 'net.redundancy', title: 'Add redundancy', topic: 'faults' },
    ],
  }],
};

/** data/progress_map.yml as the page gets it. */
export const realMap = () => JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e', 'puts JSON.generate(YAML.load_file(ARGV[0]))',
  fileURLToPath(new URL('../data/progress_map.yml', import.meta.url))], { encoding: 'utf8' }));

/** A line of GET /api/vr/assignments. */
export const assigned = (id, more = {}) => ({
  id, class_name: 'Period 2', mission_id: 'net.switch', title: `Mission ${id}`, note: '', min_score: 0, due_at: null,
  status: 'todo', overdue: false, score: null, best_score: null, played_at: null, ...more,
});

/** One learner's result for one assignment, as class_results has it. */
export const result = (id, more = {}) => ({
  assignment_id: id, status: 'todo', overdue: false, score: null, best_score: null, runs: 0, played_at: null, saved_at: null, ...more,
});

export const row = (uid, name, results = [], active = true) => ({ uid, name, active, results });

export const assignment = (id, more = {}) => ({
  id, mission_id: 'net.switch', title: `Mission ${id}`, note: '', min_score: 0, due_at: null, whole_class: true, learners: [], ...more,
});

export const classResults = (id, name, assignments, rows) => ({ class: { id, name }, assignments, rows });

/** A module of GET /api/learners/<uid>/progress. */
export const line = (module, more = {}) => ({
  module, completed: true, sessions_started: 1, sessions_completed: 1, best_score: 90, last_score: 90, attempts: 1,
  best_duration_s: 60, last_completed_at: '2026-12-01T18:00:00Z', ...more,
});

export const progress = (modules = [], recent = []) => ({ name: 'Somebody', summary: {}, modules, recent_sessions: recent });

/** A promise to settle by hand. */
export function later() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

/**
 * What the views read, answering from `answers`: {person, classId, mine, classes, results, progress, catalog}. Each is an
 * answer, a function of the id asked for, or a promise. `asked` keeps every call.
 */
export function standIn(answers = {}) {
  const asked = [];
  const answer = (name) => async (id) => {
    asked.push(id === undefined ? name : `${name}/${id}`);
    const found = typeof answers[name] === 'function' ? await answers[name](id) : await answers[name];
    if (found === undefined) throw new Error(`The stand-in has no ${name}/${id}`);
    return found;
  };
  return {
    asked,
    person: { uid: 'kai', name: 'Kai' },
    classId: null,
    ...(answers.person ? { person: answers.person } : {}),
    ...(answers.classId ? { classId: answers.classId } : {}),
    ...Object.fromEntries(['mine', 'classes', 'results', 'progress', 'catalog'].map((name) => [name, answer(name)])),
  };
}

/** Everything `root` says, in its text and in its attributes and properties. */
export function everything(root) {
  const said = (element) => [element.textContent, element.value, element.title, element.href, ...element.attributes.values()].join(' ');
  return [root, ...root.querySelectorAll('div,p,a,b,i,button,input,table,progress,small,strong,section,img')].map(said).join(' ');
}
