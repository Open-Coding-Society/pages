// Match night (js/match-night.js, js/match-ranking.js) on the Messages fake DOM: ranking with Move up,
// Move down, Add, Remove and drag, the announcement a screen reader hears, saving a sheet, a student
// ranking for their team, and a teacher's proposal and confirm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDom, fakeEvent, settle } from '../../messages/tests/fake-dom.mjs';
import { MatchRanking } from '../js/match-ranking.js';
import { MatchNight } from '../js/match-night.js';

const WORDS = (() => {
  const words = {};
  let nested = null;
  readFileSync(new URL('../data/match_night.yml', import.meta.url), 'utf8').split('\n').forEach(line => {
    const top = line.match(/^([a-z_]+):\s*(.*)$/);
    if (top) {
      nested = top[2] === '' ? top[1] : null;
      words[top[1]] = nested ? {} : top[2].replace(/^'(.*)'$/, '$1');
      return;
    }
    const inner = line.match(/^ {2}([A-Za-z_]+):\s*(.*)$/);
    if (inner && nested) words[nested][inner[1]] = inner[2].replace(/^'(.*)'$/, '$1');
  });
  return words;
})();
const EVIL = '<img src=x onerror=alert(1)>';
const TEAMS = [{ key: '/capstone/nova/', label: 'Team Nova' }, { key: '/capstone/comet/', label: 'Team Comet' }, { key: '/capstone/orbit/', label: 'Team Orbit' }];
const click = (el, props = {}) => el.dispatchEvent(fakeEvent('click', { target: el, ...props }));
const rowButton = (row, action) => row.querySelectorAll('button').find(button => button.dataset.action === action);

function ranking(options = {}) {
  installFakeDom();
  const root = document.createElement('div');
  document.body.append(root);
  const flips = [];
  const changes = [];
  const motion = { Motion: { flip: (container, mutate) => { flips.push(container); mutate((node, before) => container.insertBefore(node, before)); } } };
  const list = new MatchRanking({ root, items: TEAMS, ranked: options.ranked ?? [], max: options.max ?? 10, words: WORDS, motion, onChange: value => changes.push(value) });
  list.render();
  return { root, list, flips, changes };
}

const rankedRows = root => root.querySelector('[data-list="ranked"]').querySelectorAll('.ocs__board-row');

// The fake DOM answers querySelectorAll and children with arrays. A browser gives a NodeList (forEach,
// item, iteration, no map or find) and an HTMLCollection (not even forEach), so a module that calls an
// array method on one works in the tests and throws on the page. asBrowser runs an action with them.
function asBrowser(action) {
  const proto = Object.getPrototypeOf(document.createElement('div'));
  const query = proto.querySelectorAll;
  let owner = proto;
  while (owner && !Object.getOwnPropertyDescriptor(owner, 'children')) owner = Object.getPrototypeOf(owner);
  const children = Object.getOwnPropertyDescriptor(owner, 'children');
  const like = (nodes, withForEach) => {
    const list = { length: nodes.length, item: index => nodes[index] ?? null, [Symbol.iterator]: () => nodes[Symbol.iterator]() };
    if (withForEach) list.forEach = (fn, self) => nodes.forEach(fn, self);
    nodes.forEach((node, index) => { list[index] = node; });
    return list;
  };
  proto.querySelectorAll = function querySelectorAll(selector) { return like(query.call(this, selector), true); };
  Object.defineProperty(proto, 'children', { configurable: true, get() { return like(children.get.call(this), false); } });
  try {
    return action();
  } finally {
    proto.querySelectorAll = query;
    if (owner === proto) Object.defineProperty(proto, 'children', children);
    else delete proto.children;
  }
}

test('adding and moving keep the order, and each move is announced with its new place', () => {
  const { root, list, changes } = ranking();
  const add = name => click(root.querySelector('[data-list="unranked"]').querySelectorAll('.ocs__board-row')
    .find(row => row.querySelector('.ocs__board-what').textContent === name).querySelector('button'));
  add('Team Comet');
  add('Team Nova');
  assert.deepEqual(rankedRows(root).map(row => row.querySelector('.ocs__board-time').textContent), ['1st', '2nd']);
  assert.equal(root.querySelector('[role="status"]').textContent, 'Team Nova added at 2nd');
  click(rowButton(rankedRows(root)[1], 'up'));
  assert.deepEqual(list.value(), ['/capstone/nova/', '/capstone/comet/']);
  assert.equal(root.querySelector('[role="status"]').textContent, 'Team Nova moved to 1st');
  assert.deepEqual(changes.at(-1), ['/capstone/nova/', '/capstone/comet/']);
  click(rowButton(rankedRows(root)[0], 'remove'));
  assert.deepEqual(list.value(), ['/capstone/comet/']);
  assert.equal(root.querySelector('[role="status"]').textContent, 'Team Nova removed');
});

test('a pointer move slides the rows; a keyboard move changes them at once', () => {
  const { root, flips } = ranking({ ranked: ['/capstone/nova/', '/capstone/comet/'] });
  click(rowButton(rankedRows(root)[1], 'up'), { detail: 0 });
  assert.equal(flips.length, 0, 'a key press never animates');
  click(rowButton(rankedRows(root)[1], 'up'), { detail: 1 });
  assert.equal(flips.length, 1);
});

test('the arrow keys on a row’s buttons move it at once, and the move is announced', () => {
  const { root, list, flips } = ranking({ ranked: ['/capstone/nova/', '/capstone/comet/', '/capstone/orbit/'] });
  const button = rowButton(rankedRows(root)[2], 'remove');
  const up = fakeEvent('keydown', { key: 'ArrowUp', target: button });
  button.dispatchEvent(up);
  assert.equal(up.defaultPrevented, true, 'the page doesn’t scroll');
  assert.deepEqual(list.value(), ['/capstone/nova/', '/capstone/orbit/', '/capstone/comet/']);
  assert.equal(root.querySelector('[role="status"]').textContent, 'Team Orbit moved to 2nd');
  const down = fakeEvent('keydown', { key: 'ArrowDown', target: rowButton(rankedRows(root)[1], 'remove') });
  rowButton(rankedRows(root)[1], 'remove').dispatchEvent(down);
  assert.deepEqual(list.value(), ['/capstone/nova/', '/capstone/comet/', '/capstone/orbit/']);
  assert.equal(flips.length, 0, 'a key press never animates');
  const top = fakeEvent('keydown', { key: 'ArrowUp', target: rowButton(rankedRows(root)[0], 'remove') });
  rowButton(rankedRows(root)[0], 'remove').dispatchEvent(top);
  assert.equal(top.defaultPrevented, false, 'the first row can’t go higher, so the key does what it always does');
});

test('after a move, focus stays in the moved row on a button that still works', () => {
  const { root } = ranking({ ranked: ['/capstone/nova/', '/capstone/comet/'] });
  const down = rowButton(rankedRows(root)[0], 'down');
  down.dispatchEvent(fakeEvent('keydown', { key: 'ArrowDown', target: down }));
  const focused = document.activeElement;
  assert.equal(focused.closest('li').dataset.key, '/capstone/nova/');
  assert.equal(focused.disabled, false, 'the last row’s Move down is off, so focus moves to its Move up');
  assert.equal(focused.dataset.action, 'up');
  click(focused, { detail: 0 });
  assert.equal(document.activeElement.closest('li').dataset.key, '/capstone/nova/');
  assert.equal(document.activeElement.disabled, false);
});

test('each list sits under its own title, and a move is said in the ranked list’s title row', () => {
  const { root } = ranking({ ranked: ['/capstone/nova/'] });
  const [rankedGroup, unrankedGroup] = root.children;
  const status = root.querySelector('[role="status"]');
  assert.equal(status.parentElement, rankedGroup.children[0], 'the announcement is in the title row, so an empty one takes no room');
  assert.equal(rankedGroup.children[0].children[0].textContent, WORDS.ranked);
  assert.ok(rankedGroup.querySelector('[data-list="ranked"]'));
  assert.equal(unrankedGroup.children[0].textContent, WORDS.unranked);
  assert.ok(unrankedGroup.querySelector('[data-list="unranked"]'));
});

test('every row fills the board’s four columns, so its buttons sit in the end column', () => {
  const { root } = ranking({ ranked: ['/capstone/nova/'] });
  const cells = row => [...row.children].map(cell => cell.className.split(' ').find(name => name.startsWith('ocs__board-')));
  assert.deepEqual(cells(rankedRows(root)[0]), ['ocs__board-time', 'ocs__board-what', 'ocs__board-where', 'ocs__board-end']);
  const unranked = root.querySelector('[data-list="unranked"]').querySelectorAll('.ocs__board-row')[0];
  assert.deepEqual(cells(unranked), ['ocs__board-time', 'ocs__board-what', 'ocs__board-where', 'ocs__board-end']);
});

test('a ranked row’s buttons are icons named for what they do, so a phone keeps room for the name', () => {
  const { root } = ranking({ ranked: ['/capstone/nova/', '/capstone/comet/'] });
  const row = rankedRows(root)[0];
  const named = ['up', 'down', 'remove'].map(action => rowButton(row, action));
  assert.deepEqual(named.map(button => button.textContent.trim()), ['', '', '']);
  assert.deepEqual(named.map(button => button.getAttribute('aria-label')), ['Move Team Nova up', 'Move Team Nova down', 'Remove Team Nova from your ranking']);
  assert.deepEqual(named.map(button => button.getAttribute('title')), [WORDS.move_up, WORDS.move_down, WORDS.remove]);
  const add = root.querySelector('[data-list="unranked"]').querySelector('button');
  assert.equal(add.textContent.trim(), WORDS.add, 'Add keeps its word: it is the only button in its row');
});

test('moves work on a browser’s NodeList and HTMLCollection, which have no map or find', () => {
  const { root, list } = ranking({ ranked: ['/capstone/nova/', '/capstone/comet/', '/capstone/orbit/'] });
  const down = rowButton(rankedRows(root)[0], 'down');
  asBrowser(() => click(down, { detail: 1 }));
  assert.deepEqual(list.value(), ['/capstone/comet/', '/capstone/nova/', '/capstone/orbit/'], 'a pointer move');
  const remove = rowButton(rankedRows(root)[2], 'remove');
  asBrowser(() => remove.dispatchEvent(fakeEvent('keydown', { key: 'ArrowUp', target: remove })));
  assert.deepEqual(list.value(), ['/capstone/comet/', '/capstone/orbit/', '/capstone/nova/'], 'an arrow key');
  assert.equal(document.activeElement.closest('li').dataset.key, '/capstone/orbit/', 'focus stays in the moved row');
  const rows = rankedRows(root);
  const transfer = { setData() {}, getData: () => '/capstone/nova/', effectAllowed: '', dropEffect: '' };
  asBrowser(() => {
    rows[2].dispatchEvent(fakeEvent('dragstart', { target: rows[2], dataTransfer: transfer }));
    rows[0].dispatchEvent(fakeEvent('dragover', { target: rows[0], dataTransfer: transfer }));
    rows[0].dispatchEvent(fakeEvent('drop', { target: rows[0], dataTransfer: transfer }));
  });
  assert.deepEqual(list.value(), ['/capstone/nova/', '/capstone/comet/', '/capstone/orbit/'], 'a drag');
  const first = rowButton(rankedRows(root)[0], 'remove');
  asBrowser(() => click(first));
  assert.deepEqual(list.value(), ['/capstone/comet/', '/capstone/orbit/'], 'a remove');
});

test('dragging a row onto another puts it in that place', () => {
  const { root, list } = ranking({ ranked: ['/capstone/nova/', '/capstone/comet/', '/capstone/orbit/'] });
  const rows = rankedRows(root);
  const transfer = { setData() {}, getData: () => '/capstone/orbit/', effectAllowed: '', dropEffect: '' };
  rows[2].dispatchEvent(fakeEvent('dragstart', { target: rows[2], dataTransfer: transfer }));
  const over = fakeEvent('dragover', { target: rows[0], dataTransfer: transfer });
  rows[0].dispatchEvent(over);
  assert.equal(over.defaultPrevented, true, 'a row accepts the drop');
  rows[0].dispatchEvent(fakeEvent('drop', { target: rows[0], dataTransfer: transfer }));
  assert.deepEqual(list.value(), ['/capstone/orbit/', '/capstone/nova/', '/capstone/comet/']);
  assert.equal(root.querySelector('[role="status"]').textContent, 'Team Orbit moved to 1st');
});

test('the first and last rows have no move past the end, and Add stops at the most a sheet may rank', () => {
  const { root } = ranking({ ranked: ['/capstone/nova/', '/capstone/comet/'], max: 2 });
  const rows = rankedRows(root);
  assert.equal(rowButton(rows[0], 'up').disabled, true);
  assert.equal(rowButton(rows[1], 'down').disabled, true);
  const add = root.querySelector('[data-list="unranked"]').querySelector('button');
  assert.equal(add.disabled, true);
  assert.match(root.textContent, /You can rank up to 2\./);
});

test('names are set as text', () => {
  installFakeDom();
  const root = document.createElement('div');
  const list = new MatchRanking({ root, items: [{ key: 'x', label: EVIL }], ranked: ['x'], max: 10, words: WORDS });
  list.render();
  assert.equal(root.querySelectorAll('img').length, 0);
});

// The page on a fake Spring.
function spring(person, answers = {}) {
  const sent = [];
  const fetch = async (url, init = {}) => {
    const path = url.replace('http://spring', '');
    const body = init.body ? JSON.parse(init.body) : undefined;
    sent.push([init.method ?? 'GET', path, body]);
    if (path === '/api/person/get') {
      return person ? { ok: true, status: 200, text: async () => JSON.stringify(person) } : { ok: false, status: 401, text: async () => '' };
    }
    const answer = answers[`${init.method ?? 'GET'} ${path.split('?')[0]}`];
    const value = typeof answer === 'function' ? answer(body, path) : answer;
    return { ok: true, status: 200, text: async () => JSON.stringify(value ?? {}) };
  };
  return { fetch, sent };
}

const CANDIDATES = {
  teams: [{ project: '/capstone/communication-system/', team: 'OCS Comm and Cap' }, { project: '/capstone/jarvis/', team: 'Jarvis3000' }],
  mentors: [{ uid: 'callmentor', name: 'Morgan Mentor' }, { uid: 'callmentor2', name: 'Drew Mentor' }],
  maxRanked: 10,
};

async function page(person, answers, search = '?event=demo-day') {
  installFakeDom();
  const root = document.createElement('div');
  document.body.append(root);
  const { fetch, sent } = spring(person, answers);
  await MatchNight.start({ root, javaURI: 'http://spring', fetchOptions: {}, words: WORDS, baseurl: '', search, fetchImpl: fetch });
  await settle();
  return { root, sent };
}

test('a mentor ranks teams and saves the sheet', async () => {
  const { root, sent } = await page({ id: 3, uid: 'callmentor', roles: [{ name: 'ROLE_MENTOR' }] }, {
    'GET /api/matching/demo-day/candidates': CANDIDATES,
    'GET /api/matching/demo-day/sheet': { side: 'mentor', ranking: ['/capstone/jarvis/'] },
    'PUT /api/matching/demo-day/sheet': body => ({ side: 'mentor', ranking: body.ranking, updatedAt: '2026-12-16T20:00:00Z' }),
  });
  assert.match(root.textContent, /Rank the teams you’d mentor/);
  assert.deepEqual(rankedRows(root).map(row => row.querySelector('.ocs__board-what').textContent), ['Jarvis3000']);
  const lists = root.querySelector('[data-list="ranked"]').closest('.ocs__split');
  assert.ok(lists && lists.contains(root.querySelector('[data-list="unranked"]')), 'on a wide page the two lists sit side by side (one column on a phone)');
  click(root.querySelector('[data-list="unranked"]').querySelector('button'));
  click(root.querySelector('[data-action="save"]'));
  await settle();
  assert.deepEqual(sent.find(call => call[0] === 'PUT'), ['PUT', '/api/matching/demo-day/sheet', { ranking: ['/capstone/jarvis/', '/capstone/communication-system/'] }]);
  assert.match(root.textContent, /Saved/);
  const save = root.querySelector('[data-action="save"]');
  const state = save.parentElement.querySelectorAll('[role="status"]')[0];
  assert.equal(state.textContent, WORDS.saved, 'whether the sheet is saved sits beside Save, and is heard when it changes');
});

test('a student ranks mentors for their own team', async () => {
  const { root, sent } = await page({ id: 1, uid: 'callstudent1', roles: ['ROLE_STUDENT'] }, {
    'GET /api/groups/person/1': [{ id: 12, name: 'OCS Comm and Cap' }, { id: 20, name: 'CSA' }],
    'GET /api/matching/demo-day/candidates': CANDIDATES,
    'GET /api/matching/demo-day/sheet': { side: 'team', ranking: [] },
    'PUT /api/matching/demo-day/sheet': body => ({ side: 'team', ranking: body.ranking }),
  });
  assert.match(root.textContent, /Rank the mentors for OCS Comm and Cap/);
  assert.equal(sent.find(call => call[1].startsWith('/api/matching/demo-day/sheet'))[1], '/api/matching/demo-day/sheet?project=%2Fcapstone%2Fcommunication-system%2F');
  click(root.querySelector('[data-list="unranked"]').querySelector('button'));
  click(root.querySelector('[data-action="save"]'));
  await settle();
  assert.deepEqual(sent.find(call => call[0] === 'PUT')[2], { project: '/capstone/communication-system/', ranking: ['callmentor'] });
});

test('a teacher sees the proposal with each side’s choice and confirms the pairs not yet confirmed', async () => {
  const { root, sent } = await page({ id: 4, uid: 'callteacher', roles: ['ROLE_TEACHER'] }, {
    'GET /api/matching/demo-day/candidates': CANDIDATES,
    'GET /api/matching/demo-day/proposal': { capacity: 2, pairs: [
      { project: '/capstone/communication-system/', team: 'OCS Comm and Cap', mentor: { uid: 'callmentor', name: 'Morgan Mentor' }, teamRank: 1, mentorRank: 2 },
      { project: '/capstone/jarvis/', team: 'Jarvis3000', mentor: { uid: 'callmentor', name: 'Morgan Mentor' }, teamRank: 1, mentorRank: 1 },
    ], unmatched: [], confirmed: [{ project: '/capstone/jarvis/', mentorUid: 'callmentor', status: 'approved' }] },
    'POST /api/matching/demo-day/confirm': body => ({ confirmed: body.pairs.map(pair => ({ ...pair, status: 'approved', group: 'OCS Comm and Cap' })) }),
  });
  const rows = root.querySelectorAll('.ocs__board-row');
  assert.deepEqual(rows.map(row => row.querySelector('.ocs__board-what').textContent), ['OCS Comm and Cap with Morgan Mentor', 'Jarvis3000 with Morgan Mentor'],
    'each row names the pair, in the column that has the room');
  assert.equal(rows[0].querySelector('.ocs__board-where').textContent, 'team’s 1st choice · mentor’s 2nd choice');
  const cells = row => [...row.children].map(cell => cell.className.split(' ').find(name => name.startsWith('ocs__board-')));
  assert.deepEqual(cells(rows[1]), ['ocs__board-time', 'ocs__board-what', 'ocs__board-where', 'ocs__board-end'], 'a board places its cells in order');
  assert.equal(rows[1].querySelector('.ocs__status-pill').textContent, 'Approved');
  click(root.querySelector('[data-action="confirm"]'));
  await settle();
  assert.deepEqual(sent.find(call => call[0] === 'POST')[2], { pairs: [{ project: '/capstone/communication-system/', mentorUid: 'callmentor' }] });
  assert.equal(root.querySelectorAll('.ocs__board-row')[0].querySelector('.ocs__status-pill').textContent, 'Approved');
});

test('without an event, or signed out, the page says what to do and asks Spring nothing more', async () => {
  const noEvent = await page({ uid: 'x' }, {}, '');
  assert.match(noEvent.root.textContent, /Open match night from its event page/);
  assert.equal(noEvent.sent.length, 0);
  const visitor = await page(null, {});
  assert.match(visitor.root.textContent, /Sign in to rank for match night/);
  assert.equal(visitor.sent.length, 1);
});
