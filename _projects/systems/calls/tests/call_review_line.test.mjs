// A walkthrough's review note in chat: Spring writes [[review|<the line on GitHub>]] <note>, and Messages draws it
// as the Note pill, "Note on src/Login.java line 42" linking to that line at the pull request's commit, then the
// note's words as text. A line whose link isn't a GitHub line draws its words alone.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { RecordMarkers } from '../../messages/js/record-markers.js';
import { CallReviewLine } from '../js/call-review-line.js';

const LINK = 'https://github.com/ocs-demo/comm-and-cap/blob/4f1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c/src/Planner.java#L11';
const WORDS = { label: 'Note', on: 'Note on {path} line {line}' };

test('the note draws as a link to its line, then its words as text', () => {
  installFakeDom();
  CallReviewLine.register(RecordMarkers, WORDS);
  try {
    const record = RecordMarkers.parse(`[[review|${LINK}]] Name this weekView() so it reads like the plan`);
    assert.equal(record.kind, 'review');
    assert.equal(RecordMarkers.labelOf(record), 'Note');
    const nodes = RecordMarkers.registered('review').render(record);
    const link = nodes.find((node) => node.tagName === 'A');
    assert.equal(link.textContent, 'Note on src/Planner.java line 11');
    assert.equal(link.getAttribute('href'), LINK);
    assert.equal(link.getAttribute('target'), '_blank');
    assert.equal(link.getAttribute('rel'), 'noopener noreferrer');
    assert.match(nodes.map((node) => node.textContent).join(''), /Name this weekView\(\) so it reads like the plan/);
  } finally {
    RecordMarkers.unregister('review');
  }
});

test('a link that isn’t a GitHub line, or markup in the words, stays text', () => {
  installFakeDom();
  CallReviewLine.register(RecordMarkers, WORDS);
  try {
    const odd = RecordMarkers.registered('review').render(RecordMarkers.parse('[[review|javascript:alert(1)]] hello'));
    assert.equal(odd.some((node) => node.tagName === 'A'), false);
    const evil = RecordMarkers.registered('review').render(RecordMarkers.parse(`[[review|${LINK}]] <img src=x onerror=alert(1)>`));
    assert.equal(evil.some((node) => node.tagName === 'IMG' || node.querySelector?.('img')), false);
  } finally {
    RecordMarkers.unregister('review');
  }
});

test('register refuses without Messages’ RecordMarkers or the words', () => {
  assert.throws(() => CallReviewLine.register(null, WORDS), TypeError);
  assert.throws(() => CallReviewLine.register(RecordMarkers, { label: 'Note' }), TypeError);
});
