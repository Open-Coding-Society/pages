// What /dm keeps in this browser for an account (drafts, stars, saved messages), the
// :shortcode: emoji, Jump to latest, and the sidebar's Starred list and draft pencils.
import assert from 'node:assert/strict';
import test from 'node:test';

import { fakeEvent, installFakeDom } from './fake-dom.mjs';

const { document } = installFakeDom();

const { Drafts, LocalPrefs, SavedItems, Starred } = await import('../js/local-prefs.js');
const { EmojiShortcodes } = await import('../js/emoji-shortcodes.js');
const { JumpToLatest } = await import('../js/jump-latest.js');
const { createSidebar } = await import('../js/sidebar.js');

class MemoryStorage {
  constructor() { this.items = new Map(); }
  getItem(key) { return this.items.has(key) ? this.items.get(key) : null; }
  setItem(key, value) { this.items.set(key, String(value)); }
  removeItem(key) { this.items.delete(key); }
}

test('prefs belong to one account, so another account in the same browser never sees them', () => {
  const storage = new MemoryStorage();
  new LocalPrefs({ storage, account: 'ada' }).set('starred', ['group:1']);
  assert.deepEqual(new LocalPrefs({ storage, account: 'ada' }).get('starred', []), ['group:1']);
  assert.deepEqual(new LocalPrefs({ storage, account: 'bo' }).get('starred', []), []);
  assert.throws(() => new LocalPrefs({ storage, account: '' }), TypeError);
  // Without storage (a private window) they last as long as the page.
  const memory = new LocalPrefs({ storage: null, account: 'ada' });
  memory.set('x', 1);
  assert.equal(memory.get('x', 0), 1);
});

test('a draft is kept per conversation, an empty one is forgotten, and the sidebar hears when one comes or goes', () => {
  const changes = [];
  const drafts = new Drafts({ prefs: new LocalPrefs({ storage: new MemoryStorage(), account: 'ada' }), onChange: (...args) => changes.push(args) });
  drafts.set('group', 1, '<p>half</p>');
  drafts.set('group', 1, '<p>half done</p>');
  assert.equal(drafts.get('group', 1), '<p>half done</p>');
  assert.deepEqual([...drafts.keys()], ['group:1']);
  drafts.set('dm', 2, '<p> </p>&nbsp;');
  assert.equal(drafts.get('dm', 2), '', 'only tags and spaces is no draft');
  drafts.clear('group', 1);
  assert.deepEqual(changes, [['group', 1, true], ['group', 1, false]], 'told once when it appears, once when it goes');
});

test('a star toggles on and off', () => {
  const starred = new Starred({ prefs: new LocalPrefs({ storage: new MemoryStorage(), account: 'ada' }) });
  assert.equal(starred.toggle('dm', 4), true);
  assert.equal(starred.has('dm', 4), true);
  assert.equal(starred.toggle('dm', 4), false);
  assert.equal(starred.keys().size, 0);
});

test('saved messages come newest first, toggle off, and stop at the limit', () => {
  const saved = new SavedItems({ prefs: new LocalPrefs({ storage: new MemoryStorage(), account: 'ada' }), now: () => new Date('2026-12-01T10:00:00Z') });
  assert.equal(saved.toggle({ kind: 'group', conversationId: 1, messageId: 5, excerpt: 'first', sender: 'Bo' }), true);
  saved.toggle({ kind: 'dm', conversationId: 2, messageId: 9, excerpt: 'second' });
  assert.deepEqual(saved.list().map(item => item.excerpt), ['second', 'first']);
  assert.equal(saved.has('group', '1', '5'), true, 'ids match as text or number');
  assert.equal(saved.toggle({ kind: 'group', conversationId: 1, messageId: 5 }), false);
  saved.remove('dm', 2, 9);
  assert.deepEqual(saved.list(), []);
  for (let id = 1; id <= SavedItems.LIMIT + 5; id += 1) saved.toggle({ kind: 'dm', conversationId: 1, messageId: id });
  assert.equal(saved.list().length, SavedItems.LIMIT);
  assert.throws(() => saved.toggle({ kind: 'dm' }), TypeError);
});

test(':shortcodes: become emoji in a message’s words, never inside a tag, a link or a time', () => {
  assert.equal(EmojiShortcodes.replace('<p>ship it :rocket: :+1:</p>'), '<p>ship it 🚀 👍</p>');
  assert.equal(EmojiShortcodes.replace(':fire::fire:'), '🔥🔥');
  assert.equal(EmojiShortcodes.replace('at 10:30:45 see http://a:b:c'), 'at 10:30:45 see http://a:b:c');
  assert.equal(EmojiShortcodes.replace(':not_an_emoji:'), ':not_an_emoji:');
  assert.equal(EmojiShortcodes.replace('<span class="rt-size-lg">:tada:</span>'), '<span class="rt-size-lg">🎉</span>');
  assert.deepEqual(EmojiShortcodes.suggest('thu').map(entry => entry.name), ['thumbsup', 'thumbsdown', 'thumbs_up', 'thumbs_down']);
});

test('Jump to latest shows once you are a screen up, lights up for new messages, and goes away at the bottom', () => {
  const log = document.createElement('div');
  Object.assign(log, { scrollHeight: 2000, clientHeight: 500, scrollTop: 1500 });
  const button = document.createElement('button');
  const jump = new JumpToLatest({ log, button });
  assert.equal(button.hidden, true, 'at the bottom: nothing to jump to');
  log.scrollTop = 200;
  log.dispatchEvent(fakeEvent('scroll'));
  assert.equal(button.hidden, false);
  jump.noteChange();
  assert.equal(button.classList.contains('has-new'), true);
  button.dispatchEvent(fakeEvent('click'));
  assert.equal(log.scrollTop, 2000);
  log.dispatchEvent(fakeEvent('scroll'));
  assert.equal(button.hidden, true);
  assert.equal(button.classList.contains('has-new'), false);
});

test('the sidebar lists starred conversations first, hides Starred when there are none, and marks drafts', () => {
  const groupList = document.createElement('div');
  const dmList = document.createElement('div');
  const starredList = document.createElement('div');
  const starredSection = document.createElement('section');
  const sidebar = createSidebar({ groupList, dmList, starredList, starredSection, onOpen() {} });
  const state = {
    groups: [{ id: 1, name: 'Team Turing', members: [] }, { id: 2, name: 'Team Hopper', members: [] }],
    conversations: [{ id: 5, participants: [{ name: 'Bo' }] }],
    active: null,
  };
  sidebar.render({ ...state, starred: new Set(), drafts: new Set(['dm:5']) });
  assert.equal(starredSection.hidden, true);
  assert.ok(dmList.querySelector('.dm__row-draft'), 'a pencil on the conversation with a draft');

  sidebar.render({ ...state, starred: new Set(['group:2', 'dm:5']), drafts: new Set() });
  assert.equal(starredSection.hidden, false);
  const titles = list => list.querySelectorAll('.ocs__nav-card-title').map(title => title.textContent);
  assert.deepEqual(titles(starredList), ['Team Hopper', 'Bo']);
  assert.deepEqual(titles(groupList), ['Team Turing']);
  assert.match(dmList.textContent, /all starred/);
});

test('a saved record keeps the line the chat shows as its words', async () => {
  const { WorkspaceTools } = await import('../js/workspace-tools.js');
  const richText = { replyExcerpt: (html, max) => `quoted(${max}): ${html}` };
  assert.equal(WorkspaceTools.excerptOf('[[agenda]] Demo the <b>login</b> page', richText), 'Agenda · Demo the login page');
  assert.equal(WorkspaceTools.excerptOf('hello', richText), 'quoted(200): hello', 'anything else reads as a reply quotes it');
  assert.equal(WorkspaceTools.excerptOf('hello', {}), '');
  const long = WorkspaceTools.excerptOf(`[[ask]] ${'why '.repeat(80)}`, richText);
  assert.equal(long.length, 200);
  assert.ok(long.endsWith('…'));
});
