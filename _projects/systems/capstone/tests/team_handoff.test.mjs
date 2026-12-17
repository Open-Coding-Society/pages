// Handoff: the notes a capstone team leaves for the team taking its project on (Spring's
// /api/capstone/handoff routes). The team's students write them; a teacher links them to the next
// team, which reads them as "From the last team"; mentors read. Everything people wrote is text.
import assert from 'node:assert/strict';
import test from 'node:test';

import { fakeEvent, installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { RecordMarkers } from '../../messages/js/record-markers.js';
import { HandoffApi, HandoffLinks, TeamHandoff } from '../js/team-handoff.js';
import { GROUP_ID, fakeMotion, mentor, readSection, sectionContext, shown, teacher } from './team_room_fixtures.mjs';

const SPRING = 'http://spring.test';
const PATH = `/api/capstone/handoff/${GROUP_ID}`;

const notes = (overrides = {}) => ({
  works: 'Login and the dashboard run.\nStart it with ./mvnw spring-boot:run',
  next: 'Add the calendar view.',
  gotchas: 'The S3 bucket needs the region set.',
  links: ['https://github.com/open-coding-society/comm', 'https://example.org/board'],
  updatedBy: 'Ana Student',
  updatedAt: '2026-12-16T18:30:00Z',
  inheritedBy: null,
  ...overrides,
});
const answer = (overrides = {}) => ({ groupId: GROUP_ID, team: 'OCS Comm and Cap', canEdit: true, canLink: false, handoff: null, fromLastTeam: [], ...overrides });

function fakeSpring(routes = {}) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    const method = init.method ?? 'GET';
    const path = url.slice(SPRING.length);
    calls.push({ method, path, body: init.body === undefined ? undefined : JSON.parse(init.body) });
    const route = routes[`${method} ${path}`];
    if (route === 'offline') throw new TypeError('Failed to fetch');
    const { status = 200, body = null } = (typeof route === 'function' ? route(calls.at(-1)) : route) ?? { status: 404, body: { reason: 'NOT_FOUND' } };
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  };
  return { api: { javaURI: SPRING, fetchOptions: {}, fetch }, calls };
}

function fullMotion() {
  const motion = fakeMotion();
  motion.calls.failed = [];
  motion.Feedback.failed = (control, { message, field } = {}) => {
    motion.calls.failed.push(message);
    control.setAttribute('data-state', 'failed');
    field?.setAttribute('aria-invalid', 'true');
    return () => control.removeAttribute('data-state');
  };
  motion.calls.nudged = [];
  motion.Feedback.nudge = element => { motion.calls.nudged.push(element); return null; };
  return motion;
}

async function mount({ routes = { [`GET ${PATH}`]: { body: answer() } }, overrides = {} } = {}) {
  installFakeDom();
  const spring = fakeSpring(routes);
  const slot = document.createElement('div');
  const motion = fullMotion();
  const context = sectionContext('handoff', { api: spring.api, callLink: {}, motion, ...overrides });
  const section = TeamHandoff.mount(slot, context);
  await settle();
  return { slot, context, section, spring, motion };
}

const field = (slot, label) => {
  const labelNode = slot.querySelectorAll('label').find(node => shown(node) === label);
  return labelNode ? slot.querySelectorAll('textarea').find(area => area.id === labelNode.getAttribute('for')) : null;
};
const button = (slot, words) => slot.querySelectorAll('button').find(node => shown(node) === words);
const type = (area, text) => {
  area.value = text;
  area.dispatchEvent(fakeEvent('input'));
};
const pill = slot => slot.querySelector('.ocs__status-pill');
// A grammar class that lays an element out (ocs__stack, ocs__btn) outranks the hidden attribute's
// display: none, so the section hides plain wrappers, or lines with no layout of their own.
const hiddenButLaidOut = root => root.querySelectorAll('[hidden]').filter(node => node.className && node.className !== 'ocs__text');

test('the section is a tab after Mentors, with its words in its file', () => {
  const file = readSection('handoff');
  assert.equal(file.placement, 'tab');
  assert.equal(file.class, 'TeamHandoff');
  assert.equal(file.module, 'assets/js/projects/capstone/team-handoff.js');
  assert.ok(file.order > readSection('mentors').order);
  assert.equal(file.text.from_last, 'From the last team: {team}');
});

test('an address breaks only after its slashes, and its pieces make it up again', () => {
  const address = 'https://github.com/orgs/open-coding-society/projects/12';
  const pieces = HandoffLinks.pieces(address);
  assert.equal(pieces.join(''), address);
  assert.deepEqual(pieces, ['https://', 'github.com/', 'orgs/', 'open-coding-society/', 'projects/', '12']);
  assert.deepEqual(HandoffLinks.pieces('https://example.org/'), ['https://', 'example.org/']);
  assert.deepEqual(HandoffLinks.pieces('notes'), ['notes']);
  assert.deepEqual(HandoffLinks.pieces(''), []);
});

test('HandoffApi speaks the routes Spring has', async () => {
  const spring = fakeSpring({});
  await HandoffApi.read(spring.api, 7);
  await HandoffApi.save(spring.api, 7, { works: 'a', next: 'b', gotchas: 'c', links: [] });
  await HandoffApi.link(spring.api, 7, 13);
  await HandoffApi.reflect(spring.api, 7, 'We shipped it');
  assert.deepEqual(spring.calls.map(call => [call.method, call.path, call.body]), [
    ['GET', '/api/capstone/handoff/7', undefined],
    ['PUT', '/api/capstone/handoff/7', { works: 'a', next: 'b', gotchas: 'c', links: [] }],
    ['POST', '/api/capstone/handoff/7/inherit', { toGroupId: 13 }],
    ['POST', '/api/capstone/handoff/7/reflection', { text: 'We shipped it' }],
  ]);
});

test('with calls off the section steps aside and asks Spring nothing, but the timeline still names the line', async () => {
  const { context, spring, section } = await mount({ overrides: { callLink: null } });
  assert.equal(context.hidden, true);
  assert.deepEqual(spring.calls, []);
  assert.equal(RecordMarkers.labelOf(RecordMarkers.parse('[[handoff]]')), 'Handoff');
  section.destroy();
  assert.equal(RecordMarkers.registered('handoff'), null);
});

test('a student on a team with no handoff gets four labelled notes and Save', async () => {
  const { slot, context } = await mount();
  assert.equal(context.hidden, false);
  ['What works', "What's next", 'Gotchas', 'Links'].forEach(label => {
    const area = field(slot, label);
    assert.ok(area, label);
    assert.equal(area.className, 'ocs__input');
    const hint = slot.querySelectorAll('small').find(node => node.id === area.getAttribute('aria-describedby'));
    assert.ok(shown(hint), `${label} has its hint`);
  });
  assert.equal(field(slot, 'What works').getAttribute('maxlength'), '2000');
  assert.equal(shown(pill(slot)), 'Not written yet');
  assert.equal(shown(pill(slot).parentNode.querySelector('h4')), 'For the next team', 'in no one voice: teachers and mentors read it too');
  const body = pill(slot).parentNode.nextSibling;
  assert.equal(body.firstChild.getAttribute('role'), 'status', 'where the handoff stands comes before the fields');
  assert.equal(shown(body.firstChild), 'No handoff yet. Write one before your project passes to the next team.');
  assert.ok(button(slot, 'Save handoff'));
  assert.equal(slot.firstChild.className, 'ocs__stack ocs__stack--wide', 'blocks sit further apart than a heading from its fields');
});

test('nothing the section hides carries a grammar class that would lay it out anyway', async () => {
  const teams = { body: { teams: [{ groupId: 13, team: 'Jarvis3000' }] } };
  const unsaved = await mount({ routes: { [`GET ${PATH}`]: { body: answer({ canLink: true }) }, 'GET /api/andon': teams }, overrides: { viewer: teacher } });
  assert.ok(unsaved.slot.querySelectorAll('[hidden]').length >= 2, 'no last team, and nothing to pass yet');
  assert.deepEqual(hiddenButLaidOut(unsaved.slot), []);
  const unlinked = await mount({ routes: { [`GET ${PATH}`]: { body: answer({ canLink: true, handoff: notes() }) }, 'GET /api/andon': teams }, overrides: { viewer: teacher } });
  assert.ok(button(unlinked.slot, 'Unlink').parentNode.hidden, 'nothing to unlink');
  assert.deepEqual(hiddenButLaidOut(unlinked.slot), []);
});

test('typing makes it a draft, and Save sends the notes and the links, one per line', async () => {
  let saved = null;
  const { slot, spring, motion } = await mount({
    routes: {
      [`GET ${PATH}`]: { body: answer() },
      [`PUT ${PATH}`]: call => {
        saved = call.body;
        return { body: answer({ handoff: notes({ ...call.body, updatedAt: '2026-12-16T19:55:00Z' }), recorded: true }) };
      },
    },
  });
  type(field(slot, 'What works'), '  Login runs.  ');
  assert.equal(shown(pill(slot)), 'Not saved yet');
  type(field(slot, "What's next"), 'Calendar');
  type(field(slot, 'Links'), 'https://github.com/open-coding-society/comm\n\n  https://example.org/board  \n');
  button(slot, 'Save handoff').click();
  assert.deepEqual(motion.calls.pending, ['Saving…']);
  await settle();
  assert.deepEqual(saved, { works: 'Login runs.', next: 'Calendar', gotchas: '', links: ['https://github.com/open-coding-society/comm', 'https://example.org/board'] });
  assert.deepEqual(motion.calls.done, ['Saved']);
  assert.equal(shown(pill(slot)), 'Saved');
  assert.match(shown(slot), /Saved today at 11:55 AM by Ana Student\./);
  assert.equal(spring.calls.filter(call => call.method === 'PUT').length, 1);
});

test('a link that is not a web address is caught at the field before anything is sent', async () => {
  const { slot, spring, motion } = await mount();
  type(field(slot, 'Links'), 'javascript:alert(1)');
  button(slot, 'Save handoff').click();
  await settle();
  assert.deepEqual(motion.calls.failed, ['Each link starts with http:// or https://.']);
  assert.equal(field(slot, 'Links').getAttribute('aria-invalid'), 'true');
  assert.equal(spring.calls.filter(call => call.method === 'PUT').length, 0);
  type(field(slot, 'Links'), Array.from({ length: 11 }, (_, index) => `https://example.org/${index}`).join('\n'));
  button(slot, 'Save handoff').click();
  await settle();
  assert.deepEqual(motion.calls.failed, ['Each link starts with http:// or https://.', 'Up to 10 links.']);
});

test("when Spring can't save, the words stay and a banner offers Try again", async () => {
  let fails = true;
  const { slot, spring } = await mount({
    routes: {
      [`GET ${PATH}`]: { body: answer() },
      [`PUT ${PATH}`]: call => (fails ? { status: 503, body: { reason: 'CALLS_UNAVAILABLE' } } : { body: answer({ handoff: notes(call.body) }) }),
    },
  });
  type(field(slot, 'What works'), 'Login runs.');
  button(slot, 'Save handoff').click();
  await settle();
  const banner = slot.querySelector('.ocs__banner--bad');
  assert.equal(shown(banner.querySelector('.ocs__banner-text')), "Couldn't save the handoff.");
  assert.equal(field(slot, 'What works').value, 'Login runs.');
  assert.equal(shown(pill(slot)), 'Not saved yet');
  fails = false;
  banner.querySelector('button').click();
  await settle();
  assert.equal(slot.querySelector('.ocs__banner--bad'), null);
  assert.equal(shown(pill(slot)), 'Saved');
  assert.equal(spring.calls.filter(call => call.method === 'PUT').length, 2);
});

test('a saved handoff fills the fields, and a mentor reads it with no fields at all', async () => {
  const student = await mount({ routes: { [`GET ${PATH}`]: { body: answer({ handoff: notes() }) } } });
  assert.equal(field(student.slot, 'Gotchas').value, 'The S3 bucket needs the region set.');
  assert.equal(field(student.slot, 'Links').value, 'https://github.com/open-coding-society/comm\nhttps://example.org/board');
  assert.equal(shown(pill(student.slot)), 'Saved');

  const reader = await mount({ routes: { [`GET ${PATH}`]: { body: answer({ canEdit: false, handoff: notes() }) } }, overrides: { viewer: mentor } });
  assert.equal(reader.slot.querySelectorAll('textarea').length, 0);
  assert.equal(button(reader.slot, 'Save handoff'), undefined);
  assert.match(shown(reader.slot), /Add the calendar view\./);
  assert.match(shown(reader.slot), /Only the team's students and teachers write the handoff\./);
});

test('the team taking the project on reads "From the last team" first, its links opening the web addresses only', async () => {
  const previous = { groupId: 13, team: 'Jarvis3000', ...notes({ links: ['https://github.com/jarvis/app', 'javascript:alert(1)'] }) };
  const { slot } = await mount({ routes: { [`GET ${PATH}`]: { body: answer({ fromLastTeam: [previous] }) } } });
  const callout = slot.querySelector('.ocs__callout');
  assert.ok(callout);
  assert.ok(slot.querySelector('.ocs__stack').firstChild.contains(callout), 'before the team\'s own handoff');
  assert.match(shown(callout), /^From the last team: Jarvis3000/);
  assert.match(shown(callout), /Saved today at 10:30 AM by Ana Student\./);
  assert.match(shown(callout), /What works Login and the dashboard run\. Start it with \.\/mvnw spring-boot:run/);
  const links = callout.querySelectorAll('a');
  assert.deepEqual(links.map(link => link.getAttribute('href')), ['https://github.com/jarvis/app']);
  assert.equal(links[0].getAttribute('rel'), 'noopener noreferrer');
  assert.match(shown(callout), /javascript:alert\(1\)/, 'a link that is not a web address stays words');
  const works = callout.querySelectorAll('p').find(node => shown(node.querySelector('strong') ?? node) === 'What works');
  assert.equal(works.querySelectorAll('br').length, 2, 'the label ends a line, and so does the line break in the note');
  assert.equal(callout.firstChild.className, 'ocs__stack', 'the notes are spaced apart inside the callout');
  assert.equal(callout.querySelector('ul'), null, 'links are lines like the notes, with no bullets hanging out of the box');
  assert.equal(shown(links[0]), 'https://github.com/jarvis/app');
  assert.ok(links[0].querySelectorAll('wbr').length >= 3, 'a long address can break after its slashes on a phone');
});

test('what people wrote is text, never markup', async () => {
  const sneaky = notes({ works: '<img src=x onerror="alert(1)">', updatedBy: '<b>Ana</b>' });
  const previous = { groupId: 13, team: '<script>bad()</script>', ...notes({ gotchas: '<a href="javascript:x">click</a>' }) };
  const { slot } = await mount({ routes: { [`GET ${PATH}`]: { body: answer({ canEdit: false, handoff: sneaky, fromLastTeam: [previous] }) } } });
  assert.equal(slot.querySelector('img'), null);
  assert.equal(slot.querySelector('script'), null);
  assert.equal(slot.querySelectorAll('a').filter(link => shown(link) === 'click').length, 0);
  assert.match(shown(slot), /<img src=x onerror="alert\(1\)">/);
  assert.match(shown(slot), /From the last team: <script>bad\(\)<\/script>/);
  assert.match(shown(slot), /by <b>Ana<\/b>\./);
});

test('a teacher passes a saved handoff to the next team, and can take it back', async () => {
  const teams = { teams: [{ groupId: GROUP_ID, team: 'OCS Comm and Cap' }, { groupId: 13, team: 'Jarvis3000' }, { groupId: 14, team: 'OCS Presence' }] };
  const bodies = [];
  const { slot, spring, motion } = await mount({
    routes: {
      [`GET ${PATH}`]: { body: answer({ canLink: true, handoff: notes() }) },
      'GET /api/andon': { body: teams },
      [`POST ${PATH}/inherit`]: call => {
        bodies.push(call.body);
        const to = call.body.toGroupId;
        return { body: answer({ canLink: true, handoff: notes({ inheritedBy: to ? { groupId: to, team: 'Jarvis3000' } : null }) }) };
      },
    },
    overrides: { viewer: teacher },
  });
  const select = slot.querySelector('select');
  const label = slot.querySelectorAll('label').find(node => node.getAttribute('for') === select.id);
  assert.equal(shown(label), 'Pass it to');
  assert.deepEqual(select.querySelectorAll('option').map(option => [option.getAttribute('value'), shown(option)]), [
    ['', 'Choose a team'], ['13', 'Jarvis3000'], ['14', 'OCS Presence'],
  ]);
  select.value = '13';
  button(slot, 'Link').click();
  assert.deepEqual(motion.calls.pending, ['Linking…']);
  await settle();
  assert.deepEqual(bodies, [{ toGroupId: 13 }]);
  assert.match(shown(slot), /Linked to Jarvis3000, who reads it as From the last team\./);
  assert.equal(slot.querySelector('select').value, '13');
  button(slot, 'Unlink').click();
  await settle();
  assert.deepEqual(bodies, [{ toGroupId: 13 }, { toGroupId: null }]);
  assert.doesNotMatch(shown(slot), /Linked to/);
  assert.equal(spring.calls.filter(call => call.path === '/api/andon').length, 1, 'the teams are read once');
});

test('Link with no team chosen says so at the field', async () => {
  const { slot, motion, spring } = await mount({
    routes: { [`GET ${PATH}`]: { body: answer({ canLink: true, handoff: notes() }) }, 'GET /api/andon': { body: { teams: [] } } },
    overrides: { viewer: teacher },
  });
  button(slot, 'Link').click();
  await settle();
  assert.deepEqual(motion.calls.failed, ['Choose the team taking the project on.']);
  assert.equal(spring.calls.filter(call => call.method === 'POST').length, 0);
});

test("a handoff that can't be read says so with Try again; one this person may not read steps aside", async () => {
  let fails = true;
  const { slot, spring } = await mount({ routes: { [`GET ${PATH}`]: () => (fails ? { status: 500, body: null } : { body: answer() }) } });
  const banner = slot.querySelector('.ocs__banner--bad');
  assert.equal(shown(banner.querySelector('.ocs__banner-text')), "Couldn't load the handoff.");
  fails = false;
  banner.querySelector('button').click();
  await settle();
  assert.ok(button(slot, 'Save handoff'));
  assert.equal(spring.calls.length, 2);

  const outsider = await mount({ routes: { [`GET ${PATH}`]: { status: 403, body: { reason: 'NOT_ON_TEAM' } } } });
  assert.equal(outsider.context.hidden, true);
});

test('destroy empties the slot and forgets the line it named', async () => {
  const { slot, section } = await mount();
  assert.equal(RecordMarkers.labelOf(RecordMarkers.parse('[[handoff]]')), 'Handoff');
  section.destroy();
  assert.equal(slot.childNodes.length, 0);
  assert.equal(RecordMarkers.registered('handoff'), null);
});
