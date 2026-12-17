// Room notes on the call page (the lane spec's item 4): a moderator takes notes; everyone's page says
// so; a presenter's screen goes in only after their OK, as a still every still-seconds when it
// changed, at most max-stills; Withdraw throws away the stills taken under that OK; Stop and save
// sends the headings and stills, Stop without saving sends none; headings are text. Nothing is
// captured on a page that didn't start the notes, and nothing on the room TV (no TV module loads it).
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { fakeEvent, installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { CallRoomNotes, CallRoomNotesBanner } from '../js/call-room-notes.js';
import { clockTimers } from './room-tv-harness.mjs';

const ADA = 'AdaIdentity00000000000';
const NIKO = 'NikoIdentity0000000000';
const TEXT = {
  title: 'Room notes', intro: 'Stills of a presenter’s screen, taken only after their OK, and your headings.', start: 'Take notes',
  save: 'Stop and save', discard: 'Stop without saving', heading_label: 'Heading', heading_add: 'Add heading',
  waiting: 'Waiting for the presenter’s OK. No stills are taken until then.', taking: 'Taking a still every {seconds} seconds when the screen changes.',
  stills: '{count} stills kept', one_still: '1 still kept', full: '{max} stills kept, the most notes can hold.',
  withdrawn: '{name} withdrew. Their stills are gone.', saved: 'Saved. The notes are in the call’s chat.', open: 'Open the notes',
  elsewhere: 'Another teacher is taking these notes.', someone: 'Someone',
};
const BANNER = {
  banner: 'The room TV is taking notes.', ask: 'Stills of your shared screen go in the notes only if you say OK.', ok: 'OK, keep stills',
  okd: 'Stills of your shared screen are going in the notes.', withdraw: 'Withdraw', withdrawn: 'Your screen stays out of these notes.',
};

function call({ canModerate = true, grab = null } = {}) {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  const figures = new Map();
  [ADA, NIKO].forEach((identity) => {
    const figure = document.createElement('figure');
    figure.className = 'ocs__pane';
    figure.dataset.screenOf = identity;
    figure.appendChild(document.createElement('video'));
    document.body.appendChild(figure);
    figures.set(identity, figure);
  });
  const timers = clockTimers(Date.parse('2026-12-17T18:00:00Z'));
  const requests = [];
  let section = null;
  const state = { section: (name) => (name === 'notes' ? section : null) };
  let picture = 1;
  const grabs = [];
  const handle = CallRoomNotes.mount(slot, {
    text: TEXT, document, timers, now: () => timers.now(), baseurl: '/site',
    room: { id: 41, canModerate, media: 'galene' }, state,
    settings: { value: (key) => ({ 'notes.enabled': true, 'notes.still-seconds': 20, 'notes.max-stills': 3 })[key] },
    people: { snapshot: () => ({ people: [{ identity: ADA, name: 'Ada' }, { identity: NIKO, name: 'Niko' }] }) },
    reasonWords: (code) => `because ${code}`,
    grab: grab ?? ((video) => { grabs.push(video); return { image: `data:image/jpeg;base64,${picture}`, print: [picture * 50] }; }),
    api: {
      request: async (method, path, body) => {
        requests.push({ method, path, body });
        if (path.endsWith('/save')) return { recordId: 17 };
        return { running: !path.endsWith('/stop'), ok: [] };
      },
    },
  });
  return {
    document, slot, handle, timers, requests, grabs, figures,
    set: (value) => { section = value; handle.update(state); },
    change: () => { picture += 1; },
    button: (hook) => slot.querySelector(`[data-call="${hook}"]`),
  };
}

test('a moderator takes notes, and no still is taken before the presenter’s OK', async () => {
  const page = call();
  page.button('notes-start').click();
  await settle();
  assert.deepEqual(page.requests[0], { method: 'POST', path: '/41/notes/start', body: undefined });
  page.set({ running: true, ok: [] });
  await page.timers.advance(60000);
  assert.equal(page.grabs.length, 0, 'no OK, no stills');
  assert.match(page.slot.textContent, /Waiting for the presenter’s OK/);
});

test('after the OK, a still every still-seconds when the screen changed, up to max-stills', async () => {
  const page = call();
  page.button('notes-start').click();
  await settle();
  page.set({ running: true, ok: [ADA] });
  assert.equal(page.grabs.length, 1, 'the first still at once');
  await page.timers.advance(20000);
  assert.equal(page.handle.stills.length, 1, 'the same picture is not kept twice');
  page.change();
  await page.timers.advance(20000);
  page.change();
  await page.timers.advance(20000);
  page.change();
  await page.timers.advance(20000);
  assert.equal(page.handle.stills.length, 3, 'max-stills');
  assert.match(page.slot.textContent, /3 stills kept, the most notes can hold/);
  assert.ok(page.handle.stills.every((still) => still.identity === ADA));
  assert.equal(page.grabs[0], page.figures.get(ADA).querySelector('video'), 'only the OK’d screen');
});

test('Withdraw throws away the stills taken under that OK', async () => {
  const page = call();
  page.button('notes-start').click();
  await settle();
  page.set({ running: true, ok: [ADA, NIKO] });
  assert.equal(page.handle.stills.length, 2);
  page.set({ running: true, ok: [NIKO] });
  assert.deepEqual(page.handle.stills.map((still) => still.identity), [NIKO]);
  assert.match(page.slot.textContent, /Ada withdrew/);
});

test('Stop and save sends the headings and stills; the saved notes open from a link', async () => {
  const page = call();
  page.button('notes-start').click();
  await settle();
  page.set({ running: true, ok: [ADA] });
  const input = page.slot.querySelector('input[type="text"]');
  input.value = '<img src=x onerror=alert(1)> Arrays';
  page.button('notes-heading-add').click();
  assert.equal(page.slot.querySelectorAll('img').length, 0, 'a heading is text');
  assert.equal(page.slot.querySelector('[data-call="notes-headings"]').textContent, '<img src=x onerror=alert(1)> Arrays');
  page.button('notes-save').click();
  await settle();
  const save = page.requests.at(-1);
  assert.equal(save.path, '/41/notes/save');
  assert.deepEqual(save.body.headings, [{ at: '2026-12-17T18:00:00.000Z', text: '<img src=x onerror=alert(1)> Arrays' }]);
  assert.deepEqual(save.body.stills.map((still) => still.identity), [ADA]);
  const link = page.slot.querySelector('a[data-call="notes-open"]');
  assert.equal(link.getAttribute('href'), '/site/calls/notes/?record=17');
  assert.equal(link.hasAttribute('data-call-link'), true, 'a cross-link the call guards');
});

test('Stop without saving sends no stills; leaving with unsaved stills asks first', async () => {
  const page = call();
  page.button('notes-start').click();
  await settle();
  page.set({ running: true, ok: [ADA] });
  assert.ok(page.handle.beforeLeave(), 'unsaved stills');
  page.button('notes-discard').click();
  await settle();
  assert.deepEqual(page.requests.at(-1), { method: 'POST', path: '/41/notes/stop', body: undefined });
  page.set(null);
  assert.equal(page.handle.stills.length, 0);
  assert.equal(page.handle.beforeLeave(), null);
});

test('a page that didn’t start the notes takes no stills', async () => {
  const page = call();
  page.set({ running: true, ok: [ADA] });
  await page.timers.advance(60000);
  assert.equal(page.grabs.length, 0);
  assert.match(page.slot.textContent, /Another teacher is taking these notes/);
});

test('no room TV module loads the notes', () => {
  const folder = new URL('../data/display_modules/', import.meta.url);
  readdirSync(folder).filter((name) => name.endsWith('.yml')).forEach((name) => {
    assert.doesNotMatch(readFileSync(new URL(name, folder), 'utf8'), /room-notes/, name);
  });
});

function banner({ sharing = true } = {}) {
  const { document } = installFakeDom();
  const slot = document.createElement('div');
  document.body.appendChild(slot);
  const requests = [];
  let section = null;
  const state = { section: (name) => (name === 'notes' ? section : null) };
  const handle = CallRoomNotesBanner.mount(slot, {
    text: BANNER, room: { id: 41, canModerate: false, media: 'mesh' }, state,
    self: { identity: ADA },
    people: { snapshot: () => ({ people: [{ identity: ADA, name: 'Ada', isSelf: true, screen: sharing }] }) },
    reasonWords: (code) => `because ${code}`,
    api: { request: async (method, path) => { requests.push([method, path]); return {}; } },
  });
  return { slot, handle, requests, set: (value) => { section = value; handle.update(state); } };
}

test('everyone sees that notes are running, and a presenter says OK or withdraws', async () => {
  const page = banner();
  page.set({ running: true, ok: [] });
  assert.match(page.slot.textContent, /The room TV is taking notes/);
  page.slot.querySelector('[data-call="notes-ok"]').click();
  await settle();
  assert.deepEqual(page.requests.at(-1), ['POST', '/41/notes/ok']);
  page.set({ running: true, ok: [ADA] });
  assert.match(page.slot.textContent, /are going in the notes/);
  page.slot.querySelector('[data-call="notes-withdraw"]').click();
  await settle();
  assert.deepEqual(page.requests.at(-1), ['POST', '/41/notes/withdraw']);
  page.set({ running: true, ok: [] });
  assert.match(page.slot.textContent, /Your screen stays out of these notes/);
  assert.equal(page.slot.querySelector('[data-call="notes-ok"]'), null, 'no OK again in these notes');
  page.set(null);
  assert.equal(page.slot.textContent, '');
});

test('someone not sharing a screen sees only that notes are running', () => {
  const page = banner({ sharing: false });
  page.set({ running: true, ok: [] });
  assert.match(page.slot.textContent, /The room TV is taking notes/);
  assert.equal(page.slot.querySelector('[data-call="notes-ok"]'), null);
});

// The Tools column is narrow: the heading field carries its own visible label and sits above its
// button, and each heading is a tree item (the grammar's list marker, kept inside the panel).
test('the heading field is labelled where it can be seen, and headings list as tree items', async () => {
  const page = call();
  page.button('notes-start').click();
  await settle();
  page.set({ running: true, ok: [ADA] });
  const input = page.slot.querySelector('input[type="text"]');
  const label = input.parentNode;
  assert.equal(label.tagName, 'LABEL');
  assert.equal(label.className, 'ocs__field');
  assert.match(label.textContent, /^Heading/);
  assert.equal(input.hasAttribute('aria-label'), false, 'the label names it, once');
  input.value = 'Arrays';
  page.button('notes-heading-add').click();
  const item = page.slot.querySelector('[data-call="notes-headings"]').firstChild;
  assert.equal(item.className, 'ocs__tree-item');
  assert.equal(item.textContent, 'Arrays');
});
