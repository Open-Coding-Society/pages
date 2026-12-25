import test from 'node:test';
import assert from 'node:assert/strict';
import { named, rest, words } from './helpers.mjs';
import { HTML, assigned, everything, later, line, map, progress, realMap, standIn } from './progress-fixtures.mjs';
import { showDue } from '../js/assignment-words.js';
import { StudentToday, inOrder, missionToTry, nextAssignment } from '../js/student-view.js';
import { SignedOutError } from '../js/hub-data.js';

const WORDS = words();
const ids = (assignments) => assignments.map(({ id }) => id);

async function open(answers, options = {}) {
  const data = standIn({ progress: progress(), ...answers });
  const view = new StudentToday({ data, words: WORDS, map, baseurl: '/pages', ...options });
  view.show();
  await rest();
  return { data, view, text: () => view.element.textContent };
}

const next = (view) => view.element.children[1].textContent;

test('the next mission is overdue work, then the soonest due, then work with no due date', () => {
  const late = assigned(1, { due_at: '2026-12-10T07:59:00Z', overdue: true });
  const later1 = assigned(2, { due_at: '2026-12-09T07:59:00Z', overdue: true });
  const soon = assigned(3, { due_at: '2027-01-09T07:59:00Z' });
  const after = assigned(4, { due_at: '2027-02-09T07:59:00Z', status: 'started' });
  const undated = assigned(5);
  const done = assigned(6, { due_at: '2026-12-01T07:59:00Z', status: 'done' });
  const doneLate = assigned(7, { due_at: '2026-12-02T07:59:00Z', status: 'late' });
  assert.deepEqual(ids(inOrder([doneLate, undated, after, done, late, soon, later1])), [2, 1, 3, 4, 5, 6, 7]);
  assert.equal(nextAssignment([undated, after, soon]).id, 3);
  assert.equal(nextAssignment([done, undated]).id, 5);
  assert.equal(nextAssignment([done, doneLate]), null);
  assert.equal(nextAssignment([]), null);
});

test('overdue is what the server says, whatever the computer\'s clock says', async (t) => {
  const past = assigned(1, { title: 'Past date', due_at: '2001-01-01T00:00:00Z' });
  const future = assigned(2, { title: 'Future date', due_at: '2099-01-01T00:00:00Z', overdue: true });
  assert.equal(nextAssignment([past, future]).id, 2);
  for (const now of ['1999-01-01', '2100-01-01']) {
    t.mock.timers.enable({ apis: ['Date'], now: Date.parse(now) });
    const { view } = await open({ mine: { assignments: [past, future] } });
    assert.match(next(view), /Future date/);
    assert.match(next(view), /Overdue/);
    assert.doesNotMatch(view.element.children[3].textContent, /Overdue/, 'the rest has the one that is not overdue');
    t.mock.timers.reset();
  }
});

test('the next mission shows its due date, score needed, note, what to read, and how to play', async () => {
  const mission = assigned(1, { title: 'Add a switch', due_at: '2027-01-09T07:59:00Z', min_score: 80, status: 'below', score: 70, best_score: 70, note: 'Use both cables.\nTake your time.' });
  const { view, data } = await open({ mine: { assignments: [mission, assigned(2, { title: 'Second one' })] } });
  const text = next(view);
  for (const part of ['Add a switch', showDue(mission.due_at, WORDS), 'Score needed: 80 or more', 'Use both cables.', 'Take your time.', 'You got 70 last time and you need 80']) assert.ok(text.includes(part), part);
  const [adventure] = named(view.element, 'a', WORDS.today.read_adventure);
  assert.equal(adventure.href, '/pages/vrexperience/adventures/build-a-network');
  assert.equal(named(view.element, 'a', 'Lesson: Network Stack')[0].href, '/pages/network/stack');
  const how = view.element.children[2].textContent;
  assert.match(how, /Quest/);
  assert.match(how, /laptop/);
  assert.match(how, /Phones and Chromebooks can't run the game/);
  assert.match(view.element.children[3].textContent, /Second one/);
  assert.doesNotMatch(view.element.children[3].textContent, /Use both cables/, 'the next mission is not repeated in the rest');
  assert.deepEqual(data.asked.filter((asked) => asked.startsWith('progress')), ['progress/kai'], 'only their own progress');
});

test('a score needed of 0, no due date and no score read as words', async () => {
  const { text } = await open({ mine: { assignments: [assigned(1), assigned(2, { status: 'started' })] } });
  assert.match(text(), /No due date/);
  assert.match(text(), /Any score is fine/);
  assert.doesNotMatch(text(), /null|undefined|NaN|Invalid|1970|\{\w+\}/);
  const done = await open({ mine: { assignments: [assigned(1, { status: 'done', score: 0, best_score: 0 })] } });
  assert.match(done.text(), /Score 0/, 'a score of 0 is a score');
});

test('a mission nobody tried yet is offered when nothing is assigned, or all of it is finished', async () => {
  const played = progress([line('net.switch'), line('net.router', { completed: false, best_score: null })]);
  assert.equal(missionToTry(map, played).id, 'net.redundancy');
  assert.equal(missionToTry(map, progress([line('net.switch'), line('net.router', { completed: false }), line('net.redundancy')])).id, 'net.router');
  assert.equal(missionToTry(map, progress(map.modules[0].missions.map(({ id }) => line(id)))), null);
  assert.equal(missionToTry(null, played), null);
  assert.equal(missionToTry(realMap(), progress()).id, 'setup_pc.unbox');

  const nothing = await open({ mine: { assignments: [] }, progress: played });
  assert.ok(next(nothing.view).includes(WORDS.today.nothing_assigned));
  assert.match(next(nothing.view), /Add redundancy/);
  const finished = await open({ mine: { assignments: [assigned(1, { status: 'done', score: 90, best_score: 90 })] }, progress: played });
  assert.ok(next(finished.view).includes(WORDS.today.all_done));
  const noMap = await open({ mine: { assignments: [] }, progress: played }, { map: null });
  assert.equal(named(noMap.view.element, 'a', WORDS.today.see_adventures)[0].href, '#adventures');
});

test('names, notes and titles that look like HTML are shown as text', async () => {
  const { view, text } = await open({ person: { uid: 'kai', name: HTML }, mine: { assignments: [assigned(1, { note: HTML }), assigned(2, { title: HTML, note: HTML })] } });
  assert.equal(text().split(HTML).length - 1, 4);
  assert.equal(view.element.querySelector('img'), null);
});

test('the work still shows when the star map can\'t be loaded, and each can be tried again', async () => {
  let works = false;
  const failing = () => { if (works) return progress([line('net.switch')]); throw new Error('The progress is not here'); };
  const { view, text } = await open({ mine: { assignments: [assigned(1, { title: 'Add a switch' })] }, progress: failing });
  assert.match(next(view), /Add a switch/);
  assert.match(text(), /The progress is not here/);
  works = true;
  view.element.querySelector('.ocs__banner-action').click();
  await rest();
  assert.match(text(), /1 of 3 missions finished/);

  let tries = 0;
  const mine = () => { tries += 1; if (tries === 1) throw new Error('No answer'); return { assignments: [assigned(1)] }; };
  const second = await open({ mine });
  assert.match(second.text(), /No answer/);
  second.view.element.querySelector('.ocs__banner-action').click();
  await rest();
  assert.match(second.text(), /Mission 1/);
});

test('clear leaves nothing of the person, and an answer that comes after it is dropped', async () => {
  const mission = assigned(1, { title: 'Add a switch', due_at: '2027-01-09T07:59:00Z', status: 'below', score: 71, best_score: 71, min_score: 80 });
  const { view } = await open({ mine: { assignments: [mission, assigned(2, { status: 'done', score: 93, best_score: 93 })] }, progress: progress([line('net.switch')]) });
  assert.match(everything(view.element), /Kai/);
  view.clear();
  assert.equal(everything(view.element).trim(), 'ocs__stack ocs__stack--wide');

  const mine = later();
  const slow = await open({ mine: mine.promise });
  slow.view.clear();
  mine.resolve({ assignments: [mission] });
  await rest();
  assert.equal(slow.text(), '');

  const answer = later();
  const waiting = await open({ mine: { assignments: [] }, progress: answer.promise });
  waiting.view.clear();
  answer.resolve(progress([line('net.switch')]));
  await rest();
  assert.equal(waiting.text(), '');
});

test('a sign-in that ended shows no error here: the page shows the sign-in', async () => {
  const { text } = await open({ mine: () => { throw new SignedOutError(); } });
  assert.equal(text(), '');
});
