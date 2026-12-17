// The mentor hours page (js/mentor-hours.js) on the Messages fake DOM: a mentor's ledger and totals,
// a teacher's queue with Approve with minutes and Reject with a note, and the printable log.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDom, fakeEvent, settle } from '../../messages/tests/fake-dom.mjs';
import { MentorHoursPage } from '../js/mentor-hours.js';

const WORDS = (() => {
  const words = { reasons: {} };
  let inReasons = false;
  readFileSync(new URL('../data/mentor_tools.yml', import.meta.url), 'utf8').split('\n').forEach(line => {
    if (line === 'reasons:') { inReasons = true; return; }
    const match = line.match(/^( {2})?([A-Za-z_]+): (.*)$/);
    if (!match) return;
    const value = match[3].replace(/^'(.*)'$/, '$1');
    if (match[1] && inReasons) words.reasons[match[2]] = value;
    else if (!match[1]) words[match[2]] = value;
  });
  return words;
})();
const EVIL = '<img src=x onerror=alert(1)>';

const hour = (overrides = {}) => ({
  id: 1, mentor: { uid: 'callmentor', name: 'Morgan Mentor' },
  room: { id: 9, type: 'GROUP', key: '12', title: 'OCS Comm and Cap' },
  startedAt: '2026-12-16T18:00:00Z', endedAt: '2026-12-16T18:40:00Z',
  supervisedMinutes: 12, approvedMinutes: null, status: 'pending', note: null, decidedBy: null, decidedAt: null,
  ...overrides,
});

function fakeApi(person, answers = {}) {
  const sent = [];
  const api = {
    javaURI: 'http://spring',
    sent,
    async request(method, url, body) {
      sent.push([method, url.replace('http://spring', ''), body]);
      const path = url.replace('http://spring', '');
      if (path === '/api/person/get') {
        if (person instanceof Error) throw person;
        return person;
      }
      const answer = answers[`${method} ${path.split('?')[0]}`];
      if (answer instanceof Error) throw answer;
      return typeof answer === 'function' ? answer(body, path) : answer;
    },
  };
  return api;
}

async function open(person, answers, view = '') {
  installFakeDom();
  const root = document.createElement('div');
  document.body.append(root);
  const api = fakeApi(person, answers);
  const page = await MentorHoursPage.start({ root, api, words: WORDS, baseurl: '/pages', search: view, print: () => api.sent.push(['print']) });
  await settle();
  return { root, page, api };
}

const MENTOR = { id: 3, uid: 'callmentor', name: 'Morgan Mentor', roles: [{ name: 'ROLE_USER' }, { name: 'ROLE_MENTOR' }] };
const TEACHER = { id: 4, uid: 'callteacher', name: 'Avery Teacher', roles: ['ROLE_USER', 'ROLE_TEACHER'] };

test('a mentor sees each call’s hours with its status, totals, and a link to the call’s chat', async () => {
  const { root } = await open(MENTOR, {
    'GET /api/mentor-hours/mine': { hours: [hour(), hour({ id: 2, status: 'approved', approvedMinutes: 10 }), hour({ id: 3, status: 'rejected', note: 'Camera was off' })],
      totals: { pendingMinutes: 12, approvedMinutes: 70, monthApprovedMinutes: 10 } },
  });
  assert.deepEqual(root.querySelectorAll('dd').map(dd => dd.textContent), ['10 min', '70 min', '12 min']);
  const rows = root.querySelectorAll('.ocs__board-row');
  assert.deepEqual(rows.map(row => row.querySelector('.ocs__status-pill').textContent), ['Waiting', 'Approved', 'Rejected']);
  assert.equal(rows[0].querySelector('a').getAttribute('href'), '/pages/dm?group=12');
  assert.match(rows[1].textContent, /approved 10 of 12 min/);
  assert.match(rows[2].textContent, /not approved: Camera was off/);
});

test('each queue row links to its call’s record, and the mentor’s name opens their log', async () => {
  const { root } = await open(TEACHER, { 'GET /api/mentor-hours': { hours: [hour()] } });
  const row = root.querySelector('.ocs__board-row');
  assert.equal(row.querySelector('.ocs__board-what').getAttribute('href'), '?log=callmentor');
  const record = row.querySelector('.ocs__board-where').querySelector('a');
  assert.ok(record, 'the call’s room links to its record');
  assert.equal(record.getAttribute('href'), '/pages/dm?group=12');
  assert.equal(record.textContent, 'OCS Comm and Cap');
  assert.equal(record.getAttribute('aria-label'), `OCS Comm and Cap: ${WORDS.record}`);
  assert.equal(row.querySelector('.ocs__board-where').textContent, 'OCS Comm and Cap · 12 min with a teacher');
});

test('a call with no chat to link names its room as plain text in the muted cell', async () => {
  const { root } = await open(TEACHER, { 'GET /api/mentor-hours': { hours: [hour({ room: { id: 9, type: null, key: null, title: 'Room 104' } })] } });
  const where = root.querySelector('.ocs__board-row').querySelector('.ocs__board-where');
  assert.equal(where.children.length, 0, 'no link and no span, which a theme would recolour');
  assert.equal(where.textContent, 'Room 104 · 12 min with a teacher');
});

test('a mentor with no hours is told how hours are counted', async () => {
  const { root } = await open(MENTOR, { 'GET /api/mentor-hours/mine': { hours: [], totals: { pendingMinutes: 0, approvedMinutes: 0, monthApprovedMinutes: 0 } } });
  assert.match(root.textContent, /No hours yet/);
});

test('each view’s title row holds what acts on it, right above what it names', async () => {
  const mine = await open(MENTOR, { 'GET /api/mentor-hours/mine': { hours: [hour()], totals: {} } });
  const ledger = mine.root.children[0];
  const [header, body] = ledger.children;
  assert.ok(header.className.split(' ').includes('ocs__card-header'));
  assert.equal(header.children[0].tagName, 'H3');
  assert.match(header.querySelector('a').getAttribute('href'), /^\?log=callmentor$/, 'Print my log is the row’s action');
  assert.ok(body.querySelector('.ocs__board'), 'the ledger follows its title');

  const queue = await open(TEACHER, { 'GET /api/mentor-hours': { hours: [hour()] } });
  const [queueHeader] = queue.root.children[0].children;
  assert.equal(queueHeader.children[0].tagName, 'H3');
  assert.ok(queueHeader.querySelector('[role="group"]'), 'the filters are the queue’s action row');
});

test('a teacher approves with the minutes and a note, and the hour leaves the queue', async () => {
  const { root, api } = await open(TEACHER, {
    'GET /api/mentor-hours': { hours: [hour(), hour({ id: 2, mentor: { uid: 'callmentor2', name: 'Drew Mentor' } })] },
    'POST /api/mentor-hours/1/approve': body => hour({ status: 'approved', approvedMinutes: body.minutes, note: body.note }),
  });
  assert.equal(api.sent.find(call => call[1].startsWith('/api/mentor-hours?'))[1], '/api/mentor-hours?status=pending');
  const decide = root.querySelectorAll('.ocs__board-row')[0].querySelector('button');
  const slot = root.querySelector('[id="mentor-hours-editor"]');
  assert.equal(slot.hidden, true, 'the editor takes no room until Decide opens it');
  assert.equal(slot.className, '', 'a grammar class that sets display (ocs__stack) would beat the hidden attribute');
  decide.dispatchEvent(fakeEvent('click', { target: decide }));
  assert.equal(slot.hidden, false);
  const minutes = root.querySelector('[data-field="minutes"]');
  assert.equal(minutes.value, '12');
  minutes.value = '15';
  root.querySelector('[data-decision="approve"]').dispatchEvent(fakeEvent('click', { target: root.querySelector('[data-decision="approve"]') }));
  await settle();
  assert.match(root.textContent, /Approve between 1 and 12 minutes/);
  assert.equal(api.sent.filter(call => call[0] === 'POST').length, 0, 'nothing is sent above the minutes a teacher saw');
  minutes.value = '10';
  root.querySelector('[data-field="note"]').value = 'Great review';
  root.querySelector('[data-decision="approve"]').dispatchEvent(fakeEvent('click', { target: root.querySelector('[data-decision="approve"]') }));
  await settle();
  assert.deepEqual(api.sent.find(call => call[0] === 'POST'), ['POST', '/api/mentor-hours/1/approve', { minutes: 10, note: 'Great review' }]);
  assert.deepEqual(root.querySelectorAll('.ocs__board-row').filter(row => !row.hasAttribute('data-leaving')).map(row => row.dataset.hour), ['2']);
  assert.equal(slot.hidden, true, 'a decided hour closes the editor and its room');
});

test('the filter in use is filled, the way Topics shows its choice, and moves when another is picked', async () => {
  const { root } = await open(TEACHER, { 'GET /api/mentor-hours': { hours: [hour()] } });
  const pressed = () => root.querySelectorAll('button').filter(button => button.getAttribute('aria-pressed') === 'true');
  assert.deepEqual(pressed().map(button => button.textContent.trim()), [WORDS.filter_pending]);
  assert.ok(pressed()[0].className.split(' ').includes('fill'));
  const approved = root.querySelectorAll('button').find(button => button.textContent.trim() === WORDS.filter_approved);
  assert.ok(!approved.className.split(' ').includes('fill'));
  approved.dispatchEvent(fakeEvent('click', { target: approved }));
  await settle();
  assert.deepEqual(pressed().map(button => button.textContent.trim()), [WORDS.filter_approved]);
  assert.ok(pressed()[0].className.split(' ').includes('fill'));
});

test('the editor sets minutes beside the note, and the kit marks the field a refusal is about', async () => {
  installFakeDom();
  const root = document.createElement('div');
  document.body.append(root);
  const api = fakeApi(TEACHER, { 'GET /api/mentor-hours': { hours: [hour()] }, 'POST /api/mentor-hours/1/approve': body => hour({ status: 'approved', approvedMinutes: body.minutes }) });
  const failed = [];
  let cleared = 0;
  const motion = { Feedback: { failed: (control, options) => { failed.push([control, options]); return () => { cleared += 1; }; } } };
  await MentorHoursPage.start({ root, api, words: WORDS, baseurl: '/pages', search: '', motion, print: () => {} });
  await settle();
  const decide = root.querySelector('.ocs__board-row').querySelector('button');
  decide.dispatchEvent(fakeEvent('click', { target: decide }));
  const minutes = root.querySelector('[data-field="minutes"]');
  const note = root.querySelector('[data-field="note"]');
  const fields = minutes.closest('.ocs__split');
  assert.ok(fields && fields.contains(note), 'minutes and the note sit side by side on a wide page');
  assert.ok(fields.className.split(' ').includes('ocs__split--aside'), 'minutes take the narrow column');
  minutes.value = '99';
  const approve = root.querySelector('[data-decision="approve"]');
  approve.dispatchEvent(fakeEvent('click', { target: approve }));
  await settle();
  assert.equal(failed.length, 1);
  assert.equal(failed[0][0], minutes.closest('.ocs__field'), 'the reason goes under the minutes field');
  assert.equal(failed[0][1].field, minutes);
  assert.equal(failed[0][1].message, 'Approve between 1 and 12 minutes.');
  const message = root.querySelector('[data-field="message"]');
  assert.equal(message.parentElement, approve.parentElement, 'a refusal with no field is said beside the buttons');
  minutes.value = '10';
  approve.dispatchEvent(fakeEvent('click', { target: approve }));
  await settle();
  assert.equal(cleared, 1, 'trying again takes the old reason away');
  assert.deepEqual(api.sent.find(call => call[0] === 'POST')[2], { minutes: 10, note: null });
});

test('rejecting needs a note, and a refusal is said in words', async () => {
  const taken = Object.assign(new Error('409'), { status: 409, reason: 'NOT_PENDING' });
  const { root, api } = await open(TEACHER, {
    'GET /api/mentor-hours': { hours: [hour()] },
    'POST /api/mentor-hours/1/reject': taken,
  });
  const decide = root.querySelector('.ocs__board-row').querySelector('button');
  decide.dispatchEvent(fakeEvent('click', { target: decide }));
  const reject = root.querySelector('[data-decision="reject"]');
  reject.dispatchEvent(fakeEvent('click', { target: reject }));
  await settle();
  assert.match(root.textContent, /Write a note so the mentor knows why/);
  assert.equal(api.sent.filter(call => call[0] === 'POST').length, 0);
  root.querySelector('[data-field="note"]').value = 'Not a team call';
  reject.dispatchEvent(fakeEvent('click', { target: reject }));
  await settle();
  assert.deepEqual(api.sent.find(call => call[0] === 'POST'), ['POST', '/api/mentor-hours/1/reject', { note: 'Not a team call' }]);
  assert.match(root.textContent, /Someone already decided that one/);
});

test('the printable log lists the approved hours with their total, and Print prints', async () => {
  const { root, api } = await open(MENTOR, {
    'GET /api/mentor-hours/log': { mentor: { uid: 'callmentor', name: 'Morgan Mentor' },
      hours: [hour({ status: 'approved', approvedMinutes: 10, decidedBy: { uid: 'callteacher', name: 'Avery Teacher' } })], totals: { approvedMinutes: 10 } },
  }, '?log=callmentor');
  assert.equal(api.sent.find(call => call[1].startsWith('/api/mentor-hours/log'))[1], '/api/mentor-hours/log?uid=callmentor');
  assert.equal(root.querySelector('.ocs__print').querySelector('h2').textContent, 'Mentor hours: Morgan Mentor');
  assert.deepEqual(root.querySelectorAll('td').map(cell => cell.textContent).slice(1, 4), ['OCS Comm and Cap', '10', 'Avery Teacher']);
  const print = root.querySelector('[data-action="print"]');
  print.dispatchEvent(fakeEvent('click', { target: print }));
  assert.deepEqual(api.sent.at(-1), ['print']);
});

test('names, rooms and notes are set as text', async () => {
  const { root } = await open(TEACHER, {
    'GET /api/mentor-hours': { hours: [hour({ mentor: { uid: 'x', name: EVIL }, room: { type: 'GROUP', key: '12', title: EVIL }, note: EVIL })] },
  });
  assert.equal(root.querySelectorAll('img').length, 0);
  assert.match(root.textContent, /<img src=x/);
});

test('the page is for mentors and teachers, and a visitor is asked to sign in', async () => {
  const student = await open({ id: 1, uid: 'callstudent1', roles: ['ROLE_STUDENT'] }, {});
  assert.match(student.root.textContent, /Mentor hours are for mentors and teachers/);
  assert.equal(student.api.sent.length, 1, 'nothing but who is signed in');
  const visitor = await open(Object.assign(new Error('401'), { status: 401 }), {});
  assert.match(visitor.root.textContent, /Sign in to see mentor hours/);
});
