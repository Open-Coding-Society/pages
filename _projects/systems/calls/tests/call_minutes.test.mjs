// CallMinutes: a mentor hour's notes, a box per agenda section kept on this page (and in this tab's
// storage, so a reload keeps them), and "End and post minutes", which posts them to the team chat
// as one [[minutes]] message of text lines. A failed post keeps every note and offers Try again;
// leaving with notes that were never posted asks first.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fakeEvent, installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { AgendaNotes } from '../../messages/js/agenda-notes.js';
import { RecordMarkers } from '../../messages/js/record-markers.js';
import { Feedback } from '../../../../assets/js/motion/feedback.js';
import { Flap } from '../../../../assets/js/motion/flap.js';
import { Motion } from '../../../../assets/js/motion/motion.js';
import { CONFIG, answer, readRegistry, scriptedFetch } from './helpers.mjs';
import { GROUP_ID, XSS } from './mentor_hour_fixtures.mjs';

installFakeDom();
const { CallMinutes } = await import('../js/call-minutes.js');
const { CallsApi } = await import('../js/calls-api.js');

const ENTRY = readRegistry().call_panels.find((item) => item.id === 'agenda').entry;
const WORDS = ENTRY.text;
const SECTIONS = ENTRY.sections;
const CHAT = `/api/groups/chat/${GROUP_ID}/messages`;

class MemoryStorage {
  constructor() { this.items = new Map(); }
  getItem(key) { return this.items.has(key) ? this.items.get(key) : null; }
  setItem(key, value) { this.items.set(key, String(value)); }
  removeItem(key) { this.items.delete(key); }
}

const POSTED_AT = new Date('2026-12-16T23:52:00Z');
function minutesFor({ storage = new MemoryStorage(), replies = [() => answer(200, { id: 900, message: 'saved' })], beforePost = async () => {}, shipped } = {}) {
  const toasts = [];
  const warnings = [];
  let reply = 0;
  const { fetch, calls } = scriptedFetch(CONFIG.javaURI, (method, path) => {
    if (method === 'POST' && path === CHAT) {
      const next = replies[Math.min(reply, replies.length - 1)];
      reply += 1;
      return next();
    }
    return answer(404, { reason: 'not_found' });
  });
  const api = new CallsApi({ javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, fetch });
  const minutes = new CallMinutes({
    api, groupId: GROUP_ID, roomId: 41, sections: SECTIONS, words: WORDS, AgendaNotes, storage,
    motion: { Motion, Flap, Feedback, Toasts: { show: (text, options) => toasts.push({ text, ...options }) } },
    beforePost,
    now: () => POSTED_AT,
    warn: (message) => warnings.push(message),
    ...(shipped ? { shipped } : {}),
  });
  document.body.appendChild(minutes.element);
  return { minutes, calls, toasts, storage, warnings };
}

const notesBox = (minutes) => minutes.element.querySelector('textarea');
const postButton = (minutes) => minutes.element.querySelector('[data-call="post-minutes"]');
function type(minutes, text) {
  const box = notesBox(minutes);
  box.value = text;
  box.dispatchEvent(fakeEvent('input'));
}
const posted = (calls) => calls.filter((call) => call.method === 'POST' && call.path === CHAT).map((call) => call.body);

test('the notes box follows the section now running, and each section keeps its own notes', () => {
  const { minutes } = minutesFor();
  minutes.show('wins');
  assert.equal(minutes.element.querySelector('label').textContent, 'Notes for Wins');
  type(minutes, 'Demo order set');
  minutes.show('blockers');
  assert.equal(minutes.element.querySelector('label').textContent, 'Notes for Blockers');
  assert.equal(notesBox(minutes).value, '');
  type(minutes, 'The socket drops');
  minutes.show('wins');
  assert.equal(notesBox(minutes).value, 'Demo order set');
  assert.equal(minutes.element.querySelector('small').textContent, WORDS.notes_help);
  assert.equal(notesBox(minutes).getAttribute('aria-describedby'), minutes.element.querySelector('small').id);
});

test('someone typing keeps their box when the section moves on; it follows once they leave it', () => {
  const { minutes } = minutesFor();
  minutes.show('wins');
  const box = notesBox(minutes);
  box.focus();
  type(minutes, 'Login works');
  minutes.show('blockers');
  assert.equal(minutes.element.querySelector('label').textContent, 'Notes for Wins', 'the words stay with the section they were typed for');
  type(minutes, 'Login works\nDeploy works');
  document.activeElement = null;
  box.dispatchEvent(fakeEvent('blur'));
  assert.equal(minutes.element.querySelector('label').textContent, 'Notes for Blockers');
  assert.equal(box.value, '');
  minutes.show('wins');
  assert.equal(box.value, 'Login works\nDeploy works');
});

test('the notes live in this tab\'s storage, so a reload during the call keeps them', () => {
  const storage = new MemoryStorage();
  const first = minutesFor({ storage }).minutes;
  first.show('next-steps');
  type(first, 'Write the pitch');
  first.destroy();
  const again = minutesFor({ storage }).minutes;
  again.show('next-steps');
  assert.equal(notesBox(again).value, 'Write the pitch');
  assert.equal(again.hasNotes(), true);
});

test('the minutes are one [[minutes]] message: a line per point, labelled with its section, in agenda order', async () => {
  const { minutes, calls, toasts } = minutesFor();
  minutes.show('next-steps');
  type(minutes, 'Write the pitch\n\n  Ask Ms. Lee about the room  ');
  minutes.show('wins');
  type(minutes, 'Demo order set');
  postButton(minutes).click();
  await settle();
  const [body] = posted(calls);
  assert.deepEqual(body, {
    message: '[[minutes]]\nWins: Demo order set\nNext steps: Write the pitch\nNext steps: Ask Ms. Lee about the room',
    image: null,
  });
  // Messages reads it back as the same lines, which is what the next briefing shows.
  assert.deepEqual(RecordMarkers.minutesLines(RecordMarkers.parse(body.message).body), [
    { label: 'Wins', text: 'Demo order set' },
    { label: 'Next steps', text: 'Write the pitch' },
    { label: 'Next steps', text: 'Ask Ms. Lee about the room' },
  ]);
  assert.equal(postButton(minutes).getAttribute('data-state'), 'done');
  assert.equal(postButton(minutes).textContent, WORDS.posted);
  assert.deepEqual(toasts.map((toast) => toast.text), [WORDS.posted_toast]);
  assert.equal(calls[0].init.credentials, 'include');
});

test('markup in a note is posted as the characters typed and never becomes an element', async () => {
  const { minutes, calls } = minutesFor();
  minutes.show('blockers');
  type(minutes, `${XSS} broke the build`);
  assert.equal(notesBox(minutes).value, `${XSS} broke the build`, 'the box holds the characters typed');
  postButton(minutes).click();
  await settle();
  assert.equal(posted(calls)[0].message, '[[minutes]]\nBlockers: &lt;img src=x onerror=alert(1)&gt; broke the build');
  assert.equal(minutes.element.querySelectorAll('img').length, 0);
});

test('a post that fails keeps every note, says so, and Try again posts the same minutes', async () => {
  const { minutes, calls, toasts, warnings } = minutesFor({ replies: [() => answer(500, { reason: 'boom' }), () => answer(200, { id: 901 })] });
  minutes.show('wins');
  type(minutes, 'Demo order set');
  postButton(minutes).click();
  await settle();
  const banner = minutes.element.querySelector('.ocs__banner--bad');
  assert.ok(banner, 'the failure is a bad banner under the notes');
  assert.equal(banner.querySelector('.ocs__banner-text').textContent, WORDS.post_failed);
  assert.equal(notesBox(minutes).value, 'Demo order set');
  assert.equal(postButton(minutes).getAttribute('data-state'), null, 'the button is itself again');
  assert.notEqual(minutes.beforeLeave(), null, 'nothing was posted, so leaving still asks');
  assert.equal(warnings.length, 1, 'the failure is in the console for whoever looks');
  banner.querySelector('[data-call="retry-minutes"]').click();
  await settle();
  assert.equal(posted(calls).length, 2);
  assert.deepEqual(posted(calls)[1], posted(calls)[0]);
  assert.equal(minutes.element.querySelector('.ocs__banner--bad'), null);
  assert.deepEqual(toasts.map((toast) => toast.text), [WORDS.posted_toast]);
});

test('with no notes the box says so and nothing is sent', async () => {
  const { minutes, calls } = minutesFor();
  minutes.show('wins');
  type(minutes, '   \n  ');
  postButton(minutes).click();
  await settle();
  assert.equal(posted(calls).length, 0);
  const field = minutes.element.querySelector('.ocs__field');
  assert.equal(field.getAttribute('data-state'), 'failed');
  assert.ok(field.textContent.includes(WORDS.no_notes));
  assert.equal(notesBox(minutes).getAttribute('aria-invalid'), 'true');
  // Typing clears the complaint.
  type(minutes, 'Login works');
  assert.equal(field.getAttribute('data-state'), null);
});

test('End and post minutes ends the agenda first; if that fails the minutes still go', async () => {
  const order = [];
  const { minutes, calls } = minutesFor({ beforePost: async () => { order.push('stop'); throw new Error('409'); } });
  minutes.show('wins');
  type(minutes, 'Demo order set');
  postButton(minutes).click();
  await settle();
  order.push(...posted(calls).map(() => 'post'));
  assert.deepEqual(order, ['stop', 'post']);
});

test('leaving with notes that were never posted asks once; posted or empty notes don\'t', async () => {
  const { minutes } = minutesFor();
  assert.equal(minutes.beforeLeave(), null, 'nothing written: leave');
  minutes.show('wins');
  type(minutes, 'Demo order set');
  assert.deepEqual(minutes.beforeLeave(), { title: WORDS.leave_title, text: WORDS.leave_text, confirm: WORDS.leave_confirm });
  postButton(minutes).click();
  await settle();
  assert.equal(minutes.beforeLeave(), null, 'posted: leave');
  type(minutes, 'Demo order set\nOne more thing');
  assert.notEqual(minutes.beforeLeave(), null, 'a note added after posting asks again');
});

test('posted notes leave this tab\'s storage, so the team\'s next mentor hour starts clean', async () => {
  const storage = new MemoryStorage();
  const { minutes } = minutesFor({ storage });
  minutes.show('wins');
  type(minutes, 'Demo order set');
  postButton(minutes).click();
  await settle();
  assert.equal(notesBox(minutes).value, '', 'posted: the box starts over');
  const next = minutesFor({ storage }).minutes;
  next.show('wins');
  assert.equal(notesBox(next).value, '');
});

test('a tab that can\'t store (private mode) still keeps the notes on the page', () => {
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
  const { minutes } = minutesFor({ storage: broken });
  minutes.show('wins');
  type(minutes, 'Demo order set');
  minutes.show('asks');
  minutes.show('wins');
  assert.equal(notesBox(minutes).value, 'Demo order set');
});

test('posted: every section\'s box starts over, and a line says when the minutes went to the team chat until someone writes again', async () => {
  const { minutes, calls } = minutesFor();
  minutes.show('wins');
  type(minutes, 'Demo order set');
  minutes.show('blockers');
  type(minutes, 'Socket drops');
  postButton(minutes).click();
  await settle();
  const line = minutes.element.querySelector('[data-call="minutes-posted"]');
  const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(POSTED_AT);
  assert.equal(line.textContent, WORDS.posted_line.replace('{time}', time));
  // The toast already says it once to a screen reader; the line stays for whoever looks later.
  assert.equal(line.getAttribute('role'), null);
  assert.equal(notesBox(minutes).value, '');
  minutes.show('wins');
  assert.equal(notesBox(minutes).value, '', 'the other sections start over too');
  // Pressing again with nothing new posts nothing (no second copy of the same minutes).
  postButton(minutes).click();
  await settle();
  assert.equal(posted(calls).length, 1);
  type(minutes, 'One more thing');
  assert.equal(minutes.element.querySelector('[data-call="minutes-posted"]'), null, 'writing again takes the line away');
});

// Shipped during this call (capstone's GitHub showcase, docs/github-showcase.md): the room state's
// "ship" section keeps the call's latest moments, newest first; the minutes carry them oldest first
// under their own label, after the notes, as text.
const SHIPPED = [
  { kind: 'checks', count: 1, number: null, title: null, url: null, branch: 'main', state: 'passing', at: '2026-12-16T23:50:00Z' },
  { kind: 'merge', count: 2, number: null, title: null, url: null, branch: null, state: null, at: '2026-12-16T23:46:00Z' },
  { kind: 'push', count: 3, number: null, title: null, url: 'https://github.com/ocs-demo/comm-and-cap/commits/main', branch: 'main', state: null, at: '2026-12-16T23:40:00Z' },
  { kind: 'merge', count: 1, number: 42, title: 'Split the login form', url: 'https://github.com/ocs-demo/comm-and-cap/pull/42', branch: null, state: null, at: '2026-12-16T23:31:00Z' },
  { kind: 'deploy', count: 1 },
  null,
];

test('the minutes end with what shipped during the call, oldest first, under its own label', async () => {
  const { minutes, calls } = minutesFor({ shipped: () => SHIPPED });
  minutes.show('wins');
  type(minutes, 'Demo order set');
  postButton(minutes).click();
  await settle();
  const [body] = posted(calls);
  assert.equal(body.message, [
    '[[minutes]]',
    'Wins: Demo order set',
    'Shipped during this call: Merged #42: Split the login form',
    'Shipped during this call: 3 commits pushed to main',
    'Shipped during this call: 2 pull requests merged',
    'Shipped during this call: Checks passing again on main',
  ].join('\n'));
  assert.deepEqual(RecordMarkers.minutesLines(RecordMarkers.parse(body.message).body).slice(1).map((line) => line.label), Array(4).fill('Shipped during this call'));
});

test('with nothing typed but something shipped, the minutes still go, with only what shipped', async () => {
  const { minutes, calls } = minutesFor({ shipped: () => [SHIPPED[3]] });
  minutes.show('wins');
  postButton(minutes).click();
  await settle();
  assert.equal(posted(calls)[0].message, '[[minutes]]\nShipped during this call: Merged #42: Split the login form');
  assert.equal(minutes.beforeLeave(), null, 'what shipped is the call\'s, so leaving never asks about it');
});

test('a title from GitHub is posted as its characters', async () => {
  const { minutes, calls } = minutesFor({ shipped: () => [{ ...SHIPPED[3], title: XSS }] });
  minutes.show('wins');
  postButton(minutes).click();
  await settle();
  const { message } = posted(calls)[0];
  assert.doesNotMatch(message, /<img/);
  assert.ok(RecordMarkers.minutesLines(RecordMarkers.parse(message).body)[0].text.includes(XSS));
});

test('the words for what shipped are the agenda\'s', () => {
  ['shipped_label', 'shipped_merge', 'shipped_merge_untitled', 'shipped_merges', 'shipped_push_one', 'shipped_push_many', 'shipped_checks_passing', 'shipped_checks_failing']
    .forEach((key) => assert.equal(typeof WORDS[key], 'string', key));
  const newestFirst = [{ kind: 'merge', count: 1, number: 7, title: null }, { kind: 'checks', state: 'failing', branch: 'dev' }, { kind: 'push', count: 1, branch: 'dev' }];
  assert.deepEqual(CallMinutes.shippedLines(newestFirst, WORDS).map((line) => line.text), ['1 commit pushed to dev', 'Checks failing on dev', 'Merged #7']);
});
