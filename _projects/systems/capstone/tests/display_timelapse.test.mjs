// Built in public on a classroom TV (data/display_modules/timelapse.yml, js/display-timelapse.js): while a
// teacher has it on, the idle board shows for board_seconds, then one team's slide for slide_seconds, each
// team in turn on the server's clock. A slide is the course, the team's name and its commits week by
// week: the bars land once, the totals flap once, then it holds still. No names, no avatars, no loop.
import assert from 'node:assert/strict';
import test from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { CallRegistry } from '../../calls/js/call-registry.js';
import { DisplayTimelapse } from '../js/display-timelapse.js';
import { XSS, readData, showcaseMotion, shown } from './showcase_fixtures.mjs';

const ENTRY = readData('display_modules/timelapse');
const CYCLE_MS = (ENTRY.board_seconds + ENTRY.slide_seconds) * 1000;
// A cycle starts here: the idle board for 60 s, then a slide for 20 s.
const START = Math.ceil(Date.parse('2026-12-17T18:42:00Z') / CYCLE_MS) * CYCLE_MS;
const at = ms => new Date(START + ms).toISOString();

const TEAMS = [
  { team: 'Jarvis3000', since: '2026-09-02', from: '2026-08-31', weeks: [3, 0, 9, 12], commits: 24, merged: 6, members: ['Ana Student'], login: 'octocat' },
  { team: 'OCS Comm and Cap', since: '2026-09-02', from: '2026-08-31', weeks: [5, 7, 2, 20], commits: 34, merged: 9 },
];
const feed = (teams = TEAMS, serverTime = at(0)) => ({
  kind: 'paired',
  serverTime,
  room: { id: 30, name: 'CSA', contextType: 'COURSE', live: false },
  sections: { tv: { course: 'CSA', groupId: null }, ...(teams ? { timelapse: { teams } } : {}) },
});

// The host's beat on a clock the test moves: fn runs when the server time comes.
function fakeBeats() {
  let now = START;
  const waiting = new Set();
  const beat = (startsAt, fn) => {
    const when = Date.parse(startsAt);
    if (when <= now) {
      fn('on-time');
      return () => {};
    }
    const entry = { when, fn };
    waiting.add(entry);
    return () => waiting.delete(entry);
  };
  const advance = ms => {
    const until = now + ms;
    for (;;) {
      const due = [...waiting].filter(entry => entry.when <= until).sort((a, b) => a.when - b.when)[0];
      if (!due) break;
      waiting.delete(due);
      now = due.when;
      due.fn('on-time');
    }
    now = until;
  };
  return { beat, advance, get waiting() { return waiting.size; } };
}

function mountSlide({ reduced = false } = {}) {
  const { document } = installFakeDom();
  const layer = document.createElement('section');
  layer.dataset.layer = 'scheduled';
  const pairing = document.createElement('div');
  layer.appendChild(pairing);
  const motion = showcaseMotion({ reduced });
  const beats = fakeBeats();
  const clock = { now: () => START, time: () => '10:42 AM', onMinute: () => () => {} };
  const handle = DisplayTimelapse.mount(layer, { text: ENTRY.text, motion, clock, beat: beats.beat, entry: ENTRY, locale: 'en-US' });
  return { layer, pairing, motion, beats, handle };
}

const slide = layer => layer.querySelector('[data-timelapse]');
const totals = root => root.querySelectorAll('.ocs__readout-item').map(item => [item.querySelector('dt').textContent, item.querySelector('dd').textContent]);
const firstTeam = () => TEAMS[(START / CYCLE_MS) % TEAMS.length];
const secondTeam = () => TEAMS[(START / CYCLE_MS + 1) % TEAMS.length];

test('the slide is a scheduled screen of its own, mounted after pairing, while githubTimelapse is on', () => {
  assert.equal(ENTRY.layer, 'scheduled');
  assert.ok(ENTRY.order > 10 && ENTRY.order < 20, 'after pairing, before the pulse board, the event schedule and the help line');
  assert.equal(ENTRY.setting, 'githubTimelapse');
  assert.equal(ENTRY.class, 'DisplayTimelapse');
  assert.equal(ENTRY.board_seconds, 60);
  assert.equal(ENTRY.slide_seconds, 20);
  const kept = CallRegistry.from({ display_modules: [{ system: 'capstone', id: 'timelapse', entry: ENTRY }] }).entries('display_modules');
  assert.deepEqual(kept.map(entry => entry.id), ['timelapse']);
});

test('off: without the section it draws nothing, wants nothing and waits for nothing', () => {
  const { layer, handle, beats } = mountSlide();
  handle.update(feed(null));
  assert.equal(slide(layer), null);
  assert.equal(handle.wants(feed(null)), false);
  assert.equal(beats.waiting, 0);
});

test('the idle board shows first; then a team\'s slide: the course, its name, its weeks and its totals', () => {
  const { layer, handle, beats, motion } = mountSlide();
  handle.update(feed());
  assert.equal(slide(layer), null, 'the board for its 60 seconds');
  assert.equal(handle.wants(feed()), false);
  beats.advance(60000);
  const shownSlide = slide(layer);
  assert.ok(shownSlide);
  assert.equal(handle.wants(feed()), true, 'it takes the scheduled layer for its slot');
  assert.ok(shownSlide.classList.contains('ocs__screen-layer') && shownSlide.classList.contains('ocs__screen'));
  assert.equal(shownSlide.querySelector('h2').textContent, 'Built in public · CSA');
  const team = firstTeam();
  assert.equal(shownSlide.querySelector('h3').textContent, team.team);
  const columns = shownSlide.querySelector('.ocs__columns');
  assert.ok(columns.classList.contains('ocs__screen-fill'), 'the chart takes the screen\'s height');
  assert.equal(columns.getAttribute('aria-label'), 'Commits per week since Sep 2');
  const bars = columns.querySelectorAll('.ocs__column');
  assert.equal(bars.length, team.weeks.length);
  const most = Math.max(...team.weeks);
  bars.forEach((bar, index) => {
    assert.equal(bar.style.getPropertyValue('--ocs-value'), String(Math.round((team.weeks[index] / most) * 1000) / 1000));
  });
  assert.equal(bars[3].getAttribute('aria-label'), `${team.weeks[3]} in the week of Sep 21`);
  assert.ok(columns.hasAttribute('data-changed'), 'the bars land once');
  assert.ok(shownSlide.classList.contains('ocs__enter'), 'the slide comes in over the board');
  assert.equal(columns.style.getPropertyValue('--ocs-delay'), '200ms', 'the bars land once the slide is in, not through it');
  assert.deepEqual(motion.calls.flap.map(call => call.text), [String(team.commits), String(team.merged)]);
  motion.calls.flap.forEach(call => assert.equal(call.element.style.getPropertyValue('--ocs-delay'), '800ms', 'the totals turn over as the bars finish'));
  assert.deepEqual(totals(shownSlide), [['Commits since Sep 2', String(team.commits)], ['Pull requests merged', String(team.merged)]]);
  assert.deepEqual(shownSlide.querySelector('.ocs__columns-axis').querySelectorAll('time').map(time => [time.textContent, time.getAttribute('datetime')]),
    [['Aug 31', '2026-08-31'], ['Sep 21', '2026-09-21']]);
});

test('it holds still for its slot, then the board returns; the next slide is the next team', () => {
  const { layer, handle, beats, motion } = mountSlide();
  handle.update(feed());
  beats.advance(60000);
  const shownSlide = slide(layer);
  const flaps = motion.calls.flap.length;
  const busier = TEAMS.map(team => ({ ...team, weeks: [...team.weeks, 4], commits: team.commits + 4 }));
  handle.update(feed(busier, at(65000)));
  beats.advance(10000);
  assert.equal(slide(layer), shownSlide, 'the same slide, not drawn again');
  assert.equal(motion.calls.flap.length, flaps, 'no second flap: it holds still');
  beats.advance(10000);
  assert.equal(slide(layer), null, 'its 20 seconds are over');
  assert.equal(handle.wants(feed(busier)), false);
  assert.ok(layer.firstChild, 'what pairing put in the layer stays');
  beats.advance(60000);
  assert.equal(slide(layer).querySelector('h3').textContent, secondTeam().team);
});

test('a TV never shows a person: whatever the feed carries, only team names and counts', () => {
  const { layer, handle, beats } = mountSlide();
  handle.update(feed([{ ...TEAMS[0], team: XSS }, { ...TEAMS[0], team: XSS }]));
  beats.advance(60000);
  assert.equal(slide(layer).querySelector('img'), null, 'a team name is text');
  assert.equal(slide(layer).querySelector('h3').textContent, XSS);
  assert.doesNotMatch(shown(slide(layer)), /Ana Student|octocat/);
});

test('reduced motion: the bars and totals are simply there', () => {
  const { layer, handle, beats, motion } = mountSlide({ reduced: true });
  handle.update(feed());
  beats.advance(60000);
  assert.equal(slide(layer).querySelector('.ocs__columns').hasAttribute('data-changed'), false);
  assert.deepEqual(motion.calls.flap, []);
  assert.deepEqual(totals(slide(layer)).map(([, figure]) => figure), [String(firstTeam().commits), String(firstTeam().merged)]);
});

test('a teacher turning it off takes the slide away at once and stops the rotation', () => {
  const { layer, handle, beats } = mountSlide();
  handle.update(feed());
  beats.advance(60000);
  assert.ok(slide(layer));
  assert.equal(handle.wants(feed(null)), false, 'the host swaps to the board before the update');
  handle.update(feed(null));
  assert.equal(slide(layer), null);
  assert.equal(beats.waiting, 0);
});

test('destroy stops the rotation and takes away only its own slide', () => {
  const { layer, handle, beats, pairing } = mountSlide();
  handle.update(feed());
  beats.advance(60000);
  handle.destroy();
  assert.equal(slide(layer), null);
  assert.deepEqual(layer.children, [pairing]);
  assert.equal(beats.waiting, 0);
});

test('its turn comes between whatever board the layer shows: the slide lies over the pulse board, which stays as it was', () => {
  const { layer, handle, beats } = mountSlide();
  // The pulse board mounts after the slide (order 20), so its screen comes later in the layer.
  const board = layer.ownerDocument.createElement('section');
  board.dataset.pulseBoard = '';
  layer.appendChild(board);
  handle.update(feed());
  beats.advance(60000);
  const children = layer.children;
  assert.equal(children[children.length - 1], slide(layer), 'the slide is the layer\'s top screen for its slot');
  assert.ok(board.parentNode === layer && !board.hidden, 'the board is untouched underneath');
  beats.advance(20000);
  assert.equal(slide(layer), null);
  assert.equal(layer.children[layer.children.length - 1], board, 'the board is on top again');
});
