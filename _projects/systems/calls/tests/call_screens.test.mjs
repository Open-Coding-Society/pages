// Screens you paired (/calls/screens/): one board row per TV with when it stops being paired, its name,
// its room and how it is doing. The name opens the TV's dialog with Renew, Change and Unpair. Unpair
// asks first and the row leaves.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallScreens, ScreensBoard } from '../js/call-screens.js';
import { CONFIG, answer, scriptedFetch } from './helpers.mjs';
import { recordingMotion } from './room-tv-harness.mjs';

const WORDS = {
  screens: {
    title: 'Screens you paired', loading: 'Loading your screens…', empty: 'No screens paired today.', pair_tv: 'Pair a TV',
    expires: 'Expires {time}', column_tv: 'TV', column_status: 'Status', column_until: 'Paired until', in_room: 'Room: {room}', renew: 'Renew', change: 'Change', unpair: 'Unpair', unpair_title: 'Unpair {name}?',
    manage_text: 'Shows {room} until {time}.', close: 'Close',
    unpair_text: 'The TV goes back to its code at once.', cancel: 'Cancel', unpaired: 'Unpaired. That TV is back to its code.',
    renewed: 'Renewed until {time}.', saved: 'Saved.', name: 'Name', room: 'Room', save: 'Save', failed: 'That didn’t work. Try again.',
    bad_name: 'That name can’t be used.', signed_out: 'Sign in to see the TVs you paired.', sign_in: 'Sign in',
    pairing_off: 'Pairing is off on this site.', unreachable: 'Can’t reach OCS.',
    status: { showing: 'Showing', starting: 'Starting', idle: 'On', offline: 'Offline since {time}', never: 'Not seen yet', sound_blocked: 'Sound blocked' },
  },
};
const NOW = Date.parse('2026-12-16T21:00:00Z');
const CSA = { contextType: 'COURSE', contextKey: 'CSA', title: 'CSA' };
const TEAM = { contextType: 'GROUP', contextKey: '12', title: 'OCS Comm and Cap' };
const screen = (changes = {}) => ({ id: 7, name: 'Room 210 TV', room: CSA, claimedAt: '2026-12-16T20:00:00Z', expiresAt: '2026-12-17T00:00:00Z', mine: true, lastStatus: { status: 'showing', soundBlocked: false, version: 'room-tv.1', at: '2026-12-16T20:59:55Z' }, ...changes });

async function openScreens({ screens = [screen()], route = null } = {}) {
  const { document } = installFakeDom();
  const root = document.createElement('main');
  document.body.appendChild(root);
  const scripted = scriptedFetch(CONFIG.javaURI, route ?? ((method, path, call) => {
    if (method === 'GET') return answer(200, { screens, rooms: [CSA, TEAM], keepPairedOptions: ['TODAY'] });
    if (method === 'PUT' && call.body?.renew) return answer(200, screen({ expiresAt: '2026-12-17T01:00:00Z' }));
    if (method === 'PUT') return answer(200, screen({ name: call.body.name, room: call.body.contextType === 'GROUP' ? TEAM : CSA }));
    if (method === 'DELETE') return answer(204, null);
    return answer(404, null);
  }));
  const motion = recordingMotion();
  const page = await CallScreens.start({ root, javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, motion, words: WORDS, fetch: scripted.fetch, now: () => NOW, timeZone: 'America/Los_Angeles' });
  await settle();
  return { page, root, calls: scripted.calls, motion, document };
}

const cells = (row) => [row.querySelector('[data-screen-until]').textContent, row.querySelector('[data-screen-name]').textContent, row.querySelector('[data-screen-room]').textContent];
const dialogOf = (page) => page.root.querySelector('[role="dialog"]');
const buttonsOf = (dialog) => dialog.querySelectorAll('button');

// The TV's name opens its dialog, the way a board row that opens something does.
async function openDialog(page) {
  page.root.querySelector('[data-screen-name]').click();
  await settle();
  return dialogOf(page);
}

// A board row keeps to its four cells at every width: its end cell holds how the TV is doing, never a
// row of buttons that would squeeze the name.
test('each TV is a table row: its name, its room, how it is doing and until when, and no buttons', async () => {
  const page = await openScreens();
  assert.deepEqual(page.root.querySelectorAll('th').map((th) => th.textContent), ['TV', 'Status', 'Paired until']);
  const row = page.root.querySelector('tr[data-screen]');
  assert.deepEqual(cells(row), ['Expires 4:00 PM', 'Room 210 TV', 'Room: CSA']);
  assert.equal(row.querySelector('.ocs__status-pill').textContent.trim(), 'Showing');
  assert.ok(row.querySelector('.ocs__status-pill').querySelector('i').classList.contains('fa-tv'), 'an online TV shows a TV icon');
  assert.deepEqual(row.querySelectorAll('button'), []);
  const name = row.querySelector('[data-screen-name]');
  assert.equal(name.tagName.toLowerCase(), 'a');
  assert.equal(name.getAttribute('href'), '#screen-7');
  assert.equal(name.getAttribute('aria-haspopup'), 'dialog');
});

test('the name opens the TV\'s dialog: its room and time, Renew, Change, Unpair and Close; Escape puts it away', async () => {
  const page = await openScreens();
  const dialog = await openDialog(page);
  assert.equal(dialog.getAttribute('aria-modal'), 'true');
  assert.equal(dialog.querySelector('.ocs__modal-title').textContent, 'Room 210 TV');
  assert.match(dialog.textContent, /Shows CSA until 4:00 PM\./);
  assert.equal(dialog.querySelector('.ocs__status-pill').textContent.trim(), 'Showing');
  assert.deepEqual(buttonsOf(dialog).map((button) => button.textContent), ['Renew', 'Change', 'Unpair', 'Close']);
  assert.equal(page.document.activeElement, buttonsOf(dialog)[0]);
  dialog.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assert.equal(dialogOf(page), null);
  assert.equal(page.document.activeElement, page.root.querySelector('[data-screen-name]'));
  const again = await openDialog(page);
  buttonsOf(again).at(-1).click();
  assert.equal(dialogOf(page), null);
});

test('health reads Starting, On, Sound blocked, Offline since and Not seen yet', () => {
  const words = WORDS.screens.status;
  assert.deepEqual(ScreensBoard.health(null, NOW, words), ['Not seen yet', null]);
  assert.deepEqual(ScreensBoard.health({ status: 'starting', at: '2026-12-16T20:59:58Z' }, NOW, words), ['Starting', 'warn']);
  assert.deepEqual(ScreensBoard.health({ status: 'idle', at: '2026-12-16T20:59:58Z' }, NOW, words), ['On', null]);
  assert.deepEqual(ScreensBoard.health({ status: 'idle', at: '2026-12-16T17:02:00Z' }, NOW, words, 'America/Los_Angeles'), ['Offline since 9:02 AM', 'bad']);
});

test('a TV that can\'t play sound says so beside its health', async () => {
  const page = await openScreens({ screens: [screen({ lastStatus: { status: 'showing', soundBlocked: true, at: '2026-12-16T20:59:58Z' } })] });
  assert.deepEqual(page.root.querySelectorAll('.ocs__status-pill').map((pill) => pill.textContent.trim()), ['Showing', 'Sound blocked']);
});

test('a TV that stopped polling shows a warning sign instead of a TV, like an offline receiver', async () => {
  const page = await openScreens({ screens: [screen({ lastStatus: { status: 'idle', at: '2026-12-16T17:02:00Z' } })] });
  const pill = page.root.querySelector('.ocs__status-pill');
  assert.ok(pill.classList.contains('ocs__status-pill--bad'));
  assert.ok(pill.querySelector('i').classList.contains('fa-exclamation-triangle'));
  assert.match(pill.textContent, /Offline since/);
});

test('Renew keeps it paired until the end of today again, puts the dialog away and says until when', async () => {
  const page = await openScreens();
  buttonsOf(await openDialog(page))[0].click();
  await settle();
  await settle();
  assert.deepEqual(page.calls.at(-1).body, { renew: true });
  assert.equal(page.calls.at(-1).path, '/api/calls/displays/7');
  assert.equal(dialogOf(page), null);
  assert.equal(page.root.querySelector('[data-screen-until]').textContent, 'Expires 5:00 PM');
  assert.equal(page.root.querySelector('tr[data-screen]').querySelector('[role="status"]'), null);
  assert.equal(page.root.querySelector('[role="status"]').textContent, 'Renewed until 5:00 PM.');
});

test('a Renew that fails keeps the dialog up and says so in it', async () => {
  const page = await openScreens({ route: (method) => (method === 'GET' ? answer(200, { screens: [screen()], rooms: [CSA] }) : answer(503, null)) });
  const dialog = await openDialog(page);
  buttonsOf(dialog)[0].click();
  await settle();
  await settle();
  assert.equal(dialogOf(page), dialog);
  assert.match(dialog.textContent, /That didn’t work\. Try again\./);
});

test('Change asks for a name and a room in the dialog; Cancel goes back, Save moves and renames the TV', async () => {
  const page = await openScreens();
  const dialog = await openDialog(page);
  buttonsOf(dialog)[1].click();
  assert.equal(dialog.querySelector('form').querySelector('[id="screen-name"]').value, 'Room 210 TV');
  buttonsOf(dialog).find((button) => button.textContent === 'Cancel').click();
  assert.equal(dialog.querySelector('form'), null);
  assert.deepEqual(buttonsOf(dialog).map((button) => button.textContent), ['Renew', 'Change', 'Unpair', 'Close']);
  buttonsOf(dialog)[1].click();
  const form = dialog.querySelector('form');
  form.querySelector('[id="screen-name"]').value = 'Library TV';
  form.querySelector('[id="screen-room"]').value = 'GROUP:12';
  form.dispatchEvent({ type: 'submit', preventDefault() {} });
  await settle();
  await settle();
  assert.deepEqual(page.calls.at(-1).body, { name: 'Library TV', contextType: 'GROUP', contextKey: '12' });
  assert.deepEqual(cells(page.root.querySelector('tr[data-screen]')).slice(1), ['Library TV', 'Room: OCS Comm and Cap']);
  assert.equal(dialogOf(page), null);
  assert.equal(page.root.querySelector('[role="status"]').textContent, 'Saved.');
});

test('Unpair asks first; Cancel keeps the TV, Unpair removes its row', async () => {
  const page = await openScreens();
  buttonsOf(await openDialog(page))[2].click();
  await settle();
  assert.equal(page.root.querySelectorAll('[role="dialog"]').length, 1);
  page.root.querySelector('[data-call="cancel"]').click();
  await settle();
  assert.equal(page.calls.filter((call) => call.method === 'DELETE').length, 0);
  buttonsOf(await openDialog(page))[2].click();
  await settle();
  page.root.querySelector('[data-call="confirm"]').click();
  await settle();
  await settle();
  assert.equal(page.calls.filter((call) => call.method === 'DELETE').length, 1);
  assert.equal(page.motion.leaves.length, 1);
  assert.match(page.root.textContent, /Unpaired\. That TV is back to its code\./);
  assert.match(page.root.textContent, /No screens paired today\./);
});

test('no screens says so, with Pair a TV', async () => {
  const page = await openScreens({ screens: [] });
  assert.match(page.root.textContent, /No screens paired today\./);
  assert.equal(page.root.querySelector('a').getAttribute('href'), '/calls/display/claim/');
});

test('signed out shows a sign-in link', async () => {
  const page = await openScreens({ route: () => answer(401, null) });
  assert.equal(page.root.querySelector('a').getAttribute('href'), '/login');
});

test('screen names and room names are text, never markup', async () => {
  const evil = '<img src=x onerror=alert(1)>';
  const page = await openScreens({ screens: [screen({ name: evil, room: { ...CSA, title: `${evil}!` } })] });
  assert.equal(page.root.querySelectorAll('img').length, 0);
  assert.deepEqual(cells(page.root.querySelector('tr[data-screen]')).slice(1), [evil, `Room: ${evil}!`]);
});

test('a TV named after its room shows the room once', async () => {
  const page = await openScreens({ screens: [screen({ name: 'CSA', room: { ...CSA, title: 'CSA' } })] });
  const row = page.root.querySelector('tr[data-screen]');
  assert.equal(row.querySelector('[data-screen-name]').textContent, 'CSA');
  assert.equal(row.querySelector('[data-screen-room]'), null);
});

test('with no TVs the page shows how to pair one, and no empty table', async () => {
  const page = await openScreens({ screens: [] });
  assert.equal(page.root.querySelector('table').hidden, true);
});
