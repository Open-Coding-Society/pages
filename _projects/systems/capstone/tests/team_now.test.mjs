// Now: the team's call. Call (and Start a mentor hour) while none is live; the live banner with who is
// in it, how long it has run and Join while one is.
import assert from 'node:assert/strict';
import test from 'node:test';

import { CallLink } from '../../calls/js/call-link.js';
import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { TeamNow } from '../js/team-now.js';
import { NOW, fakeMotion, recordsOf, sectionContext, shown, teamWithoutMentor } from './team_room_fixtures.mjs';

const minutesAgo = minutes => new Date(NOW.getTime() - minutes * 60000);
const live = (extra = {}) => ({
  roomId: 41,
  startedAt: minutesAgo(12),
  count: 3,
  purpose: null,
  people: [{ name: 'Sam Student', roles: ['ROLE_STUDENT'] }, { name: 'Jordan Lee', roles: ['ROLE_STUDENT'] }, { name: 'Morgan Mentor', roles: ['ROLE_MENTOR'] }],
  ...extra,
});

function mount(state, overrides = {}) {
  installFakeDom();
  const slot = document.createElement('div');
  const context = sectionContext('now', { callLink: CallLink, ...overrides });
  const section = TeamNow.mount(slot, context);
  if (state) section.update(state);
  return { slot, context, section };
}

const links = slot => slot.querySelectorAll('a').map(link => [shown(link), link.getAttribute('href')]);

test('with no call live: the status, Call and Start a mentor hour', () => {
  const { slot, context } = mount({ live: null, records: recordsOf(), phone: false });
  assert.match(shown(slot), /No call right now\./);
  assert.deepEqual(links(slot), [['Call', '/calls/?group=7'], ['Start a mentor hour', '/calls/?group=7&purpose=board']]);
  slot.querySelectorAll('a').forEach(link => assert.ok(link.classList.contains('ocs__btn--press'), 'press feedback is opt-in here'));
  // A flex button drops the space before its words; the icon modifier puts a gap there instead.
  slot.querySelectorAll('a').forEach(link => assert.ok(link.classList.contains('ocs__btn--icon'), shown(link)));
  assert.equal(context.hidden, false);
});

test("the links keep the site's baseurl", () => {
  const { slot } = mount({ live: null, records: recordsOf(), phone: false }, { baseurl: '/pages' });
  assert.deepEqual(links(slot).map(([, href]) => href), ['/pages/calls/?group=7', '/pages/calls/?group=7&purpose=board']);
});

test('a team with no mentor has no mentor hour to start', () => {
  const { slot } = mount({ live: null, records: recordsOf(), phone: false }, { group: teamWithoutMentor });
  assert.deepEqual(links(slot), [['Call', '/calls/?group=7']]);
});

test('while live state is unknown the buttons are there and the status waits as a placeholder', () => {
  const { slot } = mount({ live: undefined, records: null, phone: false });
  assert.ok(slot.querySelector('.ocs__skeleton'));
  assert.doesNotMatch(shown(slot), /No call right now/);
  assert.equal(links(slot).length, 2);
});

test("when Spring couldn't say whether a call is live, Now says so and keeps the buttons (Call joins a live one)", () => {
  const { slot } = mount({ live: false, records: recordsOf(), phone: false });
  assert.equal(slot.querySelector('.ocs__skeleton'), null);
  assert.match(shown(slot), /Couldn't check for a live call\./);
  assert.doesNotMatch(shown(slot), /No call right now/);
  assert.equal(links(slot).length, 2);
});

test('with calls off there is no Call, Join or mentor hour, and on a laptop the band hides', () => {
  const { slot, context } = mount({ live: null, records: recordsOf(), phone: false }, { callLink: null });
  assert.deepEqual(links(slot), []);
  assert.equal(context.hidden, true);
});

test('a live call is a live banner: how long, how many, who, and Join', () => {
  const { slot } = mount({ live: live(), records: recordsOf(), phone: false });
  const banner = slot.querySelector('.ocs__banner');
  assert.ok(banner.classList.contains('ocs__banner--live'));
  assert.equal(banner.getAttribute('role'), 'status');
  assert.equal(shown(banner.querySelector('strong')), 'In a call for 12 min');
  assert.match(shown(banner), /3 in the call/);
  assert.deepEqual(banner.querySelectorAll('abbr').map(avatar => [avatar.getAttribute('title'), shown(avatar)]),
    [['Sam Student', 'SS'], ['Jordan Lee', 'JL'], ['Morgan Mentor', 'MM']]);
  assert.deepEqual(links(slot), [['Join the call', '/calls/?group=7']]);
  assert.ok(slot.querySelector('a').classList.contains('ocs__btn--icon'), 'Join keeps its icon apart from its words');
  assert.doesNotMatch(shown(slot), /No call right now/);
});

test('a live mentor hour says so and joins as one', () => {
  const { slot } = mount({ live: live({ purpose: 'board' }), records: recordsOf(), phone: false });
  assert.equal(shown(slot.querySelector('strong')), 'In a mentor hour for 12 min');
  assert.deepEqual(links(slot), [['Join the call', '/calls/?group=7&purpose=board']]);
});

test('a call whose start is not known yet still shows as live, without a length', () => {
  const { slot } = mount({ live: live({ startedAt: null, count: null, people: null }), records: recordsOf(), phone: false });
  assert.equal(shown(slot.querySelector('strong')), 'In a call now');
  assert.equal(slot.querySelectorAll('abbr').length, 0);
  assert.deepEqual(links(slot), [['Join the call', '/calls/?group=7']]);
});

test('updates change the banner in place; the end takes it away', () => {
  const motion = fakeMotion();
  const { slot, section } = mount({ live: live(), records: recordsOf(), phone: false }, { motion });
  const banner = slot.querySelector('.ocs__banner');
  section.update({ live: live({ count: 4, startedAt: minutesAgo(13) }), records: recordsOf(), phone: false });
  assert.equal(slot.querySelector('.ocs__banner'), banner, 'the same banner, so it does not rise again');
  assert.equal(shown(banner.querySelector('strong')), 'In a call for 13 min');
  assert.match(shown(banner), /4 in the call/);
  section.update({ live: null, records: recordsOf(), phone: false });
  assert.equal(slot.querySelector('.ocs__banner'), null);
  assert.match(shown(slot), /No call right now\./);
});

test('on a phone with no call live, Now carries the Last call readout; while live it does not', () => {
  const idle = mount({ live: null, records: recordsOf(), phone: true }).slot;
  assert.ok(idle.querySelector('dl.ocs__readout'));
  assert.match(shown(idle), /Last call/);
  const fold = idle.querySelector('[data-folded]');
  assert.ok(fold.parentNode.classList.contains('ocs__stack--wide'), 'a section of its own: a wide gap under the buttons');
  assert.ok(fold.parentNode.contains(idle.querySelector('.ocs__links')));
  const busy = mount({ live: live(), records: recordsOf(), phone: true }).slot;
  assert.equal(busy.querySelector('dl'), null);
});

test('with calls off a phone still shows the Last call readout in Now', () => {
  const { slot, context } = mount({ live: null, records: recordsOf(), phone: true }, { callLink: null });
  assert.ok(slot.querySelector('dl.ocs__readout'));
  assert.equal(context.hidden, false);
});

test("names in the call are text, never markup", () => {
  const { slot } = mount({ live: live({ people: [{ name: '<img src=x onerror=alert(1)>', roles: [] }], count: 1 }), records: recordsOf(), phone: false });
  assert.equal(slot.querySelector('img'), null);
  assert.equal(slot.querySelector('abbr').getAttribute('title'), '<img src=x onerror=alert(1)>');
  assert.match(shown(slot), /1 in the call/);
});
