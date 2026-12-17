// CallLineup: the run of show in the call's aside. Moderators build it (people in the call, typed
// team names, prefill from the linked event), reorder it by keyboard, set each slot's minutes,
// run it from the panel or the keys a clicker sends, and see whether the presenter on now was
// asked, is showing or said Not now. Everyone else sees the board only. Saves wait a second after
// the last edit; every label stays text.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

import { fakeEvent, installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { CallLineup } from '../js/call-lineup.js';
import { CallsApi } from '../js/calls-api.js';
import { answer, readStrings, scriptedFetch } from './helpers.mjs';
import { ManualTimers, all, entryOf, motionKit, settle } from './stage-helpers.mjs';

const qrcode = createRequire(import.meta.url)('../../../../assets/js/vendor/qrcode.js');
const NOW = '2026-12-16T18:00:00Z';
const JAVA = 'https://spring.example';
const entry = entryOf('call_panels', 'lineup');
const words = entry.text;
const strings = readStrings();
const PEOPLE = [
  { identity: 'teacher', name: 'Ms. Rivera', isSelf: true, roles: ['ROLE_TEACHER'] },
  { identity: 'grace', name: 'Grace Hopper', isSelf: false, roles: ['ROLE_STUDENT'] },
  { identity: 'ada', name: 'Ada Lovelace', isSelf: false, roles: ['ROLE_STUDENT'] },
];

// Spring's stage routes, kept in memory the way CallStageService keeps them.
class FakeSpring {
  constructor(timers) {
    this.timers = timers;
    this.stage = null;
    this.ids = 0;
    this.refusals = [];
  }

  view() {
    return this.stage ? structuredClone(this.stage) : null;
  }

  at(minutesFromNow = 0) {
    return new Date(this.timers.now() + minutesFromNow * 60000).toISOString();
  }

  route(method, path, call) {
    if (this.refusals.length) return this.refusals.shift();
    if (method === 'GET') return answer(200, { canRun: true, stage: this.view() });
    if (method === 'PUT') {
      const before = this.stage;
      const lineup = call.body.map((slot) => ({ ...slot, id: slot.id ?? `e${(this.ids += 1)}` }));
      const onNow = before && before.current >= 0 && before.current < before.lineup.length ? before.lineup[before.current].id : null;
      this.stage = { v: (before?.v ?? 0) + 1, lineup, current: -1, startsAt: null, startedAt: null, endsAt: null, blank: false, feedback: null, finished: null };
      const index = onNow ? lineup.findIndex((slot) => slot.id === onNow) : -1;
      if (index >= 0) {
        Object.assign(this.stage, { current: index, startsAt: before.startsAt, startedAt: before.startedAt, blank: before.blank });
        this.stage.endsAt = new Date(Date.parse(before.startedAt) + lineup[index].minutes * 60000).toISOString();
      }
      return answer(200, { canRun: true, stage: this.view() });
    }
    const action = path.split('/').pop();
    if (action === 'clear') {
      this.stage = null;
      return answer(200, { canRun: true, stage: null });
    }
    if (!this.stage?.lineup.length) return answer(409, { reason: 'NOT_ON_STAGE' });
    const stage = this.stage;
    stage.v += 1;
    const finished = stage.current >= stage.lineup.length;
    if (action === 'blank') stage.blank = !stage.blank;
    else if ((action === 'next' && finished) || (action === 'previous' && stage.current === 0)) stage.v -= 1; // Spring changes nothing
    else {
      let current = 0;
      if (action === 'next') current = stage.current + 1;
      if (action === 'previous') current = Math.min(stage.current, stage.lineup.length) - 1;
      Object.assign(stage, { current, startsAt: this.at(), startedAt: this.at(), blank: false, finished: null });
      stage.endsAt = current < stage.lineup.length ? this.at(stage.lineup[current].minutes) : null;
      if (current >= stage.lineup.length) Object.assign(stage, { startedAt: null, finished: { slots: stage.lineup.length, plannedSeconds: 0, ranSeconds: 0, from: this.at(), until: this.at(1) } });
    }
    return answer(200, { canRun: true, stage: this.view() });
  }
}

function panel({ canModerate = true, media = 'galene', people = PEOPLE, links = {}, site = null, room = {}, kitTimers = null } = {}) {
  const { document, window } = installFakeDom();
  window.qrcode = undefined;
  const timers = new ManualTimers(NOW);
  const spring = new FakeSpring(timers);
  const { fetch, calls } = scriptedFetch(JAVA, (method, path, call) => spring.route(method, path, call));
  const api = new CallsApi({ javaURI: JAVA, fetchOptions: { credentials: 'include', headers: {} }, fetch });
  const fetched = [];
  const siteFetch = async (url) => {
    fetched.push(url);
    const body = site?.[url];
    return body === undefined ? answer(404, '') : answer(200, body);
  };
  const element = document.createElement('div');
  document.body.append(element);
  let envelope = null;
  let seq = 0;
  const listeners = new Map();
  const state = {
    get: () => envelope,
    section: (name) => envelope?.[name] ?? null,
    subscribe: (section, fn) => {
      if (!listeners.has(section)) listeners.set(section, new Set());
      listeners.get(section).add(fn);
      return () => listeners.get(section).delete(fn);
    },
    get serverOffset() { return 0; },
  };
  const context = {
    baseurl: '',
    api,
    room: { id: 41, canModerate, media, purpose: null, contextType: 'GROUP', contextKey: '12', title: 'Demo Day', ...room },
    self: { identity: 'teacher', roles: ['ROLE_TEACHER'] },
    settings: { value: (key) => (key === 'stage.slot-seconds' ? 240 : null) },
    strings,
    motion: motionKit(),
    timers: kitTimers ?? timers,
    entry,
    text: words,
    state,
    people: { snapshot: () => ({ people, paused: [] }) },
    links: { toChat: () => null, event: null, ...links },
    siteFetch,
    origin: 'https://pages.example',
  };
  const lineup = CallLineup.mount(element, context);
  // The room's envelope after a change: Spring's stage as the call page gets it.
  const push = (display = { shown: [], asking: [] }) => {
    seq += 1;
    envelope = { v: 1, seq, serverTime: new Date(timers.now()).toISOString(), stage: spring.view(), display };
    listeners.get('stage')?.forEach((fn) => fn(envelope.stage));
    lineup.update(envelope);
  };
  const press = (key, target = document.body, extra = {}) => document.dispatchEvent(fakeEvent('keydown', { key, target, ...extra }));
  return { document, element, lineup, spring, calls, timers, push, press, fetched, context };
}

const hook = (root, name) => all(root).find((node) => node.dataset?.stage === name) ?? null;
const rows = (root) => all(root).filter((node) => node.classList?.contains('ocs__board-row'));
const cell = (row, name) => row.querySelector(`.ocs__board-${name}`);
const named = (root, name) => all(root).find((node) => ['BUTTON', 'SUMMARY', 'A'].includes(node.tagName)
  && (node.getAttribute('aria-label') === name || node.textContent.trim() === name)) ?? null;
// A button's own words (CallDom puts an icon <i> before them).
const CallLineupText = { label: (button) => button.childNodes.filter((node) => node.nodeType === 3).map((node) => node.textContent).join('').trim() };
// Flap cells hold a no-break space between words.
const plain = (node) => node.textContent.replaceAll(String.fromCharCode(160), ' ');
const puts = (calls) => calls.filter((call) => call.method === 'PUT');
const posts = (calls) => calls.filter((call) => call.method === 'POST').map((call) => call.path.split('/').pop());

async function add(view, { label = '', whose = '', minutes = null } = {}) {
  hook(view.element, 'label').value = label;
  hook(view.element, 'whose').value = whose;
  if (minutes !== null) hook(view.element, 'minutes').value = String(minutes);
  hook(view.element, 'add').dispatchEvent(fakeEvent('submit'));
  await settle();
}

// A lineup of Team Comet (Ada), Grace and Team Vega, saved on Spring.
async function three(view, { start = false } = {}) {
  await add(view, { label: 'Team Comet', whose: 'ada' });
  await add(view, { whose: 'grace', minutes: 2 });
  await add(view, { label: 'Team Vega' });
  await view.timers.advance(1000);
  if (start) {
    named(view.element, words.start).click();
    await settle();
  }
  view.push();
}

test('a moderator with no lineup sees how to start one, the people to pick and the default minutes', () => {
  const view = panel();
  assert.equal(hook(view.element, 'title').textContent, words.title);
  assert.equal(hook(view.element, 'empty').textContent, words.empty);
  assert.equal(named(view.element, words.start), null, 'nothing to run yet');
  const whose = hook(view.element, 'whose');
  assert.deepEqual(whose.querySelectorAll('option').map((option) => option.getAttribute('value')), ['', 'ada', 'grace', 'teacher']);
  assert.equal(whose.querySelectorAll('option')[0].textContent, words.nobody);
  assert.equal(hook(view.element, 'minutes').value, '4', 'calls.stage.slot-seconds=240');
  assert.equal(hook(view.element, 'mesh-note'), null);
  assert.equal(view.fetched.length, 0, 'no team list or event was handed in, so nothing is fetched');
});

test('under mesh, moderators get the one note about the room TV', () => {
  const view = panel({ media: 'mesh' });
  assert.equal(hook(view.element, 'mesh-note').textContent, words.mesh_note);
  assert.doesNotMatch(words.mesh_note, /Gal[eè]ne/);
});

test('adding people and a team shows them at once and saves once, a second after the last add', async () => {
  const view = panel();
  await add(view, { whose: 'grace', minutes: 2 });
  await add(view, { label: 'Team Comet' });
  assert.deepEqual(rows(view.element).map((row) => cell(row, 'what').textContent), ['Grace Hopper', 'Team Comet']);
  assert.deepEqual(rows(view.element).map((row) => cell(row, 'time').textContent), ['2 min', '4 min']);
  assert.equal(puts(view.calls).length, 0);
  assert.equal(hook(view.element, 'label').value, '', 'the field is ready for the next one');
  assert.equal(view.document.activeElement, hook(view.element, 'label'));
  await view.timers.advance(1000);
  assert.equal(puts(view.calls).length, 1);
  assert.equal(puts(view.calls)[0].path, '/api/calls/41/stage/lineup');
  assert.deepEqual(puts(view.calls)[0].body, [
    { id: null, label: null, identity: 'grace', minutes: 2, topic: null },
    { id: null, label: 'Team Comet', identity: null, minutes: 4, topic: null },
  ]);
  await settle();
  assert.deepEqual(rows(view.element).map((row) => row.dataset.entry), ['e1', 'e2']);
});

test('an add with neither a team nor a screen says what is missing and saves nothing', async () => {
  const view = panel();
  await add(view, {});
  const field = hook(view.element, 'label').parentNode;
  assert.equal(field.getAttribute('data-state'), 'failed');
  assert.equal(field.querySelector('small').textContent, words.need_one);
  await view.timers.advance(3000);
  assert.equal(puts(view.calls).length, 0);
});

test('team names come from the capstone list only when the page was given it, and a team\'s page takes its feedback', async () => {
  const teams = [
    { group: 'comet-group', title: 'Team Comet', url: '/capstone/comet/#team-room' }, // lands on the team room
    { group: 'nova-group', title: 'Team Nova', url: 'https://elsewhere.example/' },
  ];
  const view = panel({ links: { teams: '/capstone/teams.json' }, site: { '/capstone/teams.json': teams } });
  await settle();
  const options = hook(view.element, 'teams').querySelectorAll('option').map((option) => option.getAttribute('value'));
  assert.deepEqual(options, ['Team Comet', 'Team Nova'], 'team names only, never the group behind them');
  await add(view, { label: 'team comet' });
  await add(view, { label: 'Team Nova' });
  await view.timers.advance(1000);
  assert.deepEqual(puts(view.calls)[0].body.map((slot) => [slot.label, slot.topic]), [['Team Comet', '/capstone/comet/'], ['Team Nova', null]]);
});

test('the linked event\'s teams prefill the lineup in one click, only when the page was given its list', async () => {
  const upcoming = [{ url: '/events/demo-day/', title: 'Demo Day', date: '2026-12-16', teams: ['Team Comet', '<b>Team Nova</b>', 'Team Vega'] }];
  const view = panel({ links: { event: '/events/demo-day/', upcoming: '/events/upcoming.json' }, site: { '/events/upcoming.json': upcoming } });
  await settle();
  const prefill = named(view.element, 'Add 3 teams from Demo Day');
  assert.ok(prefill);
  prefill.click();
  await settle();
  assert.deepEqual(rows(view.element).map((row) => cell(row, 'what').textContent), ['Team Comet', '<b>Team Nova</b>', 'Team Vega']);
  assert.equal(all(view.element).filter((node) => node.tagName === 'B' && node.textContent === 'Team Nova').length, 0);
  await view.timers.advance(1000);
  assert.deepEqual(puts(view.calls)[0].body.map((slot) => [slot.label, slot.minutes, slot.topic]), [
    ['Team Comet', 4, '/events/demo-day/'], ['<b>Team Nova</b>', 4, '/events/demo-day/'], ['Team Vega', 4, '/events/demo-day/'],
  ]);
  assert.equal(named(view.element, 'Add 3 teams from Demo Day'), null, 'gone once the lineup has slots');
  const without = panel({ links: { event: '/events/demo-day/' }, site: { '/events/upcoming.json': upcoming } });
  await settle();
  assert.equal(without.fetched.length, 0);
  assert.equal(all(without.element).some((node) => node.textContent.startsWith('Add 3 teams')), false);
});

test('the board marks the slot on now, the next and the ones done, with the time and the person on each', async () => {
  const view = panel();
  await three(view, { start: true });
  let [first, second, third] = rows(view.element);
  assert.ok(first.classList.contains('ocs__board-row--now'));
  assert.equal(first.getAttribute('aria-current'), 'true');
  // The now row's time is its clock, in the time column the other rows give their minutes in, so a
  // narrow aside keeps its columns; its end cell is left for the presenter's status.
  const clock = cell(first, 'time');
  assert.ok(clock.classList.contains('ocs__countdown'));
  assert.equal(clock.textContent, '4:00');
  assert.equal(cell(first, 'what').textContent, 'Team Comet');
  assert.equal(cell(first, 'where').textContent, 'Ada Lovelace');
  assert.equal(cell(first, 'end'), null, 'no status before the presenter is asked, and no Edit for the slot on now');
  assert.ok(second.classList.contains('ocs__board-row--next'));
  assert.equal(cell(second, 'what').textContent, 'Grace Hopper');
  assert.equal(cell(second, 'where').textContent, '', 'a person\'s own slot doesn\'t say their name twice');
  assert.equal(cell(third, 'time').textContent, '4 min');
  named(view.element, words.next).click();
  await settle();
  view.push();
  [first, second, third] = rows(view.element);
  assert.ok(first.classList.contains('ocs__board-row--done'));
  assert.ok(second.classList.contains('ocs__board-row--now'));
  assert.ok(third.classList.contains('ocs__board-row--next'));
});

test('Edit opens one editor under the board; Move up and Move down reorder by keyboard and save once', async () => {
  const view = panel();
  await three(view);
  const edit = named(view.element, 'Edit Grace Hopper');
  assert.equal(edit.getAttribute('aria-expanded'), 'false');
  edit.click();
  const editor = hook(view.element, 'editor');
  assert.equal(editor.getAttribute('role'), 'group');
  assert.equal(editor.getAttribute('aria-label'), 'Edit Grace Hopper');
  assert.equal(named(view.element, 'Edit Grace Hopper').getAttribute('aria-expanded'), 'true');
  const up = named(editor, 'Move Grace Hopper up');
  up.focus();
  up.click();
  await settle();
  assert.deepEqual(rows(view.element).map((row) => cell(row, 'what').textContent), ['Grace Hopper', 'Team Comet', 'Team Vega']);
  assert.equal(view.document.activeElement, named(hook(view.element, 'editor'), 'Move Grace Hopper up'), 'focus stays on the key you pressed');
  assert.equal(named(hook(view.element, 'editor'), 'Move Grace Hopper up').getAttribute('aria-disabled'), 'true', 'at the top, and still focused');
  named(hook(view.element, 'editor'), 'Move Grace Hopper down').click();
  named(hook(view.element, 'editor'), 'Move Grace Hopper down').click();
  await settle();
  assert.deepEqual(rows(view.element).map((row) => cell(row, 'what').textContent), ['Team Comet', 'Team Vega', 'Grace Hopper']);
  assert.equal(named(hook(view.element, 'editor'), 'Move Grace Hopper down').getAttribute('aria-disabled'), 'true', 'at the bottom');
  await view.timers.advance(1000);
  assert.equal(puts(view.calls).length, 2, 'the three moves went as one save');
  assert.deepEqual(puts(view.calls)[1].body.map((slot) => slot.id), ['e1', 'e3', 'e2']);
  named(hook(view.element, 'editor'), words.done).click();
  assert.equal(hook(view.element, 'editor'), null);
  assert.equal(view.document.activeElement, named(view.element, 'Edit Grace Hopper'), 'focus goes back to the row');
});

test('a reorder keeps each row, so Motion.flip slides the ones that moved instead of redrawing them', async () => {
  const view = panel();
  await three(view);
  const flips = [];
  const flip = view.context.motion.Motion.flip;
  view.context.motion.Motion.flip = (container, mutate, options) => {
    flips.push(container);
    return flip(container, mutate, options);
  };
  const [comet, grace, vega] = rows(view.element);
  named(view.element, 'Edit Grace Hopper').click();
  named(hook(view.element, 'editor'), 'Move Grace Hopper up').click();
  const after = rows(view.element);
  assert.ok(after[0] === grace && after[1] === comet && after[2] === vega, 'the same three rows, Grace first');
  assert.ok(flips.includes(hook(view.element, 'board')), 'the board slid them');
  assert.equal(cell(grace, 'what').textContent, 'Grace Hopper');
});

test('the minutes stepper stays between 1 and 60', async () => {
  const view = panel();
  await add(view, { label: 'Team Comet', minutes: 1 });
  named(view.element, 'Edit Team Comet').click();
  const editor = hook(view.element, 'editor');
  assert.equal(named(editor, words.less).getAttribute('aria-disabled'), 'true');
  named(editor, words.more).click();
  assert.equal(hook(view.element, 'editor-minutes').textContent, '2 min');
  assert.equal(cell(rows(view.element)[0], 'time').textContent, '2 min');
  for (let step = 0; step < 70; step += 1) named(hook(view.element, 'editor'), words.more).click();
  assert.equal(hook(view.element, 'editor-minutes').textContent, '60 min');
  assert.equal(named(hook(view.element, 'editor'), words.more).getAttribute('aria-disabled'), 'true');
  await view.timers.advance(1000);
  assert.equal(puts(view.calls).at(-1).body[0].minutes, 60);
});

test('Remove takes a slot out; the slot on now has its clock instead of Edit', async () => {
  const view = panel();
  await three(view, { start: true });
  assert.equal(named(view.element, 'Edit Team Comet'), null, 'the slot on now is locked');
  named(view.element, 'Edit Team Vega').click();
  named(hook(view.element, 'editor'), 'Remove Team Vega').click();
  assert.deepEqual(rows(view.element).map((row) => cell(row, 'what').textContent), ['Team Comet', 'Grace Hopper']);
  assert.equal(hook(view.element, 'editor'), null);
  await view.timers.advance(1000);
  assert.deepEqual(puts(view.calls).at(-1).body.map((slot) => slot.id), ['e1', 'e2']);
});

test('Start, Next, Previous and Blank run the show, each pending until Spring answers', async () => {
  const view = panel();
  await three(view);
  const start = named(view.element, words.start);
  start.click();
  assert.equal(start.getAttribute('data-state'), 'pending');
  await settle();
  view.push();
  assert.deepEqual(posts(view.calls), ['start']);
  named(view.element, words.next).click();
  await settle();
  named(view.element, words.previous).click();
  await settle();
  const blank = named(view.element, words.blank);
  assert.equal(blank.getAttribute('aria-pressed'), 'false');
  blank.click();
  await settle();
  view.push();
  assert.deepEqual(posts(view.calls), ['start', 'next', 'previous', 'blank']);
  assert.equal(named(view.element, words.blank).getAttribute('aria-pressed'), 'true');
});

test('One more minute adds a minute to the slot on now', async () => {
  const view = panel();
  await three(view, { start: true });
  const extend = named(view.element, 'One more minute for Team Comet');
  assert.ok(extend);
  extend.click();
  await view.timers.advance(1000);
  assert.equal(puts(view.calls).at(-1).body[0].minutes, 5);
  view.push();
  assert.equal(cell(rows(view.element)[0], 'time').textContent, '4:59', 'a second has gone since the slot started');
});

test('Start sends a lineup still waiting to save first, so the show runs the lineup on screen', async () => {
  const view = panel();
  await add(view, { label: 'Team Comet' });
  named(view.element, words.start).click();
  await view.timers.advance(0);
  await settle();
  assert.deepEqual(view.calls.map((call) => call.method), ['PUT', 'POST']);
});

test('PageDown, PageUp and B run the show; keys in a field, on a control or with a modifier do nothing', async () => {
  const view = panel();
  await three(view);
  view.press('PageDown');
  await settle();
  view.push();
  assert.deepEqual(posts(view.calls), ['start'], 'the first PageDown starts the show');
  view.press('PageDown');
  await settle();
  view.press('PageUp');
  await settle();
  view.press('b');
  await settle();
  assert.deepEqual(posts(view.calls), ['start', 'next', 'previous', 'blank']);
  view.press('PageDown', hook(view.element, 'label'));
  view.press('ArrowRight', named(view.element, words.next));
  view.press('PageDown', view.document.body, { ctrlKey: true });
  await settle();
  assert.equal(posts(view.calls).length, 4);
  view.press('ArrowRight');
  await settle();
  assert.deepEqual(posts(view.calls).at(-1), 'next', 'arrows work when nothing has focus');
});

test('two quick presses of a clicker both count: the second goes once Spring has answered the first', async () => {
  const view = panel();
  await three(view, { start: true });
  view.press('PageDown');
  view.press('PageDown');
  await settle();
  await settle();
  assert.deepEqual(posts(view.calls), ['start', 'next', 'next'], 'skipped a slot, in order');
  view.push();
  assert.ok(rows(view.element)[2].classList.contains('ocs__board-row--now'));
});

test('once the show is over, Previous goes back to the last slot and Start runs it again', async () => {
  const view = panel();
  await three(view, { start: true });
  for (let step = 0; step < 3; step += 1) {
    named(view.element, words.next).click();
    await settle();
  }
  view.push();
  assert.ok(rows(view.element).every((row) => row.classList.contains('ocs__board-row--done')), 'every slot is done');
  assert.equal(hook(view.element, 'live').textContent, words.finished);
  const toolbar = hook(view.element, 'toolbar');
  assert.deepEqual(all(toolbar).filter((node) => node.tagName === 'BUTTON').map(CallLineupText.label), [words.previous, words.start]);
  view.press('PageUp');
  await settle();
  view.push();
  assert.deepEqual(posts(view.calls).slice(-1), ['previous']);
  assert.ok(rows(view.element)[2].classList.contains('ocs__board-row--now'), 'back on the last slot');
});

test('a refusal shows Spring\'s reason in the panel and the board goes back to what Spring has', async () => {
  const view = panel();
  await three(view);
  view.spring.refusals.push(answer(400, { reason: 'LINEUP_TOO_LONG' }));
  await add(view, { label: 'Team Nova' });
  assert.equal(rows(view.element).length, 4);
  await view.timers.advance(1000);
  await settle();
  assert.equal(hook(view.element, 'problem').textContent, words.too_long);
  assert.ok(hook(view.element, 'problem').classList.contains('ocs__banner--warn'));
  assert.equal(rows(view.element).length, 3);
  view.spring.refusals.push(answer(409, { reason: 'NOT_ON_STAGE' }));
  named(view.element, words.start).click();
  await settle();
  assert.equal(hook(view.element, 'problem').textContent, words.nobody_on);
});

test('the live line says who is on now, then 1 minute left and time\'s up once each', async () => {
  const view = panel();
  await add(view, { label: 'Team Comet', minutes: 2 });
  await view.timers.advance(1000);
  named(view.element, words.start).click();
  await settle();
  view.push();
  const live = hook(view.element, 'live');
  assert.equal(live.getAttribute('role'), 'status');
  assert.equal(live.textContent, 'Team Comet is on now');
  // Saved at 18:00:01 and started then: the slot ends at 18:02:01.
  await view.timers.advanceTo('2026-12-16T18:01:03Z');
  assert.equal(live.textContent, '1 minute left for Team Comet');
  assert.ok(cell(rows(view.element)[0], 'time').classList.contains('ocs__countdown--warn'));
  await view.timers.advanceTo('2026-12-16T18:02:01.500Z');
  assert.equal(live.textContent, 'Time’s up for Team Comet');
  const clock = cell(rows(view.element)[0], 'time');
  assert.ok(clock.classList.contains('ocs__countdown--over'));
  assert.equal(clock.textContent, '0:01 over');
});

test('the now row says whether its presenter was asked, is showing or said Not now (media server only)', async () => {
  const view = panel();
  await three(view, { start: true });
  // The status is the now row's end cell; the person stays in where.
  const end = () => cell(rows(view.element)[0], 'end');
  view.push({ shown: [{ identity: 'ada', name: null, allowed: false }], asking: ['ada'] });
  assert.equal(plain(end()), words.asking);
  assert.ok(end().classList.contains('ocs__status-pill--warn'));
  assert.equal(cell(rows(view.element)[0], 'where').textContent, 'Ada Lovelace');
  view.push({ shown: [{ identity: 'ada', name: null, allowed: true }], asking: [] });
  assert.equal(plain(end()), words.showing);
  assert.ok(end().classList.contains('ocs__status-pill--good'));
  view.push({ shown: [], asking: [] });
  assert.equal(plain(end()), words.not_now);
  assert.ok(end().classList.contains('ocs__status-pill--neutral'));
  const mesh = panel({ media: 'mesh' });
  await three(mesh, { start: true });
  mesh.push({ shown: [], asking: [] });
  assert.equal(cell(rows(mesh.element)[0], 'where').textContent, 'Ada Lovelace');
});

test('a stage that disappears without Clear can be put back as it was', async () => {
  const view = panel();
  await three(view, { start: true });
  view.spring.stage = null; // Spring restarted under mesh
  view.push();
  const problem = hook(view.element, 'problem');
  assert.equal(problem.querySelector('.ocs__banner-text').textContent, words.reset);
  assert.equal(hook(view.element, 'live').textContent, '', 'nobody is on now, so the live line says nothing');
  named(problem, words.put_back).click();
  await view.timers.advance(1000);
  await settle();
  assert.deepEqual(puts(view.calls).at(-1).body.map((slot) => [slot.id, slot.label]), [['e1', 'Team Comet'], ['e2', null], ['e3', 'Team Vega']]);
  view.push();
  assert.equal(rows(view.element).length, 3);
  assert.equal(hook(view.element, 'problem'), null);
});

test('Clear sits last in the panel, away from the keys used most, while there is a lineup', async () => {
  const view = panel();
  // Out of the panel, not [hidden]: the links row's own display (flex) beats hidden in a browser.
  assert.equal(hook(view.element, 'clear'), null, 'nothing to clear yet');
  assert.equal(named(view.element, words.clear), null);
  await three(view, { start: true });
  const labels = (node) => all(node).filter((each) => each.tagName === 'BUTTON').map(CallLineupText.label);
  assert.deepEqual(labels(hook(view.element, 'toolbar')), [words.previous, words.next, words.blank, words.extend]);
  const row = hook(view.element, 'clear');
  assert.deepEqual(labels(row), [words.clear]);
  const parts = [...hook(view.element, 'lineup').children];
  assert.equal(parts.at(-1)?.getAttribute('data-stage'), 'clear', 'the last thing in the panel');
});

test('Clear asks first, then clears without saying the stage was reset', async () => {
  const view = panel();
  await three(view, { start: true });
  named(view.element, words.clear).click();
  const dialog = view.document.body.querySelector('.ocs__modal');
  assert.equal(dialog.querySelector('.ocs__modal-title').textContent, words.clear_title);
  dialog.querySelector('[data-call="cancel"]').click();
  await settle();
  assert.equal(posts(view.calls).includes('clear'), false);
  named(view.element, words.clear).click();
  view.document.body.querySelector('.ocs__modal').querySelector('[data-call="confirm"]').click();
  await settle();
  await settle();
  view.push();
  assert.equal(posts(view.calls).at(-1), 'clear');
  assert.equal(hook(view.element, 'problem'), null);
  assert.equal(rows(view.element).length, 0);
  assert.equal(hook(view.element, 'empty').textContent, words.empty);
  assert.equal(hook(view.element, 'live').textContent, '', 'the cleared show has nobody on');
});

test('someone who can\'t run the show sees the board only, and nothing before there is one', async () => {
  const view = panel({ canModerate: false });
  assert.equal(view.element.children.length, 0);
  view.spring.stage = {
    v: 2, lineup: [{ id: 'e1', label: 'Team Comet', identity: 'ada', minutes: 4, topic: null }],
    current: 0, startsAt: NOW, startedAt: NOW, endsAt: '2026-12-16T18:04:00Z', blank: false, feedback: null, finished: null,
  };
  view.push();
  assert.equal(rows(view.element).length, 1);
  assert.equal(all(view.element).filter((node) => ['BUTTON', 'INPUT', 'SELECT', 'FORM', 'DETAILS'].includes(node.tagName)).length, 0);
  view.press('PageDown');
  await settle();
  assert.equal(view.calls.length, 0);
});

test('labels are text on the board, in the editor and on the live line', async () => {
  const view = panel();
  const sneaky = '<img src=x onerror=alert(1)>';
  await add(view, { label: sneaky });
  await view.timers.advance(1000);
  named(view.element, `Edit ${sneaky}`).click();
  named(view.element, words.start).click();
  await settle();
  view.push();
  assert.equal(cell(rows(view.element)[0], 'what').textContent, sneaky);
  assert.equal(hook(view.element, 'live').textContent, `${sneaky} is on now`);
  assert.equal(all(view.element).filter((node) => node.tagName === 'IMG').length, 0);
});

test('the clicker link opens this room\'s clicker in a new tab, with a QR to scan', async () => {
  const view = panel();
  const link = named(view.element, words.clicker_open);
  assert.equal(link.getAttribute('href'), '/calls/clicker/?group=12');
  assert.equal(link.getAttribute('target'), '_blank');
  const details = hook(view.element, 'clicker');
  globalThis.window.qrcode = qrcode;
  view.document.createElementNS = (namespace, tag) => view.document.createElement(tag);
  details.open = true;
  details.dispatchEvent(fakeEvent('toggle'));
  await settle();
  await settle();
  const svg = all(details).find((node) => node.tagName === 'SVG');
  assert.ok(svg, 'the code is drawn when the section opens');
  assert.equal(details.querySelector('figcaption').textContent, 'pages.example/calls/clicker/?group=12');
  const course = panel({ room: { contextType: 'COURSE', contextKey: 'CSA' } });
  assert.equal(named(course.element, words.clicker_open).getAttribute('href'), '/calls/clicker/?course=CSA');
  const dm = panel({ room: { contextType: 'DM', contextKey: '7' } });
  assert.equal(named(dm.element, words.clicker_open).getAttribute('href'), '/calls/clicker/?call=41');
});

test('the clicker popover closes on Escape, with focus back on its button, and on a click elsewhere', async () => {
  const view = panel();
  await three(view);
  const details = hook(view.element, 'clicker');
  assert.ok(details.classList.contains('ocs__popover'));
  const summary = details.querySelector('summary');
  details.open = true;
  view.press('Escape');
  assert.equal(details.open, false);
  assert.equal(view.document.activeElement, summary);
  details.open = true;
  details.querySelector('.ocs__popover-panel').dispatchEvent(fakeEvent('click'));
  view.document.dispatchEvent(fakeEvent('click', { target: details.querySelector('figure') }));
  assert.equal(details.open, true, 'a click inside keeps it open');
  view.document.dispatchEvent(fakeEvent('click', { target: view.document.body }));
  assert.equal(details.open, false);
  assert.equal(posts(view.calls).length, 0, 'Escape is not a stage key');
});

test('timers of the kit\'s own shape ({set, clear}) leave the panel on the page\'s clock', () => {
  const view = panel({ kitTimers: { set: () => 0, clear: () => {} } });
  const now = Date.now();
  const at = (seconds) => new Date(now + seconds * 1000).toISOString();
  const stage = {
    v: 3, lineup: [{ id: 's1', label: 'Team Comet', identity: null, minutes: 2, topic: null }], current: 0,
    startsAt: at(0), startedAt: at(0), endsAt: at(90), blank: false, feedback: null, finished: null,
  };
  view.lineup.update({ v: 1, seq: 1, serverTime: at(0), stage, display: { shown: [], asking: [] } });
  const clock = rows(view.element)[0].querySelector('.ocs__countdown');
  assert.match(clock.textContent, /^1:(29|30)$/);
  view.lineup.destroy();
});

test('destroy lets go of the keys, the clock and the element', async () => {
  const view = panel();
  await three(view, { start: true });
  assert.ok(view.document.listenerCount('keydown') > 0);
  view.lineup.destroy();
  assert.equal(view.document.listenerCount('keydown'), 0);
  assert.equal(view.timers.waiting, 0);
  assert.equal(view.element.children.length, 0);
});
