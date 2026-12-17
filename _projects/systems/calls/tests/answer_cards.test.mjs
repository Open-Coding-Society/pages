// Answer cards (/calls/cards/?course=CSA and its print view /calls/cards/print/): a teacher gives
// each student a card number from the class list (no mentors, no emails), saves them, prints the
// cards, and reads the room with the scanner. Students get one line. The print view draws the cards
// with no request at all: a number, a letter on each edge, and a code of OCS1:<class>:<card>.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import * as kit from '../../../../assets/js/motion/index.js';
import { fakeEvent, installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { AnswerCardSheet } from '../js/answer-card-sheet.js';
import { AnswerCardsPage } from '../js/answer-cards.js';
import { flush } from './fake-mesh.mjs';
import { CONFIG, answer, readRegistry, readStrings, scriptedFetch } from './helpers.mjs';
import { ManualTimers } from './stage-helpers.mjs';

const WORDS = JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e', 'puts JSON.generate(YAML.load_file(ARGV[0]))',
  fileURLToPath(new URL('../data/quiz.yml', import.meta.url))], { encoding: 'utf8', env: { ...process.env, LANG: 'en_US.UTF-8' } }));
const C = WORDS.cards;
const strings = readStrings();
const NOW = '2026-12-17T18:00:00Z';
const TEACHER = { id: 1, uid: 'callteacher', name: 'Ms. Lopez', roles: [{ name: 'ROLE_USER' }, { name: 'ROLE_TEACHER' }] };
const STUDENT = { id: 3, uid: 'callstudent1', name: 'Ada', roles: [{ name: 'ROLE_USER' }, { name: 'ROLE_STUDENT' }] };
const GROUPS = [{ id: 11, name: 'CSA', members: [
  { id: 1, uid: 'callteacher', name: 'Ms. Lopez', email: 'lopez@example.com' },
  { id: 4, uid: 'callstudent2', name: 'Grace', email: 'grace@example.com' },
  { id: 3, uid: 'callstudent1', name: 'Ada', email: 'ada@example.com' },
  { id: 8, uid: 'callmentor', name: 'Mentor Max', email: 'max@example.com', mentor: true },
] }];

const CALL = { id: 41, title: 'AP CSA', contextType: 'COURSE', count: 12, oneOnOne: false };
const QUESTION = { pollMs: 1500, serverTime: NOW, state: 'question', title: 'Arrays warm-up', count: 3, index: 0,
  question: { text: 'Pick one', choices: ['a', 'b', 'c', 'd'], seconds: 20 }, endsAt: NOW, open: true, mine: {}, etag: '"quiz-1-1-1-x"' };

function spring({ me = TEACHER, groups = GROUPS, cards = [{ card: 1, uid: 'callstudent1', name: 'Ada' }], save = null, live = [], view = QUESTION } = {}) {
  return (method, path, call) => {
    if (method === 'GET' && path === '/api/person/get') return me ? answer(200, me) : answer(401, {});
    if (method === 'GET' && path === '/api/groups/search?name=CSA') return answer(200, groups);
    if (method === 'GET' && path === '/api/calls/quiz/cards?course=CSA') return answer(200, { course: 'CSA', cards });
    if (method === 'PUT' && path === '/api/calls/quiz/cards') {
      if (save) return save(call);
      const names = { callstudent1: 'Ada', callstudent2: 'Grace' };
      return answer(200, { course: 'CSA', cards: call.body.assignments.map((each) => ({ ...each, name: names[each.uid] })) });
    }
    if (method === 'GET' && path === '/api/calls/live?course=CSA') return answer(200, live);
    if (method === 'GET' && path === '/api/calls/41/quiz') return answer(200, view);
    return answer(404, { reason: 'CALL_NOT_FOUND' });
  };
}

async function open({ routes = spring(), search = '?course=CSA', springEnabled = true } = {}) {
  const { document } = installFakeDom();
  const root = document.createElement('div');
  document.body.appendChild(root);
  const scripted = scriptedFetch(CONFIG.javaURI, routes);
  const page = new AnswerCardsPage({
    root, strings, words: WORDS, config: { ...CONFIG, springEnabled }, motion: kit, registry: { reasons: readRegistry().reasons },
    search, fetch: scripted.fetch, timers: new ManualTimers(NOW), random: () => 0, document, browser: {},
  });
  await page.begin();
  await flush(10);
  return { page, root, document, calls: scripted.calls };
}

const hook = (root, name) => root.querySelector(`[data-quiz="${name}"]`);
const holder = (root, uid) => root.querySelector(`[data-uid="${uid}"]`);
const numberOf = (root, uid) => holder(root, uid).querySelector('[data-quiz="card-number"]');
const puts = (env) => env.calls.filter((call) => call.method === 'PUT');
async function press(element) {
  assert.ok(element, 'the control is on the page');
  element.click();
  await flush(10);
}

test('a Flask-only site sends nothing', async () => {
  const env = await open({ springEnabled: false });
  assert.equal(env.calls.length, 0);
  assert.ok(env.root.textContent.includes(strings.text.turned_off));
});

test('signed out, the page asks to sign in', async () => {
  const env = await open({ routes: spring({ me: null }) });
  assert.ok(env.root.textContent.includes(C.signed_out));
  assert.deepEqual(env.calls.map((call) => call.path), ['/api/person/get']);
});

test('a student gets one line and the page asks Spring for nothing else', async () => {
  const env = await open({ routes: spring({ me: STUDENT }) });
  assert.ok(env.root.textContent.includes(C.staff_only));
  assert.deepEqual(env.calls.map((call) => call.path), ['/api/person/get']);
});

test('the class list is the class\'s students with their saved cards: no teacher, no mentor, no emails', async () => {
  const env = await open();
  assert.ok(holder(env.root, 'callstudent1'));
  assert.ok(holder(env.root, 'callstudent2'));
  assert.equal(holder(env.root, 'callteacher'), null);
  assert.equal(holder(env.root, 'callmentor'), null);
  assert.ok(!env.root.textContent.includes('@example.com'));
  assert.equal(numberOf(env.root, 'callstudent1').value, '1');
  assert.equal(numberOf(env.root, 'callstudent2').value, '');
  assert.equal(numberOf(env.root, 'callstudent2').getAttribute('aria-label'), 'Card for Grace');
});

test('Number them in order fills 1, 2 by name, and Save sends the cards to Spring', async () => {
  const env = await open({ routes: spring({ live: [CALL] }) });
  assert.ok(env.root.querySelector('[data-card="1"]'), 'the reader has a row for each saved card');
  assert.equal(env.root.querySelector('[data-card="2"]'), null);
  await press(hook(env.root, 'in-order'));
  assert.equal(numberOf(env.root, 'callstudent1').value, '1');
  assert.equal(numberOf(env.root, 'callstudent2').value, '2');
  await press(hook(env.root, 'save-cards'));
  assert.deepEqual(puts(env).map((call) => call.body), [{ course: 'CSA', assignments: [{ card: 1, uid: 'callstudent1' }, { card: 2, uid: 'callstudent2' }] }]);
  assert.ok(env.root.querySelector('[data-card="2"]'), 'the reader has a row for the new card');
});

test('a student left without a number gets no card', async () => {
  const env = await open();
  await press(hook(env.root, 'save-cards'));
  assert.deepEqual(puts(env).map((call) => call.body), [{ course: 'CSA', assignments: [{ card: 1, uid: 'callstudent1' }] }]);
  assert.equal(hook(env.root, 'holders-status').textContent, C.saved);
});

test('two students on one card, or a number past 99, is caught on its field before Spring sees it', async () => {
  const env = await open();
  numberOf(env.root, 'callstudent2').value = '1';
  await press(hook(env.root, 'save-cards'));
  assert.equal(puts(env).length, 0);
  assert.equal(numberOf(env.root, 'callstudent2').getAttribute('aria-invalid'), 'true');
  assert.ok(env.root.textContent.includes('Another student has card 1.'));
  numberOf(env.root, 'callstudent2').value = '120';
  await press(hook(env.root, 'save-cards'));
  assert.equal(puts(env).length, 0);
  assert.ok(env.root.textContent.includes(C.out_of_range));
});

test('Spring\'s refusal is said in words', async () => {
  const env = await open({ routes: spring({ save: () => answer(400, { reason: 'CARDS_NOT_VALID' }) }) });
  await press(hook(env.root, 'save-cards'));
  assert.equal(hook(env.root, 'holders-status').textContent, readRegistry().reasons.find((item) => item.id === 'CARDS_NOT_VALID').entry.text);
});

test('the print link opens the cards for this class, as many as asked', async () => {
  const env = await open();
  const link = hook(env.root, 'open-print');
  assert.equal(link.getAttribute('href'), '/calls/cards/print/?course=CSA&count=30');
  const count = hook(env.root, 'how-many');
  count.value = '34';
  count.dispatchEvent(fakeEvent('input'));
  assert.equal(link.getAttribute('href'), '/calls/cards/print/?course=CSA&count=34');
  const many = await open({ routes: spring({ cards: [{ card: 34, uid: 'callstudent1', name: 'Ada' }] }) });
  assert.equal(hook(many.root, 'open-print').getAttribute('href'), '/calls/cards/print/?course=CSA&count=34', 'enough cards for the highest number given out');
});

test('saving a card past the print count raises the count to cover it', async () => {
  const env = await open({ routes: spring({ save: () => answer(200, { course: 'CSA', cards: [{ card: 34, uid: 'callstudent1', name: 'Ada' }] }) }) });
  await press(hook(env.root, 'save-cards'));
  assert.equal(hook(env.root, 'open-print').getAttribute('href'), '/calls/cards/print/?course=CSA&count=34');
});

test('students\' names show as text, never as markup', async () => {
  const groups = [{ id: 11, name: 'CSA', members: [{ id: 4, uid: 'x', name: '<img src=x onerror=alert(1)>' }] }];
  const env = await open({ routes: spring({ groups, cards: [] }) });
  assert.equal(env.root.querySelectorAll('img').length, 0);
  assert.equal(holder(env.root, 'x').querySelector('.ocs__file-name').textContent, '<img src=x onerror=alert(1)>');
});

// ---- the print view ----

function sheet({ search = '?course=CSA' } = {}) {
  const { document, window } = installFakeDom();
  const root = document.createElement('main');
  document.body.appendChild(root);
  const printed = [];
  const listeners = new Map();
  const browser = {
    print: () => printed.push('print'),
    addEventListener: (type, fn) => listeners.set(type, fn),
    removeEventListener: (type) => listeners.delete(type),
  };
  const loadQr = async () => (text, label) => {
    const svg = document.createElement('svg');
    svg.setAttribute('aria-label', label);
    svg.dataset.text = text;
    return svg;
  };
  const page = new AnswerCardSheet({ root, words: WORDS, config: { ...CONFIG }, search, loadQr, browser });
  return { page, root, printed, listeners, window };
}

const cards = (root) => root.querySelectorAll('article.ocs__print-card');

test('the print view draws thirty cards by default: a number, a letter on each edge and the card\'s code', async () => {
  const env = sheet();
  await env.page.begin();
  await flush(10);
  assert.equal(env.root.querySelector('h2').textContent, 'Answer cards · CSA');
  const all = cards(env.root);
  assert.equal(all.length, 30);
  const twelve = all[11];
  assert.ok(twelve.classList.contains('ocs__print-card--answer'));
  assert.equal(twelve.querySelector('.ocs__print-card-number').textContent, '12');
  assert.deepEqual(['top', 'right', 'bottom', 'left'].map((edge) => twelve.querySelector(`i.ocs__print-edge--${edge}`).textContent), ['A', 'B', 'C', 'D']);
  assert.equal(twelve.getAttribute('aria-label'), 'Answer card 12');
  assert.equal(twelve.querySelector('figure.ocs__qr').dataset.code, 'OCS1:CSA:12');
  assert.equal(twelve.querySelector('svg').dataset.text, 'OCS1:CSA:12');
});

test('the print view takes a count from 1 to 99, and says what to do without a class', async () => {
  const more = sheet({ search: '?course=CSA&count=34' });
  await more.page.begin();
  assert.equal(cards(more.root).length, 34);
  const capped = sheet({ search: '?course=CSA&count=500' });
  await capped.page.begin();
  assert.equal(cards(capped.root).length, 99);
  const none = sheet({ search: '' });
  await none.page.begin();
  assert.equal(cards(none.root).length, 0);
  assert.ok(none.root.textContent.includes(C.print_no_class));
});

test('Print prints, and the page\'s own words step out of the way on paper', async () => {
  const env = sheet();
  await env.page.begin();
  await press(hook(env.root, 'print'));
  assert.deepEqual(env.printed, ['print']);
  const header = hook(env.root, 'print-header');
  env.listeners.get('beforeprint')();
  assert.equal(header.hidden, true);
  env.listeners.get('afterprint')();
  assert.equal(header.hidden, false);
});
