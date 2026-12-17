// The line Spring writes into a call's chat when a teacher saves room notes, [[notes|<id>]] <title>:
// once a page registers it with Messages' RecordMarkers (js/call-notes-line.js), Messages draws it as
// a link to the record page, its title as text.
// Run: node --test _projects/systems/calls/tests/call_notes_line.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { RecordMarkers } from '../../messages/js/record-markers.js';
import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { CallNotesLine } from '../js/call-notes-line.js';

const LABEL = 'Room notes';

// What Messages' RecordNotes draws after the pill: the registered kind's render of the parsed line.
function drawn(line) {
  const record = RecordMarkers.parse(line);
  const nodes = RecordMarkers.registered(record.kind).render(record);
  return { record, nodes: Array.isArray(nodes) ? nodes : [nodes] };
}

const links = (nodes) => nodes.filter((node) => node.nodeType === 1 && node.tagName === 'A');
const words = (nodes) => nodes.map((node) => node.textContent).join('');

test('a saved notes record’s line links to its record page, under the site’s base, its title as text', (t) => {
  installFakeDom();
  t.after(() => RecordMarkers.unregister('notes'));
  CallNotesLine.register(RecordMarkers, { baseurl: '/pages/', label: LABEL });

  const { record, nodes } = drawn('[[notes|17]] Loops review');
  assert.equal(RecordMarkers.labelOf(record), LABEL);
  assert.equal(links(nodes).length, 1);
  assert.equal(links(nodes)[0].getAttribute('href'), '/pages/calls/notes/?record=17');
  assert.equal(words(nodes), 'Loops review');
});

test('markup in a title stays text, and a line whose id isn’t a record number gets no link', (t) => {
  const { document } = installFakeDom();
  t.after(() => RecordMarkers.unregister('notes'));
  CallNotesLine.register(RecordMarkers, { baseurl: '', label: LABEL });

  const marked = drawn('[[notes|17]] <img src=x onerror=alert(1)>Loops &amp; <b>arrays</b>');
  assert.equal(links(marked.nodes)[0].getAttribute('href'), '/calls/notes/?record=17');
  assert.equal(words(marked.nodes), 'Loops & arrays');
  const holder = document.createElement('div');
  holder.append(...marked.nodes);
  assert.equal(holder.querySelector('img'), null);
  assert.equal(holder.querySelector('b'), null);

  for (const line of ['[[notes|x]] Loops', '[[notes|0]] Loops', '[[notes|17abc]] Loops', '[[notes|17|18]] Loops', '[[notes]] Loops']) {
    const { nodes } = drawn(line);
    assert.equal(links(nodes).length, 0, line);
    assert.equal(words(nodes), 'Loops', line);
  }
});

test('a line with no title reads as the label', (t) => {
  installFakeDom();
  t.after(() => RecordMarkers.unregister('notes'));
  CallNotesLine.register(RecordMarkers, { baseurl: '', label: LABEL });
  const { nodes } = drawn('[[notes|17]]');
  assert.equal(words(links(nodes)), LABEL);
});

test('it needs Messages’ RecordMarkers and the label’s words from the page', () => {
  assert.throws(() => CallNotesLine.register(null, { label: LABEL }), TypeError);
  assert.throws(() => CallNotesLine.register(RecordMarkers, {}), TypeError);
  assert.throws(() => CallNotesLine.register(RecordMarkers, { label: '  ' }), TypeError);
  assert.equal(RecordMarkers.registered('notes'), null);
});

test('the pill’s words are in data/in_call.yml, where a page’s start-up reads them', () => {
  const words = readFileSync(new URL('../data/in_call.yml', import.meta.url), 'utf8');
  assert.match(words, /^notes_line:\n  label: Room notes$/m);
});
