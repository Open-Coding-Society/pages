import test from 'node:test';
import assert from 'node:assert/strict';
import { AiFacts } from '../js/ai-facts.js';
import { AiNotes } from '../js/ai-notes.js';

const page = (...blocks) => ({ page: {}, sections: [{ cells: [{ blocks: blocks.map(([type, settings], index) => ({ id: `b-${index + 1}`, type, settings })) }] }] });

test('finds each blank once, where it stands', () => {
  const found = AiNotes.blanks(page(['text', { body: 'Meet in [room] at [start time].' }], ['faq', { items: [{ question: 'Where?', answer: 'In [Room].' }, { question: 'Cost?', answer: '[price] a week' }] }]));
  assert.deepEqual(found, [{ nodeId: 'b-1', text: 'room' }, { nodeId: 'b-1', text: 'start time' }, { nodeId: 'b-2', text: 'price' }]);
});

test('brackets in code and in addresses aren\'t blanks, and a filled blank is gone', () => {
  assert.deepEqual(AiNotes.blanks(page(['code', { code: 'int[] a = b[index];' }], ['buttons', { links: [{ label: 'Go', url: 'https://x.example/[room]' }] }], ['text', { body: 'Meet in A101.' }])), []);
});

test('lists numbers and tools nobody gave', () => {
  const facts = new AiFacts('A bot in Java. 42 neighbors.');
  const found = AiNotes.unproven(page(['text', { body: 'Our Java and JavaScript bot has 42 neighbors, 3 pages and 95 stars.' }], ['stats', { items: [{ value: '95' }] }]), facts, ['Java', 'JavaScript', 'C++']);
  assert.deepEqual(found, [{ nodeId: 'b-1', text: '95' }, { nodeId: 'b-1', text: 'JavaScript' }]);
});

test('numbers the page\'s sentences for the check, without headings, blanks and short labels', () => {
  const found = AiNotes.sentences(page(['heading', { text: 'How the water triggers a text' }], ['text', { body: 'The sensor reads the water. It texts everybody who signed up! Meet us in the [room] today.' }], ['table', { data: 'Service | Time | Price | Where | Who\nShort walk around the block | 20 min' }], ['keypoints', { items: [{ title: 'Live map', text: 'See the last reading of each sensor.' }] }]));
  assert.deepEqual(found.map(({ nodeId, text }) => `${nodeId} ${text}`), ['b-2 The sensor reads the water.', 'b-2 It texts everybody who signed up!', 'b-3 Short walk around the block | 20 min', 'b-4 See the last reading of each sensor.']);
});

test('the check\'s numbers become the lines they stand for, and nonsense is ignored', () => {
  const lines = [{ nodeId: 'a', text: 'One' }, { nodeId: 'b', text: 'Two' }];
  assert.deepEqual(AiNotes.guesses(lines, { made_up: [2, '2', 7, 0, 'x'] }), [lines[1]]);
  assert.deepEqual(AiNotes.guesses(lines, null), []);
  assert.deepEqual(AiNotes.guesses(lines, { made_up: 'all' }), []);
});

test('says when a page has no picture or no link', () => {
  assert.deepEqual(AiNotes.ideas(page(['text', { body: 'x' }])), ['picture', 'link']);
  assert.deepEqual(AiNotes.ideas(page(['image', { src: 'https://x.example/a.png' }], ['buttons', { links: [{ label: 'a', url: 'https://x.example' }] }])), []);
});
