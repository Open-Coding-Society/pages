// Claim a Screen (/calls/display/claim/): a teacher types the code on the TV (or scans it, which fills
// it from the #code= fragment, so it never reaches a server log), picks the room from their classes
// and teams, names the TV and pairs it. Every bad code gets the same message; pairing off, signed
// out, not a teacher and no rooms each get one plain line.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fakeEvent, installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallClaim, ClaimCode } from '../js/call-claim.js';
import { CONFIG, answer, scriptedFetch } from './helpers.mjs';
import { recordingMotion } from './room-tv-harness.mjs';

const WORDS = {
  claim: {
    title: 'Pair a room TV', loading: 'Loading your rooms…', code: 'Code', code_hint: 'Only pair a TV that’s in front of you.',
    show: 'Show', class_room: 'Class', team_room: 'Team', name: 'Name', name_placeholder: 'Room 210 TV', keep_paired: 'Keep paired',
    keep_options: { TODAY: 'Today', WEEK: 'This week', TERM: 'This term' }, pair: 'Pair this TV', pairing: 'Pairing…', paired: 'Paired',
    success: 'The TV in front of you now shows {room} until {time}.', screens_link: 'Screens you paired', call_link: 'Go to the call',
    pair_another: 'Pair another TV', bad_code: 'That code didn’t work. Check the TV and try again.', pick_room: 'Pick the room this TV is in.',
    bad_name: 'That name can’t be used. Try something like Room 210 TV.', not_teacher: 'Only a teacher can pair a room TV.',
    no_rooms: 'You don’t teach a class or team yet.', signed_out: 'Sign in as a teacher to pair a room TV.', sign_in: 'Sign in',
    pairing_off: 'Pairing is off on this site. A teacher can open the room TV from their own laptop instead.',
    too_many: 'Too many tries. Wait a minute and try again.', unreachable: 'Can’t reach OCS. Check your connection and try again.',
  },
};

const ROOMS = [
  { contextType: 'COURSE', contextKey: 'CSA', title: 'CSA' },
  { contextType: 'GROUP', contextKey: '12', title: 'OCS Comm and Cap' },
  { contextType: 'COURSE', contextKey: 'CSP', title: 'CSP' },
];
const SCREEN = { id: 7, name: 'Room 210 TV', room: ROOMS[0], claimedAt: '2026-12-16T21:00:00Z', expiresAt: '2026-12-17T00:00:00Z', mine: true, lastStatus: null };

async function openClaim({ hash = '', route = null, rooms = ROOMS, keepPaired = ['TODAY'] } = {}) {
  const { document } = installFakeDom();
  const root = document.createElement('main');
  document.body.appendChild(root);
  const history = { replaced: [], replaceState(state, title, url) { this.replaced.push(url); } };
  const location = { hash, pathname: '/calls/display/claim/', search: '' };
  const claims = [];
  const scripted = scriptedFetch(CONFIG.javaURI, route ?? ((method, path, call) => {
    if (method === 'GET' && path === '/api/calls/displays') return answer(200, { screens: [], rooms, keepPairedOptions: keepPaired });
    if (method === 'POST' && path === '/api/calls/displays/claim') { claims.push(call.body); return answer(200, SCREEN); }
    return answer(404, { reason: 'NOT_FOUND' });
  }));
  const motion = recordingMotion();
  const page = await CallClaim.start({
    root, baseurl: '', javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, motion, words: WORDS,
    location, history, fetch: scripted.fetch, timeZone: 'America/Los_Angeles',
  });
  await settle();
  return { page, root, calls: scripted.calls, claims, motion, history, document };
}

const field = (root, id) => root.querySelector(`[id="${id}"]`);
const roomButtons = (root) => root.querySelectorAll('.ocs__hub-card');

async function pair(claim) {
  claim.root.querySelector('form').dispatchEvent(fakeEvent('submit'));
  await settle();
  await settle();
}

test('a code is six letters or digits; it reads in two groups of three', () => {
  assert.equal(ClaimCode.clean(' k7q-4m2 '), 'K7Q4M2');
  assert.equal(ClaimCode.show('k7q4m2'), 'K7Q 4M2');
  assert.equal(ClaimCode.valid('K7Q4M2'), true);
  assert.equal(ClaimCode.valid('K7Q4M'), false);
  assert.equal(ClaimCode.fromHash('#code=k7q4m2'), 'K7Q4M2');
  assert.equal(ClaimCode.fromHash('#other=1'), '');
});

test('a scanned code fills the field from the fragment, then leaves the address bar', async () => {
  const claim = await openClaim({ hash: '#code=k7q4m2' });
  assert.equal(field(claim.root, 'claim-code').value, 'K7Q 4M2');
  assert.deepEqual(claim.history.replaced, ['/calls/display/claim/']);
  assert.ok(claim.calls.every((call) => !/K7Q4M2/i.test(call.url)), 'the code is in no request address');
  const input = field(claim.root, 'claim-code');
  assert.equal(input.getAttribute('autocomplete'), 'one-time-code');
  assert.equal(input.getAttribute('autocapitalize'), 'characters');
  assert.equal(input.getAttribute('spellcheck'), 'false');
});

// One grid, as on Calls home: classes then teams, each card saying which it is, under the Show label.
test('rooms come classes then teams in one grid, each card saying which, and picking one presses only it', async () => {
  const claim = await openClaim();
  const grids = claim.root.querySelectorAll('.ocs__hub-grid');
  assert.equal(grids.length, 1);
  const label = claim.root.querySelectorAll('.ocs__label').find((each) => each.id === grids[0].getAttribute('aria-labelledby'));
  assert.equal(label?.textContent, 'Show');
  assert.deepEqual(roomButtons(claim.root).map((card) => [card.querySelector('.ocs__hub-card-title').textContent, card.querySelector('p').textContent]),
    ROOMS.map((room) => [room.title, room.contextType === 'COURSE' ? 'Class' : 'Team']).sort((a, b) => (a[1] === b[1] ? 0 : a[1] === 'Class' ? -1 : 1)));
  const csp = roomButtons(claim.root)[1];
  csp.click();
  assert.equal(csp.getAttribute('aria-pressed'), 'true');
  assert.ok(csp.classList.contains('ocs__hub-card--selected'));
  assert.deepEqual(roomButtons(claim.root).filter((card) => card.getAttribute('aria-pressed') === 'true'), [csp]);
});

test('Keep paired offers Today only, unless the site allows more', async () => {
  const today = await openClaim();
  assert.equal(today.root.querySelector('select'), null);
  assert.match(today.root.textContent, /Keep paired: Today/);
  const more = await openClaim({ keepPaired: ['TODAY', 'WEEK'] });
  const select = more.root.querySelector('select');
  assert.deepEqual(select.options.map((option) => option.textContent), ['Today', 'This week']);
  assert.equal(select.value, 'TODAY');
});

test('Pair sends the code, room, label and Today, then the button becomes the success banner', async () => {
  const claim = await openClaim({ hash: '#code=K7Q4M2' });
  roomButtons(claim.root)[0].click();
  field(claim.root, 'claim-name').value = 'Room 210 TV';
  await pair(claim);
  assert.deepEqual(claim.claims, [{ code: 'K7Q4M2', contextType: 'COURSE', contextKey: 'CSA', keepPaired: 'TODAY', name: 'Room 210 TV' }]);
  const banner = claim.root.querySelector('.ocs__banner--live');
  assert.equal(banner.querySelector('.ocs__banner-text').textContent, 'The TV in front of you now shows CSA until 4:00 PM.');
  assert.deepEqual(claim.motion.transitions, [['ocs-pair']]);
  assert.deepEqual(claim.motion.haptics, ['success']);
  const links = banner.querySelectorAll('a').map((link) => [link.textContent, link.getAttribute('href')]);
  assert.deepEqual(links, [['Screens you paired', '/calls/screens/'], ['Go to the call', '/calls/?course=CSA']]);
  assert.equal(claim.root.querySelector('form'), null, 'the form is replaced');
});

test('a team\'s call link carries its group id', async () => {
  const claim = await openClaim({ hash: '#code=K7Q4M2', route: (method, path) => {
    if (method === 'GET') return answer(200, { screens: [], rooms: ROOMS, keepPairedOptions: ['TODAY'] });
    return answer(200, { ...SCREEN, room: ROOMS[1] });
  } });
  roomButtons(claim.root)[2].click();
  await pair(claim);
  assert.equal(claim.root.querySelector('.ocs__banner').querySelectorAll('a')[1].getAttribute('href'), '/calls/?group=12');
});

test('every bad code gets the same message on the field, and nothing is sent for a short code', async () => {
  const claim = await openClaim({ hash: '#code=K7Q', route: (method) => {
    if (method === 'GET') return answer(200, { screens: [], rooms: ROOMS, keepPairedOptions: ['TODAY'] });
    return answer(404, { reason: 'CODE_NOT_VALID' });
  } });
  roomButtons(claim.root)[0].click();
  await pair(claim);
  assert.equal(claim.calls.filter((call) => call.method === 'POST').length, 0, 'a short code is never sent');
  assert.match(claim.root.textContent, /That code didn’t work\. Check the TV and try again\./);
  field(claim.root, 'claim-code').value = 'K7Q 4M2';
  await pair(claim);
  assert.equal(claim.calls.filter((call) => call.method === 'POST').length, 1);
  assert.ok(claim.root.querySelectorAll('small').some((small) => /didn’t work/.test(small.textContent)));
  assert.equal(field(claim.root, 'claim-code').getAttribute('aria-invalid'), 'true');
  assert.equal(claim.document.activeElement, field(claim.root, 'claim-code'));
});

test('no room picked says so before anything is sent', async () => {
  const claim = await openClaim({ hash: '#code=K7Q4M2' });
  await pair(claim);
  assert.equal(claim.claims.length, 0);
  assert.match(claim.root.textContent, /Pick the room this TV is in\./);
});

test('one room is picked for you', async () => {
  const claim = await openClaim({ hash: '#code=K7Q4M2', rooms: [ROOMS[0]] });
  assert.equal(roomButtons(claim.root)[0].getAttribute('aria-pressed'), 'true');
});

test('a student is told only a teacher can pair', async () => {
  const claim = await openClaim({ hash: '#code=K7Q4M2', route: (method) => {
    if (method === 'GET') return answer(200, { screens: [], rooms: ROOMS, keepPairedOptions: ['TODAY'] });
    return answer(403, { reason: 'NOT_A_MODERATOR' });
  } });
  roomButtons(claim.root)[0].click();
  await pair(claim);
  assert.match(claim.root.textContent, /Only a teacher can pair a room TV\./);
});

test('a student who opens the page is told only a teacher can pair, with no form', async () => {
  const claim = await openClaim({ hash: '#code=K7Q4M2', route: () => answer(403, { reason: 'NOT_A_MODERATOR' }) });
  assert.equal(claim.root.querySelector('form'), null);
  assert.match(claim.root.textContent, /Only a teacher can pair a room TV\./);
  assert.doesNotMatch(claim.root.textContent, /Can’t reach OCS/);
});

test('signed out shows a sign-in link and no form', async () => {
  const claim = await openClaim({ route: () => answer(401, null) });
  assert.equal(claim.root.querySelector('form'), null);
  assert.match(claim.root.textContent, /Sign in as a teacher to pair a room TV\./);
  assert.equal(claim.root.querySelector('a').getAttribute('href'), '/login');
});

test('pairing off says a teacher can open the room TV from their laptop', async () => {
  const claim = await openClaim({ route: () => answer(404, { reason: 'pairing_disabled' }) });
  assert.equal(claim.root.querySelector('form'), null);
  assert.match(claim.root.textContent, /open the room TV from their own laptop/);
});

test('no rooms says the teacher has no class or team yet', async () => {
  const claim = await openClaim({ rooms: [] });
  assert.equal(claim.root.querySelector('form'), null);
  assert.match(claim.root.textContent, /You don’t teach a class or team yet\./);
});

test('room names and screen names are text, never markup', async () => {
  const evil = '<img src=x onerror=alert(1)>';
  const claim = await openClaim({ hash: '#code=K7Q4M2', route: (method) => {
    if (method === 'GET') return answer(200, { screens: [], rooms: [{ contextType: 'COURSE', contextKey: 'X', title: evil }], keepPairedOptions: ['TODAY'] });
    return answer(200, { ...SCREEN, room: { contextType: 'COURSE', contextKey: 'X', title: evil } });
  } });
  assert.equal(roomButtons(claim.root)[0].querySelector('.ocs__hub-card-title').textContent, evil);
  await pair(claim);
  assert.equal(claim.root.querySelectorAll('img').length, 0);
  assert.match(claim.root.querySelector('.ocs__banner-text').textContent, /<img/);
});
