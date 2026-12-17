// Timeline: every record in the team chat, newest first by day, and the reveal of what is new since
// the last visit (MOTION 5.8).
import assert from 'node:assert/strict';
import test from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { TeamTimeline } from '../js/team-timeline.js';
import {
  CHAT, GROUP_ID, fakeIntersections, fakeMotion, fakeStorage, fakeTimers, msg, recordsOf, sectionContext, shown,
} from './team_room_fixtures.mjs';

const KEY = `ocs-seen:group:${GROUP_ID}`;
const MONDAY_MORNING = new Date('2026-12-14T18:30:00Z'); // after the call started, before it ended

function mount({ records = recordsOf(), seen = null, reduced = false, io = null, stored = {}, ...overrides } = {}) {
  installFakeDom();
  const slot = document.createElement('div');
  const timers = fakeTimers();
  const storage = fakeStorage(stored);
  const marked = [];
  const context = sectionContext('timeline', {
    motion: fakeMotion({ reduced }), storage, timers, IntersectionObserver: io?.IntersectionObserver ?? null,
    headerSlots: [], markSeen: time => marked.push(time), ...overrides,
  });
  const section = TeamTimeline.mount(slot, context);
  if (records !== undefined) section.update({ records, seen, phone: false });
  return { slot, section, timers, storage, marked, context };
}

const list = slot => slot.querySelector('ol');
const entries = slot => slot.querySelectorAll('li.ocs__tree-item');
const days = slot => slot.querySelectorAll('li.ocs__tree-day').map(day => shown(day));
const entry = (slot, key) => entries(slot).find(item => item.dataset.key === key);
const fresh = slot => entries(slot).filter(item => item.hasAttribute('data-fresh')).map(item => `${item.dataset.key}:${item.dataset.fresh}`);
const header = slot => slot.querySelector('.ocs__banner');

test('records read newest first under their day: Yesterday, then Monday', () => {
  const { slot } = mount({ seen: new Date('2026-12-16T00:00:00Z') });
  assert.ok(list(slot).classList.contains('ocs__tree--timeline'));
  assert.deepEqual(days(slot), ['Yesterday', 'Monday']);
  assert.deepEqual(entries(slot).map(item => item.dataset.key), ['6', '5', '4', '3', '2']);
  assert.deepEqual(list(slot).children.map(node => node.dataset.key ?? node.dataset.day),
    ['2026-12-15', '6', '2026-12-14', '5', '4', '3', '2']);
});

test('an entry shows its time, its kind, its words and who wrote a note', () => {
  const { slot } = mount({ seen: new Date('2026-12-16T00:00:00Z') });
  const ask = entry(slot, '6');
  assert.equal(ask.dataset.record, 'ask');
  assert.equal(ask.getAttribute('id'), 'team-record-6');
  assert.equal(shown(ask.querySelector('time')), '9:00 AM');
  assert.equal(ask.querySelector('time').getAttribute('datetime'), '2026-12-15T17:00:00.000Z');
  assert.equal(shown(ask.querySelector('strong')), 'Question for our mentor');
  assert.match(shown(ask), /How do we deploy\? · Sam Student$/);
  const ended = entry(slot, '4');
  assert.equal(shown(ended.querySelector('strong')), 'Call ended');
  assert.match(shown(ended), /42 min · 4 people: Sam Student, Morgan Mentor and 2 more/);
  assert.doesNotMatch(shown(ended), /Spring/, "Spring's own lines name no author");
  assert.ok(ended.querySelector('i.fa-phone-slash'));
});

test('each entry links to its message in Messages', () => {
  const { slot } = mount({ seen: new Date('2026-12-16T00:00:00Z'), baseurl: '/pages' });
  const link = entry(slot, '5').querySelector('a');
  assert.equal(link.getAttribute('href'), '/pages/dm?group=7&message=5');
  assert.ok(link.querySelector('time'), 'the time is the link');
});

test('a bare answered mark shows nothing', () => {
  const { slot } = mount({ records: recordsOf([...CHAT, msg(9, '2026-12-15T18:00:00Z', '[[ask:answered|6]]', 'Morgan Mentor')]) });
  assert.equal(entry(slot, '9'), undefined);
});

test('a first visit: everything is new, the header says how much, the first screenful lands', () => {
  const { slot } = mount({ seen: null });
  assert.equal(shown(header(slot).querySelector('strong')), '5 new');
  assert.equal(header(slot).getAttribute('role'), 'status');
  assert.equal(list(slot).dataset.fresh, 'landing', 'the guide line draws down');
  assert.deepEqual(fresh(slot), ['6:landing', '5:landing', '4:landing', '3:landing', '2:landing']);
  // Newest first, from 120ms (three steps of 40ms), 40ms apart.
  assert.deepEqual(entries(slot).map(item => item.style.getPropertyValue('--ocs-stagger-index')), ['3', '4', '5', '6', '7']);
  // Day headings of days with new entries turn over, 40ms apart.
  const headings = slot.querySelectorAll('li.ocs__tree-day');
  assert.deepEqual(headings.map(day => day.hasAttribute('data-changed')), [true, true]);
  assert.deepEqual(headings.map(day => day.style.getPropertyValue('--ocs-delay')), ['0ms', '40ms']);
});

// The grammar adds its own sibling stagger to a heading (40ms a sibling, for up to four), so the
// timings must still turn each heading before the first of its new entries lands under it.
test("each day's heading turns before its new entries land", () => {
  const STEP = 40;
  for (const seen of [null, MONDAY_MORNING]) {
    const { slot } = mount({ seen });
    const children = [...list(slot).children];
    children.forEach((node, index) => {
      if (!node.hasAttribute('data-changed')) return;
      const starts = parseFloat(node.style.getPropertyValue('--ocs-delay')) + (Math.min(index + 1, 4) - 1) * STEP;
      const first = children.slice(index + 1).find(item => item.dataset.fresh === 'landing');
      if (!first || first.classList.contains('ocs__tree-day')) return;
      assert.ok(starts <= Number(first.style.getPropertyValue('--ocs-stagger-index')) * STEP, `${shown(node)} turns by ${starts}ms`);
    });
  }
});

test('the reveal ends within 800ms: the tint stays, nothing is left animating', () => {
  const { slot, timers } = mount({ seen: null });
  timers.tick(799);
  assert.equal(list(slot).dataset.fresh, 'landing');
  timers.tick(1);
  assert.equal(list(slot).hasAttribute('data-fresh'), false);
  assert.deepEqual(fresh(slot), ['6:', '5:', '4:', '3:', '2:'], 'fresh entries keep their tint');
  assert.equal(slot.querySelectorAll('[data-changed]').length, 0);
});

test('a later visit: only what is newer lands, and the header says since when', () => {
  const { slot } = mount({ seen: MONDAY_MORNING });
  assert.equal(shown(header(slot).querySelector('strong')), '3 new since Monday');
  assert.deepEqual(fresh(slot), ['6:landing', '5:landing', '4:landing']);
  assert.equal(entry(slot, '2').hasAttribute('data-fresh'), false, 'older entries never animate');
  assert.equal(entry(slot, '3').style.getPropertyValue('--ocs-stagger-index'), '');
});

test('at most eight entries land; the rest are simply there, tinted', () => {
  const many = Array.from({ length: 11 }, (_, index) => msg(20 + index, `2026-12-16T1${String(index % 10)}:0${Math.floor(index / 10)}:00Z`, `[[agenda]] Item ${index}`));
  const { slot } = mount({ records: recordsOf(many), seen: null });
  const states = entries(slot).map(item => item.dataset.fresh);
  assert.equal(states.filter(state => state === 'landing').length, 8);
  assert.equal(states.filter(state => state === '').length, 3);
});

test('nothing new: no header, no reveal, a calm list', () => {
  const { slot, timers } = mount({ seen: new Date('2026-12-16T00:00:00Z') });
  assert.equal(header(slot), null);
  assert.equal(list(slot).hasAttribute('data-fresh'), false);
  assert.deepEqual(fresh(slot), []);
  assert.equal(slot.querySelectorAll('[data-changed]').length, 0);
  timers.tick(5000);
});

test('with reduced motion nothing moves: new entries are tinted and the header stays', () => {
  const { slot } = mount({ seen: MONDAY_MORNING, reduced: true });
  assert.equal(list(slot).hasAttribute('data-fresh'), false);
  assert.equal(slot.querySelectorAll('[data-changed]').length, 0);
  assert.deepEqual(fresh(slot), ['6:', '5:', '4:']);
  assert.equal(shown(header(slot).querySelector('strong')), '3 new since Monday');
});

test('what was seen is kept after the timeline has been in view for two seconds', () => {
  const { storage, timers } = mount({ seen: MONDAY_MORNING });
  timers.tick(1999);
  assert.equal(storage.getItem(KEY), null);
  timers.tick(1);
  assert.equal(storage.getItem(KEY), '2026-12-15T17:00:00.000Z', 'the newest record');
});

test('TeamTimeline.seen reads the key, and an unreadable one counts as a first visit', () => {
  assert.equal(TeamTimeline.seenKey(7), KEY);
  assert.equal(TeamTimeline.seen(fakeStorage({ [KEY]: '2026-12-15T17:00:00.000Z' }), 7).toISOString(), '2026-12-15T17:00:00.000Z');
  assert.equal(TeamTimeline.seen(fakeStorage({ [KEY]: 'yesterday' }), 7), null);
  assert.equal(TeamTimeline.seen(fakeStorage(), 7), null);
  const locked = { getItem() { throw new Error('SecurityError'); } };
  assert.equal(TeamTimeline.seen(locked, 7), null);
});

test('Got it marks everything seen: the tint settles, the header goes, focus moves to the list', () => {
  const { slot, storage, marked } = mount({ seen: MONDAY_MORNING });
  const gotIt = header(slot).querySelector('button');
  assert.equal(shown(gotIt), 'Got it');
  assert.ok(gotIt.classList.contains('ocs__btn--press'));
  gotIt.click();
  assert.equal(storage.getItem(KEY), '2026-12-15T17:00:00.000Z');
  assert.deepEqual(fresh(slot), []);
  assert.equal(header(slot), null);
  assert.deepEqual(marked.map(time => time.toISOString()), ['2026-12-15T17:00:00.000Z']);
  assert.equal(document.activeElement, list(slot));
  assert.equal(list(slot).getAttribute('tabindex'), '-1');
});

test("the room's next update after Got it stays calm", () => {
  const { slot, section } = mount({ seen: MONDAY_MORNING });
  header(slot).querySelector('button').click();
  section.update({ records: recordsOf(), seen: new Date('2026-12-15T17:00:00Z'), phone: false });
  assert.deepEqual(fresh(slot), []);
  assert.equal(header(slot), null);
});

test('Show older pages back fifty at a time', () => {
  const lots = Array.from({ length: 120 }, (_, index) => msg(100 + index, new Date(Date.UTC(2026, 11, 1, 0, index)).toISOString(), `[[agenda]] Item ${index}`));
  const { slot } = mount({ records: recordsOf(lots), seen: new Date('2026-12-16T00:00:00Z') });
  assert.equal(entries(slot).length, 50);
  const older = () => slot.querySelectorAll('button').find(button => shown(button) === 'Show older');
  older().click();
  assert.equal(entries(slot).length, 100);
  older().click();
  assert.equal(entries(slot).length, 120);
  assert.equal(older(), undefined);
  assert.equal(entries(slot).at(-1).dataset.key, '100', 'the oldest at the end');
});

test('a record that arrives later lands at the top on its own, and the header counts it', () => {
  const { slot, section, timers } = mount({ seen: MONDAY_MORNING });
  timers.tick(800);
  const later = recordsOf([...CHAT,
    msg(7, '2026-12-16T19:00:00Z', '[[call:started|41|GROUP|7]]', 'Spring')]);
  section.update({ records: later, seen: MONDAY_MORNING, phone: false });
  assert.deepEqual(days(slot), ['Today', 'Yesterday', 'Monday']);
  const arrived = entry(slot, '7');
  assert.equal(entries(slot)[0], arrived);
  assert.equal(arrived.dataset.fresh, 'landing');
  assert.equal(arrived.style.getPropertyValue('--ocs-stagger-index'), '0');
  assert.ok(slot.querySelector('li.ocs__tree-day').hasAttribute('data-changed'), "today's new heading turns over");
  assert.equal(shown(header(slot).querySelector('strong')), '4 new since Monday');
  timers.tick(600);
  assert.equal(arrived.dataset.fresh, '');
  assert.equal(slot.querySelectorAll('[data-changed]').length, 0);
  assert.deepEqual(fresh(slot).slice(1), ['6:', '5:', '4:'], 'the others are untouched');
});

test('with an IntersectionObserver the reveal waits until the timeline is in view', () => {
  const io = fakeIntersections();
  const inSight = new Set();
  const { slot, timers, storage } = mount({ seen: MONDAY_MORNING, io, inView: node => inSight.has(node) });
  assert.deepEqual(fresh(slot), [], 'nothing marked while out of view');
  timers.tick(3000);
  assert.equal(storage.getItem(KEY), null, 'not seen while out of view');
  // It scrolls into view with its two newest entries showing: those land together, the third waits.
  [list(slot), entry(slot, '6'), entry(slot, '5')].forEach(node => inSight.add(node));
  io.show([list(slot)]);
  assert.equal(list(slot).dataset.fresh, 'landing');
  assert.deepEqual(fresh(slot), ['6:landing', '5:landing', '4:']);
  assert.deepEqual(['6', '5'].map(key => entry(slot, key).style.getPropertyValue('--ocs-stagger-index')), ['3', '4']);
  io.show([entry(slot, '4')], 0.1);
  assert.equal(entry(slot, '4').dataset.fresh, '', 'not yet: less than 30% in view');
  io.show([entry(slot, '4')], 0.3);
  assert.equal(entry(slot, '4').dataset.fresh, 'landing');
  assert.equal(entry(slot, '4').style.getPropertyValue('--ocs-stagger-index'), '0', 'on its own');
  timers.tick(2000);
  assert.equal(storage.getItem(KEY), '2026-12-15T17:00:00.000Z');
});

test('a phone tab opened later reveals the timeline in the same click, before it is painted', () => {
  const io = fakeIntersections();
  const inSight = new Set();
  const { slot, section } = mount({ seen: MONDAY_MORNING, io, inView: node => inSight.has(node) });
  [list(slot), entry(slot, '6')].forEach(node => inSight.add(node));
  section.update({ records: recordsOf(), seen: MONDAY_MORNING, phone: true });
  assert.equal(list(slot).dataset.fresh, 'landing');
  assert.equal(entry(slot, '6').dataset.fresh, 'landing');
});

test('leaving view before two seconds keeps the visit unseen', () => {
  const io = fakeIntersections();
  const { slot, timers, storage } = mount({ seen: MONDAY_MORNING, io });
  io.show([list(slot)]);
  timers.tick(1500);
  io.show([list(slot)], 0);
  timers.tick(5000);
  assert.equal(storage.getItem(KEY), null);
});

test('loading shows two flat rows; a failed read says so with Try again', async () => {
  const loading = mount({ records: null }).slot;
  assert.equal(loading.querySelectorAll('li.ocs__tree-item.ocs__skeleton').length, 2);
  // An entry's size: one line, blank.
  loading.querySelectorAll('li.ocs__skeleton').forEach(row => assert.equal(row.textContent, '\u00a0'));
  let asked = 0;
  const failed = mount({ records: false, refresh: async () => { asked += 1; } });
  assert.match(shown(failed.slot), /Couldn't load the timeline\./);
  // A status line like the header line's, its Try again at the end, as Up next's failed row has it.
  const banner = failed.slot.querySelector('.ocs__banner');
  assert.equal(banner?.getAttribute('role'), 'status');
  assert.ok(banner.querySelector('p.ocs__banner-text') && banner.querySelector('button.ocs__banner-action'));
  assert.equal(banner.querySelector('p.ocs__banner-text').querySelector('strong')?.textContent, "Couldn't load the timeline.");
  failed.slot.querySelector('button').click();
  assert.equal(asked, 1);
  failed.section.update({ records: recordsOf(), seen: null, phone: false });
  assert.equal(failed.slot.querySelectorAll('.ocs__skeleton').length, 0);
  assert.equal(entries(failed.slot).length, 5);
});

test('no records yet says so', () => {
  const { slot } = mount({ records: recordsOf([]), seen: null });
  assert.equal(shown(slot), 'No calls yet.');
});

test('header sections sit in the header line, and their own words keep it showing', () => {
  installFakeDom();
  const capsule = document.createElement('span');
  capsule.textContent = '2 calls (54 min)';
  const { slot } = mount({ seen: MONDAY_MORNING, headerSlots: [capsule] });
  assert.equal(capsule.parentNode, header(slot).querySelector('p'));
  const quiet = mount({ seen: new Date('2026-12-16T00:00:00Z'), headerSlots: [capsule] });
  assert.ok(header(quiet.slot), 'shown for the capsule alone');
  assert.equal(shown(header(quiet.slot).querySelector('strong')), '');
  capsule.hidden = true;
  const empty = mount({ seen: new Date('2026-12-16T00:00:00Z'), headerSlots: [capsule] });
  assert.equal(header(empty.slot), null);
});

test("a note's words and its author are text, never markup", () => {
  const evil = msg(9, '2026-12-16T19:00:00Z', '[[agenda]] &lt;img src=x onerror=alert(1)&gt;', '<b onmouseover=alert(1)>Mallory</b>');
  const { slot } = mount({ records: recordsOf([evil]), seen: null });
  assert.equal(slot.querySelector('img'), null);
  assert.equal(entry(slot, '9').querySelector('b'), null);
  assert.match(shown(entry(slot, '9')), /<img src=x onerror=alert\(1\)> · <b onmouseover=alert\(1\)>Mallory<\/b>$/);
});

test('destroy() stops its timers and observers', () => {
  const io = fakeIntersections();
  const { slot, section, timers } = mount({ seen: null, io });
  io.show([list(slot)]);
  section.destroy();
  assert.ok(io.observers.every(observer => observer.disconnected));
  assert.equal(timers.pending, 0);
  assert.equal(slot.firstChild, null);
});
