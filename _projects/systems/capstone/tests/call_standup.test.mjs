// Your standup (js/call-standup.js, data/call_panels/standup.yml): in a capstone team's lobby, a student's
// standup drafted from their own commits since the last call, posted to the team chat as three record
// lines; mentors and staff see the team's standups as a small board, blocked first. Every word the
// student writes is escaped into the chat's HTML and drawn back as text.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { RecordMarkers } from '../../messages/js/record-markers.js';
import { CallsApi } from '../../calls/js/calls-api.js';
import { CallRegistry } from '../../calls/js/call-registry.js';
import { answer, scriptedFetch } from '../../calls/tests/helpers.mjs';
import { CallStandup } from '../js/call-standup.js';

const yaml = path => JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e', 'puts JSON.generate(YAML.load_file(ARGV[0]))', fileURLToPath(new URL(path, import.meta.url))], { encoding: 'utf8' }));
const ENTRY = yaml('../data/call_panels/standup.yml');
const PREVIOUSLY = yaml('../data/call_panels/previously.yml');
const fixture = name => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));
const GROUP_ID = 12;
const TEAMS = [{ group: 'OCS Comm and Cap', title: 'OCS Comms', url: '/capstone/2026/comm/#team-room' }];
const STUDENT = { id: 3, uid: 'callstudent1', name: 'Call Student One', roles: [{ name: 'ROLE_STUDENT' }] };
const OTHER = { id: 4, uid: 'ana', name: 'Ana Student', roles: [{ name: 'ROLE_STUDENT' }] };
const MENTOR = { id: 5, uid: 'callmentor', roles: [{ name: 'ROLE_MENTOR' }, { name: 'ROLE_STUDENT' }] };
const EVIL = '<img src=x onerror=alert(1)>';
const ended = (at) => `[[call:ended|5|GROUP|${GROUP_ID}|2026-12-16T18:00:00Z|${at}||0|board]]`;
const msg = (id, date, message, author = 'Call Student One') => ({ id, author, author_uid: 'callstudent1', message, date, edited: false, image: null });

const withJson = response => ({ ...response, json: async () => JSON.parse(await response.text()) });

class MemoryStorage {
  constructor(items = {}) { this.items = new Map(Object.entries(items)); }
  getItem(key) { return this.items.has(key) ? this.items.get(key) : null; }
  setItem(key, value) { this.items.set(key, String(value)); }
  removeItem(key) { this.items.delete(key); }
}

let made = 0;
async function mount({ me = STUDENT, brief = () => answer(200, fixture('github_brief')), chat = [], post = null, andon = null,
  purpose = 'board', title = 'OCS Comm and Cap', stored = {}, rounds = 8 } = {}) {
  installFakeDom();
  made += 1;
  const javaURI = `http://spring-${made}.example`;
  const posted = [];
  const route = (method, path, call) => {
    if (path === '/api/person/get') return answer(200, me);
    if (path.startsWith(`/api/github/brief/${GROUP_ID}`)) return brief();
    if (path === `/api/groups/chat/${GROUP_ID}/messages` && method === 'GET') return answer(200, chat);
    if (path === `/api/groups/chat/${GROUP_ID}/messages` && method === 'POST') {
      posted.push(call.body.message);
      return post ? post(call.body, posted.length) : answer(200, []);
    }
    // The andon client reads JSON with response.json(), as the browser's Response does.
    if (path === `/api/andon/${GROUP_ID}` && method === 'PUT') return withJson(andon ? andon(call.body) : answer(200, { color: 'YELLOW' }));
    return answer(404, { reason: 'not_found' });
  };
  const { fetch, calls } = scriptedFetch(javaURI, route);
  const failures = [];
  const motion = {
    Motion: { reduced: false },
    Feedback: {
      pending: () => () => {},
      done: () => () => {},
      failed: (control, { message, field }) => { failures.push({ message, field: field?.dataset?.field }); return () => {}; },
    },
    Toasts: { show() {} },
  };
  globalThis.localStorage = stored instanceof MemoryStorage ? stored : new MemoryStorage(stored);
  const slot = document.createElement('div');
  document.body.append(slot);
  const handle = CallStandup.mount(slot, {
    baseurl: '',
    api: new CallsApi({ javaURI, fetchOptions: {}, fetch }),
    room: { id: 41, canModerate: false, media: 'mesh', purpose, contextType: 'GROUP', contextKey: String(GROUP_ID), title },
    self: { identity: null, roles: [] },
    entry: ENTRY,
    text: ENTRY.text,
    motion,
    links: { teams: '/capstone/teams.json' },
    siteFetch: async () => answer(200, TEAMS),
    records: { RecordMarkers },
    timers: { setTimeout: () => 0, clearTimeout() {} },
    now: () => Date.parse('2026-12-17T20:00:00Z'),
    locale: 'en-US',
    timeZone: 'America/Los_Angeles',
  });
  for (let round = 0; round < rounds; round += 1) await settle();
  return { slot, handle, calls, posted, failures, storage: globalThis.localStorage };
}

const field = (slot, name) => slot.querySelector(`[data-field="${name}"]`);
const press = async (button, rounds = 8) => {
  button.click();
  for (let round = 0; round < rounds; round += 1) await settle();
};
const action = (slot, name) => slot.querySelector(`[data-loop="${name}"]`);

test('the registry puts Your standup under Previously on, for members of a group call with the brief on', () => {
  assert.equal(ENTRY.slot, 'lobby');
  assert.equal(ENTRY.module, 'assets/js/projects/capstone/call-standup.js');
  assert.equal(ENTRY.class, 'CallStandup');
  assert.ok(ENTRY.order > PREVIOUSLY.order);
  const who = roles => ({ canModerate: false, roles, media: 'galene', settings: { value: key => key === 'githubBrief' }, purpose: 'board', contextType: 'GROUP' });
  assert.ok(CallRegistry.allows(ENTRY, who([])));
  assert.ok(!CallRegistry.allows(ENTRY, who(['ROLE_CALL_GUEST'])));
});

test('a student\'s standup starts from their own commits and the team\'s open action items', async () => {
  const { slot } = await mount();
  assert.match(slot.textContent, /Drafted from your commits since Tuesday\. Change anything before you post\./);
  assert.match(action(slot, 'standup-login').textContent, /You on GitHub: callstudent1/);
  assert.equal(field(slot, 'did').value, 'Split the login form into steps; Add the RSVP model; Fix the socket reconnect');
  assert.equal(field(slot, 'next').value, 'Write the socket test', 'the open action item; the closed one is done');
  assert.equal(field(slot, 'blocked').value, '');
});

test('Post sends three record lines to the team chat, one message each, and says it is there', async () => {
  const { slot, posted } = await mount();
  field(slot, 'blocked').value = 'Waiting on the RSVP route';
  await press(action(slot, 'standup-post'));
  assert.deepEqual(posted, [
    '[[standup]] Did: Split the login form into steps; Add the RSVP model; Fix the socket reconnect',
    '[[standup]] Next: Write the socket test',
    '[[standup]] Blocked: Waiting on the RSVP route',
  ]);
  assert.match(slot.textContent, /Your standup is in the team chat \(12:00 PM\)\./);
  assert.ok(action(slot, 'standup-again'), 'Post another');
});

test('with nothing blocked, two lines go', async () => {
  const { slot, posted } = await mount();
  await press(action(slot, 'standup-post'));
  assert.equal(posted.length, 2);
});

test('an empty Did is refused beside its field and nothing is sent', async () => {
  const { slot, posted, failures } = await mount();
  field(slot, 'did').value = '   ';
  await press(action(slot, 'standup-post'));
  assert.deepEqual(posted, []);
  assert.deepEqual(failures, [{ message: 'Say what you did.', field: 'did' }]);
});

test('a post that fails keeps the words, and Try again sends only what didn\'t go', async () => {
  let fail = true;
  const { slot, posted } = await mount({ post: (body, count) => (count === 2 && fail ? (fail = false, answer(500, { reason: 'boom' })) : answer(200, [])) });
  await press(action(slot, 'standup-post'));
  assert.match(slot.textContent, /Your standup wasn’t posted\. Your words are still here\./);
  assert.equal(field(slot, 'did').value, 'Split the login form into steps; Add the RSVP model; Fix the socket reconnect');
  await press(slot.querySelector('[data-loop="standup-retry"]'));
  assert.deepEqual(posted.map(line => line.split(':')[0]), ['[[standup]] Did', '[[standup]] Next', '[[standup]] Next'], 'the Did line went once');
  assert.match(slot.textContent, /Your standup is in the team chat/);
});

test('a uid GitHub doesn\'t know asks which author is you, keeps the answer in this browser, and Not you? asks again', async () => {
  const storage = new MemoryStorage();
  const { slot } = await mount({ me: OTHER, stored: storage });
  assert.match(slot.textContent, /Which of these is you on GitHub\?/);
  const choices = action(slot, 'standup-login').querySelectorAll('button');
  assert.deepEqual(choices.map(button => button.textContent), ['callstudent1', 'Ada-Codes', 'None of these']);
  assert.equal(field(slot, 'did').value, '', 'nothing drafted until you say who you are');
  await press(choices[1]);
  assert.equal(storage.getItem('ocs-github-login'), 'Ada-Codes');
  assert.match(field(slot, 'did').value, /^Write the README's setup section; /);
  await press(action(slot, 'standup-login').querySelector('button'));
  assert.match(slot.textContent, /Which of these is you on GitHub\?/);
  const again = await mount({ me: OTHER, stored: storage });
  assert.match(action(again.slot, 'standup-login').textContent, /You on GitHub: Ada-Codes/);
  const none = await mount({ me: OTHER });
  const pickers = action(none.slot, 'standup-login').querySelectorAll('button');
  await press(pickers.at(-1));
  assert.equal(none.storage.getItem('ocs-github-login'), null, 'None of these keeps nothing');
  assert.match(none.slot.textContent, /No commits since Tuesday\. Say what you worked on\./);
  await press(action(none.slot, 'standup-login').querySelector('button'));
  assert.match(none.slot.textContent, /Which of these is you on GitHub\?/, 'the choice can be made later');
});

test('no commits since the last call: the student is asked to say what they worked on', async () => {
  const { slot } = await mount({ brief: () => answer(200, fixture('github_brief_quiet')) });
  assert.match(slot.textContent, /No commits since Tuesday\. Say what you worked on\./);
  assert.equal(field(slot, 'did').value, '');
  const known = await mount({ brief: () => answer(200, fixture('github_brief_quiet')), stored: { 'ocs-github-login': 'Ada-Codes' } });
  assert.match(known.slot.textContent, /No commits since Tuesday\./, 'a login with no commits this time');
  assert.match(action(known.slot, 'standup-login').textContent, /You on GitHub: Ada-Codes/);
});

test('without a brief (no repo yet) the standup is the student\'s own words', async () => {
  const { slot } = await mount({ brief: () => answer(404, { reason: 'GITHUB_NO_REPO' }) });
  assert.match(slot.textContent, /Say what you did, what’s next, and anything in your way\./);
  assert.equal(action(slot, 'standup-login'), null);
  assert.ok(field(slot, 'did'));
});

test('Set the team light to yellow is one press, with the blocked words as its reason', async () => {
  const sent = [];
  const { slot } = await mount({ andon: body => { sent.push(body); return answer(200, { color: 'YELLOW' }); } });
  field(slot, 'blocked').value = 'Waiting on the RSVP route';
  const andon = action(slot, 'standup-andon');
  await press(andon);
  assert.deepEqual(sent, [{ color: 'YELLOW', reason: 'Waiting on the RSVP route' }]);
  assert.equal(andon.disabled, true);
  assert.match(andon.textContent, /The team light is yellow/);
  const failed = await mount({ andon: () => answer(403, { reason: 'NOT_ON_THE_TEAM' }) });
  await press(action(failed.slot, 'standup-andon'));
  assert.match(failed.slot.textContent, /The team light didn’t change\. Try again\./);
  assert.equal(action(failed.slot, 'standup-andon').disabled, false);
});

test('a student\'s words are escaped into the chat and drawn back as text', async () => {
  const { slot, posted } = await mount();
  field(slot, 'did').value = EVIL;
  await press(action(slot, 'standup-post'));
  assert.equal(posted[0], '[[standup]] Did: &lt;img src=x onerror=alert(1)&gt;');
  assert.equal(slot.querySelectorAll('img').length, 0);
});

test('a mentor sees the standups since the last call, blocked first, as text', async () => {
  const chat = [
    msg(1, '2026-12-14T18:00:00Z', '[[standup]] Did: an old standup', 'Old Timer'),
    msg(2, '2026-12-16T18:42:00Z', ended('2026-12-16T18:42:00Z'), 'Spring'),
    msg(3, '2026-12-17T17:00:00Z', '[[standup]] Did: Split the login form', 'Call Student One'),
    msg(4, '2026-12-17T17:00:01Z', '[[standup]] Next: Write the socket test', 'Call Student One'),
    msg(5, '2026-12-17T17:05:00Z', `[[standup]] Did: ${EVIL.replace(/</g, '&lt;').replace(/>/g, '&gt;')}`, 'Ada Codes'),
    msg(6, '2026-12-17T17:05:01Z', '[[standup]] Blocked: the RSVP route', 'Ada Codes'),
  ];
  const { slot, calls } = await mount({ me: MENTOR, chat });
  assert.equal(field(slot, 'did'), null, 'a mentor gets the board, not the form');
  const rows = action(slot, 'standup-board').querySelectorAll('.ocs__tree-item');
  assert.deepEqual(rows.map(row => row.querySelector('strong').textContent), ['Ada Codes', 'Call Student One']);
  assert.match(rows[0].textContent, /Blocked: the RSVP route/);
  assert.ok(rows[0].querySelector('.ocs__status-pill--warn'));
  assert.ok(rows[0].textContent.includes(EVIL), 'the words, as text');
  assert.equal(slot.querySelectorAll('img').length, 0);
  assert.doesNotMatch(slot.textContent, /an old standup/);
  assert.equal(calls.filter(call => call.path.startsWith('/api/github/')).length, 0, 'the board reads the chat, not GitHub');
});

test('no standups yet says how they get there', async () => {
  const { slot } = await mount({ me: MENTOR, chat: [] });
  assert.match(slot.textContent, /No standups yet\. Students post theirs from this lobby before the call\./);
});

test('any other group\'s call shows no standup and asks nothing', async () => {
  const { slot, calls } = await mount({ purpose: null, title: 'Study buddies' });
  assert.equal(slot.parentNode, null);
  assert.equal(calls.length, 0);
});
