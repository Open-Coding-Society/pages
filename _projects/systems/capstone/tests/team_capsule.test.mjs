// The capsule: what a returning visitor missed, as counts in the timeline's header line ("5 new since
// Monday: 1 call (42 min), minutes from the mentor hour, 1 agenda item, and 1 new question"). Built from
// the records the room already read and the team's light; the timeline's Got it clears it with the one
// key, ocs-seen:group:<id>.
import assert from 'node:assert/strict';
import test from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { TeamCapsule } from '../js/team-capsule.js';
import { TeamTimeline } from '../js/team-timeline.js';
import { CHAT, GROUP_ID, ended, fakeTimers, msg, readSection, recordsOf, sectionContext, shown, started } from './team_room_fixtures.mjs';

const SPRING = 'http://spring.test';
const SUNDAY = new Date('2026-12-13T20:00:00Z');
const AFTER_CALL = new Date('2026-12-14T18:43:00Z'); // the call ended at 18:42, its minutes came at 18:45
const AFTER_ALL = new Date('2026-12-15T18:00:00Z');

function fakeSpring(team) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    calls.push(`${init.method ?? 'GET'} ${url.slice(SPRING.length)}`);
    const body = { serverTime: '2026-12-16T20:00:00Z', refreshSeconds: 15, teams: team ? [team] : [] };
    return { ok: true, status: 200, json: async () => body };
  };
  return { api: { javaURI: SPRING, fetchOptions: {}, fetch }, calls };
}

async function mount({ light = null, callLink = {}, overrides = {} } = {}) {
  installFakeDom();
  const slot = document.createElement('span');
  const spring = fakeSpring(light ? { groupId: GROUP_ID, team: 'OCS Comm and Cap', color: light.color, setAt: light.setAt, acknowledged: false } : null);
  const context = sectionContext('capsule', {
    api: spring.api, callLink, hide(hidden) { slot.hidden = Boolean(hidden); }, ...overrides,
  });
  const section = TeamCapsule.mount(slot, context);
  await settle();
  return { slot, context, section, spring };
}

const links = slot => slot.querySelectorAll('a').map(link => [shown(link), link.getAttribute('href')]);
// The seeded chat with its call made for a mentor hour.
const MENTOR_HOUR = CHAT.map(message => (message.id === 2 ? { ...message, message: started(41, 'board') }
  : message.id === 4 ? { ...message, message: ended(41, '2026-12-14T18:00:00Z', '2026-12-14T18:42:00Z', 'Sam%20Student:ROLE_STUDENT', 0, 'board') }
    : message));

test('the capsule sits in the timeline header and its words are in its file', () => {
  const file = readSection('capsule');
  assert.equal(file.placement, 'timeline-header');
  assert.equal(file.module, 'assets/js/projects/capstone/team-capsule.js');
  assert.equal(file.class, 'TeamCapsule');
  assert.ok(file.order > readSection('timeline').order, 'after the timeline, whose header holds it');
  assert.equal(file.text.calls_many, '{count} calls ({length})');
});

test("a returning visitor reads what came since their last visit, as counts that link to the records", async () => {
  const { slot, section, spring } = await mount({ callLink: null });
  section.update({ records: recordsOf(MENTOR_HOUR), seen: SUNDAY });
  assert.equal(slot.hidden, false);
  assert.equal(shown(slot), ': 1 call (42 min), minutes from the mentor hour, 1 agenda item, and 1 new question');
  assert.deepEqual(links(slot), [
    ['1 call (42 min)', '/dm?group=7&message=4'],
    ['minutes from the mentor hour', '/dm?group=7&message=5'],
    ['1 agenda item', '/dm?group=7&message=3'],
    ['1 new question', '/dm?group=7&message=6'],
  ]);
  assert.deepEqual(spring.calls, [], 'with calls off the light is left out and Spring is not asked');
});

test('only what is newer than the last visit counts', async () => {
  const { slot, section } = await mount({ callLink: null });
  section.update({ records: recordsOf(), seen: AFTER_CALL });
  assert.equal(shown(slot), ': minutes from a call and 1 new question');
});

test('more of a kind reads as a count, and the calls add up their minutes', async () => {
  const more = [
    ...CHAT,
    msg(7, '2026-12-15T18:00:00Z', '[[call:ended|42|GROUP|7|2026-12-15T17:48:00Z|2026-12-15T18:00:00Z|Ana%20Student:ROLE_STUDENT|0]]', 'Spring'),
    msg(8, '2026-12-15T19:00:00Z', '[[ask]] Where is the API key?'),
    msg(9, '2026-12-15T19:05:00Z', '[[reflection]] We shipped the login page'),
    msg(10, '2026-12-15T19:10:00Z', '[[reflection]] Next we test it'),
    msg(11, '2026-12-15T19:20:00Z', '[[handoff]]', 'Ana Student'),
  ];
  const { slot, section } = await mount({ callLink: null });
  section.update({ records: recordsOf(more), seen: SUNDAY });
  assert.equal(shown(slot), ': 2 calls (54 min), minutes from a call, 1 agenda item, 2 new questions, 2 reflections, and a new handoff');
});

test('nothing new, a first visit, or records not read yet: the capsule hides and the header line is the timeline\'s alone', async () => {
  const { slot, section } = await mount({ callLink: null });
  section.update({ records: recordsOf(), seen: AFTER_ALL });
  assert.equal(slot.hidden, true);
  assert.equal(shown(slot), '');
  section.update({ records: recordsOf(), seen: null });
  assert.equal(slot.hidden, true, 'a first visit: everything is new, and the timeline says how many');
  section.update({ records: null, seen: SUNDAY });
  assert.equal(slot.hidden, true);
  section.update({ records: false, seen: SUNDAY });
  assert.equal(slot.hidden, true);
});

test('the light the team set since the last visit is one of the counts', async () => {
  const { slot, section, spring } = await mount({ light: { color: 'YELLOW', setAt: '2026-12-16T18:00:00Z' } });
  assert.deepEqual(spring.calls, ['GET /api/andon?group=7']);
  section.update({ records: recordsOf(), seen: AFTER_CALL });
  assert.equal(shown(slot), ': minutes from a call, 1 new question, and the light went yellow');
});

test('a light set before the last visit is not news, and a light alone starts the line', async () => {
  const old = await mount({ light: { color: 'RED', setAt: '2026-12-15T17:00:00Z' } });
  old.section.update({ records: recordsOf(), seen: AFTER_ALL });
  assert.equal(old.slot.hidden, true);
  const alone = await mount({ light: { color: 'RED', setAt: '2026-12-16T19:00:00Z' } });
  alone.section.update({ records: recordsOf(), seen: AFTER_ALL });
  assert.equal(shown(alone.slot), 'The light went red');
});

test('a light that is the only news and answers after the records asks the room to tell its sections again', async () => {
  installFakeDom();
  const slot = document.createElement('span');
  let answer;
  const gate = new Promise(resolve => { answer = resolve; });
  const body = { teams: [{ groupId: GROUP_ID, team: 'OCS Comm and Cap', color: 'RED', setAt: '2026-12-16T19:00:00Z' }] };
  const fetch = async () => { await gate; return { ok: true, status: 200, json: async () => body }; };
  let refreshed = 0;
  const section = TeamCapsule.mount(slot, sectionContext('capsule', {
    api: { javaURI: SPRING, fetchOptions: {}, fetch }, callLink: {},
    hide(hidden) { slot.hidden = Boolean(hidden); },
    refresh: async () => { refreshed += 1; },
  }));
  section.update({ records: recordsOf(), seen: AFTER_ALL });
  assert.equal(slot.hidden, true);
  answer();
  await settle();
  assert.equal(slot.hidden, false);
  assert.equal(shown(slot), 'The light went red');
  assert.equal(refreshed, 1, 'the slot had no header line to sit in yet');
});

test("Got it clears the capsule, and the light it showed stays seen on the next visit", async () => {
  const { slot, section, context } = await mount({ light: { color: 'YELLOW', setAt: '2026-12-16T19:30:00Z' } });
  section.update({ records: recordsOf(), seen: AFTER_CALL });
  assert.equal(slot.hidden, false);
  // Got it: the timeline keeps the newest record's time, then the room hands every section that time.
  const newest = new Date('2026-12-15T17:00:00Z');
  context.storage.setItem(TeamTimeline.seenKey(GROUP_ID), newest.toISOString());
  section.update({ records: recordsOf(), seen: newest });
  assert.equal(slot.hidden, true);
  assert.equal(context.storage.getItem(TeamTimeline.seenKey(GROUP_ID)), '2026-12-16T19:30:00.000Z');
  // A record after Got it is news again.
  section.update({ records: recordsOf([...CHAT, msg(7, '2026-12-16T20:00:00Z', '[[ask]] Ready for review?')]), seen: newest });
  assert.equal(slot.hidden, false);
  assert.equal(shown(slot), ': 1 new question');
});

test('in the room the counts follow the timeline\'s own line, before Got it', async () => {
  installFakeDom();
  const header = document.createElement('span');
  const capsuleContext = sectionContext('capsule', { hide(hidden) { header.hidden = Boolean(hidden); }, now: () => new Date('2026-12-16T20:00:00Z') });
  const capsule = TeamCapsule.mount(header, capsuleContext);
  const timelineSlot = document.createElement('div');
  const timeline = TeamTimeline.mount(timelineSlot, sectionContext('timeline', { headerSlots: [header], timers: fakeTimers() }));
  const state = { records: recordsOf(), seen: SUNDAY, live: null, phone: false, tab: null };
  capsule.update(state); // the room tells its header sections first
  timeline.update(state);
  const line = timelineSlot.querySelector('.ocs__banner-text');
  assert.ok(line.contains(header));
  assert.equal(shown(line), '5 new since Sunday: 1 call (42 min), minutes from a call, 1 agenda item, and 1 new question');
  assert.equal(line.lastChild, header);
});

test('destroy empties the slot', async () => {
  const { slot, section } = await mount({ callLink: null });
  section.update({ records: recordsOf(), seen: SUNDAY });
  section.destroy();
  assert.equal(slot.childNodes.length, 0);
});
