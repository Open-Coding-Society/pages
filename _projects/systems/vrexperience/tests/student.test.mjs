import test from 'node:test';
import assert from 'node:assert/strict';
import { named, rest, same, words } from './helpers.mjs';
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

const next = (view) => view.element.children[0].textContent;
const ADVENTURES = [
  { url: '/pages/vrexperience/adventures/other', title: 'Another one', mission_ids: ['other.one'], image: '/pages/images/other.jpg', image_alt: null },
  { url: '/pages/vrexperience/adventures/build-a-network', title: 'Build a Network', mission_ids: ['net.switch', 'net.router'], image: '/pages/images/net.jpg', image_alt: 'A switch' },
];
/** The names of the buttons on the board, and which of them are filled. */
const buttons = (view) => view.element.children[0].querySelectorAll('.ocs__btn');
const filled = (view) => buttons(view).filter(({ className }) => className.includes('fill')).map(({ textContent }) => textContent);
const pictures = (view) => view.element.querySelectorAll('img').map((image) => [image.getAttribute('src'), image.getAttribute('alt')]);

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
    assert.doesNotMatch(view.element.children[2].textContent, /Overdue/, 'the rest has the one that is not overdue');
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
  assert.deepEqual(filled(view), [WORDS.today.read_adventure], 'one filled button');
  assert.equal(named(view.element, 'a', 'Lesson: Network Stack')[0].href, '/pages/network/stack');
  assert.match(view.element.children[2].textContent, /Second one/);
  assert.doesNotMatch(view.element.children[2].textContent, /Use both cables/, 'the next mission is not repeated in the rest');
  assert.deepEqual([...new Set(data.asked.filter((asked) => asked.startsWith('progress')))], ['progress/kai'], 'only their own progress');
});

test('the board has the picture of the mission\'s own adventure, its title as the heading and its stars so far', async () => {
  const mission = assigned(1, { title: 'Add a switch', min_score: 70 });
  const { view } = await open({ mine: { assignments: [mission] }, progress: progress([line('net.switch', { best_score: 85 })]) }, { adventures: ADVENTURES });
  assert.deepEqual(pictures(view), [['/pages/images/net.jpg', 'A switch']]);
  const [heading] = view.element.querySelectorAll('h2');
  assert.equal(heading.textContent, 'Add a switch', 'the first heading is the mission');
  const [stars] = view.element.querySelectorAll('b[role="img"]');
  assert.equal(stars.getAttribute('aria-label'), '2 of 3 stars');
  assert.match(next(view), /Next up for Kai.*Not started.*No due date.*★★☆Score 100 for all 3 stars\./);

  const goals = [[], [line('net.switch', { best_score: 70 })], [line('net.switch', { best_score: 100 })]];
  const said = ['Finish this mission for your first star.', 'Score 80 or more for 2 stars.', 'You have all 3 stars for this mission.'];
  for (const [index, modules] of goals.entries()) {
    const other = await open({ mine: { assignments: [mission] }, progress: progress(modules) });
    assert.ok(next(other.view).includes(said[index]), said[index]);
    assert.deepEqual(pictures(other.view), [], 'without adventures the text stands alone');
  }
});

test('the stars come late and under the buttons, so nothing moves under a finger, and the picture keeps its own shape', async () => {
  const mission = assigned(1, { title: 'Add a switch' });
  const { view } = await open({ mine: { assignments: [mission] }, progress: progress([line('net.switch', { best_score: 85 })]) }, { adventures: ADVENTURES });
  const [about, picture] = view.element.querySelector('.ocs__split').children;
  const at = (selector) => about.children.findIndex((part) => part.querySelector(selector));
  assert.ok(at('.ocs__btn') >= 0 && at('.ocs__btn') < at('b[role="img"]'));
  assert.equal(picture.className, '', 'the split stretches this box and not the frame in it');
  assert.ok(picture.children[0].className.includes('ocs__image-frame--cover'));
});

test('a mission in no adventure gets the first picture, and a picture with no words of its own says where it is from', async () => {
  const unknown = await open({ mine: { assignments: [assigned(1, { mission_id: 'new.one' })] } }, { adventures: ADVENTURES });
  assert.deepEqual(pictures(unknown.view), [['/pages/images/other.jpg', 'A picture of the game, from the adventure Another one']]);
  assert.equal(buttons(unknown.view).length, 0, 'and no button that leads nowhere');
  const plain = await open({ mine: { assignments: [] } }, { adventures: ADVENTURES.map((one) => ({ ...one, image: null })) });
  assert.deepEqual(pictures(plain.view), []);
  assert.match(next(plain.view), /Pick your next mission/);
});

test('a topic without a lesson has no lesson link on the board', async () => {
  const { view } = await open({ mine: { assignments: [assigned(1, { mission_id: 'setup_pc.unbox' })] } }, { map: realMap() });
  assert.deepEqual(view.element.children[0].querySelectorAll('a').map(({ textContent }) => textContent), [WORDS.today.read_adventure]);
});

test('how to play is folded under the board, laptop first', async () => {
  const { view } = await open({ mine: { assignments: [] } });
  const how = view.element.children[1];
  assert.equal(how.tagName, 'DETAILS');
  assert.equal(how.open, false);
  assert.match(how.textContent, /^How to play.*Windows or Mac laptop.*OCS VR user ID.*Free Play works for everyone.*Quest headset\. We're still testing it.*Phones and Chromebooks can't run the game/);
  assert.doesNotMatch(how.textContent, /undefined/);
  assert.ok(how.textContent.includes('This site needs only your OCS account. The game still asks for the older OCS VR account for now')); // until the game changes
  assert.equal(how.querySelector('a').href, `/pages${WORDS.how_to_play.more.url}`);
});

test('a class is named only for a student who is in more than one', async () => {
  const one = await open({ mine: { assignments: [assigned(1), assigned(2)] } });
  assert.doesNotMatch(one.text(), /Period 2/);
  const two = await open({ mine: { assignments: [assigned(1), assigned(2, { class_name: 'Period 5' })] } });
  assert.match(two.text(), /Period 2.*Period 5/);
});

test('a better score from before the mission was assigned is explained on the board, and stays quiet without progress', async () => {
  const mission = assigned(1, { status: 'below', min_score: 80, score: 60, best_score: 60 });
  const { view } = await open({ mine: { assignments: [mission] }, progress: progress([line('net.switch', { best_score: 100 })]) });
  assert.match(next(view), /Try again for 80.*Score 60 since it was assigned\. Best ever 100\./);
  const failed = await open({ mine: { assignments: [mission] }, progress: () => { throw new Error('No answer'); } });
  assert.match(next(failed.view), /Try again for 80/);
  assert.doesNotMatch(next(failed.view), /Best ever|★|undefined/);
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
  assert.ok(next(nothing.view).includes(WORDS.today.nothing_assigned.title));
  assert.match(next(nothing.view), /Hi Kai!.*Add redundancy/);
  assert.deepEqual(filled(nothing.view), [WORDS.today.read_adventure]);
  assert.equal(buttons(nothing.view).at(-1).href, '#adventures');
  const finished = await open({ mine: { assignments: [assigned(1, { status: 'done', score: 90, best_score: 90 })] }, progress: played });
  assert.ok(next(finished.view).includes(WORDS.today.all_done.title));
  assert.match(next(finished.view), /Nice work, Kai!.*Add redundancy/);
  const noMap = await open({ mine: { assignments: [] }, progress: played }, { map: null });
  assert.equal(named(noMap.view.element, 'a', WORDS.today.see_adventures)[0].href, '#adventures');
  assert.deepEqual(filled(noMap.view), [WORDS.today.see_adventures], 'with no mission to offer, the adventures are the way on');
});

test('names, notes and titles that look like HTML are shown as text', async () => {
  const { view, text } = await open({ person: { uid: 'kai', name: HTML }, mine: { assignments: [assigned(1, { note: HTML }), assigned(2, { title: HTML, note: HTML })] } });
  assert.equal(text().split(HTML).length - 1, 4);
  same(view.element.querySelector('img'), null);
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
  assert.match(text(), /Missions1 of 3/);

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
  assert.equal(everything(view.element).trim(), 'ocs__stack ocs__stack--flush ocs__stack--wide');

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

  const stars = later();
  const playing = await open({ mine: { assignments: [mission] }, progress: stars.promise });
  assert.match(next(playing.view), /Add a switch/, 'the board is there before its stars');
  const board = playing.view.element.children[0];
  playing.view.clear();
  stars.resolve(progress([line('net.switch', { best_score: 100 })]));
  await rest();
  assert.equal(playing.text(), '');
  assert.doesNotMatch(board.textContent, /★|Best ever/);
});

test('a sign-in that ended shows no error here: the page shows the sign-in', async () => {
  const { text } = await open({ mine: () => { throw new SignedOutError(); } });
  assert.equal(text(), '');
});

test('the button comes before what can be long, so a phone\'s first screen has it', async () => {
  const { view } = await open({ mine: { assignments: [assigned(1, { overdue: true, note: 'Plug in the power strip last.' })] } }, { adventures: ADVENTURES });
  const board = next(view);
  const at = (words) => { assert.ok(board.includes(words), words); return board.indexOf(words); };
  assert.ok(at(WORDS.today.read_adventure) < at(WORDS.today.still_open) && at(WORDS.today.still_open) < at('Plug in the power strip last.'));
});

test('how to play stays open when Today is drawn again', async () => {
  const { view } = await open({ mine: { assignments: [assigned(1)] } });
  view.element.children[1].open = true;
  await view.show();
  assert.equal(view.element.children[1].open, true);
  assert.equal(view.element.children[1].tagName, 'DETAILS');
});
