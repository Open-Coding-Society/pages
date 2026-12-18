// A standup line in a team chat ([[standup]] Did: …, posted from a capstone call's lobby): once a page
// registers the kind (js/standup-note.js), Messages draws each line under the Standup pill with its
// field in bold, so a student's three lines read as one standup. The words stay text.
// Run: node --test _projects/systems/messages/tests/standup_note.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { installFakeDom } from './fake-dom.mjs';
import { RecordMarkers } from '../js/record-markers.js';
import { StandupNote } from '../js/standup-note.js';

const WORDS = { did_label: 'Did', next_label: 'Next', blocked_label: 'Blocked' };

function drawn(line) {
  const record = RecordMarkers.parse(line);
  const nodes = RecordMarkers.registered(record.kind).render(record);
  return { record, nodes: Array.isArray(nodes) ? nodes : [nodes] };
}

test('each standup line reads under its pill with its field in bold', (t) => {
  installFakeDom();
  t.after(() => RecordMarkers.unregister('standup'));
  StandupNote.register(RecordMarkers, { label: 'Standup', words: WORDS });
  const { record, nodes } = drawn('[[standup]] Did: Split the login form; Add the RSVP model');
  assert.equal(RecordMarkers.labelOf(record), 'Standup');
  assert.equal(nodes[0].tagName, 'STRONG');
  assert.equal(nodes[0].textContent, 'Did');
  assert.equal(nodes.map(node => node.textContent).join(''), 'Did: Split the login form; Add the RSVP model');
  assert.equal(drawn('[[standup]] Blocked: the RSVP route').nodes[0].textContent, 'Blocked');
});

test('markup in a line stays text, and a line with no known field is just its words', (t) => {
  const { document } = installFakeDom();
  t.after(() => RecordMarkers.unregister('standup'));
  StandupNote.register(RecordMarkers, { label: 'Standup', words: WORDS });
  const marked = drawn('[[standup]] Did: &lt;img src=x onerror=alert(1)&gt; <b>bold</b>');
  const holder = document.createElement('div');
  holder.append(...marked.nodes);
  assert.equal(holder.querySelector('img'), null);
  assert.equal(holder.querySelector('b'), null);
  assert.equal(holder.textContent, 'Did: <img src=x onerror=alert(1)> bold');
  const plain = drawn('[[standup]] Lunch: pizza');
  assert.equal(plain.nodes.length, 1);
  assert.equal(plain.nodes[0].nodeType, 3);
  assert.equal(plain.nodes[0].textContent, 'Lunch: pizza');
});

test('registering needs Messages\' RecordMarkers and the pill\'s words', () => {
  assert.throws(() => StandupNote.register({}, { label: 'Standup', words: WORDS }), /RecordMarkers/);
  assert.throws(() => StandupNote.register(RecordMarkers, { label: '', words: WORDS }), /label/);
});

test('/dm registers the kind before its chats mount, when the capstone standup panel is built and calls are on', () => {
  const page = readFileSync(new URL('../pages/dm.md', import.meta.url), 'utf8');
  assert.match(page, /\{%- assign standup_text = site\.data\.projects\.capstone\.call_panels\.standup\.text -%\}/);
  const calls = page.slice(page.indexOf('{%- if calls_text %}\n  import { CallEntry }'));
  const callsBlock = calls.slice(0, calls.indexOf('{%- endif %}'));
  // The calls block stays the calls hook's own (tests/calls_hook.test.mjs); the standup's block follows it and
  // uses the RecordMarkers that block imports, so it needs calls on as well.
  assert.doesNotMatch(callsBlock, /StandupNote/);
  const after = calls.slice(callsBlock.length, calls.indexOf('startMessagesPage('));
  assert.match(after, /^\{%- endif %\}\s+\{%- if calls_text and standup_text %\}\s+import \{ StandupNote \} from '\{\{ site\.baseurl \}\}\/assets\/js\/projects\/messages\/standup-note\.js';/);
  assert.match(after, /StandupNote\.register\(RecordMarkers, \{ label: \{\{ standup_text\.record \| jsonify \}\}, words: \{\{ standup_text \| jsonify \}\} \}\);\s+\{%- endif %\}\s*$/);
});
