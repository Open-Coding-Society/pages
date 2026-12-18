// Copy as GitHub review: one bullet per note, grouped by file in the pull request's order, lines in order, each
// linking to its line at headSha, so the notes end up on GitHub as one pasted review. OCS posts nothing to GitHub.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { WalkthroughReview } from '../js/walkthrough-review.js';

const PULL = JSON.parse(readFileSync(new URL('./fixtures/pull-7.json', import.meta.url), 'utf8'));
const BASE = PULL.permalinkBase;
const NOTES = [
  { id: 4, path: 'src/planner/Planner.java', line: 'R12', text: 'Say which week it starts on', role: 'teacher' },
  { id: 1, path: 'src/planner/WeekView.java', line: 'R6', text: 'Javadoc the class', role: 'mentor' },
  { id: 2, path: 'src/planner/Planner.java', line: 'R11', text: 'Name it for the week', role: 'mentor' },
  { id: 3, path: 'src/planner/Planner.java', line: 'R11', text: 'and test it', role: 'student' },
  { id: 5, path: 'src/planner/WeekView.java', line: 'R14', text: 'Use `String.format` here', role: 'student' },
];

test('the Markdown is grouped by file in the pull request’s order, one linked bullet per note', () => {
  assert.equal(WalkthroughReview.markdown(PULL, NOTES), [
    `Review notes on [#7 Week view for the planner](${PULL.url})`,
    '',
    '### src/planner/WeekView.java',
    '',
    `- [Line 6](${BASE}/src/planner/WeekView.java#L6): Javadoc the class`,
    `- [Line 14](${BASE}/src/planner/WeekView.java#L14): Use \`String.format\` here`,
    '',
    '### src/planner/Planner.java',
    '',
    `- [Line 11](${BASE}/src/planner/Planner.java#L11): Name it for the week`,
    `- [Line 11](${BASE}/src/planner/Planner.java#L11): and test it`,
    `- [Line 12](${BASE}/src/planner/Planner.java#L12): Say which week it starts on`,
    '',
  ].join('\n'));
});

test('a title can’t break the link, and a note stays one bullet', () => {
  const pull = { ...PULL, title: 'Fix [bug] in \\ the planner' };
  const text = WalkthroughReview.markdown(pull, [{ id: 1, path: 'src/planner/WeekView.java', line: 'R1', text: 'one\ntwo\r\nthree', role: 'mentor' }]);
  assert.match(text, /^Review notes on \[#7 Fix \\\[bug\\\] in \\\\ the planner\]\(/);
  assert.match(text, /: one two three\n$/);
});

test('the link to a line is the permalink at headSha, its path encoded as Spring encodes it', () => {
  assert.equal(WalkthroughReview.permalink(BASE, 'docs/my notes|v2].md', 4), `${BASE}/docs/my%20notes%7Cv2%5D.md#L4`);
  assert.equal(WalkthroughReview.permalink(BASE, 'src/été/A.java', 1), `${BASE}/src/%C3%A9t%C3%A9/A.java#L1`);
});

test('a review line’s link reads back as its path and line, and nothing else does', () => {
  assert.deepEqual(WalkthroughReview.fromLink(`${BASE}/src/planner/Planner.java#L11`), { repo: 'comm-and-cap', path: 'src/planner/Planner.java', line: 11 });
  assert.deepEqual(WalkthroughReview.fromLink(`${BASE}/docs/my%20notes.md#L4`).path, 'docs/my notes.md');
  ['https://evil.example/o/r/blob/x/a#L1', `${BASE}/a`, 'javascript:alert(1)', `${BASE}/a#L0`, null].forEach((link) => assert.equal(WalkthroughReview.fromLink(link), null, String(link)));
});

test('nothing to copy gives no Markdown', () => {
  assert.equal(WalkthroughReview.markdown(PULL, []), '');
});
