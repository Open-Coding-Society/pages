// The ship banner in a team's call (data/call_panels/ship.yml, js/call-ship.js; MOTION-DIRECTION 5.10):
// each new moment in the room state's "ship" section rises at the top of the stage once, its number
// flaps, it holds for holdSeconds and leaves. Nothing replays when the page first reads the section, a
// newer moment replaces the one showing, a title is only ever text, links go only to github.com, and the
// sound plays only where someone turned sounds on. The panel reads room state alone, which Galène and the
// mesh both deliver, so it works the same on either.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { fakeEvent, installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallRegistry } from '../../calls/js/call-registry.js';
import { CallShip } from '../js/call-ship.js';
import { XSS, burst, checks, fakeTimers, merge, push, readData, shipRoomState, shipState, showcaseMotion, shown } from './showcase_fixtures.mjs';

const ENTRY = readData('call_panels/ship');
const AGENDA = { id: 'agenda', slot: 'stage', order: 10, module: 'assets/js/projects/calls/call-agenda.js', class: 'CallAgenda', purposes: ['board'], contexts: ['GROUP'] };

function mountShip({ section = shipState(3, merge(41, 'Earlier work')), reduced = false, sounds = false, warnings = [] } = {}) {
  const { document } = installFakeDom();
  // The panel host's element for the panel: a grammar stack in the stage's slot.
  const slot = document.createElement('div');
  slot.className = 'ocs__stack';
  document.body.appendChild(slot);
  const state = shipRoomState(section);
  const motion = showcaseMotion({ reduced, sounds });
  const timers = fakeTimers();
  const warn = message => warnings.push(message);
  const handle = CallShip.mount(slot, { state, text: ENTRY.text, motion, timers, entry: ENTRY, warn });
  return { slot, state, motion, timers, handle, document, warnings };
}

const banner = slot => slot.querySelector('[data-call="ship"]');

test('the panel sits at the top of the stage, before the agenda, for team calls with githubShip on', () => {
  assert.equal(ENTRY.id, 'ship');
  assert.equal(ENTRY.slot, 'stage', 'MOTION 5.10: it rises at the top of the stage');
  assert.ok(ENTRY.order < AGENDA.order, 'above a mentor hour\'s agenda');
  assert.equal(ENTRY.setting, 'githubShip');
  assert.deepEqual(ENTRY.contexts, ['GROUP']);
  assert.equal(ENTRY.media, 'any', 'no Galène needed: it reads room state');
  assert.equal(ENTRY.class, 'CallShip');
  assert.match(readFileSync(new URL('../js/call-ship.js', import.meta.url), 'utf8'), /export class CallShip\b/);
  const registry = CallRegistry.from({ call_panels: [{ system: 'capstone', id: 'ship', entry: ENTRY }, { system: 'calls', id: 'agenda', entry: AGENDA }] });
  const settings = on => ({ value: key => (key === 'githubShip' ? on : null) });
  const who = (overrides = {}) => ({ roles: ['ROLE_STUDENT'], media: 'mesh', settings: settings(true), purpose: 'board', contextType: 'GROUP', ...overrides });
  assert.deepEqual(registry.for('call_panels', who()).map(entry => entry.id), ['ship', 'agenda']);
  assert.deepEqual(registry.for('call_panels', who({ media: 'galene' })).map(entry => entry.id), ['ship', 'agenda']);
  assert.deepEqual(registry.for('call_panels', who({ settings: settings(false) })).map(entry => entry.id), ['agenda'], 'off without githubShip');
  assert.deepEqual(registry.for('call_panels', who({ contextType: 'COURSE', purpose: null })).map(entry => entry.id), [], 'a class call has no repo');
});

test('a page that joins late shows nothing old: the first read only sets where it starts', () => {
  const { slot, timers } = mountShip();
  assert.equal(banner(slot), null);
  assert.equal(timers.pending, 0);
});

test('an idle panel takes no room on the stage: a plain wrapper, hidden until a moment and again once it leaves', () => {
  const { slot, state, timers } = mountShip();
  assert.equal(slot.className, '', 'a plain wrapper, so hidden holds (the grammar\'s stack sets display)');
  assert.equal(slot.hidden, true);
  state.set(shipState(4, merge(42, 'Split the login form')));
  assert.equal(slot.hidden, false);
  assert.equal(banner(slot).getAttribute('role'), 'status', 'each moment is said once, politely');
  timers.tick(6000);
  return settle().then(() => {
    assert.equal(banner(slot), null);
    assert.equal(slot.hidden, true, 'hidden again, so the stage closes up');
  });
});

test('a merge rises at the top of the stage: its words, its number flapping once, and Open on GitHub', () => {
  const { slot, state, motion } = mountShip();
  state.set(shipState(4, merge(42, 'Split the login form')));
  const shownBanner = banner(slot);
  assert.ok(shownBanner);
  assert.deepEqual(shownBanner.className.split(' '), ['ocs__banner', 'ocs__banner--live', 'ocs__banner--edge']);
  const line = shownBanner.querySelector('.ocs__banner-text');
  assert.equal(line.querySelector('strong').textContent, 'Merged');
  assert.equal(shown(line), 'Merged · #42 · Split the login form');
  assert.deepEqual(motion.calls.flap.map(call => call.text), ['#42']);
  const number = motion.calls.flap[0].element;
  assert.equal(number.style.getPropertyValue('--ocs-delay'), '120ms', 'the number flaps 120ms in, after the rise has started');
  assert.equal(motion.calls.flap[0].options.unit, 'word');
  const link = shownBanner.querySelector('a');
  assert.equal(link.textContent, 'Open on GitHub');
  assert.equal(link.getAttribute('href'), 'https://github.com/ocs-demo/comm-and-cap/pull/42');
  assert.equal(link.getAttribute('target'), '_blank');
  assert.equal(link.getAttribute('rel'), 'noopener noreferrer');
  assert.ok(link.classList.contains('ocs__banner-action'));
});

test('it holds for holdSeconds, then leaves through the kit', () => {
  const { slot, state, motion, timers } = mountShip();
  state.set(shipState(4, merge(42, 'Split the login form')));
  timers.tick(5999);
  assert.ok(banner(slot), 'still there just before the hold ends');
  timers.tick(1);
  assert.equal(banner(slot), null);
  assert.equal(motion.calls.leave.length, 1);
  assert.equal(motion.calls.leave[0].instant, false);
});

test('a pointer or the keyboard on the banner keeps it until they move on', () => {
  const { slot, state, timers } = mountShip();
  state.set(shipState(4, merge(42, 'Split the login form')));
  timers.tick(4000);
  banner(slot).dispatchEvent(fakeEvent('pointerenter'));
  timers.tick(20000);
  assert.ok(banner(slot), 'kept while the pointer is on it');
  banner(slot).dispatchEvent(fakeEvent('pointerleave'));
  timers.tick(1999);
  assert.ok(banner(slot), 'a short grace after the pointer leaves');
  timers.tick(1);
  assert.equal(banner(slot), null);
});

test('a newer moment replaces the one showing at once; the same seq again changes nothing', () => {
  const { slot, state, motion } = mountShip();
  state.set(shipState(4, merge(42, 'Split the login form')));
  state.set(shipState(4, merge(42, 'Split the login form')));
  assert.equal(slot.querySelectorAll('[data-call="ship"]').length, 1);
  state.set(shipState(5, push(3)));
  assert.equal(motion.calls.leave.length, 1);
  assert.equal(motion.calls.leave[0].instant, true, 'the old one goes without waiting');
  assert.equal(slot.querySelectorAll('[data-call="ship"]').length, 1);
  assert.equal(shown(banner(slot).querySelector('.ocs__banner-text')), '3 commits pushed to main');
});

test('a burst, a push and checks are one line, with no number to flap and no link without one', () => {
  const { slot, state, motion } = mountShip();
  state.set(shipState(4, burst(2)));
  assert.equal(shown(banner(slot).querySelector('.ocs__banner-text')), '2 pull requests merged');
  assert.equal(banner(slot).querySelector('a'), null, 'a burst has no one pull request to open');
  state.set(shipState(5, checks('passing')));
  assert.equal(shown(banner(slot).querySelector('.ocs__banner-text')), 'Checks passing again');
  assert.ok(banner(slot).classList.contains('ocs__banner--edge'), 'green again is good news');
  state.set(shipState(6, checks('failing')));
  assert.equal(shown(banner(slot).querySelector('.ocs__banner-text')), 'Checks failing on main');
  assert.deepEqual(banner(slot).className.split(' '), ['ocs__banner', 'ocs__banner--warn'], 'a red check is a warning, not a celebration: no accent edge');
  assert.deepEqual(motion.calls.flap, []);
});

test('a title is set as text: markup in it never becomes an element, and a bad link is no link', () => {
  const { slot, state } = mountShip();
  state.set(shipState(4, merge(7, XSS, { url: 'javascript:alert(1)' })));
  assert.equal(banner(slot).querySelector('img'), null);
  assert.equal(banner(slot).querySelectorAll('b').length, 1, 'only the number is a b: the title\'s <b> stayed text');
  assert.ok(shown(banner(slot)).includes(XSS));
  assert.equal(banner(slot).querySelector('a'), null);
});

test('reduced motion: the number is just text, and the kit and the grammar keep the rest still', () => {
  const { slot, state, motion, timers } = mountShip({ reduced: true });
  state.set(shipState(4, merge(42, 'Split the login form')));
  assert.deepEqual(motion.calls.flap, []);
  assert.equal(shown(banner(slot).querySelector('.ocs__banner-text')), 'Merged · #42 · Split the login form');
  timers.tick(6000);
  assert.equal(banner(slot), null, 'Motion.leave removes it at once under reduced motion');
});

test('the sound plays only where someone turned sounds on', () => {
  const quiet = mountShip();
  quiet.state.set(shipState(4, merge(42, 'x')));
  assert.deepEqual(quiet.motion.calls.played, []);
  const loud = mountShip({ sounds: true });
  loud.state.set(shipState(4, merge(42, 'x')));
  assert.deepEqual(loud.motion.calls.played, ['ship']);
});

test('a kit without the ship cue still shows the banner', () => {
  const { slot, state, motion, warnings } = mountShip({ sounds: true });
  motion.SoundCues.play = () => { throw new Error('SoundCues.play: there is no cue called "ship"'); };
  state.set(shipState(4, merge(42, 'x')));
  state.set(shipState(5, merge(43, 'y')));
  assert.ok(banner(slot));
  assert.equal(warnings.length, 1, 'said once, not on every moment');
});

test('update() reads the newest envelope too, and destroy lets go of everything', () => {
  const { slot, state, handle, timers } = mountShip();
  handle.update({ ship: shipState(4, merge(42, 'From the envelope')) });
  assert.match(shown(banner(slot)), /From the envelope/);
  handle.destroy();
  assert.equal(banner(slot), null);
  assert.equal(state.listeners, 0);
  assert.equal(timers.pending, 0);
  state.set(shipState(9, merge(50, 'after the call')));
  assert.equal(banner(slot), null);
});
