// The thread panel: one message and its replies beside the conversation, with its own composer.
import assert from 'node:assert/strict';
import test from 'node:test';

import { installFakeDom, settle } from './fake-dom.mjs';

installFakeDom();

const { ThreadPanel } = await import('../js/thread-panel.js');

const me = { uid: 'ada', name: 'Ada Lovelace', pfp: null };

function stubRichText() {
  const composers = [];
  return {
    composers,
    renderRichMessage(container, raw) { container.appendChild(document.createTextNode(String(raw ?? ''))); },
    createRichComposer(options) {
      let html = '';
      const composer = {
        options,
        element: document.createElement('div'),
        editor: document.createElement('div'),
        focus() {},
        clear() { html = ''; },
        setHTML(value) { html = value; },
        getHTML: () => html,
        isEmpty: () => html === '',
        isOverLimit: () => false,
        destroy() {},
      };
      composers.push(composer);
      return composer;
    },
  };
}

const stored = (id, body, extra = {}) => ({
  id, key: id, senderKey: 'Grace Hopper', senderName: 'Grace Hopper', senderPfp: null, isSelf: false,
  body, sentAt: '2026-11-29T18:00:00Z', edited: false, deleted: false, image: null, ...extra,
});

function setUp() {
  const page = document.createElement('div');
  page.className = 'dm';
  const make = tag => {
    const element = document.createElement(tag);
    page.appendChild(element);
    return element;
  };
  const elements = {
    panel: make('aside'), title: make('h2'), subtitle: make('small'), close: make('button'), log: make('div'),
    form: make('form'), send: make('button'), cancel: make('button'), status: make('p'),
  };
  elements.panel.hidden = true;
  elements.form.append(elements.cancel, elements.send); // as dm.md has them
  const messages = new Map([
    ['p1', stored('p1', 'who has the slides?')],
    ['r1', stored('r1', '[[thread:p1]] not me', { threadOf: 'p1', senderName: 'Alan Turing' })],
  ]);
  const sent = [];
  const thread = {
    kind: () => 'group',
    find: key => messages.get(key),
    repliesOf: parentId => [...messages.values()].filter(message => message.threadOf === parentId),
    sendRaw: async (body, image) => {
      sent.push({ body, image });
      messages.set('r2', stored('r2', body, { threadOf: 'p1', isSelf: true, senderKey: 'Ada Lovelace' }));
    },
    editRaw: async () => {},
    removeMessage() {},
    react: null,
  };
  const richText = stubRichText();
  const panel = new ThreadPanel({ elements, thread, richText, me, subtitle: () => 'Team Turing' });
  return { panel, elements, page, sent, composer: richText.composers[0] };
}

test('opening a thread shows the message, how many replies, and each reply', () => {
  const { panel, elements, page } = setUp();
  panel.open(stored('p1', 'who has the slides?'));
  assert.equal(panel.isOpen(), true);
  assert.equal(panel.parentId(), 'p1');
  assert.ok(page.classList.contains('has-thread'));
  assert.equal(elements.subtitle.textContent, 'Team Turing');
  const bodies = [...elements.log.querySelectorAll('.chat-msg-body')].map(body => body.textContent);
  assert.deepEqual(bodies, ['who has the slides?', 'not me']);
  assert.equal(elements.log.querySelector('.dm__side-divider').textContent, '1 reply');
});

test('a reply goes out with its thread marker, and the panel redraws', async () => {
  const { panel, elements, sent, composer } = setUp();
  panel.open(stored('p1', 'who has the slides?'));
  composer.setHTML('I do');
  elements.form.dispatchEvent(Object.assign(new Event('submit'), { preventDefault() {} }));
  await settle();
  assert.deepEqual(sent, [{ body: '[[thread:p1]] I do', image: null }]);
  assert.equal(composer.getHTML(), '', 'the composer clears once it is sent');
  panel.refresh('p1');
  assert.equal(elements.log.querySelector('.dm__side-divider').textContent, '2 replies');
});

test('closing takes the panel away, and another thread’s change leaves it alone', () => {
  const { panel, elements, page } = setUp();
  panel.open(stored('p1', 'who has the slides?'));
  panel.refresh('someone-else');
  assert.equal(elements.log.querySelectorAll('.chat-msg').length, 2);
  elements.close.click();
  assert.equal(panel.isOpen(), false);
  assert.equal(elements.panel.hidden, true);
  assert.ok(!page.classList.contains('has-thread'));
});
