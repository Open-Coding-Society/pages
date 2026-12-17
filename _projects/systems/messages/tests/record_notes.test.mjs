// How the log draws the records a chat keeps (record-notes.js): a call's start and end as lines
// on a timeline, with Join while the call is live and "Ended" after; a team's notes (agenda
// items, questions, minutes, other systems' kinds) as messages whose words follow a pill. History
// is still; a line that arrives live lands (MOTION 5.9). Every word is text.
import assert from 'node:assert/strict';
import test from 'node:test';

import { fakeEvent, installFakeDom } from './fake-dom.mjs';

const { document } = installFakeDom();

const { createMessageLog } = await import('../js/message-log.js');
const { RecordNotes } = await import('../js/record-notes.js');

const me = { uid: 'ada', name: 'Ada Lovelace', pfp: null };
const richText = {
  renderRichMessage(container, raw) { container.appendChild(document.createTextNode(String(raw ?? ''))); },
};

function makeLog(options = {}) {
  const element = document.createElement('div');
  document.body.appendChild(element);
  const log = createMessageLog(element, { richText, me, onEdit() {}, onDelete() {}, onReply() {}, baseurl: '/pages', ...options });
  return { element, log };
}

const at = minute => new Date(Date.UTC(2026, 11, 9, 18, minute)).toISOString();
const message = (id, body, extra = {}) => ({
  id, key: id, senderKey: 'Grace Hopper', senderName: 'Grace Hopper', senderPfp: null,
  body, sentAt: at(0), edited: false, deleted: false, image: null, ...extra,
});
const STARTED = '[[call:started|5|GROUP|12]]';
const ENDED = `[[call:ended|5|GROUP|12|${at(0)}|${at(23)}|Ada%20Lovelace:ROLE_TEACHER,Bo:|0]]`;
const lineOf = (element, key) => element.querySelector(`li[data-key="${key}"]`);
const rowOf = (element, key) => element.querySelector(`.chat-msg[data-key="${key}"]`);
const words = node => node.textContent.replace(/\s+/g, ' ').trim();
const joinOf = line => line.querySelector('a.ocs__btn');

// ── Call records ───────────────────────────────────────────────────────────────────────

test('a call\'s start and end are lines on a timeline, with no avatar, actions or raw marker', () => {
  const { element, log } = makeLog();
  log.append(message('m1', STARTED, { sentAt: at(0) }), true);
  log.append(message('m2', ENDED, { sentAt: at(23) }), true);
  const timeline = element.querySelector('ol[data-records]');
  assert.ok(timeline.classList.contains('ocs__tree') && timeline.classList.contains('ocs__tree--timeline') && timeline.classList.contains('chat-system'));
  const [started, ended] = timeline.querySelectorAll('li.ocs__tree-item');
  assert.equal(started.dataset.record, 'call:started');
  assert.match(words(started), /^Call started · /);
  assert.equal(started.querySelector('time').getAttribute('datetime'), at(0));
  assert.match(words(ended), /^Call ended · 23 min · 2 people: Ada Lovelace and Bo · /);
  assert.equal(element.querySelector('.chat-avatar'), null);
  assert.equal(element.querySelector('.chat-msg-action'), null);
  assert.doesNotMatch(element.textContent, /\[\[|call:|%20/);
  assert.equal(log.lastOwnMessage(), null, 'the ↑ key never edits a record Spring wrote as you');
});

test('a call\'s figures are flap cells, one per digit and one per word, each an <i>', () => {
  const { element, log } = makeLog();
  log.append(message('m2', ENDED), false);
  const [duration, people] = lineOf(element, 'm2').querySelectorAll('b.ocs__flap');
  assert.deepEqual(duration.querySelectorAll('.ocs__flap-cell').map(cell => cell.textContent), ['2', '3', ' min']);
  assert.deepEqual(people.querySelectorAll('.ocs__flap-cell').map(cell => cell.tagName), ['I', 'I']);
  assert.equal(people.textContent, '2 people');
  assert.deepEqual(RecordNotes.cells('1 h 5 min'), ['1', ' h ', '5', ' min']);
  assert.deepEqual(RecordNotes.cells('less than a minute'), ['less than a minute']);
});

test('consecutive call lines share a timeline; a message or a new day starts another', () => {
  const { element, log } = makeLog();
  log.append(message('m1', STARTED, { sentAt: at(0) }), false);
  log.append(message('m2', ENDED, { sentAt: at(23) }), false);
  log.append(message('m3', 'thanks all', { sentAt: at(24) }), false);
  log.append(message('m4', '[[call:started|5|GROUP|12]]', { sentAt: at(30) }), false);
  log.append(message('m5', '[[call:started|9|GROUP|12]]', { sentAt: new Date(Date.UTC(2026, 11, 10, 18)).toISOString() }), false);
  const timelines = element.querySelectorAll('ol[data-records]');
  assert.deepEqual(timelines.map(list => list.querySelectorAll('li').length), [2, 1, 1]);
  assert.equal(element.querySelectorAll('.chat-day').length, 2);
});

test('a call\'s people read as a few names and how many more, counting the ones Spring left out', () => {
  const { element, log } = makeLog();
  log.append(message('m1', `[[call:ended|5|GROUP|12|${at(0)}|${at(65)}|A:,B:,C:,D:|3]]`), false);
  assert.match(words(lineOf(element, 'm1')), /Call ended · 1 h 5 min · 7 people: A, B and 5 more/);
  log.append(message('m2', `[[call:ended|5|GROUP|12|${at(0)}|${at(0)}|Bo:|0]]`), false);
  assert.match(words(lineOf(element, 'm2')), /Call ended · less than a minute · 1 person: Bo/);
});

test('names in a record are text, whatever they hold', () => {
  const { element, log } = makeLog();
  const name = encodeURIComponent('<img src=x onerror=alert(1)>');
  log.append(message('m1', `[[call:ended|5|GROUP|12|${at(0)}|${at(5)}|${name}:|0]]`), false);
  assert.equal(element.querySelector('img'), null);
  assert.match(lineOf(element, 'm1').textContent, /<img src=x onerror=alert\(1\)>/);
});

test('a malformed call record, or one inside other words, is an ordinary message', () => {
  const { element, log } = makeLog();
  log.append(message('m1', '[[call:started|5|TEAM|12]]'), false);
  log.append(message('m2', `see ${STARTED}`), false);
  assert.equal(element.querySelector('ol[data-records]'), null);
  assert.equal(element.querySelectorAll('.chat-msg').length, 2);
});

// ── Join and Ended ─────────────────────────────────────────────────────────────────────

test('the log says whether it shows a call\'s start, so the pane asks about live calls only then', () => {
  const { log } = makeLog({ joinCalls: true });
  assert.equal(log.hasCallStarts(), false);
  log.append(message('m2', ENDED), false);
  assert.equal(log.hasCallStarts(), false);
  log.append(message('m1', STARTED), false);
  assert.equal(log.hasCallStarts(), true);
  log.clear();
  assert.equal(log.hasCallStarts(), false);
});

test('Join shows on the newest start of a room only while the call is live, and only when the host checks calls', () => {
  const quiet = makeLog();
  quiet.log.append(message('m1', STARTED), false);
  quiet.log.setLiveCalls([5]);
  assert.equal(joinOf(lineOf(quiet.element, 'm1')), null, 'a chat beside a call never offers Join');

  const { element, log } = makeLog({ joinCalls: true });
  log.append(message('m1', STARTED), false);
  assert.equal(joinOf(lineOf(element, 'm1')), null, 'history waits for the check');
  log.setLiveCalls([5]);
  const join = joinOf(lineOf(element, 'm1'));
  assert.equal(join.getAttribute('href'), '/pages/calls/?group=12');
  assert.equal(join.textContent, 'Join');
  assert.ok(['small', 'accent', 'fill'].every(name => join.classList.contains(name)));
  log.setLiveCalls([]);
  assert.equal(joinOf(lineOf(element, 'm1')), null, 'a call that ended without its record loses Join');
});

test('a start that arrives live offers Join at once; its end turns it into Ended', () => {
  const { element, log } = makeLog({ joinCalls: true });
  log.append(message('m1', STARTED), false, { live: true });
  assert.ok(joinOf(lineOf(element, 'm1')));
  log.setLiveCalls([5]);
  log.append(message('m2', ENDED), false, { live: true });
  const started = lineOf(element, 'm1');
  assert.equal(joinOf(started), null);
  const pill = started.querySelector('b.ocs__status-pill.ocs__status-pill--neutral');
  assert.equal(pill.textContent, 'Ended');
});

test('the next call in the same room gets its own Join; the finished one stays Ended', () => {
  const { element, log } = makeLog({ joinCalls: true });
  log.append(message('m1', STARTED), false);
  log.append(message('m2', ENDED), false);
  log.append(message('m3', 'next week?'), false);
  log.append(message('m4', STARTED), false);
  log.setLiveCalls([5]);
  assert.equal(joinOf(lineOf(element, 'm1')), null);
  assert.equal(lineOf(element, 'm1').querySelector('.ocs__status-pill').textContent, 'Ended');
  assert.ok(joinOf(lineOf(element, 'm4')));
  // Two starts with no end between (a record Spring never wrote): only the newest offers Join.
  log.append(message('m5', STARTED), false);
  assert.equal(joinOf(lineOf(element, 'm4')), null);
  assert.ok(joinOf(lineOf(element, 'm5')));
});

test('Join opens a direct message\'s or a course\'s call the way the call page reads it', () => {
  const { element, log } = makeLog({ joinCalls: true, baseurl: '' });
  log.append(message('m1', '[[call:started|9|DM|34]]'), false);
  log.append(message('m2', 'hi'), false);
  log.append(message('m3', '[[call:started|3|COURSE|CSA]]'), false);
  log.setLiveCalls([9, 3]);
  assert.equal(joinOf(lineOf(element, 'm1')).getAttribute('href'), '/calls/?dm=34');
  assert.equal(joinOf(lineOf(element, 'm3')).getAttribute('href'), '/calls/?course=CSA');
  assert.equal(RecordNotes.joinHref({ contextType: 'GROUP', contextKey: '12' }, '/pages/'), '/pages/calls/?group=12');
});

test('deleting an end record gives its call back its Join while the call is live', () => {
  const { element, log } = makeLog({ joinCalls: true });
  log.append(message('m1', STARTED), false);
  log.append(message('m2', ENDED), false);
  log.setLiveCalls([5]);
  log.markDeleted('m2');
  assert.equal(lineOf(element, 'm2'), null);
  assert.ok(joinOf(lineOf(element, 'm1')));
  assert.equal(lineOf(element, 'm1').querySelector('.ocs__status-pill'), null);
  log.markDeleted('m1');
  assert.equal(element.querySelector('ol[data-records]'), null, 'an empty timeline goes too');
});

// ── Landing ────────────────────────────────────────────────────────────────────────────

test('history is still: nothing is marked fresh', () => {
  const { element, log } = makeLog();
  log.append(message('m1', STARTED), false);
  log.append(message('m2', ENDED), false);
  log.append(message('m3', '[[minutes]]\nWins: Login works'), false);
  assert.equal(element.querySelector('[data-fresh]'), null);
  assert.equal(element.querySelector('[data-changed]'), null);
});

test('a line that arrives live at the bottom lands: it wipes in with its figures turning over, then its tint settles', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { element, log } = makeLog();
  log.append(message('m2', ENDED), false, { live: true });
  const line = lineOf(element, 'm2');
  assert.equal(line.dataset.fresh, 'landing');
  // In the same turn: a cell marked later would show in the wipe first, then blank and rise again.
  assert.equal(line.querySelectorAll('.ocs__flap-cell[data-changed]').length, 5);
  // The grammar holds the marked cells back 120ms (MOTION 5.9's beat), so they turn as the wipe passes.
  const flaps = line.querySelectorAll('.ocs__flap');
  assert.equal(flaps.length, 2);
  assert.deepEqual(flaps.map(flap => flap.style.getPropertyValue('--ocs-delay')), ['120ms', '120ms']);
  assert.equal(line.style.getPropertyValue('--ocs-stagger-index'), '', 'one line alone has no place to wait for');
  t.mock.timers.tick(RecordNotes.SETTLE_AT_MS - 1);
  assert.equal(line.dataset.fresh, 'landing');
  t.mock.timers.tick(1);
  assert.equal(line.hasAttribute('data-fresh'), false);
  assert.equal(line.querySelector('[data-changed]'), null);
  assert.deepEqual(flaps.map(flap => flap.style.getPropertyValue('--ocs-delay')), ['', '']);
});

test('a later entry in a timeline lands at once too: one live entry has no stagger to wait for', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { element, log } = makeLog();
  log.append(message('m1', STARTED), false);
  log.append(message('m2', ENDED), false, { live: true });
  const line = lineOf(element, 'm2');
  assert.equal(line.querySelectorAll('.ocs__flap-cell[data-changed]').length, 5);
  t.mock.timers.tick(RecordNotes.SETTLE_AT_MS);
  assert.equal(line.hasAttribute('data-fresh'), false);
  assert.equal(line.querySelector('[data-changed]'), null);
});

test('with reduced motion a line that arrives live just appears: its figures stay still and its tint settles', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const queries = [];
  globalThis.matchMedia = query => {
    queries.push(query);
    return { matches: query === '(prefers-reduced-motion: reduce)' };
  };
  t.after(() => { delete globalThis.matchMedia; });
  const { element, log } = makeLog();
  log.append(message('m2', ENDED), false, { live: true });
  const line = lineOf(element, 'm2');
  assert.ok(queries.includes('(prefers-reduced-motion: reduce)'));
  assert.equal(line.dataset.fresh, 'landing', 'the grammar fades it in and tints it');
  assert.equal(line.querySelector('[data-changed]'), null);
  assert.equal(line.querySelector('.ocs__flap').style.getPropertyValue('--ocs-delay'), '', 'nothing waits to move');
  t.mock.timers.tick(RecordNotes.SETTLE_AT_MS);
  assert.equal(line.hasAttribute('data-fresh'), false);
});

test('a line that arrives while you read above keeps its tint until half of it has been in view for a second', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const observers = [];
  globalThis.IntersectionObserver = class {
    constructor(callback, options) {
      this.callback = callback;
      this.options = options;
      this.targets = new Set();
      observers.push(this);
    }

    observe(target) { this.targets.add(target); }

    unobserve(target) { this.targets.delete(target); }

    disconnect() { this.targets.clear(); }
  };
  t.after(() => { delete globalThis.IntersectionObserver; });
  const { element, log } = makeLog();
  element.scrollHeight = 2000;
  element.clientHeight = 400;
  element.scrollTop = 0;
  log.append(message('m2', ENDED), false, { live: true });
  const line = lineOf(element, 'm2');
  assert.equal(line.dataset.fresh, '', 'tinted, but no wipe out of sight');
  const [observer] = observers;
  assert.equal(observer.options.root, element);
  assert.equal(observer.options.threshold, 0.5);
  observer.callback([{ target: line, isIntersecting: true, intersectionRatio: 0.6 }]);
  t.mock.timers.tick(RecordNotes.SEEN_MS - 1);
  observer.callback([{ target: line, isIntersecting: false, intersectionRatio: 0 }]);
  t.mock.timers.tick(RecordNotes.SEEN_MS);
  assert.equal(line.dataset.fresh, '', 'scrolled away before a second passed');
  observer.callback([{ target: line, isIntersecting: true, intersectionRatio: 1 }]);
  t.mock.timers.tick(RecordNotes.SEEN_MS);
  assert.equal(line.hasAttribute('data-fresh'), false);
  assert.equal(observer.targets.size, 0, 'it stops watching');
});

test('minutes that arrive live land section by section', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { element, log } = makeLog();
  log.append(message('m1', '[[minutes]]\nWins: Login works\nBlockers: Socket drops'), false, { live: true });
  const sections = rowOf(element, 'm1').querySelectorAll('li.ocs__tree-item');
  assert.deepEqual(sections.map(section => section.dataset.fresh), ['landing', 'landing']);
  // The grammar staggers by the number the log gives each section, never by its place in a list.
  assert.deepEqual(sections.map(section => section.style.getPropertyValue('--ocs-stagger-index')), ['0', '1']);
  t.mock.timers.tick(RecordNotes.SETTLE_AT_MS + RecordNotes.STAGGER_MS - 1);
  assert.equal(sections[1].dataset.fresh, 'landing', 'the settle waits for the last section');
  t.mock.timers.tick(1);
  assert.equal(rowOf(element, 'm1').querySelector('[data-fresh]'), null);
  assert.deepEqual(sections.map(section => section.style.getPropertyValue('--ocs-stagger-index')), ['', '']);
});

test('minutes with more sections than the stagger has steps share the last step', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { element, log } = makeLog();
  const lines = Array.from({ length: RecordNotes.STAGGER_STEPS + 3 }, (_, index) => `Note ${index + 1}: item`);
  log.append(message('m1', `[[minutes]]\n${lines.join('\n')}`), false, { live: true });
  const sections = rowOf(element, 'm1').querySelectorAll('li.ocs__tree-item');
  assert.equal(sections.length, lines.length);
  const numbers = sections.map(section => Number(section.style.getPropertyValue('--ocs-stagger-index')));
  assert.deepEqual(numbers.slice(0, RecordNotes.STAGGER_STEPS + 1), Array.from({ length: RecordNotes.STAGGER_STEPS + 1 }, (_, index) => index));
  assert.ok(numbers.slice(RecordNotes.STAGGER_STEPS).every(number => number === RecordNotes.STAGGER_STEPS));
});

test('clearing the log stops what a landing line had waiting', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { element, log } = makeLog();
  log.append(message('m2', ENDED), false, { live: true });
  const line = lineOf(element, 'm2');
  log.clear();
  t.mock.timers.tick(RecordNotes.SETTLE_AT_MS);
  assert.equal(line.dataset.fresh, 'landing', 'nothing touches a line that left the log');
});

test('reveal scrolls to a call line and tints it for a moment', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { element, log } = makeLog();
  log.append(message('m1', STARTED), false);
  assert.equal(log.reveal('m1'), true);
  const line = lineOf(element, 'm1');
  assert.deepEqual(line.scrolledIntoView, { block: 'center' });
  assert.equal(line.dataset.fresh, '');
  t.mock.timers.tick(RecordNotes.FOUND_MS);
  assert.equal(line.hasAttribute('data-fresh'), false);
});

// ── Notes ──────────────────────────────────────────────────────────────────────────────

test('an agenda item is a message whose words follow an Agenda pill', () => {
  const { element, log } = makeLog();
  log.append(message('m1', '[[agenda]] Demo the login page'), true);
  const row = rowOf(element, 'm1');
  assert.equal(row.dataset.record, 'agenda');
  const body = row.querySelector('.chat-msg-body');
  const pill = body.querySelector('b.ocs__status-pill.ocs__status-pill--neutral');
  assert.equal(pill.textContent, 'Agenda');
  assert.equal(words(body), 'Agenda Demo the login page');
  assert.equal(row.querySelector('.chat-msg-sender').textContent, 'You');
  assert.deepEqual(row.querySelectorAll('.chat-msg-action').map(button => button.getAttribute('aria-label')),
    ['Reply', 'Edit message', 'Delete message'], 'your own note can be fixed or taken back');
  assert.equal(log.lastOwnMessage().key, 'm1');
});

test('a question shows Answered once the mentor marks it, and the mark itself shows nothing', () => {
  const { element, log } = makeLog();
  log.append(message('q1', '[[ask]] How do we test the socket?', { senderName: 'Sam' }), false);
  const body = () => rowOf(element, 'q1').querySelector('.chat-msg-body');
  assert.equal(words(body()), 'Question for our mentor How do we test the socket?');
  const before = element.childNodes.length;
  log.append(message('a1', '[[ask:answered|q1]]', { sentAt: new Date(Date.UTC(2026, 11, 12, 18)).toISOString() }), false);
  assert.equal(element.childNodes.length, before, 'no row and no day line for a mark that shows nothing');
  const answered = body().querySelector('b.ocs__status-pill.ocs__status-pill--good');
  assert.equal(answered.textContent, 'Answered');
  assert.equal(log.list().length, 2, 'the mark is still one of the loaded messages');
  log.markDeleted('a1');
  assert.equal(body().querySelector('.ocs__status-pill--good'), null, 'taking the mark back unmarks it');
});

test('a day line waits for the first message of the day that shows something', () => {
  const { element, log } = makeLog();
  const nextDay = minute => new Date(Date.UTC(2026, 11, 10, 18, minute)).toISOString();
  log.append(message('q1', '[[ask]] Why?', { sentAt: at(0) }), false);
  log.append(message('a1', '[[ask:answered|q1]]', { sentAt: nextDay(0) }), false);
  assert.equal(element.querySelectorAll('.chat-day').length, 1);
  log.append(message('m2', 'morning', { sentAt: nextDay(5) }), false);
  assert.equal(element.querySelectorAll('.chat-day').length, 2);
});

test('an answer with words gets a line of its own, and its question links to it', () => {
  const { element, log } = makeLog();
  log.append(message('q1', '[[ask]] Why?'), false);
  log.append(message('a1', '[[ask:answered|q1]] Because the socket reconnects'), false);
  assert.equal(words(rowOf(element, 'a1').querySelector('.chat-msg-body')), 'Answer Because the socket reconnects');
  const link = rowOf(element, 'q1').querySelector('button.chat-system-link');
  assert.equal(link.textContent, 'See the answer');
  link.dispatchEvent(fakeEvent('click'));
  assert.deepEqual(rowOf(element, 'a1').scrolledIntoView, { block: 'center' });
});

test('minutes are their sections as lines, each label strong and its words text', () => {
  const { element, log } = makeLog();
  log.append(message('m1', '[[minutes]]\nWins: Login works\nAsks: &lt;img src=x onerror=alert(1)&gt;\nThanks, everyone'), false);
  const body = rowOf(element, 'm1').querySelector('.chat-msg-body');
  assert.equal(body.querySelector('.ocs__status-pill').textContent, 'Minutes');
  const list = body.querySelector('ol.ocs__tree.ocs__tree--timeline');
  const lines = list.querySelectorAll('li.ocs__tree-item');
  assert.deepEqual(lines.map(words), ['Wins: Login works', 'Asks: <img src=x onerror=alert(1)>', 'Thanks, everyone']);
  assert.equal(lines[0].querySelector('strong').textContent, 'Wins');
  assert.equal(lines[2].querySelector('strong'), null);
  assert.equal(element.querySelector('img'), null);
});

test('the call\'s end links its minutes, whichever comes first', () => {
  const { element, log } = makeLog();
  log.append(message('m1', STARTED), false);
  log.append(message('m2', '[[minutes]]\nWins: Login works'), false);
  log.append(message('m3', ENDED), false);
  const link = lineOf(element, 'm3').querySelector('button.chat-system-link');
  assert.equal(link.textContent, 'Minutes');
  link.dispatchEvent(fakeEvent('click'));
  assert.deepEqual(rowOf(element, 'm2').scrolledIntoView, { block: 'center' });

  const after = makeLog();
  after.log.append(message('m1', STARTED), false);
  after.log.append(message('m2', ENDED), false);
  assert.equal(lineOf(after.element, 'm2').querySelector('.chat-system-link'), null);
  after.log.append(message('m3', '[[minutes]]\nWins: Shipped'), false, { live: true });
  assert.equal(lineOf(after.element, 'm2').querySelector('.chat-system-link').textContent, 'Minutes');
  after.log.markDeleted('m3');
  assert.equal(lineOf(after.element, 'm2').querySelector('.chat-system-link'), null);

  const none = makeLog();
  none.log.append(message('m1', '[[minutes]]\nWins: x'), false);
  none.log.append(message('m2', ENDED), false);
  assert.equal(lineOf(none.element, 'm2').querySelector('.chat-system-link'), null, 'minutes from before the call are not its minutes');
});

test('a kind another system adds shows its name in a pill and its words as text', () => {
  const { element, log } = makeLog();
  log.append(message('m1', '[[handoff]] <script>alert(1)</script>The next team takes the API'), false);
  const body = rowOf(element, 'm1').querySelector('.chat-msg-body');
  assert.equal(body.querySelector('.ocs__status-pill').textContent, 'handoff');
  assert.equal(words(body), 'handoff alert(1)The next team takes the API');
  assert.equal(element.querySelector('script'), null);
});

test('a registered kind draws its own words after its label; if that fails, its words show', async t => {
  const { RecordMarkers } = await import('../js/record-markers.js');
  t.after(() => {
    RecordMarkers.unregister('reflection');
    RecordMarkers.unregister('notes');
  });
  RecordMarkers.register('reflection', {
    label: 'Reflection',
    render: record => {
      const strong = document.createElement('strong');
      strong.textContent = `Week ${record.args[0]}`;
      return [strong, document.createTextNode(` ${RecordMarkers.textOf(record.body)}`)];
    },
  });
  RecordMarkers.register('notes', { label: 'Room notes', render: () => { throw new Error('boom'); } });
  const warn = t.mock.method(console, 'warn', () => {});
  const { element, log } = makeLog();
  log.append(message('m1', '[[reflection|3]] We learned sockets'), false);
  log.append(message('m2', '[[notes|17]] What the room said'), false);
  assert.equal(words(rowOf(element, 'm1').querySelector('.chat-msg-body')), 'Reflection Week 3 We learned sockets');
  assert.equal(words(rowOf(element, 'm2').querySelector('.chat-msg-body')), 'Room notes What the room said');
  assert.equal(warn.mock.callCount(), 1);
});

test('a note\'s words are text: markup in an agenda item or a question never becomes markup', () => {
  const { element, log } = makeLog();
  log.append(message('m1', '[[agenda]] <img src=x onerror=alert(1)>Plan'), false);
  log.append(message('m2', '[[ask]] Why does &lt;b&gt;this&lt;/b&gt; load?'), false);
  assert.equal(element.querySelector('img'), null);
  assert.deepEqual(rowOf(element, 'm2').querySelector('.chat-msg-body').querySelectorAll('b').map(b => b.className), ['ocs__status-pill ocs__status-pill--neutral']);
  assert.equal(words(rowOf(element, 'm2').querySelector('.chat-msg-body')), 'Question for our mentor Why does <b>this</b> load?');
});

test('a note quoting a reply keeps its quote; an edit redraws it; an edit into plain words is a plain message', () => {
  const quoting = {
    ...richText,
    extractReplyMarker(body) {
      const match = /^\[\[reply:([^|]*)\|[^\]]*\]\]\s*/.exec(body);
      return match ? { reply: { id: match[1] }, html: body.slice(match[0].length) } : { reply: null, html: body };
    },
    renderReplyQuote(reply) {
      const quote = document.createElement('blockquote');
      quote.className = 'chat-reply-quote';
      quote.textContent = `re ${reply.id}`;
      return quote;
    },
  };
  const { element, log } = makeLog({ richText: quoting });
  log.append(message('m1', '[[reply:9|Bo|hi]] [[ask]] Why?'), false);
  const row = () => rowOf(element, 'm1');
  assert.equal(row().querySelector('.chat-reply-quote').textContent, 're 9');
  assert.equal(words(row().querySelector('.chat-msg-body')), 'Question for our mentor Why?');
  log.updateBody('m1', '[[reply:9|Bo|hi]] [[ask]] Why not?');
  assert.equal(words(row().querySelector('.chat-msg-body')), 'Question for our mentor Why not?');
  log.updateBody('m1', 'never mind');
  assert.equal(row().querySelector('.ocs__status-pill'), null);
  assert.equal(words(row().querySelector('.chat-msg-body')), 'never mind');
});

test('setReactions leaves call lines alone', () => {
  const { element, log } = makeLog({ onReact: async () => {} });
  log.append(message('m1', STARTED), false);
  log.setReactions('m1', [{ reaction: 'like', count: 1, users: ['bo'] }]);
  assert.equal(element.querySelector('.chat-reactions'), null);
});
