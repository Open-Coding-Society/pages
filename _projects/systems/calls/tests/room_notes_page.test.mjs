// The room notes page (/calls/notes/?record=<id>): the record's title, when it was saved, its headings
// and its stills in order, all as text and pictures fetched with the sign-in cookie; Delete only for
// who may, and only after a second press; no record asks for nothing; a gone record says so.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { RoomNotesPage } from '../js/room-notes-page.js';

const WORDS = {
  loading: 'Loading the notes…', none: 'Open notes from their line in your call’s chat.', kept: 'Notes are kept for {days} days, then removed.',
  saved_on: 'Saved {date}', still: 'Still {n}', delete: 'Delete these notes', confirm: 'Delete these notes for everyone? This can’t be undone.',
  confirm_yes: 'Yes, delete them', cancel: 'Keep them', deleted: 'The notes are deleted.', gone: 'These notes are gone.', failed: 'The notes didn’t load. Try again in a minute.',
};
const MARKDOWN = '# Binary Beasts\n\n## Arrays \\<img src=x onerror=alert(1)\\>\n\n![Still 1](stills/1)\n\n## Loops\n\n![Still 2](stills/2)\n';

function open({ search = '?record=17', record = { id: 17, title: 'Binary Beasts', createdAt: '2026-12-17T18:30:00Z', stills: 2, markdown: MARKDOWN, canDelete: true }, refuse = null } = {}) {
  const { document } = installFakeDom();
  const root = document.createElement('div');
  document.body.appendChild(root);
  const requests = [];
  const pictures = [];
  const page = RoomNotesPage.start({
    root, document, words: WORDS, search, retentionDays: 14, timeZone: 'America/Los_Angeles',
    javaURI: 'https://spring.test', fetchOptions: { credentials: 'include', headers: { 'X-Origin': 'client' } },
    api: {
      request: async (method, path) => {
        requests.push([method, path]);
        if (refuse) throw Object.assign(new Error(refuse), { reason: refuse, status: 404 });
        return method === 'DELETE' ? undefined : record;
      },
    },
    fetch: async (url, init) => { pictures.push({ url, init }); return { ok: true, blob: async () => ({ size: 3 }) }; },
    objectUrl: (blob) => `blob:still-${pictures.length}`,
  });
  return { root, page, requests, pictures };
}

test('the record reads as its title, when it was saved, its headings and stills in order, all as text', async () => {
  const view = open();
  await view.page;
  await settle();
  assert.deepEqual(view.requests, [['GET', '/room-notes/17']]);
  assert.equal(view.root.querySelector('h3').textContent, 'Binary Beasts');
  assert.match(view.root.textContent, /Saved /);
  const headings = view.root.querySelectorAll('h4').map((heading) => heading.textContent);
  assert.deepEqual(headings, ['Arrays <img src=x onerror=alert(1)>', 'Loops']);
  assert.equal(view.root.querySelectorAll('img').length, 2, 'two stills and nothing else');
  assert.deepEqual(view.pictures.map((picture) => picture.url), ['https://spring.test/api/calls/room-notes/17/stills/1', 'https://spring.test/api/calls/room-notes/17/stills/2']);
  assert.equal(view.pictures[0].init.credentials, 'include', 'with the sign-in cookie');
  assert.equal(view.root.querySelectorAll('img')[0].getAttribute('alt'), 'Still 1');
  assert.match(view.root.textContent, /kept for 14 days/);
});

test('Delete takes a second press, and only shows for who may', async () => {
  const view = open();
  await view.page;
  await settle();
  view.root.querySelector('[data-notes="delete"]').click();
  assert.equal(view.requests.length, 1, 'the first press only asks');
  assert.match(view.root.textContent, /can’t be undone/);
  view.root.querySelector('[data-notes="delete-yes"]').click();
  await settle();
  assert.deepEqual(view.requests.at(-1), ['DELETE', '/room-notes/17']);
  assert.match(view.root.textContent, /The notes are deleted/);
  assert.equal(view.root.querySelectorAll('img').length, 0);

  const reader = open({ record: { id: 17, title: 'T', createdAt: '2026-12-17T18:30:00Z', stills: 0, markdown: '# T\n', canDelete: false } });
  await reader.page;
  await settle();
  assert.equal(reader.root.querySelector('[data-notes="delete"]'), null);
});

test('no record asks Spring for nothing; a gone record says so', async () => {
  const none = open({ search: '' });
  await none.page;
  assert.deepEqual(none.requests, []);
  assert.match(none.root.textContent, /Open notes from their line/);
  const bad = open({ search: '?record=17abc' });
  await bad.page;
  assert.deepEqual(bad.requests, []);
  const gone = open({ refuse: 'NOTES_NOT_FOUND' });
  await gone.page;
  await settle();
  assert.match(gone.root.textContent, /These notes are gone/);
});

test('the notes markdown reads back as blocks, escapes undone', () => {
  assert.deepEqual(RoomNotesPage.blocks(MARKDOWN), [
    { kind: 'title', text: 'Binary Beasts' },
    { kind: 'heading', text: 'Arrays <img src=x onerror=alert(1)>' },
    { kind: 'still', n: 1 },
    { kind: 'heading', text: 'Loops' },
    { kind: 'still', n: 2 },
  ]);
  assert.deepEqual(RoomNotesPage.blocks('![x](https://evil.test/a.png)\n![Still 1](stills/1x)'), [], 'only its own stills');
});

// The page itself (pages/notes.md) passes no retentionDays: it reads the school's
// calls.notes.retention-days from Spring's settings, as every signed-in calls page does.
test('without retentionDays, the page says how long notes are kept from the school’s settings', async () => {
  const { document } = installFakeDom();
  const root = document.createElement('div');
  document.body.appendChild(root);
  const record = { id: 17, title: 'Binary Beasts', createdAt: '2026-12-17T18:30:00Z', markdown: MARKDOWN, canDelete: false };
  await RoomNotesPage.start({
    root, words: WORDS, search: '?record=17', timeZone: 'America/Los_Angeles', javaURI: 'https://spring.test',
    api: { settings: async () => ({ media: 'galene', features: { 'notes.enabled': true, 'notes.retention-days': 30 } }), request: async () => record },
    fetch: async () => ({ ok: true, blob: async () => ({ size: 3 }) }), objectUrl: () => 'blob:still',
  });
  await settle();
  assert.match(root.textContent, /Notes are kept for 30 days, then removed\./);
});

// The page's h2 is the kicker (Room notes); the record's own title is the page's title, at the
// largest page size, as a call's room name is on the call page (the grammar's --page title).
test('the record’s title is the page’s own title, under the Room notes kicker', async () => {
  const view = open();
  await view.page;
  await settle();
  const title = view.root.querySelector('h3');
  assert.equal(title.className, 'ocs__section-title ocs__section-title--page');
  assert.equal(title.textContent, 'Binary Beasts');
});
