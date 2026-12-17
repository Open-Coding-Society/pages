// CallClicker: the phone clicker at /calls/clicker/ (pages/clicker.md). It opens the room from the
// address the Lineup panel gives it, reads the stage and keeps reading it, shows who is on, who is
// next and the slot's time by Spring's clock, and sends Previous, Next (Start before the show) and
// Blank from its keys and from a presentation clicker's PageUp, PageDown and B, never from a field.
// Only a teacher runs the show; a Flask-only site and a page with no call send nothing.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

import { fakeEvent, installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { CallClicker } from '../js/call-clicker.js';
import { CONFIG, answer, readRegistry, readStrings, scriptedFetch } from './helpers.mjs';
import { ManualTimers, all, motionKit, settle } from './stage-helpers.mjs';

const NOW = '2026-12-16T18:00:00Z';
const strings = readStrings();
const STAGE = JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e', 'puts JSON.generate(YAML.load_file(ARGV[0]))',
  fileURLToPath(new URL('../data/stage.yml', import.meta.url))], { encoding: 'utf8' }));
const words = STAGE.text;
const PAGE = readFileSync(fileURLToPath(new URL('../pages/clicker.md', import.meta.url)), 'utf8');
const MODULE = readFileSync(fileURLToPath(new URL('../js/call-clicker.js', import.meta.url)), 'utf8');

const ROOM = { id: 41, title: 'Demo Day', canModerate: true, media: 'galene', contextType: 'GROUP', contextKey: '12' };
const LINEUP = [
  { id: 'e1', label: 'Team Comet', identity: 'ada', minutes: 4, topic: null },
  { id: 'e2', label: null, identity: 'grace', minutes: 2, topic: null },
  { id: 'e3', label: 'Team Vega', identity: null, minutes: 3, topic: null },
];

// Spring's room and stage routes, with its own clock (skewMs ahead of the phone's).
class FakeSpring {
  constructor(timers, { canRun = true, lineup = LINEUP, skewMs = 0 } = {}) {
    this.timers = timers;
    this.canRun = canRun;
    this.skewMs = skewMs;
    this.refusals = [];
    this.stage = lineup ? { v: 1, lineup: structuredClone(lineup), current: -1, startsAt: null, startedAt: null, endsAt: null, blank: false, feedback: null, finished: null } : null;
  }

  now() {
    return this.timers.now() + this.skewMs;
  }

  at(minutes = 0) {
    return new Date(this.now() + minutes * 60000).toISOString();
  }

  answer(status, body) {
    return answer(status, body);
  }

  reply() {
    return answer(200, { canRun: this.canRun, stage: this.stage ? structuredClone(this.stage) : null, serverTime: this.at() });
  }

  route(method, path, call) {
    if (this.refusals.length) return this.refusals.shift();
    if (method === 'POST' && path === '/api/calls') return answer(200, { ...ROOM, canModerate: this.canRun, contextKey: call.body.contextKey, contextType: call.body.contextType });
    if (method === 'GET' && path === '/api/calls/41') return answer(200, { ...ROOM, canModerate: this.canRun });
    if (method === 'GET' && path === '/api/calls/41/stage') return this.reply();
    const action = path.split('/').pop();
    if (method !== 'POST' || !path.startsWith('/api/calls/41/stage/')) return answer(404, { reason: 'CALL_NOT_FOUND' });
    if (!this.canRun) return answer(403, { reason: 'NOT_A_MODERATOR' });
    if (!this.stage?.lineup.length) return answer(409, { reason: 'NOT_ON_STAGE' });
    this.move(action);
    return this.reply();
  }

  // What CallStageService does with each key.
  move(action) {
    const stage = this.stage;
    if (action !== 'start' && stage.current < 0) return;
    const over = stage.current >= stage.lineup.length;
    if (action === 'blank') {
      stage.blank = !stage.blank;
    } else if (!(action === 'next' && over) && !(action === 'previous' && stage.current === 0)) {
      let current = 0;
      if (action === 'next') current = stage.current + 1;
      if (action === 'previous') current = Math.min(stage.current, stage.lineup.length) - 1;
      Object.assign(stage, { current, startsAt: this.at(), startedAt: this.at(), blank: false, finished: null });
      stage.endsAt = current < stage.lineup.length ? this.at(stage.lineup[current].minutes) : null;
      if (current >= stage.lineup.length) Object.assign(stage, { startedAt: null, finished: { slots: 3, plannedSeconds: 540, ranSeconds: 600, from: this.at(), until: this.at(1) } });
    }
    stage.v += 1;
  }
}

async function clicker({ search = '?group=12', springEnabled = true, wakeLock = null, ...options } = {}) {
  const { document } = installFakeDom();
  document.createElementNS = (namespace, tag) => document.createElement(tag);
  const root = document.createElement('main');
  root.className = 'ocs__screen';
  document.body.append(root);
  const timers = new ManualTimers(NOW);
  const spring = new FakeSpring(timers, options);
  const { fetch, calls } = scriptedFetch(CONFIG.javaURI, (method, path, call) => spring.route(method, path, call));
  const page = await CallClicker.start({
    root,
    stage: STAGE,
    strings,
    config: { ...CONFIG, springEnabled },
    motion: motionKit(),
    registry: { reasons: readRegistry().reasons },
    search,
    timers,
    fetch,
    wakeLock,
  });
  await settle();
  const press = (key, target = document.body, extra = {}) => {
    const event = fakeEvent('keydown', { key, target, ...extra });
    document.dispatchEvent(event);
    return event;
  };
  return { root, document, timers, spring, calls, page, press };
}

const hook = (root, name) => all(root).find((node) => node.getAttribute?.('data-stage') === name) ?? null;
const keyOf = (root, name) => hook(root, `key-${name}`);
const label = (key) => key.childNodes.filter((node) => node.nodeType === 3).map((node) => node.textContent).join('').trim();
const posts = (calls) => calls.filter((call) => call.method === 'POST' && call.path.includes('/stage/')).map((call) => call.path.split('/').pop());

test('a Flask-only site says calls are off and sends nothing', async () => {
  const view = await clicker({ springEnabled: false });
  assert.match(view.root.textContent, new RegExp(strings.text.turned_off));
  assert.equal(view.calls.length, 0);
});

test('with no call in the address it points to Calls and sends nothing', async () => {
  const view = await clicker({ search: '' });
  assert.match(view.root.textContent, new RegExp(words.no_room));
  const link = all(view.root).find((node) => node.tagName === 'A');
  assert.equal(link.getAttribute('href'), '/calls/');
  assert.equal(link.textContent, words.to_calls);
  assert.equal(view.calls.length, 0);
});

test('it opens the group\'s room, reads the stage, and names the room in its title', async () => {
  const view = await clicker();
  assert.deepEqual(view.calls.slice(0, 2).map((call) => [call.method, call.path]), [['POST', '/api/calls'], ['GET', '/api/calls/41/stage']]);
  assert.deepEqual(view.calls[0].body, { contextType: 'GROUP', contextKey: '12' });
  const title = all(view.root).find((node) => node.tagName === 'H2');
  assert.equal(title.textContent, 'Demo Day');
  const back = all(view.root).find((node) => node.tagName === 'A' && node.textContent === words.back);
  assert.equal(back.getAttribute('href'), '/calls/?group=12');
  view.page.destroy();
});

test('?call=41 reads that room without opening one', async () => {
  const view = await clicker({ search: '?call=41' });
  assert.deepEqual(view.calls.slice(0, 2).map((call) => [call.method, call.path]), [['GET', '/api/calls/41'], ['GET', '/api/calls/41/stage']]);
  view.page.destroy();
});

test('before Start nobody is on, the first slot is up next and the Next key says Start', async () => {
  const view = await clicker();
  assert.equal(hook(view.root, 'now').textContent, words.nobody);
  assert.equal(hook(view.root, 'next').textContent, 'Team Comet');
  assert.equal(hook(view.root, 'status').textContent, words.waiting);
  assert.equal(label(keyOf(view.root, 'next')), words.start);
  assert.equal(keyOf(view.root, 'next').querySelector('b').textContent, words.next_key);
  assert.equal(keyOf(view.root, 'previous').getAttribute('aria-disabled'), 'true');
  assert.equal(keyOf(view.root, 'blank').getAttribute('aria-disabled'), 'true');
  assert.equal(keyOf(view.root, 'blank').getAttribute('aria-pressed'), 'false');
  keyOf(view.root, 'next').click();
  await settle();
  assert.deepEqual(posts(view.calls), ['start']);
  assert.equal(hook(view.root, 'now').textContent, 'Team Comet');
  assert.equal(hook(view.root, 'next').textContent, 'Presenter 2', 'a person with no team name is their place, as on the TV');
  assert.equal(label(keyOf(view.root, 'next')), words.next);
  assert.equal(keyOf(view.root, 'previous').getAttribute('aria-disabled'), 'true', 'nothing before the first slot');
  assert.equal(keyOf(view.root, 'blank').getAttribute('aria-disabled'), null);
  view.page.destroy();
});

test('the keys run the show and Blank says whether the TV is blank', async () => {
  const view = await clicker();
  keyOf(view.root, 'next').click();
  await settle();
  keyOf(view.root, 'next').click();
  await settle();
  assert.equal(hook(view.root, 'now').textContent, 'Presenter 2');
  assert.equal(hook(view.root, 'next').textContent, 'Team Vega');
  keyOf(view.root, 'previous').click();
  await settle();
  assert.equal(hook(view.root, 'now').textContent, 'Team Comet');
  keyOf(view.root, 'blank').click();
  await settle();
  assert.equal(keyOf(view.root, 'blank').getAttribute('aria-pressed'), 'true');
  assert.equal(hook(view.root, 'status').textContent, words.blanked);
  assert.deepEqual(posts(view.calls), ['start', 'next', 'previous', 'blank']);
  view.page.destroy();
});

test('PageDown, PageUp and B work from a presentation clicker, never with a modifier or in a field', async () => {
  const view = await clicker();
  view.press('PageDown');
  await settle();
  view.press('PageDown');
  await settle();
  view.press('PageUp');
  await settle();
  view.press('b');
  await settle();
  assert.deepEqual(posts(view.calls), ['start', 'next', 'previous', 'blank']);
  const field = view.document.createElement('input');
  view.root.append(field);
  view.press('PageDown', field);
  view.press('ArrowRight', field);
  view.press('PageDown', view.document.body, { ctrlKey: true });
  view.press('PageDown', view.document.body, { repeat: true });
  view.press('ArrowRight', keyOf(view.root, 'blank'));
  await settle();
  assert.equal(posts(view.calls).length, 4, 'a field, a modifier, a held key or an arrow on a control sends nothing');
  view.press('ArrowRight');
  await settle();
  assert.equal(posts(view.calls).at(-1), 'next', 'arrows work when nothing has focus');
  view.page.destroy();
});

test('two quick presses both count, in order', async () => {
  const view = await clicker();
  view.press('PageDown');
  view.press('PageDown');
  await settle();
  await settle();
  assert.deepEqual(posts(view.calls), ['start', 'next']);
  assert.equal(hook(view.root, 'now').textContent, 'Presenter 2');
  view.page.destroy();
});

test('the slot\'s time is Spring\'s: a phone whose clock is off still counts down right', async () => {
  const view = await clicker({ skewMs: 90000 });
  keyOf(view.root, 'next').click();
  await settle();
  const clock = hook(view.root, 'clock');
  assert.ok(clock.classList.contains('ocs__countdown--ring'));
  assert.equal(hook(view.root, 'digits').textContent, '4:00', 'Spring is 1:30 ahead of this phone');
  assert.equal(clock.querySelector('small').textContent, words.ring_left);
  assert.equal(clock.style.getPropertyValue('--ocs-countdown-left'), '1');
  await view.timers.advance(60000);
  assert.equal(hook(view.root, 'digits').textContent, '3:00');
  assert.equal(clock.style.getPropertyValue('--ocs-countdown-left'), '0.75');
  await view.timers.advance(121000);
  assert.equal(hook(view.root, 'digits').textContent, '0:59');
  assert.ok(clock.classList.contains('ocs__countdown--warn'));
  await view.timers.advance(60500);
  assert.equal(hook(view.root, 'digits').textContent, '0:02', 'a second and a half over');
  assert.ok(clock.classList.contains('ocs__countdown--over'));
  assert.equal(clock.querySelector('small').textContent, words.ring_over);
  view.page.destroy();
});

test('it keeps reading the stage, so Next pressed on the laptop shows here too', async () => {
  const view = await clicker();
  keyOf(view.root, 'next').click();
  await settle();
  view.spring.move('next');
  await view.timers.advance(2500);
  await settle();
  assert.equal(hook(view.root, 'now').textContent, 'Presenter 2');
  const reads = view.calls.filter((call) => call.method === 'GET' && call.path === '/api/calls/41/stage').length;
  assert.ok(reads >= 2, 'it read the stage again');
  view.page.destroy();
});

test('when the show is over it says so; Previous goes back and Next does nothing', async () => {
  const view = await clicker();
  for (let step = 0; step < 4; step += 1) {
    view.press('PageDown');
    await settle();
  }
  assert.equal(hook(view.root, 'status').textContent, words.finished);
  assert.equal(hook(view.root, 'clock'), null, 'no clock once it is over');
  assert.equal(hook(view.root, 'readout'), null, 'and no Now and Up next that would both say None');
  assert.equal(keyOf(view.root, 'next').getAttribute('aria-disabled'), 'true', 'Next never starts it again by accident');
  view.press('PageDown');
  await settle();
  assert.equal(posts(view.calls).length, 4, 'Next after the end is not sent');
  keyOf(view.root, 'previous').click();
  await settle();
  assert.equal(hook(view.root, 'now').textContent, 'Team Vega');
  assert.ok(hook(view.root, 'readout'), 'the readout is back with someone on');
  view.page.destroy();
});

test('an empty lineup says where to add people, and its keys do nothing', async () => {
  const view = await clicker({ lineup: null });
  assert.equal(hook(view.root, 'status').textContent, words.empty);
  assert.equal(hook(view.root, 'readout'), null, 'no Now and Up next with nobody in the lineup');
  ['previous', 'next', 'blank'].forEach((name) => assert.equal(keyOf(view.root, name).getAttribute('aria-disabled'), 'true'));
  keyOf(view.root, 'next').click();
  view.press('PageDown');
  await settle();
  assert.equal(posts(view.calls).length, 0);
  view.page.destroy();
});

test('someone who can\'t run the show is told so, gets no keys and sends nothing more', async () => {
  const view = await clicker({ canRun: false });
  assert.match(view.root.textContent, new RegExp(words.not_moderator));
  assert.equal(keyOf(view.root, 'next'), null);
  view.press('PageDown');
  await view.timers.advance(10000);
  await settle();
  assert.equal(posts(view.calls).length, 0);
  assert.equal(view.calls.filter((call) => call.path === '/api/calls/41/stage').length, 1, 'it stops reading');
  view.page.destroy();
});

test('a refusal says Spring\'s reason in words and the keys stay', async () => {
  const view = await clicker();
  view.spring.refusals.push(answer(403, { reason: 'NOT_A_MODERATOR' }));
  keyOf(view.root, 'next').click();
  await settle();
  const problem = hook(view.root, 'problem');
  assert.equal(problem.textContent, strings.text.not_a_moderator);
  assert.ok(problem.classList.contains('ocs__banner--warn') || problem.classList.contains('ocs__banner--bad'));
  assert.notEqual(keyOf(view.root, 'next'), null);
  keyOf(view.root, 'next').click();
  await settle();
  assert.equal(hook(view.root, 'problem'), null, 'the next answer clears it');
  view.page.destroy();
});

test('when Spring can\'t be reached it says it is trying again', async () => {
  const view = await clicker();
  view.spring.refusals.push(answer(503, ''));
  await view.timers.advance(2500);
  await settle();
  assert.equal(hook(view.root, 'problem').textContent, words.lost);
  await view.timers.advance(5000);
  await settle();
  assert.equal(hook(view.root, 'problem'), null, 'gone once a read works again');
  view.page.destroy();
});

test('labels are text, never markup', async () => {
  const lineup = [{ id: 'x', label: '<img src=x onerror=alert(1)>', identity: null, minutes: 2, topic: null }];
  const view = await clicker({ lineup });
  assert.equal(hook(view.root, 'next').textContent, '<img src=x onerror=alert(1)>');
  assert.equal(all(view.root).some((node) => node.tagName === 'IMG'), false);
  assert.doesNotMatch(MODULE, /innerHTML/);
  view.page.destroy();
});

test('destroy lets go of the keys and stops reading', async () => {
  const view = await clicker();
  const before = view.document.listenerCount('keydown');
  view.page.destroy();
  assert.equal(view.document.listenerCount('keydown'), before - 1);
  const reads = view.calls.length;
  await view.timers.advance(20000);
  assert.equal(view.calls.length, reads);
  assert.equal(view.timers.waiting, 0);
});

// navigator.wakeLock as Chrome and Safari give it: request('screen') gives a sentinel to release.
class FakeWakeLock {
  constructor() {
    this.requests = 0;
    this.released = 0;
  }

  async request(type) {
    assert.equal(type, 'screen');
    this.requests += 1;
    return { release: async () => { this.released += 1; } };
  }
}

test('the phone stays awake while a teacher runs the show, and lets go when the page closes', async () => {
  const wakeLock = new FakeWakeLock();
  const view = await clicker({ wakeLock });
  assert.equal(wakeLock.requests, 1);
  view.page.destroy();
  await settle();
  assert.equal(wakeLock.released, 1);
  const student = new FakeWakeLock();
  const other = await clicker({ wakeLock: student, canRun: false });
  assert.equal(student.requests, 0, 'nobody who can\'t run the show keeps a phone awake');
  other.page.destroy();
});

test('a browser that refuses to keep the screen on still gets a working clicker', async () => {
  const view = await clicker({ wakeLock: { request: async () => { throw Object.assign(new Error('no'), { name: 'NotAllowedError' }); } } });
  keyOf(view.root, 'next').click();
  await settle();
  assert.deepEqual(posts(view.calls), ['start']);
  view.page.destroy();
});

test('the page is a screen page with a title, gated on Spring and calls, with no styles of its own', () => {
  assert.match(PAGE, /^layout: projects\/calls\/screen$/m);
  assert.match(PAGE, /^permalink: \/calls\/clicker\/$/m);
  assert.match(PAGE, /\{%-? if site\.spring != false and site\.calls\.enabled == true %\}/);
  assert.match(PAGE, /<h2 class="ocs__section-title"/);
  assert.doesNotMatch(PAGE, /style=/);
  assert.doesNotMatch(PAGE, /<h1/);
  assert.match(PAGE, /site\.data\.projects\.calls\.stage/);
  assert.match(PAGE, /\{\{ site\.baseurl \}\}\/assets\/js\/projects\/calls\/call-clicker\.js/);
});

test('every word in data/stage.yml is used by the clicker', () => {
  const unused = Object.keys(words).filter((key) => !MODULE.includes(`words.${key}`) && !PAGE.includes(`text.${key}`));
  assert.deepEqual(unused, []);
});
