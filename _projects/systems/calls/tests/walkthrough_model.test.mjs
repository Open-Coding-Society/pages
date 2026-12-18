// The walkthrough's position: J/K (or the arrows) step files, N/P step hunks across files, a click selects a line,
// and the room's walk section is the presenter's place, so a late joiner lands on it. Keys never act while
// someone types, and never with a modifier held.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { WalkthroughModel } from '../js/walkthrough-model.js';

const PULL = JSON.parse(readFileSync(new URL('./fixtures/pull-7.json', import.meta.url), 'utf8'));
const WEEK = 'src/planner/WeekView.java';
const PLANNER = 'src/planner/Planner.java';
const DOCS = 'docs/planner.md';

test('the room’s walk section is a place in the pull request, clamped to what it has', () => {
  const model = new WalkthroughModel(PULL);
  assert.deepEqual(model.place({ file: PLANNER, hunk: 1, line: 'R43' }), { file: PLANNER, hunk: 1, line: 'R43' });
  assert.deepEqual(model.place({ file: PLANNER, hunk: 9, line: null }), { file: PLANNER, hunk: 1, line: null });
  assert.deepEqual(model.place({ file: 'nope.java' }), { file: WEEK, hunk: 0, line: null });
  assert.deepEqual(model.place({ file: PLANNER, hunk: 0, line: 'R99' }), { file: PLANNER, hunk: 0, line: null }, 'a line it doesn’t show is dropped');
});

test('files step with J and K, hunks with N and P, and N past a file’s last hunk opens the next file', () => {
  const model = new WalkthroughModel(PULL);
  let place = model.place({ file: WEEK });
  place = model.step(place, 'file', 1);
  assert.deepEqual(place, { file: PLANNER, hunk: 0, line: null });
  place = model.step(place, 'hunk', 1);
  assert.deepEqual(place, { file: PLANNER, hunk: 1, line: null });
  place = model.step(place, 'hunk', 1);
  assert.deepEqual(place, { file: DOCS, hunk: 0, line: null });
  assert.deepEqual(model.step(place, 'hunk', 1), place, 'the last stays the last');
  assert.deepEqual(model.step(model.place({ file: PLANNER, hunk: 0 }), 'hunk', -1), { file: WEEK, hunk: 0, line: null });
  assert.deepEqual(model.step(model.place({ file: WEEK }), 'file', -1), { file: WEEK, hunk: 0, line: null });
});

test('keys: j k n p and the arrows, never in a field and never with a modifier', () => {
  const key = (k, extra = {}) => WalkthroughModel.keyAction({ key: k, target: { tagName: 'DIV', isContentEditable: false }, ...extra });
  assert.deepEqual(key('j'), ['file', 1]);
  assert.deepEqual(key('ArrowRight'), ['file', 1]);
  assert.deepEqual(key('K'), ['file', -1]);
  assert.deepEqual(key('ArrowLeft'), ['file', -1]);
  assert.deepEqual(key('n'), ['hunk', 1]);
  assert.deepEqual(key('p'), ['hunk', -1]);
  assert.equal(key('x'), null);
  assert.equal(key('j', { ctrlKey: true }), null);
  assert.equal(key('n', { metaKey: true }), null);
  assert.equal(key('j', { altKey: true }), null);
  ['INPUT', 'TEXTAREA', 'SELECT'].forEach((tagName) => assert.equal(key('j', { target: { tagName } }), null, tagName));
  assert.equal(key('j', { target: { tagName: 'P', isContentEditable: true } }), null);
  assert.equal(key('j', { target: { tagName: 'B', closest: (selector) => (selector === '[contenteditable]' ? {} : null) } }), null);
});

test('the walk section says who presents and whether this page follows', () => {
  const walk = { url: PULL.url, number: 7, presenter: 'id-ada', role: 'student', file: PLANNER, hunk: 0, line: 'R11', seq: 4, headSha: PULL.headSha };
  assert.equal(WalkthroughModel.presenting(walk, 'id-ada'), true);
  assert.equal(WalkthroughModel.presenting(walk, 'id-niko'), false);
  assert.equal(WalkthroughModel.presenting(null, 'id-ada'), false);
  assert.equal(WalkthroughModel.sameWalk(walk, { ...walk, seq: 5 }), true);
  assert.equal(WalkthroughModel.sameWalk(walk, { ...walk, url: 'https://github.com/ocs-demo/comm-and-cap/pull/8' }), false);
});

test('the review section becomes notes by file and line, for the gutter and the notes column', () => {
  const notes = WalkthroughModel.notesOf({ url: PULL.url, notes: [
    { id: 2, path: PLANNER, line: 'R11', text: 'Name it for the week', role: 'mentor' },
    { id: 3, path: PLANNER, line: 'R11', text: 'and test it', role: 'teacher' },
    { id: 4, path: WEEK, line: 'R6', text: 'Javadoc it', role: 'student' },
    { id: 5, path: 7, line: 'R1', text: 'bad' },
  ] }, PULL.url);
  assert.equal(notes.length, 3);
  assert.equal(WalkthroughModel.notesAt(notes, PLANNER, 'R11').length, 2);
  assert.deepEqual(WalkthroughModel.notesOf({ url: 'https://github.com/x/y/pull/1', notes: [{ id: 1, path: WEEK, line: 'R1', text: 'x' }] }, PULL.url), []);
  assert.deepEqual(WalkthroughModel.notesOf(null, PULL.url), []);
});
