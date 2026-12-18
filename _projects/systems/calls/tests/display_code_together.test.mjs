// Code together on the room TV: the walkthrough's hunk, the team's site, the board and pair mode's countdown. A TV
// shows roles and never a name, a login or an avatar, and everything it draws from a feed is text, never HTML.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { DisplayBoard } from '../js/display-board.js';
import { DisplayPair } from '../js/display-pair.js';
import { DisplaySite } from '../js/display-site.js';
import { DisplayWalkthrough } from '../js/display-walkthrough.js';
import { clockTimers, recordingMotion } from './room-tv-harness.mjs';

const ROLES = { teacher: 'teacher', mentor: 'mentor', student: 'student' };
const EVIL = '<img src=x onerror=alert(1)>';
const NOW = Date.parse('2026-12-17T18:00:00Z');

function mount(Module, text, { motion = recordingMotion(), origin = undefined } = {}) {
  const { document } = installFakeDom();
  const layer = document.createElement('section');
  document.body.appendChild(layer);
  const timers = clockTimers(NOW);
  const handle = Module.mount(layer, { text, document, timers, clock: { now: () => timers.now() }, motion, origin });
  return { layer, handle, timers, motion };
}
const feed = (sections) => ({ serverTime: new Date(NOW).toISOString(), sections });

const WALK_TEXT = { title: '#{number} {title}', presented_by: 'Presented by the {role}', roles: ROLES, hunk_of: 'Hunk {hunk} of {hunks}', more: 'and {count} more lines', one_more: 'and 1 more line' };
const walk = (changes = {}) => ({
  number: 7, title: 'Week view for the planner', role: 'mentor', seq: 3, path: 'src/planner/Planner.java', status: 'modified', additions: 4, deletions: 4,
  header: '@@ -8,7 +8,9 @@', hunk: 0, hunks: 2, more: 2,
  lines: [
    { kind: 'context', old: 10, new: 10, text: '    public void show() {', selected: false },
    { kind: 'removed', old: 11, new: null, text: '        old();', selected: false },
    { kind: 'added', old: null, new: 11, text: '        weekView();', selected: true },
  ],
  ...changes,
});

test('the walkthrough’s hunk: number and title, path and figures, both numbers, the selected line, the presenter as a role', () => {
  const tv = mount(DisplayWalkthrough, WALK_TEXT);
  assert.equal(tv.handle.wants(feed({})), false);
  assert.equal(tv.handle.wants(feed({ walk: walk() })), true);
  tv.handle.update(feed({ walk: walk() }));
  const text = tv.layer.textContent;
  assert.match(text, /#7 Week view for the planner/);
  assert.match(text, /src\/planner\/Planner\.java/);
  assert.match(text, /\+4 −4/);
  assert.match(text, /Hunk 1 of 2/);
  assert.match(text, /Presented by the mentor/);
  assert.match(text, /and 2 more lines/);
  const rows = tv.layer.querySelectorAll('.ocs__diff-line');
  assert.equal(rows.length, 3);
  assert.ok(rows[1].className.includes('ocs__diff-line--removed'));
  assert.equal(tv.layer.querySelector('.ocs__diff-line--selected').getAttribute('aria-current'), 'true');
  assert.equal(tv.layer.querySelector('.ocs__diff-line--selected').querySelector('code').textContent, 'weekView();');
  assert.ok(tv.layer.querySelector('.ocs__card-header').parentNode === tv.layer, 'the screen’s header grammar sizes a header in its layer, as the TV’s code does');
  assert.ok(tv.handle.list.parentNode === tv.layer);
  tv.handle.update(feed({}));
  assert.equal(tv.layer.children.length, 0, 'no walk, nothing left on the layer');
});

// A TV's line is only so wide: the lines drop the indent they all share, and each line's own indent is
// padding (--ocs-diff-indent, in characters), so a long first word starts on its line instead of leaving it empty.
test('the TV drops the indent every shown line shares and draws the rest as --ocs-diff-indent', () => {
  const tv = mount(DisplayWalkthrough, WALK_TEXT);
  tv.handle.update(feed({ walk: walk({ lines: [...walk().lines, { kind: 'context', old: 12, new: 12, text: '', selected: false }, { kind: 'context', old: 13, new: 13, text: '\t\treturn;', selected: false }] }) }));
  const rows = Array.from(tv.layer.querySelectorAll('.ocs__diff-line'));
  assert.deepEqual(rows.map((row) => row.querySelector('code').textContent), ['public void show() {', 'old();', 'weekView();', '', 'return;']);
  assert.deepEqual(rows.map((row) => row.style.getPropertyValue('--ocs-diff-indent')), ['', '4', '4', '', '4'], 'a tab counts four; a blank line shares no indent');
});

// While the hunk runs off the TV, the line farthest from the selected one gives way (the end first on a tie), the
// selected line stays, and "and N more lines" counts Spring's more and every line given way. A list the TV hasn't
// laid out yet fits once it shows or changes size.
function sized(list, { height, perLine }) {
  let clientHeight = height;
  Object.defineProperty(list, 'clientHeight', { get: () => clientHeight, configurable: true });
  Object.defineProperty(list, 'scrollHeight', { get: () => Math.max(clientHeight, list.children.length * perLine), configurable: true });
  return { resize: (value) => { clientHeight = value; } };
}
const twelve = Array.from({ length: 12 }, (_, index) => ({ kind: 'context', old: 20 + index, new: 20 + index, text: `line ${20 + index}`, selected: index === 3 }));

test('a hunk that would run off the TV gives way farthest from the selected line first', () => {
  const tv = mount(DisplayWalkthrough, WALK_TEXT);
  sized(tv.handle.list, { height: 60, perLine: 10 });
  tv.handle.update(feed({ walk: walk({ lines: twelve, more: 2 }) }));
  assert.deepEqual(Array.from(tv.layer.querySelectorAll('.ocs__diff-code')).map((code) => code.textContent), ['line 20', 'line 21', 'line 22', 'line 23', 'line 24', 'line 25']);
  assert.equal(tv.layer.querySelector('.ocs__diff-line--selected').querySelector('code').textContent, 'line 23');
  assert.match(tv.layer.textContent, /and 8 more lines/);
});

test('a hunk laid out later, or resized, fits then', () => {
  const { document } = installFakeDom();
  const layer = document.createElement('section');
  document.body.appendChild(layer);
  const observed = [];
  class FakeResizeObserver {
    constructor(fn) { this.fn = fn; observed.push(this); }
    observe(target) { this.target = target; }
    disconnect() { this.target = null; }
  }
  const handle = DisplayWalkthrough.mount(layer, { text: WALK_TEXT, document, timers: clockTimers(NOW), ResizeObserver: FakeResizeObserver });
  const size = sized(handle.list, { height: 0, perLine: 10 });
  handle.update(feed({ walk: walk({ lines: twelve, more: 0 }) }));
  assert.equal(layer.querySelectorAll('.ocs__diff-line').length, 12, 'not laid out yet: nothing to measure');
  size.resize(100);
  observed[0].fn();
  assert.equal(layer.querySelectorAll('.ocs__diff-line').length, 10);
  assert.match(layer.textContent, /and 2 more lines/);
  size.resize(200);
  observed[0].fn();
  assert.equal(layer.querySelectorAll('.ocs__diff-line').length, 12, 'a taller TV shows them all again');
  assert.doesNotMatch(layer.textContent, /more line/);
  handle.destroy();
  assert.equal(observed[0].target, null, 'stops watching');
});

test('a new hunk Lands; the presenter selecting another line in it doesn’t', () => {
  const tv = mount(DisplayWalkthrough, WALK_TEXT);
  tv.handle.update(feed({ walk: walk() }));
  const list = () => tv.layer.querySelector('.ocs__diff');
  assert.equal(list().getAttribute('data-fresh'), 'landing');
  list().removeAttribute('data-fresh');
  tv.handle.update(feed({ walk: walk({ seq: 4 }) }));
  assert.equal(list().getAttribute('data-fresh'), null);
  tv.handle.update(feed({ walk: walk({ seq: 5, hunk: 1 }) }));
  assert.equal(list().getAttribute('data-fresh'), 'landing');
});

// A presenter can step every calls.walk.min-interval-ms (300ms), well inside the 900ms hold: a second new hunk must
// Land too. data-fresh still reads "landing" then, and setting it again starts nothing, so it comes off first and the
// TV's style is read (one style pass, no layout) before it goes back on.
test('a second new hunk inside the hold Lands again: data-fresh comes off, the style is read, and it goes back on', () => {
  const tv = mount(DisplayWalkthrough, WALK_TEXT);
  tv.handle.update(feed({ walk: walk() }));
  const list = tv.layer.querySelector('.ocs__diff');
  assert.equal(list.getAttribute('data-fresh'), 'landing');
  const seen = [];
  const remove = list.removeAttribute.bind(list);
  list.removeAttribute = (name) => { if (name === 'data-fresh') seen.push('off'); remove(name); };
  const set = list.setAttribute.bind(list);
  list.setAttribute = (name, value) => { if (name === 'data-fresh') seen.push(`on:${value}`); set(name, value); };
  const view = tv.layer.ownerDocument.defaultView ?? globalThis;
  const real = view.getComputedStyle;
  view.getComputedStyle = (element) => { if (element === list) seen.push('read'); return { getPropertyValue: () => '' }; };
  try {
    tv.handle.update(feed({ walk: walk({ seq: 5, hunk: 1 }) }));
  } finally {
    view.getComputedStyle = real;
  }
  assert.deepEqual(seen, ['off', 'read', 'on:landing']);
});

test('once a hunk has landed, the TV lets its tint settle away (data-fresh comes off)', async () => {
  const tv = mount(DisplayWalkthrough, WALK_TEXT);
  tv.handle.update(feed({ walk: walk() }));
  const list = () => tv.layer.querySelector('.ocs__diff');
  assert.equal(list().getAttribute('data-fresh'), 'landing');
  await tv.timers.advance(DisplayWalkthrough.LAND_HOLD_MS);
  assert.equal(list().getAttribute('data-fresh'), null);
});

test('the walkthrough’s title, path and lines are text', () => {
  const tv = mount(DisplayWalkthrough, WALK_TEXT);
  tv.handle.update(feed({ walk: walk({ title: EVIL, path: EVIL, lines: [{ kind: 'added', old: null, new: 1, text: EVIL, selected: true }] }) }));
  assert.equal(tv.layer.querySelectorAll('img').length, 0);
  assert.match(tv.layer.textContent, /<img src=x/);
});

const SITE_TEXT = { top_line: 'Live site · {host} · shown by the {role}', roles: ROLES, cant_frame: 'The TV couldn’t show that site.' };
const site = (changes = {}) => ({ url: 'https://nova.github.io/planner/', host: 'nova.github.io', startedBy: 'teacher', seq: 1, loadSeconds: 8, ...changes });

test('the team’s site fills the TV in a sandboxed frame under its top line', () => {
  const tv = mount(DisplaySite, SITE_TEXT);
  assert.equal(tv.handle.wants(feed({})), false);
  tv.handle.update(feed({ site: site() }));
  const frame = tv.layer.querySelector('iframe');
  assert.equal(frame.getAttribute('src'), 'https://nova.github.io/planner/');
  assert.equal(frame.getAttribute('sandbox'), 'allow-scripts allow-same-origin allow-forms');
  assert.equal(frame.getAttribute('referrerpolicy'), 'no-referrer');
  assert.equal(frame.getAttribute('allow'), '');
  assert.equal(tv.layer.querySelector('[data-call="site-line"]').textContent, 'Live site · nova.github.io · shown by the teacher');
});

test('a site on the TV’s own origin is framed without that origin, so its scripts can’t read the TV’s key', () => {
  const tv = mount(DisplaySite, SITE_TEXT, { origin: 'https://pages.opencodingsociety.com' });
  tv.handle.update(feed({ site: site({ url: 'https://pages.opencodingsociety.com/capstone/', host: 'pages.opencodingsociety.com' }) }));
  assert.equal(tv.layer.querySelector('iframe').getAttribute('sandbox'), 'allow-scripts allow-forms');
  tv.handle.update(feed({ site: site({ seq: 2 }) }));
  assert.equal(tv.layer.querySelector('iframe').getAttribute('sandbox'), 'allow-scripts allow-same-origin allow-forms', 'another site keeps its own origin');
});

test('Reload loads the frame again, and a path on the remote moves it', () => {
  const tv = mount(DisplaySite, SITE_TEXT);
  tv.handle.update(feed({ site: site() }));
  const first = tv.layer.querySelector('iframe');
  tv.handle.update(feed({ site: site() }));
  assert.equal(tv.layer.querySelector('iframe'), first, 'the same feed keeps the same frame');
  tv.handle.update(feed({ site: site({ seq: 2 }) }));
  assert.notEqual(tv.layer.querySelector('iframe'), first, 'Reload gives a fresh frame');
  tv.handle.update(feed({ site: site({ seq: 3, url: 'https://nova.github.io/planner/week/' }) }));
  assert.equal(tv.layer.querySelector('iframe').getAttribute('src'), 'https://nova.github.io/planner/week/');
});

test('a site that doesn’t load in time says so and gives the room screen back', async () => {
  const tv = mount(DisplaySite, SITE_TEXT);
  tv.handle.update(feed({ site: site({ loadSeconds: 2 }) }));
  await tv.timers.advance(2100);
  assert.equal(tv.layer.querySelector('iframe'), null);
  assert.match(tv.layer.textContent, /couldn’t show that site/);
  await tv.timers.advance(10000);
  assert.equal(tv.handle.wants(feed({ site: site({ loadSeconds: 2 }) })), false, 'the room screen comes back');
  tv.handle.update(feed({ site: site({ loadSeconds: 2, seq: 2 }) }));
  assert.equal(tv.handle.wants(feed({ site: site({ loadSeconds: 2, seq: 2 }) })), true, 'Reload tries again');
});

test('a loaded site stays, and a link that isn’t a web address is never framed', async () => {
  const tv = mount(DisplaySite, SITE_TEXT);
  tv.handle.update(feed({ site: site({ loadSeconds: 2 }) }));
  tv.layer.querySelector('iframe').dispatchEvent({ type: 'load' });
  await tv.timers.advance(5000);
  assert.ok(tv.layer.querySelector('iframe'));
  const other = mount(DisplaySite, SITE_TEXT);
  ['javascript:alert(1)', 'data:text/html,hi', `https://nova.github.io/${EVIL}`].forEach((url) => {
    other.handle.update(feed({ site: site({ url }) }));
    assert.equal(other.layer.querySelector('iframe'), null, url);
  });
});

test('a feed that changes nothing leaves the site’s frame in place, since taking a frame out reloads its site', () => {
  const tv = mount(DisplaySite, SITE_TEXT);
  tv.handle.update(feed({ site: site() }));
  const frame = tv.layer.querySelector('iframe');
  let removed = 0;
  const remove = frame.remove.bind(frame);
  frame.remove = () => { removed += 1; remove(); };
  tv.handle.update(feed({ site: site() }));
  tv.handle.update(feed({ site: site() }));
  assert.equal(removed, 0, 'the TV polls every few seconds; each time out and back in would load the site again');
  assert.ok(tv.layer.querySelector('iframe') === frame);
});

const BOARD_TEXT = { title: 'Our board', more: 'and {count} more', none: 'No cards' };

test('the board shows column names, counts and titles, with "and N more", and nothing about people', () => {
  const tv = mount(DisplayBoard, BOARD_TEXT);
  assert.equal(tv.handle.wants(feed({})), false);
  tv.handle.update(feed({ board: { title: 'Sprint 4', columns: [{ name: 'To do', count: 9, titles: ['Week view', 'Login page'] }, { name: 'Done', count: 0, titles: [] }] } }));
  const text = tv.layer.textContent;
  assert.match(text, /Sprint 4/);
  assert.match(text, /To do/);
  assert.match(text, /9/);
  assert.match(text, /Week view/);
  assert.match(text, /and 7 more/);
  assert.match(text, /No cards/);
  assert.equal(tv.layer.querySelectorAll('.ocs__avatar, img').length, 0);
});

test('board titles are text', () => {
  const tv = mount(DisplayBoard, BOARD_TEXT);
  tv.handle.update(feed({ board: { title: EVIL, columns: [{ name: EVIL, count: 1, titles: [EVIL] }] } }));
  assert.equal(tv.layer.querySelectorAll('img').length, 0);
});

// The board's title and columns go straight on the layer, as the TV's code and walkthrough do, so the screen's header
// grammar sizes the title like theirs.
test('the board\'s title and columns go straight on the layer', () => {
  const tv = mount(DisplayBoard, BOARD_TEXT);
  tv.handle.update(feed({ board: { title: 'Sprint 4', columns: [{ name: 'To do', count: 1, titles: ['Week view'] }] } }));
  const parts = Array.from(tv.layer.children);
  assert.equal(parts.length, 2);
  assert.ok(parts[0].classList.contains('ocs__card-header'));
  assert.equal(parts[0].querySelector('.ocs__section-title').textContent, 'Sprint 4');
  assert.ok(parts[1].classList.contains('ocs__kanban-board'));
  assert.ok(parts[1].classList.contains('ocs__screen-fill'), 'the board takes the height left over');
  tv.handle.update(feed({}));
  assert.equal(tv.layer.children.length, 0, 'gone when the board is taken off the TV');
});

// A card cut in half at the screen's edge reads as broken: while the columns run off the TV, the column showing the
// most cards gives its last one to its "and N more" (the first such column on a tie). Measured once per new board or
// resize, never while anything moves.
function sizedBoard(board, { height, header, perCard }) {
  let clientHeight = height;
  const tallest = () => Math.max(0, ...Array.from(board.children).map((column) => header + column.querySelectorAll('.ocs__kanban-item').length * perCard));
  Object.defineProperty(board, 'clientHeight', { get: () => clientHeight, configurable: true });
  Object.defineProperty(board, 'scrollHeight', { get: () => Math.max(clientHeight, tallest()), configurable: true });
  return { resize: (value) => { clientHeight = value; } };
}

test('cards that would run off the TV go to "and N more", from the fullest column first', () => {
  const tv = mount(DisplayBoard, BOARD_TEXT);
  sizedBoard(tv.handle.board, { height: 100, header: 20, perCard: 20 });
  tv.handle.update(feed({ board: { title: 'Sprint 4', columns: [
    { name: 'To do', count: 4, titles: ['A', 'B', 'C', 'D'] },
    { name: 'Done', count: 9, titles: ['E', 'F', 'G', 'H', 'I', 'J'] },
  ] } }));
  const shown = (index) => Array.from(tv.layer.querySelectorAll('.ocs__kanban-column')[index].querySelectorAll('.ocs__kanban-name')).map((name) => name.textContent);
  assert.deepEqual(shown(0), ['A', 'B', 'C', 'D']);
  assert.deepEqual(shown(1), ['E', 'F', 'G', 'H']);
  assert.equal(tv.layer.querySelectorAll('.ocs__kanban-column')[1].querySelector('.ocs__listing-more').textContent, 'and 5 more');
  assert.equal(tv.layer.querySelectorAll('.ocs__kanban-column')[0].querySelector('.ocs__listing-more'), null, 'a column that fits keeps every card');
});

test('a board laid out later, or resized, fits then, and a taller TV shows the cards again', () => {
  const { document } = installFakeDom();
  const layer = document.createElement('section');
  document.body.appendChild(layer);
  const observed = [];
  class FakeResizeObserver {
    constructor(fn) { this.fn = fn; observed.push(this); }
    observe(target) { this.target = target; }
    disconnect() { this.target = null; }
  }
  const handle = DisplayBoard.mount(layer, { text: BOARD_TEXT, document, ResizeObserver: FakeResizeObserver });
  const size = sizedBoard(handle.board, { height: 0, header: 20, perCard: 20 });
  handle.update(feed({ board: { title: 'Sprint 4', columns: [{ name: 'Done', count: 6, titles: ['E', 'F', 'G', 'H', 'I', 'J'] }] } }));
  assert.equal(layer.querySelectorAll('.ocs__kanban-item').length, 6, 'not laid out yet: nothing to measure');
  size.resize(80);
  observed[0].fn();
  assert.equal(layer.querySelectorAll('.ocs__kanban-item').length, 3);
  assert.match(layer.textContent, /and 3 more/);
  size.resize(200);
  observed[0].fn();
  assert.equal(layer.querySelectorAll('.ocs__kanban-item').length, 6);
  assert.doesNotMatch(layer.textContent, /more/);
  handle.destroy();
  assert.equal(observed[0].target, null, 'stops watching');
  assert.equal(layer.children.length, 0);
});

const PAIR_TEXT = { driving: 'Driver · {time} left', paused: 'Paused · {time} left', over: 'Time to switch drivers' };

test('pair mode counts the driver’s turn down by role, and the last ten seconds flap', async () => {
  const tv = mount(DisplayPair, PAIR_TEXT);
  assert.equal(tv.handle.wants(feed({})), false);
  const ends = new Date(NOW + 252000).toISOString();
  tv.handle.update(feed({ pair: { turnEndsAt: ends, paused: false, remainingMs: null, minutes: 7, seq: 1 } }));
  const line = () => tv.layer.querySelector('[data-call="pair-line"]');
  assert.equal(line().textContent, 'Driver · 4:12 left');
  assert.equal(tv.motion.flaps.length, 0, 'no flap far from the end');
  await tv.timers.advance(243000);
  assert.equal(line().textContent, 'Driver · 0:09 left');
  assert.ok(tv.motion.flaps.length > 0, 'the last ten seconds flap');
  assert.ok(line().className.includes('ocs__countdown--warn'));
  await tv.timers.advance(10000);
  assert.equal(line().textContent, 'Time to switch drivers');
});

// The grammar staggers a changed flap cell by its place among all the cells, so a flap of the whole line held the
// seconds back (blank) for a third of a second every second. Only the seconds turn over; the line keeps its whole
// sentence as its name, and the parts around the seconds are hidden from a screen reader so it reads that once.
test('in the last ten seconds only the seconds turn over, and the line is still read as one sentence', async () => {
  const tv = mount(DisplayPair, PAIR_TEXT);
  const ends = new Date(NOW + 12000).toISOString();
  tv.handle.update(feed({ pair: { turnEndsAt: ends, paused: false, remainingMs: null, minutes: 7, seq: 1 } }));
  const line = () => tv.layer.querySelector('[data-call="pair-line"]');
  await tv.timers.advance(3000);
  assert.equal(line().textContent, 'Driver · 0:09 left');
  const last = tv.motion.flaps.at(-1);
  assert.equal(last.text, '09', 'the seconds alone flap');
  assert.equal(last.element.parentNode, line());
  assert.equal(last.element.tagName.toLowerCase(), 'i', 'an i, which theme presets leave alone');
  assert.equal(line().getAttribute('aria-label'), 'Driver · 0:09 left');
  assert.ok([...line().children].every((part) => part.getAttribute('aria-hidden') === 'true'), 'the label is read, not the parts');
  const seconds = last.element;
  await tv.timers.advance(1000);
  assert.equal(tv.motion.flaps.at(-1).element, seconds, 'the same seconds turn over again');
  assert.equal(tv.motion.flaps.at(-1).text, '08');
  assert.equal(line().getAttribute('aria-label'), 'Driver · 0:08 left');
  await tv.timers.advance(9000);
  assert.equal(line().textContent, 'Time to switch drivers');
  assert.equal(line().getAttribute('aria-label'), null);
  assert.equal(line().children.length, 0);
});

test('a paused turn shows what is left and doesn’t count', async () => {
  const tv = mount(DisplayPair, PAIR_TEXT);
  tv.handle.update(feed({ pair: { turnEndsAt: null, paused: true, remainingMs: 61000, minutes: 7, seq: 2 } }));
  await tv.timers.advance(5000);
  assert.equal(tv.layer.querySelector('[data-call="pair-line"]').textContent, 'Paused · 1:01 left');
  tv.handle.update(feed({}));
  assert.equal(tv.layer.querySelector('[data-call="pair-line"]'), null);
});
