// Add to calendar, the calendar's panel in a call's Tools tab (data/call_panels/add-to-calendar.yml):
// a teacher in a group's or a course's call opens /calendar with the Add New Event window filled in
// from the call, through the calls kit's CallLink.forCalendar (the one place a /calls/ address is made).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallLink } from '../../calls/js/call-link.js';
import { AddToCalendarPanel } from '../js/panel-add-to-calendar.js';

const ENTRY_FILE = new URL('../data/call_panels/add-to-calendar.yml', import.meta.url);
const WORDS = { title: 'Calendar', body: 'Put this call on the calendar.', add: 'Add to calendar', call_title: '{room} call' };

function mount(room, { baseurl = '/base', page = '/calendar', loads = [] } = {}) {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  const warnings = [];
  const handle = AddToCalendarPanel.mount(slot, {
    baseurl, room, entry: { page }, text: WORDS,
    importModule: async (url) => { loads.push(url); return { CallLink }; },
    warn: (message) => warnings.push(message),
  });
  return { document, slot, handle, warnings };
}

test('a group call opens the calendar with the call link, its title and the group by id', async () => {
  const loads = [];
  const { slot, handle } = mount({ contextType: 'GROUP', contextKey: '12', title: 'OCS Comm and Cap' }, { loads });
  await handle.ready;
  const link = slot.querySelector('a');
  assert.equal(link.getAttribute('href'), '/base/calendar?doc=%2Fbase%2Fcalls%2F%3Fgroup%3D12&title=OCS%20Comm%20and%20Cap%20call&groupId=12');
  assert.equal(link.getAttribute('target'), '_blank');
  assert.equal(link.getAttribute('rel'), 'noopener');
  assert.equal(link.textContent, 'Add to calendar');
  assert.equal(link.hasAttribute('hidden'), false);
  assert.deepEqual(loads, ['/base/assets/js/projects/calls/call-link.js']);
  assert.equal(slot.querySelector('h3').textContent, 'Calendar');
});

test('a course call sends its class group by name', async () => {
  const { slot, handle } = mount({ contextType: 'COURSE', contextKey: 'CSA', title: 'CSA' });
  await handle.ready;
  assert.equal(slot.querySelector('a').getAttribute('href'), '/base/calendar?doc=%2Fbase%2Fcalls%2F%3Fcourse%3DCSA&title=CSA%20call&group=CSA');
});

test('a room title with markup only reaches the address, encoded, and the panel shows no markup', async () => {
  const { slot, handle } = mount({ contextType: 'GROUP', contextKey: '7', title: '<img src=x onerror=alert(1)>' });
  await handle.ready;
  assert.equal(slot.querySelector('img'), null);
  assert.match(slot.querySelector('a').getAttribute('href'), /title=%3Cimg%20src%3Dx%20onerror%3Dalert\(1\)%3E%20call/);
});

// A button (ocs__btn) and the panel host's stack (ocs__stack) set their own display, which beats the
// [hidden] rule, so the panel never hides them: the link is added once it has an address, and a panel
// with nothing to add leaves the page (calls' hidden_parts.test.mjs).
test('the link is only on the page once it has an address, and nothing is hidden meanwhile', async () => {
  let release;
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  const handle = AddToCalendarPanel.mount(slot, {
    baseurl: '', room: { contextType: 'GROUP', contextKey: '12', title: 'Team' }, entry: { page: '/calendar' }, text: WORDS,
    importModule: () => new Promise((resolve) => { release = () => resolve({ CallLink }); }),
  });
  assert.equal(slot.querySelector('a'), null, 'no link without an address');
  assert.equal(slot.querySelector('[hidden]'), null);
  release();
  await handle.ready;
  assert.equal(slot.querySelector('a').getAttribute('href'), '/calendar?doc=%2Fcalls%2F%3Fgroup%3D12&title=Team%20call&groupId=12');
  assert.equal(slot.querySelector('[hidden]'), null);
});

test('a direct message has no calendar event, so the panel leaves the page and says why in the console', async () => {
  const { slot, handle, warnings } = mount({ contextType: 'DM', contextKey: '3', title: 'Sam' });
  await handle.ready;
  assert.equal(slot.parentNode, null, 'the panel is gone, not hidden');
  assert.equal(slot.hasAttribute('hidden'), false);
  assert.equal(warnings.length, 1);
});

test('the calendar page must be a path on this site', async () => {
  const { slot, handle } = mount({ contextType: 'GROUP', contextKey: '12', title: 'Team' }, { page: '//evil.example/calendar' });
  await handle.ready;
  assert.equal(slot.parentNode, null);
});

test('destroy empties the slot', async () => {
  const { slot, handle } = mount({ contextType: 'GROUP', contextKey: '12', title: 'Team' });
  await handle.ready;
  handle.update({});
  handle.destroy();
  assert.equal(slot.children.length, 0);
  await settle();
});

test('the registry file puts it in the Tools tab for moderators of group and course calls', () => {
  const yaml = readFileSync(ENTRY_FILE, 'utf8');
  for (const line of ['id: add-to-calendar', 'slot: aside', 'audience: moderators', 'media: any', 'contexts: [GROUP, COURSE]',
    'module: assets/js/projects/calendar/panel-add-to-calendar.js', 'class: AddToCalendarPanel', 'page: /calendar']) {
    assert.ok(yaml.split('\n').includes(line), `add-to-calendar.yml has "${line}"`);
  }
  // It shows in a class's call as well as a group's, so its words name neither.
  const body = yaml.split('\n').find((line) => line.trim().startsWith('body:'));
  assert.doesNotMatch(body, /\b(group|class)\b/i, body);
});
