// The Quiz panel (data/call_panels/quiz.yml): in a class's call a moderator starts an approved set, then
// steps it (first question, reveal, next, team totals) from the room's quiz section, which Spring keeps
// up to date. It says how many answered and how many teams, never who; the time left counts down from
// the server's clock. Set titles from Spring show as text.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as kit from '../../../../assets/js/motion/index.js';
import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { CallsApi } from '../js/calls-api.js';
import { QuizPanel } from '../js/panel-quiz.js';
import { flush } from './fake-mesh.mjs';
import { CONFIG, answer, readRegistry, readStrings, scriptedFetch } from './helpers.mjs';
import { ManualTimers, entryOf } from './stage-helpers.mjs';

const ENTRY = entryOf('call_panels', 'quiz');
const WORDS = ENTRY.text;
const strings = readStrings();
const NOW = '2026-12-17T18:00:00Z';
const SETS = [
  { id: 5, course: 'CSA', title: 'Arrays warm-up', status: 'APPROVED', mine: true, count: 3, questions: [] },
  { id: 7, course: 'CSA', title: 'Loops by Ada', status: 'PROPOSED', mine: false, count: 1, questions: [] },
  { id: 8, course: 'CSA', title: 'One question', status: 'APPROVED', mine: false, count: 1, questions: null },
];
const QUESTION = { text: 'int[] scores = new int[5]; What is scores.length?', choices: ['4', '5', '6', 'It depends'], seconds: 20 };
const at = (seconds) => new Date(Date.parse(NOW) + seconds * 1000).toISOString();
const quiz = (overrides = {}) => ({
  state: 'question', title: 'Arrays warm-up', count: 3, index: 0, question: QUESTION, endsAt: at(20), open: true,
  answered: 4, teamsAnswered: 2, teamsPlaying: 3, ...overrides,
});

function spring({ sets = SETS, step = null } = {}) {
  return (method, path, call) => {
    if (method === 'GET' && path === '/api/calls/quiz-sets?course=CSA') return answer(200, sets);
    if (method === 'POST' && path.startsWith('/api/calls/41/quiz/')) return step ? step(call) : answer(200, quiz());
    return answer(404, { reason: 'CALL_NOT_FOUND' });
  };
}

async function mount({ routes = spring(), section = null, clipboard = null, serverOffset = 0 } = {}) {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  const scripted = scriptedFetch(CONFIG.javaURI, routes);
  const timers = new ManualTimers(NOW);
  let envelope = section ? { quiz: section } : {};
  const registry = readRegistry();
  const context = {
    baseurl: '/preview',
    origin: 'https://pages.example.test',
    api: new CallsApi({ javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, fetch: scripted.fetch }),
    room: { id: 41, canModerate: true, media: 'mesh', purpose: 'class', contextType: 'COURSE', contextKey: 'CSA', title: 'AP CSA' },
    strings,
    motion: kit,
    entry: ENTRY,
    text: WORDS,
    state: { get: () => envelope, section: (name) => envelope[name] ?? null, subscribe: () => () => {}, serverOffset },
    reasonWords: (code) => registry.reasons.find((item) => item.id === code)?.entry.text ?? strings.text.refused,
  };
  const panel = new QuizPanel(slot, context, { timers, clipboard });
  await panel.load();
  panel.update(envelope);
  await flush();
  const setSection = async (next) => {
    envelope = next ? { quiz: next } : {};
    panel.update(envelope);
    await flush();
  };
  return { panel, slot, document, calls: scripted.calls, timers, setSection };
}

const hook = (root, name) => root.querySelector(`[data-quiz="${name}"]`);
const asks = (env, path) => env.calls.filter((call) => call.method === 'POST' && call.path === path);
async function press(element) {
  assert.ok(element, 'the button is on the panel');
  element.click();
  await flush(10);
}

test('with no quiz running, the panel lists the class\'s approved sets to start', async () => {
  const env = await mount();
  assert.equal(env.slot.querySelector('h3').textContent, WORDS.title);
  const rows = env.slot.querySelectorAll('[data-set]');
  assert.deepEqual(rows.map((row) => row.querySelector('.ocs__file-name').textContent), ['Arrays warm-up', 'One question']);
  assert.equal(rows[0].querySelector('.ocs__file-meta').textContent, '3 questions');
  assert.equal(rows[1].querySelector('.ocs__file-meta').textContent, '1 question');
  // Start on a line of its own under the name: at the row's end in the tools column (about 250px)
  // it left a set's name a dozen letters.
  assert.equal(rows[0].querySelector('.ocs__file-actions'), null);
  const start = rows[0].querySelector('[data-quiz="start"]');
  assert.equal(start.parentNode.className, 'ocs__links');
  assert.equal(start.parentNode.parentNode.className, 'ocs__file-text');
  await press(start);
  assert.deepEqual(asks(env, '/api/calls/41/quiz/start')[0].body, { setId: 5 });
  assert.ok(env.slot.textContent.includes('Question 1 of 3'), 'Spring\'s answer shows at once, before the room\'s next update');
});

test('the phones\' link and the class\'s quiz sets and answer cards are a tap away', async () => {
  const copied = [];
  const env = await mount({ clipboard: { writeText: async (text) => { copied.push(text); } } });
  assert.equal(hook(env.slot, 'play-link').value, 'https://pages.example.test/preview/calls/play/?course=CSA');
  await press(hook(env.slot, 'copy-play'));
  assert.deepEqual(copied, ['https://pages.example.test/preview/calls/play/?course=CSA']);
  assert.equal(hook(env.slot, 'manage').getAttribute('href'), '/preview/calls/quiz-sets/?course=CSA');
  assert.equal(hook(env.slot, 'cards').getAttribute('href'), '/preview/calls/cards/?course=CSA');
});

test('the panel sits like the call\'s other panels, and its links space their icons like its buttons', async () => {
  const env = await mount();
  const panel = hook(env.slot, 'panel');
  assert.equal(panel.parentNode, env.slot);
  // Guest speakers, Booth guests and the kit's panels sit straight in the tools column; a card of
  // its own made the quiz the one boxed panel in it.
  assert.ok(!panel.classList.contains('ocs__card'));
  assert.ok(panel.classList.contains('ocs__stack'));
  for (const name of ['manage', 'cards']) {
    const link = hook(env.slot, name);
    // ocs__btn--icon gives the icon its gap; a leading space is dropped in the button's flex row.
    assert.ok(link.classList.contains('ocs__btn--icon'), name);
    assert.equal(link.querySelector('i').getAttribute('aria-hidden'), 'true');
    assert.equal(link.textContent, link.textContent.trim(), `${name} has no stray space`);
  }
});

test('with no approved set the panel says so', async () => {
  const env = await mount({ routes: spring({ sets: [SETS[1]] }) });
  assert.ok(env.slot.textContent.includes('No approved quiz sets for CSA yet.'));
});

test('a started set waits for its first question, which Next shows', async () => {
  const env = await mount({ section: quiz({ state: 'waiting', index: -1, question: undefined, endsAt: undefined, open: false }) });
  assert.ok(env.slot.textContent.includes(WORDS.ready));
  assert.equal(hook(env.slot, 'reveal'), null);
  assert.equal(hook(env.slot, 'next').textContent.trim(), WORDS.first);
  await press(hook(env.slot, 'next'));
  assert.equal(asks(env, '/api/calls/41/quiz/next').length, 1);
});

test('during a question the panel counts answers and teams, never names, and reveals or ends', async () => {
  const env = await mount({ section: quiz() });
  assert.ok(env.slot.textContent.includes('Question 1 of 3'));
  assert.equal(hook(env.slot, 'answered').textContent, '4 answered · 2 of 3 teams');
  await press(hook(env.slot, 'reveal'));
  assert.equal(asks(env, '/api/calls/41/quiz/reveal').length, 1);
  await press(hook(env.slot, 'end'));
  assert.equal(asks(env, '/api/calls/41/quiz/end').length, 0, 'ending early asks first');
  await press(env.document.body.querySelector('[data-call="cancel"]'));
  assert.equal(asks(env, '/api/calls/41/quiz/end').length, 0);
  await press(hook(env.slot, 'end'));
  await press(env.document.body.querySelector('[data-call="confirm"]'));
  assert.equal(asks(env, '/api/calls/41/quiz/end').length, 1);
});

test('the time left counts down from the server\'s clock and warns in the last ten seconds', async () => {
  const env = await mount({ section: quiz() });
  const clock = hook(env.slot, 'left');
  assert.equal(clock.textContent, '0:20 left');
  await env.timers.advance(11_000);
  assert.equal(clock.textContent, '0:09 left');
  assert.ok(clock.classList.contains('ocs__countdown--warn'));
  await env.timers.advance(10_000);
  assert.equal(clock.textContent, WORDS.time_up);
});

test('a page whose clock runs behind the server\'s still shows the time the server gives', async () => {
  const env = await mount({ section: quiz(), serverOffset: 5000 });
  assert.equal(hook(env.slot, 'left').textContent, '0:15 left');
});

test('after the reveal Next goes on; on the last question it shows team totals', async () => {
  const env = await mount({ section: quiz({ state: 'revealed', open: false, reveal: { answer: 1, counts: [1, 3, 0, 0] } }) });
  assert.equal(hook(env.slot, 'reveal'), null);
  assert.equal(hook(env.slot, 'next').textContent.trim(), WORDS.next);
  await env.setSection(quiz({ index: 2, state: 'revealed', open: false, reveal: { answer: 0, counts: [2, 1, 0, 0] } }));
  assert.equal(hook(env.slot, 'next').textContent.trim(), WORDS.totals);
});

test('the time left and the "answer shown" pill sit in a line of their own, at their own width', async () => {
  // Straight in the panel's stack, a flex column, they stretched into bars across the panel.
  const env = await mount({ section: quiz() });
  assert.equal(hook(env.slot, 'left').parentNode.tagName, 'P');
  await env.setSection(quiz({ state: 'revealed', open: false, reveal: { answer: 1, counts: [1, 3, 0, 0] } }));
  const pill = env.slot.querySelector('.ocs__status-pill');
  assert.equal(pill.textContent, WORDS.revealed);
  assert.equal(pill.parentNode.tagName, 'P');
});

test('once ended, the panel says the totals are on the TV, and then offers the sets again', async () => {
  const env = await mount({ section: quiz({ state: 'ended', question: undefined, teams: [{ name: 'Team 1', points: 3 }] }) });
  assert.ok(env.slot.textContent.includes(WORDS.ended));
  assert.equal(hook(env.slot, 'next'), null);
  assert.ok(!env.slot.textContent.includes('Team 1'), 'the TV shows the totals; the panel names nobody');
  await env.setSection(null);
  assert.equal(env.slot.querySelectorAll('[data-set]').length, 2);
});

test('Spring\'s refusal is said in words', async () => {
  const env = await mount({ routes: spring({ step: () => answer(409, { reason: 'QUIZ_NOT_APPROVED' }) }) });
  await press(env.slot.querySelector('[data-quiz="start"]'));
  assert.equal(hook(env.slot, 'status').textContent, readRegistry().reasons.find((item) => item.id === 'QUIZ_NOT_APPROVED').entry.text);
});

test('set titles from Spring show as text, never as markup', async () => {
  const env = await mount({ routes: spring({ sets: [{ ...SETS[0], title: '<img src=x onerror=alert(1)>' }] }) });
  assert.equal(env.slot.querySelectorAll('img').length, 0);
  assert.equal(env.slot.querySelector('.ocs__file-name').textContent, '<img src=x onerror=alert(1)>');
});

test('mount loads the sets, and destroy stops the clock and empties the slot', async () => {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  const scripted = scriptedFetch(CONFIG.javaURI, spring());
  const timers = new ManualTimers(NOW);
  const panel = QuizPanel.mount(slot, {
    baseurl: '', origin: '', api: new CallsApi({ javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, fetch: scripted.fetch }),
    room: { id: 41, contextType: 'COURSE', contextKey: 'CSA' }, strings, motion: kit, entry: ENTRY, text: WORDS,
    state: { get: () => ({ quiz: quiz() }), section: () => quiz(), subscribe: () => () => {}, serverOffset: 0 }, reasonWords: () => '',
  }, { timers });
  await flush(10);
  assert.ok(timers.waiting > 0, 'the clock ticks during a question');
  panel.destroy();
  assert.equal(timers.waiting, 0);
  assert.equal(slot.childNodes.length, 0);
});

test('the registry lists the panel for moderators in class calls, on both call setups', () => {
  assert.equal(ENTRY.audience, 'moderators');
  assert.equal(ENTRY.media, 'any');
  assert.deepEqual(ENTRY.contexts, ['COURSE']);
  assert.equal(ENTRY.class, 'QuizPanel');
});
