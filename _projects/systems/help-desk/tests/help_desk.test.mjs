// The Help Desk's page side: its rules, the Spring client, what changed since you looked, the
// request cards, the panel and the lesson dialog. Run: node --test _projects/systems/help-desk/tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom, fakeEvent, settle } from '../../messages/tests/fake-dom.mjs';
import { HelpDeskModel } from '../js/help-desk-model.js';
import { HelpDeskApi, HelpDeskApiError } from '../js/help-desk-api.js';
import { HelpDeskNotices } from '../js/help-desk-notices.js';
import { RequestCard } from '../js/help-desk-cards.js';
import { HelpDeskPanel } from '../js/help-desk-panel.js';
import { HelpDeskDialog } from '../js/help-desk-dialog.js';
import { HelpDeskLive } from '../js/help-desk-live.js';
import { HelpDeskStart } from '../js/help-desk-start.js';
import { HelpDeskReport } from '../js/help-desk-report.js';

const memoryStorage = () => {
  const data = new Map();
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)) };
};

const request = (overrides = {}) => ({
  id: 'r1', requester: { uid: 'ana', name: 'Ana Ruiz' }, lessonUrl: '/csa/loops/', lessonTitle: 'Loops',
  course: 'csa', part: 'Popcorn Hack 1', description: 'My while loop never ends.', urgency: 'normal',
  status: 'open', helper: null, conversationId: null, createdAt: 0, matchedAt: null, resolvedAt: null,
  mine: false, helping: false, ...overrides,
});

// ── Model ─────────────────────────────────────────────────────────────────────

test('a lesson offers its headings once each, then the assignment and "something else"', () => {
  assert.deepEqual(HelpDeskModel.lessonParts(['  Popcorn  Hack 1 ', 'popcorn hack 1', '', 'Homework'], { assignment: true }),
    ['Popcorn Hack 1', 'Homework', HelpDeskModel.ASSIGNMENT_PART, HelpDeskModel.OTHER_PART]);
  assert.deepEqual(HelpDeskModel.lessonParts([]), [HelpDeskModel.OTHER_PART]);
  assert.equal(HelpDeskModel.lessonParts(['x'.repeat(200)])[0].length, HelpDeskModel.LIMITS.maxPart);
});

test('a request needs a part and a description long enough to act on', () => {
  assert.deepEqual(HelpDeskModel.requestProblems({ part: 'Hack 1', description: 'It throws an error', urgency: 'high' }), {});
  const problems = HelpDeskModel.requestProblems({ part: ' ', description: 'help', urgency: 'asap' });
  assert.deepEqual(Object.keys(problems), ['part', 'description', 'urgency']);
  assert.match(HelpDeskModel.requestProblems({ part: 'x', description: 'y'.repeat(1001) }).description, /1000/);
});

test('a course comes from the lesson path, and a profile matches by strength or course', () => {
  assert.equal(HelpDeskModel.courseFromPath('/csa/loops/'), 'csa');
  assert.equal(HelpDeskModel.courseFromPath('/blog/post'), '');
  assert.ok(HelpDeskModel.matchesProfile(request({ course: '' }), { expertise: ['popcorn hack'], courses: [] }));
  assert.ok(HelpDeskModel.matchesProfile(request(), { expertise: [], courses: ['csa'] }));
  assert.ok(!HelpDeskModel.matchesProfile(request(), { expertise: ['arrays'], courses: ['csp'] }));
  assert.ok(!HelpDeskModel.matchesProfile(request(), null));
});

test('strengths are one per line, without blanks or repeats, and the profile limits are Spring’s', () => {
  assert.deepEqual(HelpDeskModel.parseExpertise('Loops\n\n loops \nFRQ 2\n'), ['Loops', 'FRQ 2']);
  assert.equal(HelpDeskModel.profileProblem({ bio: '', expertise: ['a'] }), '');
  assert.match(HelpDeskModel.profileProblem({ expertise: Array.from({ length: 13 }, (_, i) => `s${i}`) }), /12/);
  assert.match(HelpDeskModel.profileProblem({ bio: 'b'.repeat(301) }), /300/);
});

test('times read as how long ago, and links keep the site’s base path', () => {
  assert.equal(HelpDeskModel.timeAgo(0, 30_000), 'just now');
  assert.equal(HelpDeskModel.timeAgo(0, 5 * 60_000), '5 min ago');
  assert.equal(HelpDeskModel.timeAgo(0, 3 * 3_600_000), '3 h ago');
  assert.equal(HelpDeskModel.timeAgo(0, 50 * 3_600_000), '2 d ago');
  assert.equal(HelpDeskModel.chatLink('/pages', 42), '/pages/dm?dm=42');
  assert.equal(HelpDeskModel.lessonLink('/pages', '/csa/loops/'), '/pages/csa/loops/');
  assert.equal(HelpDeskModel.lessonLink('', '/csa/loops/'), '/csa/loops/');
});

// ── API ───────────────────────────────────────────────────────────────────────

test('the client calls Spring with the shared fetch options and words its refusals', async () => {
  const calls = [];
  const answers = [
    { ok: true, status: 200, body: '[]' },
    { ok: false, status: 403, body: JSON.stringify({ error: 'Mentors do not use direct messages.', reason: 'mentor_no_direct_messages' }) },
    { ok: false, status: 502, body: '<html>bad gateway</html>' },
  ];
  const api = new HelpDeskApi({
    javaURI: 'https://spring.example', fetchOptions: { credentials: 'include' },
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      const answer = answers.shift();
      return { ok: answer.ok, status: answer.status, text: async () => answer.body };
    },
  });

  assert.deepEqual(await api.board({ course: 'csa', lesson: '/csa/loops/' }), []);
  assert.equal(calls[0].url, 'https://spring.example/api/help-desk/requests?status=open&course=csa&lesson=%2Fcsa%2Floops%2F');
  assert.equal(calls[0].options.credentials, 'include');

  const refused = await api.volunteer('r 1').catch(error => error);
  assert.ok(refused instanceof HelpDeskApiError);
  assert.equal(calls[1].url, 'https://spring.example/api/help-desk/requests/r%201/volunteer');
  assert.equal(calls[1].options.method, 'POST');
  assert.equal(refused.status, 403);
  assert.equal(refused.reason, 'mentor_no_direct_messages');

  const down = await api.mine().catch(error => error);
  assert.equal(down.status, 502);
  assert.match(down.message, /502/);

  const offline = new HelpDeskApi({ javaURI: 'https://x', fetchImpl: async () => { throw new TypeError('offline'); } });
  assert.equal((await offline.profile().catch(error => error)).status, 0);
});

// ── Notices ───────────────────────────────────────────────────────────────────

test('notices tell you what changed in your requests since you last looked, once', () => {
  const notices = new HelpDeskNotices({ uid: 'ana', storage: memoryStorage() });
  const asked = request({ mine: true });
  notices.noteOwn(asked);
  assert.deepEqual(notices.changes({ requested: [asked], helping: [] }), []);

  const matched = { requested: [{ ...asked, status: 'matched', helper: { uid: 'ben', name: 'Ben Okafor' } }], helping: [] };
  const notes = notices.changes(matched);
  assert.equal(notes.length, 1);
  assert.match(notes[0].text, /Ben Okafor is helping with “Popcorn Hack 1”/);

  notices.markSeen(matched);
  assert.deepEqual(notices.changes(matched), []);
  assert.equal(notices.changes({ requested: [{ ...asked, status: 'open' }], helping: [] }).length, 1, 'released is news');
});

test('a request from another device is news only once it is matched', () => {
  const notices = new HelpDeskNotices({ uid: 'ana', storage: memoryStorage() });
  assert.deepEqual(notices.changes({ requested: [request({ id: 'x', mine: true })], helping: [] }), []);
  assert.equal(notices.changes({ requested: [request({ id: 'x', mine: true, status: 'matched' })], helping: [] }).length, 1);
});

// ── Cards ─────────────────────────────────────────────────────────────────────

test('a card offers only what the viewer may do', () => {
  assert.deepEqual(RequestCard.actionsFor(request()), ['volunteer']);
  assert.deepEqual(RequestCard.actionsFor(request({ mine: true })), ['resolve', 'withdraw']);
  assert.deepEqual(RequestCard.actionsFor(request({ status: 'matched', helping: true, conversationId: 7 })), ['chat', 'resolve', 'release']);
  assert.deepEqual(RequestCard.actionsFor(request({ status: 'matched' })), []);
  assert.deepEqual(RequestCard.actionsFor(request({ status: 'resolved', mine: true })), []);
});

test('a card sets what students wrote as text and links the lesson and the chat', () => {
  installFakeDom();
  const card = RequestCard.build(request({
    description: '<img src=x onerror=alert(1)>', urgency: 'high', status: 'matched', mine: true, conversationId: 9,
    helper: { uid: 'ben', name: 'Ben Okafor' },
  }), { baseurl: '/pages', now: 120_000 });

  assert.equal(card.querySelector('.help-desk__description').textContent, '<img src=x onerror=alert(1)>');
  assert.equal(card.querySelector('img'), null);
  assert.deepEqual(card.querySelectorAll('.ocs__status-pill').map(pill => pill.textContent), ['Matched', 'Urgent']);
  assert.equal(card.querySelector('.help-desk__request-title').querySelector('a').href, '/pages/csa/loops/');
  assert.equal(card.querySelector('a.ocs__btn').href, '/pages/dm?dm=9');
  assert.equal(card.querySelector('.help-desk__people').textContent, 'Asked by you · helper: Ben Okafor');
  assert.equal(card.querySelector('.help-desk__time').textContent, '2 min ago');
});

// ── Panel ─────────────────────────────────────────────────────────────────────

function fakeApi(overrides = {}) {
  const calls = [];
  const record = (name, value) => async (...args) => {
    calls.push([name, ...args]);
    return typeof value === 'function' ? value(...args) : value;
  };
  const api = {
    profile: record('profile', { uid: 'ben', name: 'Ben', expertise: ['Popcorn hack'], courses: [], available: true, helpedCount: 2, saved: true }),
    mine: record('mine', { requested: [], helping: [] }),
    board: record('board', [request()]),
    helpers: record('helpers', []),
    ask: record('ask', draft => request({ id: 'new', mine: true, ...draft })),
    volunteer: record('volunteer', request({ status: 'matched', helping: true, conversationId: 42, helper: { uid: 'ben', name: 'Ben' } })),
    resolve: record('resolve', request({ status: 'resolved' })),
    release: record('release', request()),
    withdraw: record('withdraw', null),
    saveProfile: record('saveProfile', profile => ({ ...profile, uid: 'ben', name: 'Ben', saved: true })),
    ...overrides,
  };
  return { api, calls };
}

const lesson = { url: '/csa/loops/', title: 'Loops', course: 'csa', parts: ['Popcorn Hack 1', HelpDeskModel.OTHER_PART] };

async function mountPanel(options = {}) {
  installFakeDom();
  const root = document.createElement('div');
  document.body.append(root);
  const { api, calls } = fakeApi(options.api);
  const panel = new HelpDeskPanel({
    root, api, me: { uid: 'ben', name: 'Ben' }, lesson: 'lesson' in options ? options.lesson : lesson,
    baseurl: '', notices: new HelpDeskNotices({ uid: 'ben', storage: memoryStorage() }), now: () => 0,
    report: options.report ?? null, calls: options.calls ?? false,
  });
  await panel.start();
  await settle();
  return { root, panel, calls };
}

const visibleTab = root => root.querySelectorAll('[data-tab]').find(button => button.getAttribute('aria-selected') === 'true').dataset.tab;
const click = (root, target) => root.dispatchEvent(fakeEvent('click', { target }));

test('in a lesson the panel opens on "Ask for help" with that lesson’s parts', async () => {
  const { root } = await mountPanel();
  assert.equal(visibleTab(root), 'ask');
  assert.deepEqual(root.querySelectorAll('[data-tab]').map(tab => tab.dataset.tab), ['ask', 'board', 'mine', 'profile']);
  assert.deepEqual(root.querySelector('[id="help-desk-part"]').querySelectorAll('option').map(option => option.value), lesson.parts);
  assert.equal(root.querySelector('[id="help-desk-urgency"]').value, 'normal');
  assert.equal(root.querySelector('[id="help-desk-expertise"]').value, 'Popcorn hack');
});

test('asking checks the draft first, then sends it with the lesson and shows "My requests"', async () => {
  const { root, calls } = await mountPanel();
  const form = root.querySelector('[data-form]');
  root.querySelector('[id="help-desk-description"]').value = 'help';
  form.dispatchEvent(fakeEvent('submit'));
  await settle();
  assert.equal(calls.filter(call => call[0] === 'ask').length, 0);
  assert.match(root.querySelector('.help-desk__status').textContent, /at least 10 characters/);

  root.querySelector('[id="help-desk-description"]').value = 'My loop prints one extra line.';
  root.querySelector('[id="help-desk-urgency"]').value = 'high';
  form.dispatchEvent(fakeEvent('submit'));
  await settle();
  const [, sent] = calls.find(call => call[0] === 'ask');
  assert.deepEqual(sent, {
    lessonUrl: '/csa/loops/', lessonTitle: 'Loops', course: 'csa',
    part: 'Popcorn Hack 1', description: 'My loop prints one extra line.', urgency: 'high',
  });
  assert.equal(visibleTab(root), 'mine');
  assert.equal(root.querySelector('[id="help-desk-description"]').value, '');
});

test('the board lists this lesson’s open requests, and volunteering shows the chat to open', async () => {
  const { root, calls } = await mountPanel();
  click(root, root.querySelector('[data-tab="board"]'));
  await settle();
  assert.deepEqual(calls.filter(call => call[0] === 'board').at(-1)[1], { status: 'open', lesson: '/csa/loops/' });
  assert.equal(root.querySelector('[data-tab="board"]').textContent, 'Open requests (1)');
  assert.ok(root.querySelector('.help-desk__list').querySelector('.ocs__status-pill--good'), 'a request matching your strengths is marked');

  click(root, root.querySelector('[data-action="volunteer"]'));
  await settle();
  assert.deepEqual(calls.find(call => call[0] === 'volunteer'), ['volunteer', 'r1']);
  const notice = root.querySelector('.help-desk__notice');
  assert.equal(notice.hidden, false);
  assert.match(notice.textContent, /matched with Ana Ruiz/);
  assert.equal(notice.querySelector('a').href, '/dm?dm=42');
});

test('a mentor-rule refusal is worded for the student and the button comes back', async () => {
  const refusal = new HelpDeskApiError('Forbidden', 403, 'mentor_no_direct_messages');
  const { root } = await mountPanel({ api: { volunteer: async () => { throw refusal; } } });
  click(root, root.querySelector('[data-tab="board"]'));
  await settle();
  const button = root.querySelector('[data-action="volunteer"]');
  click(root, button);
  await settle();
  assert.match(root.querySelector('.help-desk__status').textContent, /mentors don’t use direct messages/);
  assert.equal(button.disabled, false);
});

test('without a lesson the panel browses every course and status', async () => {
  const { root, calls } = await mountPanel({ lesson: null });
  assert.equal(visibleTab(root), 'board');
  assert.equal(root.querySelector('[data-tab="ask"]'), null);
  root.querySelector('[id="help-desk-status"]').value = 'all';
  root.querySelector('[id="help-desk-course"]').value = 'csp';
  root.querySelector('[id="help-desk-status"]').dispatchEvent(fakeEvent('change'));
  await settle();
  assert.deepEqual(calls.filter(call => call[0] === 'board').at(-1)[1], { status: 'all', course: 'csp' });
});

test('the helper profile saves cleaned strengths and the courses ticked', async () => {
  const { root, calls } = await mountPanel();
  click(root, root.querySelector('[data-tab="profile"]'));
  root.querySelector('[id="help-desk-expertise"]').value = 'Loops\nloops\n2D arrays';
  root.querySelector('[data-course="csa"]').checked = true;
  root.querySelector('[id="help-desk-available"]').checked = true;
  root.querySelector('.help-desk__profile').dispatchEvent(fakeEvent('submit'));
  await settle();
  assert.deepEqual(calls.find(call => call[0] === 'saveProfile')[1],
    { available: true, courses: ['csa'], expertise: ['Loops', '2D arrays'], bio: '' });
  assert.match(root.querySelector('.help-desk__status').textContent, /available to help/);
});

test('"My requests" counts what changed, until you open it', async () => {
  const counts = [];
  installFakeDom();
  const storage = memoryStorage();
  const notices = new HelpDeskNotices({ uid: 'ben', storage });
  notices.noteOwn(request({ mine: true }));
  const { api } = fakeApi({
    mine: async () => ({ requested: [request({ mine: true, status: 'matched', helper: { uid: 'cy', name: 'Cy' }, conversationId: 5 })], helping: [] }),
  });
  const root = document.createElement('div');
  const panel = new HelpDeskPanel({ root, api, me: { uid: 'ben', name: 'Ben' }, lesson, notices, onUpdate: count => counts.push(count) });
  await panel.start();
  assert.equal(root.querySelector('[data-tab="mine"]').textContent, 'My requests (1 new)');
  assert.equal(counts.at(-1), 1);

  panel.show('mine');
  assert.equal(root.querySelector('[data-tab="mine"]').textContent, 'My requests');
  assert.equal(counts.at(-1), 0);
  assert.deepEqual(notices.changes(await api.mine()), []);
});

// ── Dialog, live updates and start ────────────────────────────────────────────

test('the dialog mounts its content once, and Escape and the close button close it', () => {
  installFakeDom();
  const opener = document.createElement('button');
  document.body.append(opener);
  let mounts = 0;
  const dialog = new HelpDeskDialog({ opener, onFirstOpen: () => { mounts += 1; } });
  const modal = document.body.querySelector('.help-desk-modal');

  opener.dispatchEvent(fakeEvent('click'));
  assert.ok(dialog.isOpen());
  assert.equal(opener.getAttribute('aria-expanded'), 'true');
  document.dispatchEvent(fakeEvent('keydown', { key: 'Escape' }));
  assert.ok(!dialog.isOpen());
  dialog.open();
  modal.dispatchEvent(fakeEvent('click', { target: modal.querySelector('[data-close]') }));
  assert.ok(!dialog.isOpen());
  assert.equal(mounts, 1);

  dialog.destroy();
  assert.equal(document.body.querySelector('.help-desk-modal'), null);
});

test('live updates follow the Help Desk topic and reload once per burst', async () => {
  const followed = [];
  const timers = [];
  let changes = 0;
  const live = new HelpDeskLive({
    socket: { connect: async () => true, follow: (topic, handler) => followed.push({ topic, handler }), disconnect() {} },
    onChange: () => { changes += 1; },
    setTimer: callback => { timers.push(callback); return timers.length; },
    clearTimer: id => { if (id) timers[id - 1] = null; },
  });
  assert.equal(await live.start(), true);
  assert.equal(followed[0].topic, '/topic/help-desk');
  followed[0].handler({ type: 'help-request', status: 'open' });
  followed[0].handler({ type: 'help-request', status: 'matched' });
  followed[0].handler({ type: 'something-else' });
  timers.filter(Boolean).forEach(callback => callback());
  assert.equal(changes, 1);

  assert.equal(await new HelpDeskLive({ socket: null, onChange() {} }).start(), false);
});

test('a lesson’s parts come from its headings, and its course from the Course Viewer', () => {
  installFakeDom();
  const main = document.createElement('div');
  ['Loops', 'Popcorn Hack 1', 'Homework'].forEach(text => {
    const heading = document.createElement('h2');
    heading.textContent = text;
    main.append(heading);
  });
  const select = document.createElement('select');
  select.value = 'topics';
  const lessonInfo = HelpDeskStart.lessonFrom(
    { lessonUrl: '/csa/loops/', lessonTitle: 'Loops', course: '', assignment: 'true' },
    { lessonRoot: main, courseSelect: select },
  );
  assert.deepEqual(lessonInfo, {
    url: '/csa/loops/', title: 'Loops', course: 'csa',
    parts: ['Popcorn Hack 1', 'Homework', HelpDeskModel.ASSIGNMENT_PART, HelpDeskModel.OTHER_PART],
    // Every heading here sits at the top of the (fake) screen, so the last one is being read.
    current: 'Homework',
  });
  select.value = 'csp';
  assert.equal(HelpDeskStart.lessonFrom({ lessonUrl: '/csa/loops/' }, { courseSelect: select }).course, 'csp');
});

test('a visitor who isn’t signed in is asked to sign in, and nothing else is fetched', async () => {
  installFakeDom();
  const urls = [];
  const button = document.createElement('button');
  const count = document.createElement('span');
  count.setAttribute('data-help-desk-count', '');
  count.hidden = true;
  button.append(count);
  document.body.append(button);
  globalThis.window.addEventListener = () => {};
  const { dialog, me } = await HelpDeskStart.lessonButton(button, {
    javaURI: 'https://spring.example', fetchOptions: {}, baseurl: '/pages',
    fetchImpl: async url => { urls.push(url); return { ok: false, status: 401, text: async () => '' }; },
  });
  assert.equal(me, null);
  dialog.open();
  await settle();
  const link = document.body.querySelector('.help-desk__signin').querySelector('a');
  assert.equal(link.href, '/pages/login');
  assert.deepEqual(urls, ['https://spring.example/api/person/get']);
  assert.equal(count.hidden, true);
});

test('the Help button opens the dialog at once, before the sign-in check is back', async () => {
  installFakeDom();
  globalThis.window.addEventListener = () => {};
  const button = document.createElement('button');
  document.body.append(button);
  let answer;
  const pending = HelpDeskStart.lessonButton(button, {
    javaURI: 'https://spring.example', fetchOptions: {},
    fetchImpl: () => new Promise(resolve => { answer = resolve; }),
  });
  button.dispatchEvent(fakeEvent('click'));
  const modal = document.body.querySelector('.help-desk-modal');
  assert.ok(!modal.classList.contains('hidden'), 'the dialog shows while Spring is still answering');
  assert.ok(modal.querySelector('.ocs__loading'), 'with a loading line');

  answer({ ok: false, status: 401, text: async () => '' });
  await pending;
  await settle();
  assert.ok(modal.querySelector('.help-desk__signin'));
});

test('a server without the Help Desk is named in words, not as HTTP 404', async () => {
  const api = new HelpDeskApi({
    javaURI: 'https://spring.example',
    fetchImpl: async () => ({ ok: false, status: 404, text: async () => JSON.stringify({ status: 404, error: 'Not Found', path: '/api/help-desk/requests' }) }),
  });
  const error = await api.board().catch(caught => caught);
  assert.equal(error.reason, 'unavailable');
  assert.equal(error.message, HelpDeskApi.UNAVAILABLE);

  const missing = new HelpDeskApi({
    javaURI: 'https://spring.example',
    fetchImpl: async () => ({ ok: false, status: 404, text: async () => JSON.stringify({ error: 'No such help request.' }) }),
  });
  assert.equal((await missing.resolve('gone').catch(caught => caught)).message, 'No such help request.');
});

test('live updates wait for a socket that loads on demand, and live without one that fails', async () => {
  const followed = [];
  const socket = { connect: async () => true, follow: topic => followed.push(topic), disconnect() {} };
  assert.equal(await new HelpDeskLive({ socket: Promise.resolve(socket), onChange() {} }).start(), true);
  assert.deepEqual(followed, ['/topic/help-desk']);
  const broken = new HelpDeskLive({ socket: Promise.reject(new Error('no chat-socket.js')), onChange() {} });
  assert.equal(await broken.start(), false);
  broken.stop();
});

test('the client calls fetch the way the browser requires, not as its own method', async () => {
  // The browser's fetch throws "Illegal invocation" unless `this` is the window.
  function strictFetch() {
    if (this !== undefined && this !== globalThis) throw new TypeError('Illegal invocation');
    return Promise.resolve({ ok: true, status: 200, text: async () => JSON.stringify({ uid: 'alan', name: 'Alan Turing' }) });
  }
  const api = new HelpDeskApi({ javaURI: 'https://spring.example', fetchImpl: strictFetch });
  assert.equal((await api.me()).uid, 'alan');
});

// ── Report a problem, and what makes asking easier ───────────────────────────

const flaskFetch = (status = 201) => {
  const sent = [];
  const fetchImpl = async (url, init) => {
    sent.push({ url, init, body: JSON.parse(init.body) });
    return { ok: status < 400, status };
  };
  return { sent, fetchImpl };
};

test('Report a problem sends what the old Issue button did, to Flask, once, and says how it went', async () => {
  installFakeDom();
  const root = document.createElement('div');
  const flask = flaskFetch();
  const report = new HelpDeskReport({ root, pythonURI: 'https://flask.example/', uid: 'ben', page: { url: '/csa/loops/', title: 'Loops' }, fetchImpl: flask.fetchImpl });
  const status = () => root.querySelector('.help-desk__status').textContent;
  assert.equal(root.querySelector('[id="help-desk-report-title"]').value, 'Loops feedback');

  assert.equal(await report.send(), false);
  assert.equal(status(), 'Pick what kind of report this is.');
  assert.equal(flask.sent.length, 0);

  root.querySelector('[id="help-desk-report-type"]').value = 'Bug';
  root.querySelector('[id="help-desk-report-body"]').value = 'The Run button does nothing.';
  const first = report.send();
  assert.equal(await report.send(), false, 'a second click while sending sends nothing');
  assert.equal(await first, true);
  assert.equal(flask.sent.length, 1);
  assert.equal(flask.sent[0].url, 'https://flask.example/api/feedback/');
  assert.equal(flask.sent[0].init.method, 'POST');
  assert.deepEqual(flask.sent[0].body, {
    type: 'Bug', title: 'Loops feedback', body: 'The Run button does nothing.\n\nPage: /csa/loops/', uid: 'ben', hack_category: 'csa-loops',
  });
  assert.match(status(), /Thanks!/);
  assert.equal(root.querySelector('[id="help-desk-report-body"]').value, '');
});

test('a report Flask refuses says so and keeps what was written', async () => {
  installFakeDom();
  const root = document.createElement('div');
  const flask = flaskFetch(500);
  const report = new HelpDeskReport({ root, pythonURI: 'https://flask.example', page: { url: '/hacks/snake/', title: '' }, fetchImpl: flask.fetchImpl });
  root.querySelector('[id="help-desk-report-type"]').value = 'Other';
  root.querySelector('[id="help-desk-report-title"]').value = 'Snake';
  root.querySelector('[id="help-desk-report-body"]').value = 'It froze.';
  const warn = console.warn;
  console.warn = () => {};
  try {
    assert.equal(await report.send(), false);
  } finally {
    console.warn = warn;
  }
  assert.equal(flask.sent[0].body.uid, 'Anonymous');
  assert.equal(flask.sent[0].body.hack_category, 'snake');
  assert.match(root.querySelector('.help-desk__status').textContent, /didn’t send/);
  assert.equal(root.querySelector('[id="help-desk-report-body"]').value, 'It froze.');
});

test('the panel has Report a problem when Flask is given, and none without', async () => {
  const withReport = await mountPanel({ report: { pythonURI: 'https://flask.example', fetchImpl: flaskFetch().fetchImpl } });
  assert.ok(withReport.root.querySelector('[data-tab="report"]'));
  assert.ok(withReport.root.querySelector('[data-form="report"]'));
  const without = await mountPanel();
  assert.equal(without.root.querySelector('[data-tab="report"]'), null);
});

test('Ask names classmates who can help with the course, and starts on the part being read', async () => {
  const helpers = [{ uid: 'ben', name: 'Ben' }, { uid: 'ada', name: 'Ada' }, { uid: 'niko', name: 'Niko' }];
  const asked = [];
  const { root, panel } = await mountPanel({
    api: { helpers: async course => { asked.push(course); return helpers; } },
    lesson: { ...lesson, current: 'Popcorn Hack 1' },
  });
  const line = root.querySelector('.help-desk__available');
  assert.equal(line.hidden, false);
  assert.match(line.textContent, /2 classmates can help with CSA: Ada and Niko\./);
  assert.ok(asked.includes('csa'));
  assert.equal(root.querySelector('[id="help-desk-part"]').value, 'Popcorn Hack 1');

  panel.setCurrentPart(HelpDeskModel.OTHER_PART);
  assert.equal(root.querySelector('[id="help-desk-part"]').value, HelpDeskModel.OTHER_PART);
  root.querySelector('[id="help-desk-description"]').value = 'half written';
  panel.setCurrentPart('Popcorn Hack 1');
  assert.equal(root.querySelector('[id="help-desk-part"]').value, HelpDeskModel.OTHER_PART, 'a started request keeps its part');
});

test('the part being read is the last heading that has reached the top of the screen', () => {
  installFakeDom();
  const main = document.createElement('div');
  [['Loops', -900], ['Warm up', -400], ['Popcorn Hack 1', 90], ['Homework', 700]].forEach(([text, top]) => {
    const heading = document.createElement('h2');
    heading.textContent = text;
    heading.getBoundingClientRect = () => ({ top });
    main.append(heading);
  });
  assert.equal(HelpDeskStart.currentPart(main, 'Loops'), 'Popcorn Hack 1');
  assert.equal(HelpDeskStart.currentPart(null), null);
});

test('a match offers Start a call beside Open chat when the site has calls', () => {
  installFakeDom();
  const matched = request({ status: 'matched', mine: true, conversationId: 9 });
  assert.deepEqual(RequestCard.actionsFor(matched, { calls: true }), ['chat', 'call', 'resolve', 'release']);
  assert.deepEqual(RequestCard.actionsFor(matched), ['chat', 'resolve', 'release']);
  const card = RequestCard.build(matched, { baseurl: '/pages', now: 0, calls: true });
  const call = card.querySelectorAll('a.ocs__btn').find(link => link.textContent.includes('Start a call'));
  assert.equal(call.href, '/pages/calls/?dm=9');
});

test('a visitor who isn’t signed in can still report a problem', async () => {
  installFakeDom();
  const button = document.createElement('button');
  button.dataset.lessonUrl = '/csa/loops/';
  button.dataset.lessonTitle = 'Loops';
  document.body.append(button);
  globalThis.window.addEventListener = () => {};
  const { dialog } = await HelpDeskStart.lessonButton(button, {
    javaURI: 'https://spring.example', fetchOptions: {}, pythonURI: 'https://flask.example',
    fetchImpl: async () => ({ ok: false, status: 401, text: async () => '' }),
  });
  dialog.open();
  await settle();
  assert.ok(document.body.querySelector('.help-desk__signin'));
  assert.ok(document.body.querySelector('[data-form="report"]'));
  assert.equal(document.body.querySelector('[id="help-desk-report-title"]').value, 'Loops feedback');
});
