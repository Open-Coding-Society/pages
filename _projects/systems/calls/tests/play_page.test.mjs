// PlayPage (/calls/play/?course=CSA): a student's phone answers the question on the room TV. It finds
// the class's call, reads the quiz through the kit's Poller with the last ETag (a 304 changes
// nothing), and answers once per question on a pad of lettered, shaped keys, by touch or by keys 1-4
// and A-D. The first answer stands, so the pad locks. It shows the right answer after the reveal and
// team totals at the end, never anyone's name. Text from Spring shows as text.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import * as kit from '../../../../assets/js/motion/index.js';
import { fakeEvent, installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { PlayPage } from '../js/play-page.js';
import { flush } from './fake-mesh.mjs';
import { CONFIG, answer, readRegistry, readStrings, scriptedFetch } from './helpers.mjs';
import { ManualTimers } from './stage-helpers.mjs';

const WORDS = JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e', 'puts JSON.generate(YAML.load_file(ARGV[0]))',
  fileURLToPath(new URL('../data/quiz.yml', import.meta.url))], { encoding: 'utf8', env: { ...process.env, LANG: 'en_US.UTF-8' } }));
const P = WORDS.play;
const strings = readStrings();
const NOW = '2026-12-17T18:00:00Z';
const at = (seconds) => new Date(Date.parse(NOW) + seconds * 1000).toISOString();
const ME = { id: 3, uid: 'callstudent1', name: 'Ada Lovelace', roles: [{ name: 'ROLE_USER' }, { name: 'ROLE_STUDENT' }] };
const CALL = { id: 41, title: 'AP CSA', contextType: 'COURSE', count: 12, oneOnOne: false };
const QUESTION = { text: 'What is scores.length?', code: 'int[] scores = new int[5];', choices: ['4', '5', '6', 'It depends'], seconds: 20 };
const view = (over = {}) => ({
  pollMs: 1500, serverTime: NOW, state: 'question', callId: 41, title: 'Arrays warm-up', count: 3, index: 0, team: 'Team 2',
  question: QUESTION, endsAt: at(20), open: true, mine: {}, etag: '"quiz-1-3-1-x"', ...over,
});

function spring({ me = ME, groups = [{ id: 11, name: 'CSA' }], live = [CALL], quiz = view(), answerWith = null } = {}) {
  const state = { live, quiz };
  const route = (method, path, call) => {
    if (method === 'GET' && path === '/api/person/get') return me ? answer(200, me) : answer(401, {});
    if (method === 'GET' && path === '/api/calls/settings') return answer(200, { media: 'galene', features: { 'quiz.poll-ms': 1500 } });
    if (method === 'GET' && path === `/api/groups/person/${me?.id}`) return answer(200, groups);
    if (method === 'GET' && path.startsWith('/api/calls/live?course=')) return answer(200, state.live);
    if (method === 'GET' && path === '/api/calls/41/quiz') {
      if (typeof state.quiz === 'function') return state.quiz(call);
      if (call.init.headers?.['If-None-Match'] === state.quiz.etag) return answer(304);
      return answer(200, state.quiz);
    }
    if (method === 'POST' && path === '/api/calls/41/quiz/answer') return answerWith ? answerWith(call) : answer(200, { index: call.body.index, choice: call.body.choice });
    return answer(404, { reason: 'CALL_NOT_FOUND' });
  };
  return { route, state };
}

async function open({ routes = spring(), search = '?course=CSA', springEnabled = true } = {}) {
  const { document } = installFakeDom();
  const root = document.createElement('main');
  document.body.appendChild(root);
  const scripted = scriptedFetch(CONFIG.javaURI, routes.route);
  const timers = new ManualTimers(NOW);
  const taps = [];
  const motion = { ...kit, Haptics: { tap: () => { taps.push('tap'); return true; } } };
  const page = new PlayPage({
    root, strings, words: WORDS, config: { ...CONFIG, springEnabled }, motion,
    registry: { reasons: readRegistry().reasons }, search, fetch: scripted.fetch, timers, random: () => 0, document,
  });
  await page.begin();
  await flush(10);
  return { page, root, document, timers, taps, calls: scripted.calls, state: routes.state };
}

const hook = (root, name) => root.querySelector(`[data-quiz="${name}"]`);
const keys = (root) => root.querySelectorAll('.ocs__pad-key');
const reads = (env) => env.calls.filter((call) => call.method === 'GET' && call.path === '/api/calls/41/quiz');
const answers = (env) => env.calls.filter((call) => call.method === 'POST' && call.path === '/api/calls/41/quiz/answer');
async function press(element) {
  assert.ok(element, 'the key is on the page');
  element.click();
  await flush(10);
}
async function key(env, name, extra = {}) {
  env.document.dispatchEvent(fakeEvent('keydown', { key: name, target: env.document.body, ...extra }));
  await flush(10);
}

test('a Flask-only site sends nothing', async () => {
  const env = await open({ springEnabled: false });
  assert.equal(env.calls.length, 0);
  assert.ok(env.root.textContent.includes(strings.text.turned_off));
});

test('signed out, the page asks to sign in and reads nothing else', async () => {
  const env = await open({ routes: spring({ me: null }) });
  assert.ok(env.root.textContent.includes(P.signed_out));
  assert.equal(env.root.querySelector('a.ocs__btn').getAttribute('href'), '/login');
  assert.deepEqual(env.calls.map((call) => call.path), ['/api/person/get']);
});

test('the page title is an h2', async () => {
  const env = await open();
  assert.equal(env.root.querySelector('h2').textContent, P.page_title);
  assert.equal(env.root.querySelectorAll('h1').length, 0);
});

test('with no class call yet it says so, asks again on its own, and plays once the call starts', async () => {
  const routes = spring({ live: [] });
  const env = await open({ routes });
  assert.equal(env.page.state, 'finding');
  assert.ok(env.root.textContent.includes(P.no_call));
  assert.equal(reads(env).length, 0);
  routes.state.live = [{ id: 7, title: 'Office hours', contextType: 'GROUP', count: 2, oneOnOne: false }, CALL];
  await env.timers.advance(10_000);
  assert.equal(env.page.state, 'playing');
  assert.equal(reads(env).length, 1);
  assert.ok(env.root.textContent.includes('Question 1 of 3'));
});

test('with no quiz running the phone says one will show up', async () => {
  const env = await open({ routes: spring({ quiz: { pollMs: 1500, serverTime: NOW, state: 'none', etag: '"quiz-none"' } }) });
  assert.ok(env.root.textContent.includes(P.none));
  assert.equal(keys(env.root).length, 0);
});

test('a question shows its words, its code and a pad of lettered, shaped keys with the time left', async () => {
  const env = await open();
  assert.ok(env.root.textContent.includes('Question 1 of 3'));
  assert.equal(hook(env.root, 'text').textContent, QUESTION.text);
  const code = env.root.querySelector('code');
  assert.equal(code.textContent, QUESTION.code);
  assert.equal(code.parentNode.tagName, 'PRE');
  assert.equal(hook(env.root, 'team').textContent, 'Your team: Team 2');
  const pad = env.root.querySelector('ul.ocs__pad');
  assert.ok(pad);
  const all = keys(env.root);
  assert.deepEqual(all.map((button) => button.querySelector('b').textContent), ['A', 'B', 'C', 'D']);
  // fa-fw: the shapes take one width, so the letters line up one under another.
  assert.deepEqual(all.map((button) => button.querySelector('i').className), ['fas fa-fw fa-play', 'fas fa-fw fa-diamond', 'fas fa-fw fa-circle', 'fas fa-fw fa-square']);
  assert.equal(all[1].getAttribute('aria-label'), 'Answer B: 5');
  assert.ok(all.every((button) => button.classList.contains('ocs__btn--press') && button.getAttribute('aria-pressed') === 'false'));
  assert.equal(hook(env.root, 'left').textContent, '0:20 left');
  assert.equal(hook(env.root, 'left').parentNode.tagName, 'P', 'the time left keeps its own width in the card\'s stack');
});

test('the phone\'s keys sit one under another, so a word or a line of code fits on its key, and stay put from question to question', async () => {
  const routes = spring();
  const env = await open({ routes });
  // Two across, a 390px phone leaves about four letters a line beside the shape and the letter, so
  // "It depends on the values" or grid[r].length - 1 ran out of its key. The TV keeps two across.
  assert.ok(env.root.querySelector('ul.ocs__pad').classList.contains('ocs__pad--column'));
  routes.state.quiz = view({ index: 1, etag: '"quiz-1-5-1-x"', question: { text: 'Next one?', choices: ['4', '5'], seconds: 20 } });
  await env.timers.advance(1500);
  assert.equal(keys(env.root).length, 2);
  assert.ok(env.root.querySelector('ul.ocs__pad').classList.contains('ocs__pad--column'), 'short answers keep the same layout');
});

test('a tap answers once: a buzz, the answer to Spring, and the pad locks on it', async () => {
  const env = await open();
  await press(keys(env.root)[1]);
  assert.deepEqual(env.taps, ['tap']);
  assert.deepEqual(answers(env).map((call) => call.body), [{ index: 0, choice: 1 }]);
  assert.ok(env.root.querySelector('.ocs__pad').classList.contains('ocs__pad--locked'));
  assert.deepEqual(keys(env.root).map((button) => button.getAttribute('aria-pressed')), ['false', 'true', 'false', 'false']);
  assert.ok(env.root.textContent.includes(P.sent));
  await press(keys(env.root)[2]);
  assert.equal(answers(env).length, 1, 'the first answer stands');
});

test('keys 1 to 4 and A to D answer too, but not with a modifier held', async () => {
  const byNumber = await open();
  await key(byNumber, 'c', { ctrlKey: true });
  assert.equal(answers(byNumber).length, 0);
  await key(byNumber, '3');
  assert.deepEqual(answers(byNumber).map((call) => call.body.choice), [2]);
  const byLetter = await open();
  await key(byLetter, 'D');
  assert.deepEqual(answers(byLetter).map((call) => call.body.choice), [3]);
});

test('the phone asks with the last ETag, and a 304 leaves the pad as it is', async () => {
  const env = await open();
  const pad = env.root.querySelector('.ocs__pad');
  await env.timers.advance(1500);
  const [, second] = reads(env);
  assert.equal(second.init.headers['If-None-Match'], '"quiz-1-3-1-x"');
  assert.equal(env.root.querySelector('.ocs__pad'), pad, 'nothing was drawn again');
  await env.timers.advance(1500);
  assert.equal(reads(env).length, 3, 'a 304 keeps the usual wait');
});

test('a busy Spring makes the phone wait longer before it asks again', async () => {
  const routes = spring();
  const env = await open({ routes });
  routes.state.quiz = () => answer(429, { reason: 'RATE_LIMITED' });
  await env.timers.advance(1500);
  assert.equal(reads(env).length, 2);
  await env.timers.advance(1500);
  assert.equal(reads(env).length, 2, 'it waits twice as long');
  await env.timers.advance(1500);
  assert.equal(reads(env).length, 3);
});

test('a new question redraws the pad unlocked', async () => {
  const routes = spring();
  const env = await open({ routes });
  await press(keys(env.root)[0]);
  routes.state.quiz = view({ index: 1, etag: '"quiz-1-5-1-x"', question: { text: 'Next one?', choices: ['yes', 'no'], seconds: 20 } });
  await env.timers.advance(1500);
  assert.ok(env.root.textContent.includes('Question 2 of 3'));
  assert.equal(keys(env.root).length, 2);
  assert.ok(!env.root.querySelector('.ocs__pad').classList.contains('ocs__pad--locked'));
});

test('an answer still on its way when the next question comes doesn\'t hold the new pad', async () => {
  let slow = true;
  const routes = spring({ answerWith: (call) => (slow ? new Promise(() => {}) : answer(200, { index: call.body.index, choice: call.body.choice })) });
  const env = await open({ routes });
  await press(keys(env.root)[0]);
  assert.ok(env.root.textContent.includes(P.sending));
  slow = false;
  routes.state.quiz = view({ index: 1, etag: '"quiz-1-5-1-x"' });
  await env.timers.advance(1500);
  assert.ok(keys(env.root).every((button) => button.getAttribute('aria-pressed') === 'false'));
  await press(keys(env.root)[3]);
  assert.deepEqual(answers(env).map((call) => call.body), [{ index: 0, choice: 0 }, { index: 1, choice: 3 }]);
});

test('after the reveal the right key is marked and the phone says how its answer did', async () => {
  const right = await open({ routes: spring({ quiz: view({ state: 'revealed', open: false, mine: { choice: 1 }, reveal: { answer: 1, counts: [2, 9, 1, 0] }, answered: 12 }) }) });
  const marked = keys(right.root).filter((button) => button.classList.contains('ocs__pad-key--right'));
  assert.equal(marked.length, 1);
  assert.equal(marked[0].querySelector('b').textContent, 'B');
  assert.equal(marked[0].getAttribute('aria-label'), `Answer B: 5, ${P.right}`);
  assert.equal(marked[0].getAttribute('aria-pressed'), 'true');
  assert.ok(right.root.textContent.includes(P.you_right));
  assert.equal(hook(right.root, 'left').parentNode.hidden, true, 'the time left goes, line and all');
  const wrong = await open({ routes: spring({ quiz: view({ state: 'revealed', open: false, mine: { choice: 0 }, reveal: { answer: 1, counts: [2, 9, 1, 0] } }) }) });
  assert.ok(wrong.root.textContent.includes('Not this time. The right answer is B.'));
  const missed = await open({ routes: spring({ quiz: view({ state: 'revealed', open: false, mine: {}, reveal: { answer: 1, counts: [2, 9, 1, 0] } }) }) });
  assert.ok(missed.root.textContent.includes(P.missed));
  await press(keys(missed.root)[1]);
  assert.equal(answers(missed).length, 0, 'a revealed question takes no answer');
});

test('when time is up the keys step back and a tap sends nothing', async () => {
  const env = await open({ routes: spring({ quiz: view({ open: false }) }) });
  assert.ok(keys(env.root).every((button) => button.getAttribute('aria-disabled') === 'true'));
  assert.ok(env.root.textContent.includes(P.closed));
  await press(keys(env.root)[0]);
  assert.equal(answers(env).length, 0);
});

test('the time left counts down on the server\'s clock and the pad closes at zero', async () => {
  const env = await open({ routes: spring({ quiz: view({ serverTime: at(5) }) }) });
  assert.equal(hook(env.root, 'left').textContent, '0:15 left', 'this phone runs 5 s behind the server');
  await env.timers.advance(15_000);
  assert.equal(hook(env.root, 'left').textContent, P.time_up);
  assert.ok(keys(env.root).every((button) => button.getAttribute('aria-disabled') === 'true'));
});

test('Spring\'s "time\'s up" closes the pad; a lost answer can be tried again', async () => {
  const closed = await open({ routes: spring({ answerWith: () => answer(409, { reason: 'QUIZ_CLOSED' }) }) });
  await press(keys(closed.root)[0]);
  assert.ok(closed.root.textContent.includes(P.closed));
  assert.ok(keys(closed.root).every((button) => button.getAttribute('aria-disabled') === 'true'));
  const lost = await open({ routes: spring({ answerWith: () => { throw new Error('offline'); } }) });
  await press(keys(lost.root)[2]);
  assert.ok(lost.root.textContent.includes(P.not_sent));
  assert.ok(!lost.root.querySelector('.ocs__pad').classList.contains('ocs__pad--locked'));
  assert.ok(keys(lost.root).every((button) => button.getAttribute('aria-pressed') === 'false'));
});

test('at the end the phone shows team totals, and never anyone\'s name', async () => {
  const env = await open({ routes: spring({ quiz: view({ state: 'ended', question: undefined, endsAt: undefined, open: undefined, mine: undefined, teams: [{ name: 'Team 2', points: 3 }, { name: 'Team 1', points: 1 }] }) }) });
  assert.ok(env.root.textContent.includes(P.ended));
  const items = env.root.querySelectorAll('.ocs__readout-item');
  assert.deepEqual(items.map((item) => [item.querySelector('dt').textContent, item.querySelector('dd').textContent]), [['Team 2', '3 points'], ['Team 1', '1 point']]);
  assert.ok(!env.root.textContent.includes('Ada'), 'the person\'s own name is never shown');
});

test('questions, choices and team names from Spring show as text, never as markup', async () => {
  const env = await open({ routes: spring({ quiz: view({ team: '<i>t</i>', question: { text: '<img src=x onerror=alert(1)>', code: '<script>x</script>', choices: ['<b>bold</b>', 'b'], seconds: 20 } }) }) });
  assert.equal(env.root.querySelectorAll('img').length + env.root.querySelectorAll('script').length, 0);
  assert.equal(hook(env.root, 'text').textContent, '<img src=x onerror=alert(1)>');
  assert.ok(keys(env.root)[0].textContent.includes('<b>bold</b>'));
});

test('without a class in the address, a student in one class plays it; in several, the page asks which', async () => {
  const one = await open({ search: '' });
  assert.equal(one.page.state, 'playing');
  const several = await open({ search: '', routes: spring({ groups: [{ id: 11, name: 'CSA' }, { id: 13, name: 'CSP' }] }) });
  assert.equal(several.page.state, 'pick');
  assert.deepEqual(several.root.querySelectorAll('a[data-quiz="class"]').map((link) => link.getAttribute('href')), ['?course=CSA', '?course=CSP']);
});

test('when the class call ends, the phone goes back to waiting for one', async () => {
  const routes = spring();
  const env = await open({ routes });
  routes.state.quiz = () => answer(404, { reason: 'CALL_NOT_FOUND' });
  routes.state.live = [];
  await env.timers.advance(1500);
  assert.equal(env.page.state, 'finding');
  assert.ok(env.root.textContent.includes(P.no_call));
});

test('destroy stops asking and lets go of the keys', async () => {
  const env = await open();
  env.page.destroy();
  assert.equal(env.timers.waiting, 0);
  await key(env, '1');
  assert.equal(answers(env).length, 0);
});
