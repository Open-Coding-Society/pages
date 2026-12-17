// DisplayStageBand: the room TV's stage. It wants the stage layer only while a show runs (the
// feedback gap and the finished readout included, never while blank), turns over at the synced
// beat every TV shares, keeps time against the server's clock, never names a student (the TV's
// stage has labels and places only), says nothing about Galène under mesh, and holds "That's the
// show" with the slots run and the minutes over or under.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { DisplayStageBand } from '../js/display-stage-band.js';
import { ManualTimers, all, entryOf, motionKit } from './stage-helpers.mjs';

const NOW = '2026-12-16T18:00:00Z';
const entry = entryOf('display_modules', 'stage-band');
const words = entry.text;

const stage = (overrides = {}) => ({
  v: 4,
  total: 3,
  current: 0,
  now: { label: 'Team Comet', position: 1 },
  next: { label: null, position: 2 },
  startsAt: NOW,
  startedAt: NOW,
  endsAt: '2026-12-16T18:04:00Z',
  blank: false,
  feedback: null,
  finished: null,
  ...overrides,
});

function tv({ media = 'galene', reduced = false } = {}) {
  const { document } = installFakeDom();
  const layer = document.createElement('section');
  layer.className = 'ocs__screen-layer';
  layer.dataset.layer = 'stage';
  const timers = new ManualTimers(NOW);
  const motion = motionKit({ reduced });
  const context = {
    baseurl: '', media, settings: { value: () => null }, entry, text: words, motion, timers,
    beat: (startsAt, fn) => motion.SyncedBeat.at(startsAt, 0, fn, { timers }),
  };
  const band = DisplayStageBand.mount(layer, context);
  const feed = (section, extra = {}) => ({
    serverTime: new Date(timers.now()).toISOString(),
    features: {},
    room: { id: 41, title: 'CSA', contextType: 'COURSE', live: true, media },
    display: { shown: [], asking: [] },
    sections: section ? { stage: section } : {},
    ...extra,
  });
  const push = (section, extra) => {
    const value = feed(section, extra);
    const wanted = band.wants(value);
    band.update(value);
    return wanted;
  };
  return { document, layer, band, timers, motion, push, feed };
}

const pick = (root, name) => all(root).find((element) => element.dataset?.stage === name) ?? null;
const clockText = (root) => pick(root, 'digits')?.getAttribute('aria-label') ?? pick(root, 'digits')?.textContent;

test('it wants the stage layer only while a show is on: not before Start, not while blank', () => {
  const { band, feed } = tv();
  assert.equal(band.wants(feed(null)), false, 'no stage');
  assert.equal(band.wants(feed(stage({ current: -1, now: null, next: { label: 'Team Comet', position: 1 }, startsAt: null, startedAt: null, endsAt: null }))), false, 'a lineup that hasn\'t started');
  assert.equal(band.wants(feed(stage())), true);
  assert.equal(band.wants(feed(stage({ blank: true }))), false, 'blank: the TV goes back to its board');
  assert.equal(band.wants(feed(stage({ current: 1, feedback: { label: 'Team Comet', position: 1, topic: '/capstone/comet/', from: NOW, until: '2026-12-16T18:00:30Z' } }))), true, 'the gap keeps the layer');
  assert.equal(band.wants(feed(stage({ current: 3, now: null, next: null, startedAt: null, endsAt: null, finished: { slots: 3, plannedSeconds: 540, ranSeconds: 600, from: NOW, until: '2026-12-16T18:01:00Z' } }))), true);
  assert.equal(band.wants({ serverTime: NOW }), false, 'a feed without sections');
});

test('with no screen shown, a card names who is on, who is next and the time left', () => {
  const { layer, push } = tv();
  push(stage());
  const card = pick(layer, 'card');
  assert.ok(card, 'the card is in the layer');
  assert.ok(card.classList.contains('ocs__takeover'));
  assert.equal(pick(layer, 'name').tagName, 'H2');
  assert.equal(pick(layer, 'name').textContent, 'Team Comet');
  assert.equal(pick(layer, 'next').textContent, 'Up next: Presenter 2', 'a slot with no label is its place on the TV');
  assert.equal(pick(layer, 'bar').textContent, `${words.on_stage} · 1 of 3`);
  assert.equal(clockText(layer), '4:00');
  const ring = pick(layer, 'clock');
  assert.ok(ring.classList.contains('ocs__countdown--ring'));
  assert.equal(ring.style.getPropertyValue('--ocs-countdown-left'), '1');
  const pane = all(layer).find((element) => element.classList?.contains('ocs__pane'));
  assert.equal(pane.style.getPropertyValue('--ocs-pane-name'), 'ocs-pane-stage-1', 'named so a new presenter turns the pane over');
  const progress = pick(layer, 'progress');
  assert.equal(progress.tagName, 'PROGRESS');
  assert.ok(progress.classList.contains('ocs__progress--clock'));
  assert.equal(progress.getAttribute('max'), '240');
  assert.equal(pick(layer, 'readout'), null, 'no readout without a shown screen');
});

test('the last slot says so instead of Up next', () => {
  const { layer, push } = tv();
  push(stage({ current: 2, now: { label: 'Team Vega', position: 3 }, next: null }));
  assert.equal(pick(layer, 'next').textContent, words.last_up);
});

test('labels are text on the TV, never markup', () => {
  const { layer, push } = tv();
  const sneaky = '<img src=x onerror=alert(1)>';
  push(stage({ now: { label: sneaky, position: 1 }, next: { label: '<script>alert(2)</script>', position: 2 } }));
  assert.equal(pick(layer, 'name').textContent, sneaky);
  assert.equal(pick(layer, 'next').textContent, 'Up next: <script>alert(2)</script>');
  assert.equal(all(layer).filter((element) => ['IMG', 'SCRIPT'].includes(element.tagName)).length, 0);
});

test('a screen on the TV turns the card into a readout under room-tv\'s panes', () => {
  const { layer, push } = tv();
  push(stage(), { display: { shown: [{ identity: 'ada', name: 'Ada Lovelace', allowed: true }], asking: [] } });
  assert.equal(pick(layer, 'card'), null);
  const readout = pick(layer, 'readout');
  assert.equal(readout.tagName, 'DL');
  assert.ok(readout.classList.contains('ocs__readout'));
  assert.deepEqual(readout.querySelectorAll('dt').map((term) => term.textContent), [words.now, words.time_left, words.next]);
  assert.equal(pick(layer, 'now-value').getAttribute('aria-label'), 'Team Comet');
  assert.equal(pick(layer, 'next-value').getAttribute('aria-label'), 'Presenter 2');
  assert.ok(pick(layer, 'progress'), 'the bar runs under the readout');
});

test('the readout\'s clock is just the time under Time left, then the time and "over"', async () => {
  const { layer, push, timers } = tv();
  const shown = { display: { shown: [{ identity: 'ada', name: 'Ada Lovelace', allowed: true }], asking: [] } };
  push(stage(), shown);
  const clock = pick(layer, 'clock');
  assert.equal(clock.textContent, '4:00', 'Time left already says "left"');
  await timers.advanceTo('2026-12-16T18:04:00Z');
  push(stage(), shown);
  assert.equal(clock.textContent.replaceAll(String.fromCharCode(160), ' '), `+0:01 ${words.ring_over}`, 'a space before "over"');
});

test('an asked screen that isn\'t allowed yet keeps the card', () => {
  const { layer, push } = tv();
  push(stage(), { display: { shown: [{ identity: 'ada', name: null, allowed: false }], asking: ['ada'] } });
  assert.ok(pick(layer, 'card'));
});

test('the TV never names a student, even when the feed lists the shown names', () => {
  const { layer, push } = tv();
  push(stage({ now: { label: null, position: 1 }, next: { label: null, position: 2 } }), {
    display: { shown: [{ identity: 'ada-identity', name: 'Ada Lovelace', allowed: false }], asking: ['ada-identity'] },
  });
  assert.equal(pick(layer, 'name').textContent, 'Presenter 1');
  assert.doesNotMatch(layer.textContent, /Ada|ada-identity/);
});

test('under mesh the TV shows the card and the timer, with no word about the media server', () => {
  const { layer, push } = tv({ media: 'mesh' });
  push(stage());
  assert.ok(pick(layer, 'card'));
  assert.doesNotMatch(layer.textContent, /Gal[eè]ne|media server/i);
  Object.values(words).forEach((value) => assert.doesNotMatch(String(value), /Gal[eè]ne|media server/i));
});

test('a new presenter waits for the synced beat, then the card turns over (ocs-swap)', async () => {
  const { layer, push, timers, motion } = tv();
  push(stage());
  const beat = '2026-12-16T18:01:06.500Z';
  await timers.advanceTo('2026-12-16T18:01:00Z');
  push(stage({ v: 5, current: 1, now: { label: 'Team Nova', position: 2 }, next: { label: 'Team Vega', position: 3 }, startsAt: beat, startedAt: beat, endsAt: '2026-12-16T18:04:06.500Z' }));
  assert.equal(pick(layer, 'name').textContent, 'Team Comet', 'every TV switches together, at the beat');
  await timers.advanceTo('2026-12-16T18:01:06Z');
  assert.equal(pick(layer, 'name').textContent, 'Team Comet');
  await timers.advanceTo(beat);
  assert.equal(pick(layer, 'name').textContent, 'Team Nova');
  assert.deepEqual(motion.transitions.at(-1), ['ocs-swap']);
  assert.equal(all(layer).find((element) => element.classList?.contains('ocs__pane')).style.getPropertyValue('--ocs-pane-name'), 'ocs-pane-stage-2');
  assert.equal(pick(layer, 'bar').textContent, `${words.on_stage} · 2 of 3`);
  assert.equal(clockText(layer), '3:00');
});

test('a feed that arrives after its beat shows the new state at once', () => {
  const { layer, push, motion } = tv();
  push(stage());
  push(stage({ v: 5, current: 1, now: { label: 'Team Nova', position: 2 }, startsAt: '2026-12-16T17:59:00Z', startedAt: '2026-12-16T17:59:00Z', endsAt: '2026-12-16T18:02:00Z' }));
  assert.equal(pick(layer, 'name').textContent, 'Team Nova');
  assert.ok(!motion.transitions.some((types) => types.includes('ocs-swap')), 'late: no turn-over, just the new card');
});

test('the clock ticks with no motion, warns at 0:59, flaps its last ten seconds and runs over', async () => {
  const { layer, push, timers } = tv();
  push(stage());
  await timers.advanceTo('2026-12-16T18:02:59.200Z');
  assert.equal(clockText(layer), '1:01');
  assert.equal(pick(layer, 'digits').querySelectorAll('.ocs__flap-cell').length, 0, 'ordinary ticks change the digits plainly');
  await timers.advanceTo('2026-12-16T18:03:01Z');
  assert.equal(clockText(layer), '0:59');
  assert.ok(pick(layer, 'clock').classList.contains('ocs__countdown--warn'));
  await timers.advanceTo('2026-12-16T18:03:51Z');
  assert.equal(clockText(layer), '0:09');
  assert.ok(pick(layer, 'digits').querySelectorAll('.ocs__flap-cell').length > 0, 'the last ten seconds flap');
  await timers.advanceTo('2026-12-16T18:04:00Z');
  const ring = pick(layer, 'clock');
  assert.equal(clockText(layer), '+0:01');
  assert.ok(ring.classList.contains('ocs__countdown--over'));
  assert.ok(!ring.classList.contains('ocs__countdown--warn'));
  assert.equal(ring.querySelector('small').textContent, words.ring_over);
  assert.equal(ring.style.getPropertyValue('--ocs-countdown-left'), '0');
  await timers.advanceTo('2026-12-16T18:04:22.500Z');
  assert.equal(clockText(layer), '+0:23');
  assert.equal(pick(layer, 'digits').querySelectorAll('.ocs__flap-cell').length, 0, 'over-time ticks never animate');
});

test('in the last ten seconds only the digits that change flap, from the first one in', async () => {
  const { layer, push, timers } = tv();
  push(stage());
  const flapped = () => pick(layer, 'digits').querySelectorAll('.ocs__flap-cell')
    .map((cell) => `${cell.textContent}${cell.hasAttribute('data-changed') ? '*' : ''}`).join('');
  await timers.advanceTo('2026-12-16T18:03:49.500Z');
  assert.equal(clockText(layer), '0:11');
  await timers.advanceTo('2026-12-16T18:03:50Z');
  assert.equal(flapped(), '0:10*', 'into the last ten: the seconds digit turns, the rest stay still');
  await timers.advanceTo('2026-12-16T18:03:51Z');
  assert.equal(flapped(), '0:0*9*', 'the tens digit turns only when it changes');
  await timers.advanceTo('2026-12-16T18:03:52Z');
  assert.equal(flapped(), '0:08*');
});

test('the bar fills once a second, and every ten seconds under reduced motion', async () => {
  const normal = tv();
  normal.push(stage());
  await normal.timers.advanceTo('2026-12-16T18:00:03Z');
  assert.equal(normal.layer.querySelector('progress').getAttribute('value'), '3');
  const reduced = tv({ reduced: true });
  reduced.push(stage());
  await reduced.timers.advanceTo('2026-12-16T18:00:03Z');
  assert.equal(reduced.layer.querySelector('progress').getAttribute('value'), '0');
  await reduced.timers.advanceTo('2026-12-16T18:00:10Z');
  assert.equal(reduced.layer.querySelector('progress').getAttribute('value'), '10');
});

test('between slots the card steps aside for the QR, and the next slot comes in when the gap ends', async () => {
  const { layer, push, timers } = tv();
  push(stage());
  const until = '2026-12-16T18:00:30Z';
  push(stage({
    v: 5, current: 1, now: { label: 'Team Nova', position: 2 }, next: null, startsAt: NOW, startedAt: until, endsAt: '2026-12-16T18:03:30Z',
    feedback: { label: 'Team Comet', position: 1, topic: '/capstone/comet/', from: NOW, until },
  }));
  assert.equal(pick(layer, 'card'), null, 'the gap belongs to the feedback QR');
  await timers.advanceTo(until);
  assert.equal(pick(layer, 'name').textContent, 'Team Nova');
  assert.equal(clockText(layer), '3:00');
});

test('"That\'s the show" holds with the slots run and the minutes over or under', () => {
  const { layer, push } = tv();
  push(stage({ current: 3, now: null, next: null, startedAt: null, endsAt: null, finished: { slots: 3, plannedSeconds: 540, ranSeconds: 660, from: NOW, until: '2026-12-16T18:01:00Z' } }));
  const done = pick(layer, 'finished');
  assert.ok(done.classList.contains('ocs__takeover-card'));
  // On the same panel as the live card, under the bar the show ran under, so it doesn't float on
  // the page's background with half the screen empty.
  let frame = done;
  while (frame && !frame.classList?.contains('ocs__takeover')) frame = frame.parentNode;
  assert.ok(frame?.classList.contains('ocs__takeover--card'));
  assert.ok(done.parentNode.classList.contains('ocs__pane'), 'in a pane, like the live card');
  assert.ok(frame.classList.contains('ocs__screen-fill'));
  assert.equal(frame.firstChild.textContent, `${words.on_stage} · 3 of 3`);
  assert.ok(frame.firstChild.classList.contains('ocs__takeover-bar'));
  assert.equal(done.querySelector('h2').textContent, words.finished);
  assert.equal(pick(layer, 'difference').textContent, '2 min over');
  const values = done.querySelectorAll('dd').map((value) => value.getAttribute('aria-label'));
  assert.deepEqual(values, ['3', '9 min', '11 min']);
  assert.equal(pick(layer, 'card'), null);
});

test('the last card turns over into "That\'s the show" at the beat (ocs-swap)', async () => {
  const { layer, push, timers, motion } = tv({ media: 'mesh' });
  push(stage({ current: 2, now: { label: 'Team Vega', position: 3 }, next: null }));
  const beat = '2026-12-16T18:03:00Z';
  await timers.advanceTo('2026-12-16T18:02:59Z');
  push(stage({ v: 6, current: 3, now: null, next: null, startsAt: beat, startedAt: null, endsAt: null, finished: { slots: 3, plannedSeconds: 540, ranSeconds: 540, from: beat, until: '2026-12-16T18:04:00Z' } }));
  assert.ok(pick(layer, 'card'), 'the last card holds until the beat');
  await timers.advanceTo(beat);
  assert.ok(pick(layer, 'finished'));
  assert.deepEqual(motion.transitions.at(-1), ['ocs-swap']);
  assert.equal(pick(layer, 'finished').parentNode.style.getPropertyValue('--ocs-pane-name'), 'ocs-pane-stage-finished');
});

test('when the stage goes (cleared, or the minute is up) the band leaves the layer and stops its clock', () => {
  const { band, layer, push, timers } = tv();
  push(stage());
  assert.ok(layer.children.length > 0);
  assert.equal(push(null), false);
  assert.equal(layer.children.length, 0);
  assert.equal(timers.waiting, 0, 'no tick left running');
  push(stage());
  band.destroy();
  assert.equal(layer.children.length, 0);
  assert.equal(timers.waiting, 0);
});

test('blank takes the band off at once', () => {
  const { layer, push } = tv();
  push(stage());
  push(stage({ v: 5, blank: true }));
  assert.equal(layer.children.length, 0);
});

test('a longer slot keeps the same card and just moves the end', () => {
  const { layer, push, motion } = tv();
  push(stage());
  const before = motion.transitions.length;
  push(stage({ v: 5, endsAt: '2026-12-16T18:05:00Z' }));
  assert.equal(clockText(layer), '5:00');
  assert.equal(motion.transitions.length, before, 'no turn-over for the same presenter');
});

test('reduced motion: the last ten seconds and the turn to over change plainly, with no flaps', async () => {
  const { layer, push, timers } = tv({ reduced: true });
  push(stage());
  await timers.advanceTo('2026-12-16T18:03:51Z');
  assert.equal(clockText(layer), '0:09');
  assert.equal(pick(layer, 'digits').querySelectorAll('.ocs__flap-cell').length, 0);
  await timers.advanceTo('2026-12-16T18:04:00Z');
  assert.equal(clockText(layer), '+0:01');
  assert.equal(pick(layer, 'digits').querySelectorAll('.ocs__flap-cell').length, 0);
});
