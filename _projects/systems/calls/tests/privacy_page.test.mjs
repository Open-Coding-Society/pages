// The calls data sheet (/calls/privacy/): Spring's GET /api/calls/privacy read as plain text, grouped by
// where each thing is kept, with what is never kept, where a shown screen goes, what stays off until the
// school turns it on (and whether it is on here), the outside services and how to ask for a deletion.
// Spring down, calls off or an answer that isn't a sheet: one line and nothing else.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { PrivacyPage } from '../js/privacy-page.js';

const WORDS = {
  loading: 'Loading the sheet…', unavailable: 'This sheet comes from the calls server.', print: 'Print this sheet',
  updated: 'Updated {date}', never_title: 'Never kept', screen_title: 'Where a shown screen goes',
  switches_title: 'Off until the school turns it on', switches_intro: 'These keep nothing until the school turns them on.',
  switch_what: 'What', switch_here: 'At this school', here_on: 'On', here_off: 'Off',
  groups: { table: 'In Spring’s database', column: 'In a chat', memory: 'In memory only', file: 'In files', browser: 'In your browser', other: 'Somewhere else' },
  group_lines: { table: 'Rows in a database.', column: 'Lines in a chat.', memory: 'Never written down.', file: 'Files.', browser: 'On that device.', other: '' },
  labels: { where: 'Where:', holds: 'Holds:', why: 'Why:', who: 'Who can see it:', how_long: 'How long:', delete: 'How to delete it:', setting: 'Setting:', stores: 'In the code:' },
  off_by_default: 'off by default', on_by_default: 'on by default', value_by_default: '{value} by default',
  services_title: 'Outside services', service_labels: { what: 'What:', when: 'When:', sent: 'What it sees:', setting: 'Setting:' },
  delete_title: 'Asking for something to be deleted', delete_body: 'Ask the teacher who runs the class.',
};

const XSS = '<img src=x onerror=alert(1)>';
const entry = (name, kind, extra = {}) => ({
  name, kind, where: `${name} lives here`, stores: [`table ${name.toLowerCase().replace(/\W+/g, '_')}`], fields: ['who', 'when'],
  purpose: `Why ${name}`, whoCanRead: `Who reads ${name}`, retention: `How long ${name}`, howToDelete: `Delete ${name}`,
  setting: null, default: null, ...extra,
});
const SHEET = {
  version: 1,
  updated: '2026-12-17',
  screenRoute: 'A screen goes on a room TV only after its presenter taps Allow.',
  neverKept: ['Recordings of a call.', `Caption text ${XSS}`],
  outsideServices: [
    { name: 'YouTube', what: 'The video on the TV.', when: 'Once a video plays.', sent: 'The viewer’s address.', setting: 'calls.video.enabled', default: 'false' },
    { name: 'GitHub', what: 'A team’s public commits.', when: 'On Refresh.', sent: 'The repository’s name.', setting: 'calls.advice.github-per-hour', default: '50' },
  ],
  entries: [
    entry('Call rooms', 'table', { setting: 'calls.enabled', default: 'true' }),
    entry('Attendance', 'table', { setting: 'calls.attendance-days', default: '30' }),
    entry('Room notes', 'table', { setting: 'calls.notes.enabled', default: 'false', stores: ['table call_room_notes', 'room-state notes'] }),
    entry('Who is in a call', 'memory', { stores: ['envelope people'] }),
    entry('Captions', 'memory', { setting: 'calls.captions.enabled', default: 'false' }),
    entry('The calls wall', 'memory', { setting: 'calls.wall.counts-as-supervision', default: 'false' }),
    entry(`A TV’s key ${XSS}`, 'browser', { fields: [`ocs-display-key ${XSS}`], stores: ['local-storage ocs-display-key'] }),
    entry('Call records in the chat', 'column', { stores: ['chat-line call:started'] }),
    entry('Something newer', 'cloud'),
  ],
};

function open({ sheet = SHEET, refuse = null, settings = { media: 'mesh', features: { 'notes.enabled': true, 'captions.enabled': false } }, settingsFail = false } = {}) {
  const { document } = installFakeDom();
  const root = document.createElement('div');
  document.body.appendChild(root);
  const requests = [];
  const printed = [];
  const page = PrivacyPage.start({
    root, document, words: WORDS, print: () => printed.push(true), warn: () => {},
    api: {
      request: async (method, path) => {
        requests.push([method, path]);
        if (refuse) throw refuse;
        return sheet;
      },
      publicSettings: async () => {
        requests.push(['GET', '/settings/public']);
        if (settingsFail) throw Object.assign(new Error('down'), { status: 503 });
        return settings;
      },
    },
  });
  return { root, page, requests, printed };
}

const texts = (nodes) => nodes.map((node) => node.textContent);

test('it asks Spring for the sheet and this school’s public settings, and nothing else', async () => {
  const view = open();
  assert.match(view.root.textContent, /Loading the sheet/, 'says it is loading until Spring answers');
  await view.page;
  await settle();
  assert.deepEqual(view.requests.sort(), [['GET', '/privacy'], ['GET', '/settings/public']]);
});

test('every entry reads as text under where it is kept, in the sheet’s order', async () => {
  const view = open();
  await view.page;
  await settle();
  const groups = texts(view.root.querySelectorAll('h3'));
  assert.deepEqual(groups.filter((title) => title.startsWith('In ') || title === 'Somewhere else'),
    ['In Spring’s database', 'In a chat', 'In memory only', 'In your browser', 'Somewhere else'], 'by place, empty places left out');
  const kept = view.root.querySelector('[data-privacy="kept"]');
  assert.deepEqual(texts(kept.querySelectorAll('h4')),
    ['Call rooms', 'Attendance', 'Room notes', 'Call records in the chat', 'Who is in a call', 'Captions', 'The calls wall', `A TV’s key ${XSS}`, 'Something newer']);
  assert.equal(view.root.querySelectorAll('img').length, 0, 'markup from Spring stays text');
  assert.match(view.root.textContent, /ocs-display-key <img src=x onerror=alert\(1\)>/);
  const articles = kept.querySelectorAll('article');
  const attendance = articles[1];
  assert.equal(attendance.querySelector('h4').textContent, 'Attendance');
  ['Where: Attendance lives here', 'Holds: who, when', 'Why: Why Attendance', 'Who can see it: Who reads Attendance',
    'How long: How long Attendance', 'How to delete it: Delete Attendance', 'Setting: calls.attendance-days (30 by default)', 'In the code: table attendance']
    .forEach((line) => assert.ok(texts(attendance.querySelectorAll('p')).includes(line), `${line} in ${texts(attendance.querySelectorAll('p')).join(' | ')}`));
  assert.ok(texts(articles[0].querySelectorAll('p')).includes('Setting: calls.enabled (on by default)'));
  assert.ok(texts(articles[2].querySelectorAll('p')).includes('Setting: calls.notes.enabled (off by default)'));
  assert.ok(texts(articles[3].querySelectorAll('p')).every((line) => !line.startsWith('Setting:')), 'no setting, no line');
});

test('what is never kept, where a shown screen goes, the outside services and how to ask for a deletion are on the sheet', async () => {
  const view = open();
  await view.page;
  await settle();
  const titles = texts(view.root.querySelectorAll('h3'));
  ['Never kept', 'Where a shown screen goes', 'Off until the school turns it on', 'Outside services', 'Asking for something to be deleted']
    .forEach((title) => assert.ok(titles.includes(title), title));
  assert.deepEqual(texts(view.root.querySelector('[data-privacy="never"]').querySelectorAll('li')), ['Recordings of a call.', `Caption text ${XSS}`]);
  assert.match(view.root.textContent, /only after its presenter taps Allow/);
  const services = view.root.querySelector('[data-privacy="services"]');
  assert.deepEqual(texts(services.querySelectorAll('h4')), ['YouTube', 'GitHub']);
  assert.ok(texts(services.querySelectorAll('p')).includes('What it sees: The viewer’s address.'));
  assert.ok(texts(services.querySelectorAll('p')).includes('Setting: calls.video.enabled (off by default)'));
  assert.match(view.root.textContent, /Ask the teacher who runs the class/);
  assert.match(view.root.textContent, /Updated December 17, 2026/);
});

// A switch's row as [name, setting, this school]: the name, then its setting under it in code.
const switchRows = (table) => table.querySelector('tbody').querySelectorAll('tr').map((row) => {
  const [what, here] = row.querySelectorAll('td');
  return [what.childNodes[0].textContent, what.querySelector('code').textContent, ...(here ? [here.textContent] : [])];
});

test('the switches that keep nothing until a school turns them on, with whether this school has', async () => {
  const view = open();
  await view.page;
  await settle();
  const table = view.root.querySelector('[data-privacy="switches"]');
  assert.deepEqual(texts(table.querySelector('thead').querySelectorAll('th')), ['What', 'At this school']);
  assert.deepEqual(switchRows(table), [
    ['Room notes', 'calls.notes.enabled', 'On'],
    ['Captions', 'calls.captions.enabled', 'Off'],
    ['YouTube', 'calls.video.enabled', ''],
  ], 'only "enabled" switches that are off by default; a switch Spring didn’t name says nothing about the school');
});

test('without this school’s settings the sheet still shows the defaults and claims nothing about the school', async () => {
  const view = open({ settingsFail: true });
  await view.page;
  await settle();
  const table = view.root.querySelector('[data-privacy="switches"]');
  assert.deepEqual(texts(table.querySelector('thead').querySelectorAll('th')), ['What']);
  assert.deepEqual(switchRows(table), [['Room notes', 'calls.notes.enabled'], ['Captions', 'calls.captions.enabled'], ['YouTube', 'calls.video.enabled']]);
  assert.equal(view.root.querySelectorAll('h4').length, 11, 'every entry and service is still there');
});

test('Print prints the page', async () => {
  const view = open();
  await view.page;
  await settle();
  const button = view.root.querySelector('[data-privacy="print"]');
  assert.equal(button.textContent.trim(), 'Print this sheet');
  button.click();
  assert.equal(view.printed.length, 1);
  assert.ok(view.root.querySelector('.ocs__print'), 'the sheet prints as paper and ink in any theme');
});

test('Spring down, calls off or an answer that isn’t a sheet: the one line and nothing else', async () => {
  const answers = [
    { refuse: Object.assign(new Error('Service Unavailable'), { status: 503, reason: 'PRIVACY_SHEET_UNAVAILABLE' }) },
    { refuse: Object.assign(new Error('off'), { status: 404, reason: 'calls_disabled' }) },
    { refuse: Object.assign(new Error('network'), { status: 0, reason: 'NETWORK' }) },
    { sheet: null }, { sheet: { entries: 'all of them' } }, { sheet: { ...SHEET, entries: [{ name: 'Half' }] } },
  ];
  for (const answer of answers) {
    const view = open(answer);
    await view.page;
    await settle();
    assert.equal(view.root.children.length, 1, JSON.stringify(answer.sheet === undefined ? answer.refuse.reason : answer.sheet));
    assert.equal(view.root.textContent, 'This sheet comes from the calls server.');
    assert.equal(view.root.querySelector('button'), null);
  }
});

test('the defaults read as words, and settings map to the names Spring’s public settings use', () => {
  assert.equal(PrivacyPage.byDefault(WORDS, 'false'), 'off by default');
  assert.equal(PrivacyPage.byDefault(WORDS, 'true'), 'on by default');
  assert.equal(PrivacyPage.byDefault(WORDS, 'ASK_FIRST'), 'ASK_FIRST by default');
  assert.equal(PrivacyPage.featureKey('calls.notes.enabled'), 'notes.enabled');
  assert.equal(PrivacyPage.featureKey('mentor-hours.min-minutes'), null, 'only calls.* settings reach the public settings');
  assert.equal(PrivacyPage.isSwitch({ setting: 'calls.display.pairing-enabled', default: 'false' }), true);
  assert.equal(PrivacyPage.isSwitch({ setting: 'calls.wall.counts-as-supervision', default: 'false' }), false, 'a false policy isn’t a feature that is off');
  assert.equal(PrivacyPage.isSwitch({ setting: 'calls.enabled', default: 'true' }), false);
});
