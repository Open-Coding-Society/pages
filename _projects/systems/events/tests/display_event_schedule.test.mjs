// The event TV schedule (js/display-event-schedule.js, data/display_modules/event-schedule.yml): on
// the day of an event whose room is this TV's (matched by group id, or a class's course, never a
// name), the scheduled layer shows the event's title, the clock and its schedule as a board. Team
// names only; titles stay text; the now edge only on the row whose window holds now; rows flap only
// when they change; after the event the TV goes back to its signage.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { ScreenClock } from '../../calls/js/display-page.js';
import { clockTimers, recordingMotion, tvFeed } from '../../calls/tests/room-tv-harness.mjs';
import { DisplayEventSchedule, EventSchedule } from '../js/display-event-schedule.js';

const TEXT = {
  title: '{title}', today: 'Today · {time}', board: 'Run of show', now: 'Now', next: 'Next', on_now: 'On now',
  presenter: 'Presenter {n}', coming_soon: 'The schedule is coming soon.', and_more: 'and {count} more',
};
// Fri Dec 18 2026, 1:20 PM in Los Angeles.
const NOW = Date.parse('2026-12-18T21:20:00Z');
const DEMO = {
  slug: 'capstone-demo-day', title: 'Capstone Demo Day', url: '/events/capstone-demo-day/', date: '2026-12-18', start_time: '13:00', end_time: '15:00',
  timezone: 'America/Los_Angeles', room: { group_id: 12 }, teams: ['OCS Comm and Cap', 'Jarvis3000'],
  schedule: [{ time: '13:00', title: 'Setup' }, { time: '13:15', title: 'Team demos' }, { time: '14:30', title: 'Mentor feedback' }],
};
const team = (changes = {}) => ({ ...tvFeed({ room: { id: 41, name: 'OCS Comm and Cap', contextType: 'GROUP', live: false, media: 'galene' } }), kind: 'paired', sections: { tv: { groupId: 12, course: null, schoolTimezone: 'America/Los_Angeles' } }, ...changes });

// The kit gives every module of a layer the same section: here it already holds what pairing (order
// 10, the layer's own children) and the capstone pulse (its own root) put there.
async function mount({ events = [DEMO], now = NOW } = {}) {
  const { document } = installFakeDom();
  const timers = clockTimers(now);
  const motion = recordingMotion();
  const layer = document.createElement('section');
  layer.className = 'ocs__screen-layer';
  layer.setAttribute('data-layer', 'scheduled');
  const pairing = document.createElement('div');
  pairing.className = 'ocs__card-header';
  const pulse = document.createElement('section');
  pulse.className = 'ocs__screen-layer ocs__screen';
  pulse.hidden = true;
  layer.append(pairing, pulse);
  document.body.appendChild(layer);
  const clock = new ScreenClock({ timers, timeZone: 'America/Los_Angeles' });
  const fetched = [];
  const fetch = async (url) => { fetched.push(url); return { ok: true, json: async () => events }; };
  const handle = DisplayEventSchedule.mount(layer, { text: TEXT, motion, clock, timers, upcomingUrl: '/events/upcoming.json', fetch });
  await timers.advance(0);
  return { layer, handle, timers, fetched, clock, motion, others: [pairing, pulse] };
}

const own = (layer) => layer.querySelector('[data-event-schedule]');

const rows = (layer) => layer.querySelectorAll('.ocs__board-row').map((row) => [
  row.querySelector('.ocs__board-time').textContent, row.querySelector('.ocs__board-what').textContent, row.classList.contains('ocs__board-row--now'),
]);

test('it wants the TV only on the day of this room\'s event, matched by group id, until the event ends', async () => {
  const tv = await mount();
  assert.equal(tv.handle.wants(team()), true);
  assert.equal(tv.handle.wants(team({ sections: { tv: { groupId: 13, schoolTimezone: 'America/Los_Angeles' } } })), false, 'another group');
  assert.equal(tv.handle.wants({ kind: 'unpaired' }), false);
  const named = await mount({ events: [{ ...DEMO, room: { group: 'OCS Comm and Cap' } }] });
  assert.equal(named.handle.wants(team()), false, 'never by name');
  const tomorrow = await mount({ events: [{ ...DEMO, date: '2026-12-19' }] });
  assert.equal(tomorrow.handle.wants(team()), false);
  const after = await mount({ now: Date.parse('2026-12-18T23:00:00Z') });
  assert.equal(after.handle.wants(team()), false, 'once it ends, signage comes back');
  const course = await mount({ events: [{ ...DEMO, room: { course: 'CSA' } }] });
  assert.equal(course.handle.wants({ ...tvFeed(), kind: 'paired' }), true, 'a class TV matches its course');
});

test('the board is the event\'s schedule, with the now edge only on the row whose window holds now', async () => {
  const tv = await mount();
  tv.handle.update(team());
  assert.equal(tv.layer.querySelector('h2.ocs__section-title').textContent, 'Capstone Demo Day');
  assert.equal(tv.layer.querySelector('time.ocs__clock').textContent, '1:20 PM');
  assert.deepEqual(rows(tv.layer), [['1:00 PM', 'Setup', false], ['1:15 PM', 'Team demos', true], ['2:30 PM', 'Mentor feedback', false]]);
  assert.equal(tv.layer.querySelectorAll('.ocs__board-edge').length, 1);
  assert.equal(tv.layer.querySelector('.ocs__board-row--now').querySelector('.ocs__board-edge') !== null, true);
});

test('it shares the scheduled layer: its own screen, hidden until it has an event, and the others\' nodes stay', async () => {
  const tv = await mount();
  const root = own(tv.layer);
  assert.ok(root, 'its own root in the layer');
  assert.equal(root.tagName, 'SECTION');
  assert.deepEqual([...root.classList], ['ocs__screen-layer', 'ocs__screen'], 'a whole screen of its own, as the pulse is');
  assert.equal(root.getAttribute('aria-labelledby'), 'display-event-title');
  assert.equal(root.hidden, true, 'nothing to show before a paired feed');
  assert.deepEqual([...tv.layer.classList], ['ocs__screen-layer'], 'the layer itself is left as the kit made it');
  tv.handle.update(team());
  assert.equal(root.hidden, false);
  assert.ok(tv.others.every((node) => node.parentNode === tv.layer), 'pairing\'s and the pulse\'s nodes are still there');
  assert.equal(tv.layer.lastChild, root);
  tv.handle.update(team({ sections: { tv: { groupId: 13, schoolTimezone: 'America/Los_Angeles' } } }));
  assert.equal(root.hidden, true, 'another room\'s TV shows nothing of it');
  tv.handle.destroy();
  assert.equal(own(tv.layer), null, 'destroy takes away only its own screen');
  assert.ok(tv.others.every((node) => node.parentNode === tv.layer));
});

// done, now or next for each row, as a call's agenda board marks its sections.
const looks = (layer) => layer.querySelectorAll('.ocs__board-row').map((row) => ['done', 'now', 'next'].filter((state) => row.classList.contains(`ocs__board-row--${state}`)).join());

test('a row that is over is done and the one after now is next, as on a call\'s agenda board', async () => {
  const tv = await mount();
  tv.handle.update(team());
  assert.deepEqual(looks(tv.layer), ['done', 'now', 'next']);
  const early = await mount({ now: Date.parse('2026-12-18T20:30:00Z') });
  early.handle.update(team());
  assert.deepEqual(looks(early.layer), ['next', '', ''], 'before the first item, the first is next');
  await tv.timers.advance(70 * 60 * 1000);
  assert.deepEqual(looks(tv.layer), ['done', 'done', 'now'], 'the last item is on until the event ends');
});

test('before the first item no row is on now, and the edge waits', async () => {
  const tv = await mount({ now: Date.parse('2026-12-18T20:30:00Z') });
  tv.handle.update(team());
  assert.equal(rows(tv.layer).some(([, , now]) => now), false);
  assert.equal(tv.layer.querySelector('.ocs__board-edge'), null);
  await tv.timers.advance(30 * 60 * 1000); // 1:00 PM: Setup starts
  assert.ok(tv.layer.querySelectorAll('.ocs__board-row')[0].querySelector('.ocs__board-edge'));
  assert.deepEqual(tv.motion.transitions, [], 'the edge appears on its row; it has nowhere to travel from');
});

// MOTION-DIRECTION, the now row on a TV: the edge travels (ocs-edge) while the tints cross. The grammar
// names the edge ocs-now-edge; the kit's Motion.transition runs a plain move when motion is reduced.
test('when now moves on, the edge travels to the new row in one ocs-edge view transition', async () => {
  const tv = await mount();
  tv.handle.update(team());
  assert.deepEqual(tv.motion.transitions, [], 'the first board has no transition');
  // A real view transition runs its update a frame later: hold it until the test lets it go.
  const held = [];
  tv.motion.Motion.transition = (update, options = {}) => { tv.motion.transitions.push(options.types ?? []); held.push(update); return Promise.resolve(); };
  await tv.timers.advance(70 * 60 * 1000); // 2:30 PM: Mentor feedback is on now
  tv.handle.update(team());
  tv.handle.update(team()); // the kit's next feed, in the same frame
  assert.deepEqual(tv.motion.transitions, [['ocs-edge']], 'one transition, not one per redraw');
  const board = tv.layer.querySelectorAll('.ocs__board-row');
  assert.ok(board[1].querySelector('.ocs__board-edge'), 'until the transition runs its update, the edge is where it was');
  held.forEach((update) => update());
  assert.equal(tv.layer.querySelectorAll('.ocs__board-edge').length, 1);
  assert.ok(board[2].querySelector('.ocs__board-edge'), 'then it is on the row on now');
  tv.handle.update(team());
  assert.equal(tv.motion.transitions.length, 1, 'a quiet board starts nothing');
});

test('rows flap in when they change, 40ms apart, and an idle board stays still', async () => {
  const tv = await mount();
  tv.handle.update(team());
  const first = tv.layer.querySelectorAll('.ocs__board-row');
  assert.equal(first[2].style.getPropertyValue('--ocs-delay'), '80ms');
  tv.handle.update(team());
  const again = tv.layer.querySelectorAll('.ocs__board-row');
  assert.ok(again.every((row, index) => row === first[index]), 'the same rows stay');
  assert.equal(again.flatMap((row) => row.querySelectorAll('[data-changed]')).length, 0, 'nothing flaps on a quiet update');
  await tv.timers.advance(70 * 60000); // 2:30 PM: the edge moves to Mentor feedback
  tv.handle.update(team());
  assert.deepEqual(rows(tv.layer).map(([, , now]) => now), [false, false, true]);
  // The rows' words didn't change, so the same rows stay and only their look changes: the tints
  // cross and the edge travels (MOTION-DIRECTION: now row on a TV), with no flap.
  const moved = tv.layer.querySelectorAll('.ocs__board-row');
  assert.ok(moved.every((row, index) => row === first[index]), 'the same rows stay when now moves on');
  assert.equal(moved.flatMap((row) => row.querySelectorAll('[data-changed]')).length, 0, 'nothing flaps when only the time moves on');
  assert.equal(moved[1].getAttribute('aria-current'), null);
  assert.equal(moved[1].querySelector('.ocs__board-end'), null, 'the old row lets On now go');
  assert.equal(moved[2].getAttribute('aria-current'), 'true');
  assert.equal(moved[2].querySelector('.ocs__board-end').textContent, 'On now');
});

test('while the stage runs, the lead rows follow it: the team on now and the next, by their labels', async () => {
  const tv = await mount();
  tv.handle.update(team({ sections: { tv: { groupId: 12, schoolTimezone: 'America/Los_Angeles' }, stage: { current: 0, total: 2, now: { position: 1, label: 'Jarvis3000' }, next: { position: 2 }, blank: false, finished: false } } }));
  assert.deepEqual(rows(tv.layer).slice(0, 2), [['Now', 'Jarvis3000', true], ['Next', 'Presenter 2', false]]);
});

test('titles stay text, and an event with no schedule says it is coming', async () => {
  const evil = '<img src=x onerror=alert(1)>';
  const tv = await mount({ events: [{ ...DEMO, title: evil, schedule: [] }] });
  tv.handle.update(team());
  assert.equal(tv.layer.querySelector('h2').textContent, evil);
  assert.equal(tv.layer.querySelectorAll('img').length, 0);
  assert.equal(tv.layer.querySelector('p.ocs__screen-fill').textContent, 'The schedule is coming soon.');
  const old = await mount({ events: [{ ...DEMO, schedule: undefined }] });
  old.handle.update(team());
  assert.equal(old.layer.querySelector('p.ocs__screen-fill').textContent, 'The schedule is coming soon.');
});

test('EventSchedule picks today\'s event for the room that hasn\'t ended, the current one first', () => {
  const clock = new ScreenClock({ timers: clockTimers(NOW), timeZone: 'America/Los_Angeles' });
  const later = { ...DEMO, slug: 'later', title: 'Later', start_time: '16:00', end_time: '17:00' };
  assert.equal(EventSchedule.today([later, DEMO], { groupId: 12 }, clock, NOW)?.event.slug, 'capstone-demo-day');
  assert.equal(EventSchedule.today([later, DEMO], { groupId: 12 }, clock, Date.parse('2026-12-18T23:30:00Z'))?.event.slug, 'later');
});

test('destroy stops the poll and the clock and takes its screen away', async () => {
  const tv = await mount();
  tv.handle.update(team());
  tv.handle.destroy();
  assert.equal(tv.layer.querySelector('h2'), null);
  assert.equal(tv.layer.children.length, 2, 'only the other modules\' nodes are left');
  const before = tv.fetched.length;
  await tv.timers.advance(30 * 60000);
  assert.equal(tv.fetched.length, before);
});

test('the registry file puts it in the scheduled layer on both transports', () => {
  const yaml = readFileSync(new URL('../data/display_modules/event-schedule.yml', import.meta.url), 'utf8').split('\n');
  for (const line of ['id: event-schedule', 'layer: scheduled', 'media: any', 'module: assets/js/projects/events/display-event-schedule.js', 'class: DisplayEventSchedule']) {
    assert.ok(yaml.includes(line), line);
  }
});
