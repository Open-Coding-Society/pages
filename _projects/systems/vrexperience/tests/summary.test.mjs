import test from 'node:test';
import assert from 'node:assert/strict';
import { rest, words } from './helpers.mjs';
import { HTML, assignment, everything, later, line, map, progress, result, row, standIn } from './progress-fixtures.mjs';
import { statusOf } from '../js/assignment-words.js';
import { assignmentsOf, lastPlayed } from '../js/class-results.js';
import { LearnerSummary } from '../js/learner-summary.js';

const WORDS = words();
const ASSIGNMENTS = [
  assignment(1, { title: 'Undated' }),
  assignment(2, { title: 'Dated', due_at: '2027-01-05T07:59:00Z', min_score: 80, note: 'Read first.' }),
  assignment(3, { title: 'For others' }),
];
const ANA = row('ana', 'Ana', [
  result(1, { status: 'done', score: 60, best_score: 75, runs: 2, played_at: '2026-12-02T18:00:00Z' }),
  result(2, { status: 'below', overdue: true, score: 40, best_score: 40, runs: 1, played_at: '2026-12-04T18:00:00Z' }),
]);
const learner = (more = {}) => ({ uid: ANA.uid, name: ANA.name, className: 'Period 2', active: true, assignments: assignmentsOf(ANA, ASSIGNMENTS), ...more });

async function open(answers, who = learner(), options = {}) {
  const data = standIn({ progress: progress([line('net.switch', { sessions_completed: 3, best_score: 85 })]), ...answers });
  const summary = new LearnerSummary({ data, words: WORDS, map, ...options });
  summary.show(who);
  await rest();
  return { data, summary, text: () => summary.element.textContent };
}

test('a learner\'s assignments are the ones they have, each with its result, the soonest due first', () => {
  const found = assignmentsOf(ANA, ASSIGNMENTS);
  assert.deepEqual(found.map(({ title, status }) => [title, status]), [['Dated', 'below'], ['Undated', 'done']]);
  assert.equal(lastPlayed(ANA), '2026-12-04T18:00:00Z');
  assert.equal(lastPlayed(row('b', 'B', [result(1)])), null);
});

test('it has two parts with their own titles: this class\'s assignments, and all missions', async () => {
  const { summary, text } = await open();
  assert.match(text(), /Ana finished 1 of 2 assignments in Period 2\. 1 is overdue\./);
  const [assigned, all] = summary.element.querySelectorAll('section');
  assert.match(assigned.textContent, /Assigned in Period 2/);
  assert.match(assigned.textContent, /Dated.*Read first\..*Score needed: 80 or more.*Overdue, score too low.*Score 40/);
  assert.match(assigned.textContent, /Undated.*No due date.*Any score is fine.*Done.*Score 60 \(best 75\)/);
  assert.match(all.textContent, /All missions/);
  assert.match(all.textContent, /assigned or not/);
  assert.match(all.textContent, /Add a switch.*Best score 85\. Played 3 times\. Last played/);
  assert.match(all.textContent, /Add a routerNot tried yet/);
});

test('a student reads the same summary about themselves', async () => {
  const own = learner({ own: true, className: null });
  const { text } = await open({}, own);
  assert.match(text(), /The rest of your assignments.*Dated.*Your star map.*Add a switch/);
  const nothing = await open({}, { ...own, assignments: [] });
  assert.doesNotMatch(nothing.text(), /The rest of your assignments/);
});

test('someone with nothing assigned and nothing played, or a switched-off account, reads as words', async () => {
  const { text } = await open({ progress: progress() }, learner({ assignments: [], active: false }));
  assert.match(text(), /Ana has no assignments in Period 2\. This account is switched off/);
  assert.ok(text().includes(WORDS.summary.nothing_assigned));
  assert.match(text(), /0 of 3 missions finished, 0 of 9 stars/);
  assert.doesNotMatch(text(), /null|undefined|NaN|\{\w+\}/);
});

test('the mission list is only asked for when a played mission has no title, and it may fail', async () => {
  const known = await open();
  assert.deepEqual(known.data.asked, ['progress/ana']);
  const played = progress([line('old.one')]);
  const found = await open({ progress: played, catalog: { missions: [{ id: 'old.one', title: 'An old one' }] } });
  assert.match(found.text(), /An old one/);
  const failed = await open({ progress: played, catalog: () => { throw new Error('No list'); } });
  assert.match(failed.text(), /old\.one/);
  assert.doesNotMatch(failed.text(), /No list/);
  const mapless = await open({ catalog: { missions: [] } }, learner(), { map: null });
  assert.match(mapless.text(), /Dated.*Best score 85/, 'without a map, a title comes from the assignments');
});

test('a name, a note and a title that look like HTML are shown as text', async () => {
  const { summary, text } = await open({}, learner({ name: HTML, assignments: [{ ...assignment(1, { title: HTML, note: HTML }), ...result(1) }] }));
  assert.ok(text().split(HTML).length - 1 >= 4);
  assert.equal(summary.element.querySelector('img'), null);
});

test('missions that can\'t be loaded leave the assignments on the page, and can be tried again', async () => {
  let tries = 0;
  const { summary, text } = await open({ progress: () => { tries += 1; if (tries === 1) throw new Error('No answer'); return progress(); } });
  assert.match(text(), /Dated/);
  assert.match(text(), /No answer/);
  summary.element.querySelector('.ocs__banner-action').click();
  await rest();
  assert.match(text(), /0 of 3 missions finished/);
});

test('a late answer for the last learner is not drawn, and clear leaves nothing', async () => {
  const slow = { ana: later(), ben: later() };
  const { summary, text } = await open({ progress: (uid) => slow[uid].promise });
  summary.show(learner({ uid: 'ben', name: 'Ben' }));
  slow.ben.resolve(progress([line('net.switch', { best_score: 22 })]));
  await rest();
  slow.ana.resolve(progress([line('net.switch', { best_score: 11 })]));
  await rest();
  assert.match(text(), /Best score 22/);
  assert.doesNotMatch(text(), /Best score 11|Ana/);
  summary.clear();
  assert.equal(everything(summary.element).trim(), 'ocs__stack ocs__stack--wide');
});

test('every status vr-backend sends has words, and one it may add later shows as it is', () => {
  for (const status of ['todo', 'started', 'below', 'done', 'late']) {
    assert.notEqual(statusOf({ status, overdue: false }, WORDS).text, status);
  }
  for (const status of ['todo', 'started', 'below']) assert.match(statusOf({ status, overdue: true }, WORDS).text, /^Overdue/);
  assert.deepEqual(statusOf({ status: 'new', overdue: false }, WORDS), { text: 'new', pill: 'neutral' });
});
