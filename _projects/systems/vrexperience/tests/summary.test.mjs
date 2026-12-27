import test from 'node:test';
import assert from 'node:assert/strict';
import { rest, same, words } from './helpers.mjs';
import { HTML, assignment, everything, later, line, map, progress, result, row, standIn } from './progress-fixtures.mjs';
import { showTime, statusesOf } from '../js/assignment-words.js';
import { assignmentsOf, lastCounted } from '../js/class-results.js';
import { bestEver, LearnerSummary } from '../js/learner-summary.js';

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
  assert.equal(lastCounted(ANA), '2026-12-04T18:00:00Z');
  assert.equal(lastCounted(row('b', 'B', [result(1)])), null);
});

test('it has two parts with their own titles: this class\'s assignments, and all missions', async () => {
  const { summary, text } = await open();
  assert.match(text(), /Ana finished 1 of 2 assignments in Period 2\. 1 is overdue\./);
  const [assigned, all] = summary.element.querySelectorAll('section');
  assert.match(assigned.textContent, /Assigned in Period 2/);
  assert.match(assigned.textContent, /Dated.*Read first\..*Score needed: 80 or more.*Score 40 since.*Overdue.*Below 80/);
  assert.match(assigned.textContent, /Undated.*No due date.*Any score is fine.*Done.*Score 60 \(best 75\)/);
  assert.match(all.textContent, /All missions/);
  assert.match(all.textContent, /assigned or not/);
  assert.match(all.textContent, /Add a switch.*Best score 85\. Played 3 times\. Last played/);
  assert.match(all.textContent, /Add a routerNot tried yet/);
});

test('a student reads the same summary about themselves', async () => {
  const own = learner({ own: true, className: null });
  const { text } = await open({}, own);
  assert.match(text(), /Still to do.*Dated.*1 finished assignment.*Undated.*Your star map.*Add a switch/);
  const nothing = await open({}, { ...own, assignments: [] });
  assert.doesNotMatch(nothing.text(), /Still to do|finished assignment/);
});

test('a student\'s own rows are short, link to the adventure, and fold what is finished', async () => {
  const assignments = [
    { ...assignment(1, { title: 'Low', min_score: 80 }), ...result(1, { status: 'below', score: 60, best_score: 60 }) },
    { ...assignment(2, { title: 'Any' }), ...result(2) },
    { ...assignment(4, { title: 'Asked', min_score: 70 }), ...result(4) },
    { ...assignment(3, { title: 'Finished', min_score: 80 }), ...result(3, { status: 'done', score: 90, best_score: 90 }) },
  ];
  const { summary } = await open({ progress: progress() }, learner({ own: true, assignments }), { baseurl: '/pages' });
  const [left] = summary.element.querySelectorAll('section');
  assert.match(left.textContent, /Low.*Try again for 80.*Score 60.*Any.*No due date.*Not started.*Asked.*Score needed: 70 or more/);
  assert.doesNotMatch(left.textContent, /Any score is fine|Score needed: 80|Score too low|Finished/);
  assert.equal(left.querySelector('a').href, '/pages/vrexperience/adventures/build-a-network');
  const [done] = summary.element.querySelectorAll('details');
  assert.equal(done.open, false);
  assert.match(done.textContent, /^1 finished assignment.*Finished.*Done.*Score 90/);
  assert.doesNotMatch(done.textContent, /Score needed/);
  assert.deepEqual(summary.element.querySelectorAll('h2').map(({ textContent }) => textContent), ['Still to do', 'Your star map']);
});

test('a row says why the star map has a better score, only when it does, and is readable before and without the progress', async () => {
  const low = { ...assignment(1, { title: 'Low', min_score: 80 }), ...result(1, { status: 'below', score: 60, best_score: 60 }) };
  const answer = later();
  const { text } = await open({ progress: answer.promise }, learner({ assignments: [low] }));
  assert.match(text(), /Low.*Below 80.*Score 60/);
  assert.doesNotMatch(text(), /Best ever/);
  answer.resolve(progress([line('net.switch', { best_score: 100 })]));
  await rest();
  assert.match(text(), /Low.*Score 60 since it was assigned\. Best ever 100\./);

  const ever = (more, best_score) => bestEver({ ...low, ...more }, progress([line('net.switch', { best_score })]), WORDS);
  assert.equal(ever({}, 60), '');
  assert.equal(ever({ best_score: 100 }, 100), '', 'a later run was lower, and the row says both already');
  assert.equal(ever({ status: 'todo', score: null, best_score: null }, 100), 'Best ever 100, from before it was assigned.');
  assert.equal(ever({ status: 'done', score: null, best_score: null }, 100), '', 'an old run with no score');
  assert.equal(ever({ score: 0, best_score: 0 }, 50), 'Score 0 since it was assigned. Best ever 50.');
  assert.equal(ever({}, null), '');
  assert.equal(bestEver(low, progress(), WORDS), '');
  assert.equal(bestEver(low, null, WORDS), '');
});

test('someone with nothing assigned and nothing played, or a switched-off account, reads as words', async () => {
  const { text } = await open({ progress: progress() }, learner({ assignments: [], active: false }));
  assert.match(text(), /Ana has no assignments in Period 2\. This account is switched off/);
  assert.ok(text().includes(WORDS.summary.nothing_assigned));
  assert.match(text(), /Missions0 of 3Stars0 of 9/);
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
  same(summary.element.querySelector('img'), null);
});

test('missions that can\'t be loaded leave the assignments on the page, and can be tried again', async () => {
  let tries = 0;
  const { summary, text } = await open({ progress: () => { tries += 1; if (tries === 1) throw new Error('No answer'); return progress(); } });
  assert.match(text(), /Dated/);
  assert.match(text(), /No answer/);
  summary.element.querySelector('.ocs__banner-action').click();
  await rest();
  assert.match(text(), /Missions0 of 3/);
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
  assert.equal(everything(summary.element).trim(), 'ocs__stack ocs__stack--flush ocs__stack--wide');
});

test('every status vr-backend sends has words, and one it may add later shows as it is', () => {
  for (const status of ['todo', 'started', 'below', 'done', 'late']) {
    const [{ text }, ...more] = statusesOf({ status, overdue: false }, WORDS);
    assert.notEqual(text, status);
    assert.equal(more.length, 0);
  }
  const late = (status, options) => statusesOf({ status, overdue: true, min_score: 80 }, WORDS, options).map(({ text, pill }) => [text, pill]);
  assert.deepEqual(late('todo'), [['Overdue', 'bad']]);
  assert.deepEqual(late('started'), [['Overdue', 'bad'], ['Started', 'neutral']]);
  assert.deepEqual(late('below'), [['Overdue', 'bad'], ['Below 80', 'warn']]);
  assert.deepEqual(late('below', { own: true })[1], ['Try again for 80', 'warn']);
  assert.deepEqual(statusesOf({ status: 'new', overdue: false }, WORDS), [{ text: 'new', pill: 'neutral' }]);
});

test('a time is left out only for the end of the day, and 11:30 PM is not that', () => {
  const at = (hour, minute) => showTime(new Date(2026, 11, 26, hour, minute), '', new Date(2026, 11, 25));
  assert.equal(at(23, 59), 'Sat, Dec 26');
  assert.match(at(23, 30), /11:30/);
  assert.match(at(23, 58), /11:58/);
});

test('a teacher\'s note says whose it is, to the teacher and to the student', async () => {
  const forTeacher = await open();
  assert.match(forTeacher.text(), /Your note: Read first\./);
  const own = await open({}, learner({ own: true }));
  assert.match(own.text(), /From your teacher: Read first\./);
});

test('the score is said once: not under the pill when the sentence about the best one has it', async () => {
  const scored = (more) => learner({ assignments: [{ ...assignment(1, { title: 'RAM', min_score: 80 }), ...result(1, { status: 'below', score: 60, best_score: 60, runs: 1, ...more }) }] });
  const better = { progress: progress([line('net.switch', { best_score: 100 })]) };
  const said = async (more, answers) => (await open(answers, scored(more))).summary.element.querySelector('section').textContent;
  assert.equal((await said({}, better)).split('Score 60').length - 1, 1);
  assert.match(await said({}, { progress: progress() }), /Below 80Score 60/, 'without a better one it stays');
  assert.match(await said({ best_score: 72 }, better), /Score 60 \(best 72\).*|Score 72 since/, 'two different scores are both said');
});

test('drawn again for the same learner, what was open stays open. Another learner starts folded', async () => {
  const done = learner({ own: true, assignments: [{ ...assignment(1), ...result(1, { status: 'done', score: 90, best_score: 90 }) }] });
  const { summary } = await open({}, done);
  const folds = () => summary.element.querySelectorAll('details').filter(({ open: isOpen }) => isOpen).map(({ dataset }) => dataset.fold);
  assert.deepEqual(folds(), []);
  summary.element.querySelectorAll('details').filter(({ dataset }) => ['finished', 'internet'].includes(dataset.fold)).forEach((fold) => { fold.open = true; });
  summary.show(done);
  summary.show(done); // again before the star map came
  await rest();
  assert.deepEqual(folds(), ['finished', 'internet']);
  summary.show({ ...done, uid: 'ben' });
  await rest();
  assert.deepEqual(folds(), []);
});

test('a phone shows three of what is left, and Show all the rest, which stays after a redraw. A wide page has them all', async () => {
  const work = (count) => learner({ own: true, assignments: Array.from({ length: count }, (_, at) => ({ ...assignment(at + 1), ...result(at + 1) })) });
  const { summary } = await open({}, work(5));
  const lines = () => summary.element.querySelector('table').querySelectorAll('tr').slice(1).map((tr) => tr.className === 'vr-hub__when-wide');
  const button = () => summary.element.querySelectorAll('button').find((one) => one.getAttribute('aria-expanded'));
  assert.deepEqual(lines(), [false, false, false, true, true], 'folded only where the stylesheet has no room');
  assert.equal(button().textContent, 'Show all 5');
  assert.equal(button().parentNode.className, 'ocs__links vr-hub__when-narrow', 'and there the button is, too');
  button().click();
  assert.deepEqual([lines(), button().getAttribute('aria-expanded')], [[false, false, false, false, false], 'true']);
  summary.show(work(5));
  await rest();
  assert.ok(lines().every((hidden) => !hidden));
  summary.show(work(3));
  await rest();
  assert.equal(button(), undefined);
});

test('drawn again for the same learner, the old star map stays until the new one is here', async () => {
  let answer;
  const progressOf = () => new Promise((resolve) => { answer = resolve; });
  const { summary } = await open({ progress: progressOf });
  const cards = () => summary.element.querySelector('.ocs__grid--fit')?.children.length ?? 0;
  answer(progress([line('net.switch', { best_score: 85 })]));
  await rest();
  const drawn = cards();
  assert.ok(drawn > 0);
  summary.show(learner());
  assert.equal(cards(), drawn, 'the page keeps its height');
  answer(progress([line('net.switch', { best_score: 100 })]));
  await rest();
  assert.equal(cards(), drawn);
  summary.show(learner({ uid: 'ben', name: 'Ben' }));
  assert.equal(cards(), 0, 'somebody else never starts with it');
});

test('nor does it in what a student still has to do', async () => {
  const buttons = async (count) => (await open({}, learner({ own: true, assignments: Array.from({ length: count }, (_, index) => ({ ...ASSIGNMENTS[0], ...result(index + 1), id: index + 1 })) })))
    .summary.element.querySelectorAll('button').map((button) => button.textContent);
  assert.deepEqual(await buttons(4), []);
  assert.deepEqual(await buttons(5), ['Show all 5']);
});
