// The walkthrough's diff, read from a pull request's patches the way Spring's DiffHunks reads them: hunks with
// both line numbers, a sign and a tone per line, "\ No newline" rows dropped, and a patch GitHub didn't send (or
// cut) marked, never guessed at. From fixtures/pull-7.json, what GET /api/github/pull answers for PR #7.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { WalkthroughDiff } from '../js/walkthrough-diff.js';

const PULL = JSON.parse(readFileSync(new URL('./fixtures/pull-7.json', import.meta.url), 'utf8'));
const planner = PULL.files[1];

test('hunks carry both numbers, a sign and a tone for every line', () => {
  const hunks = WalkthroughDiff.hunks(planner.patch);
  assert.equal(hunks.length, 2);
  assert.equal(hunks[0].header, '@@ -8,7 +8,9 @@ public class Planner {');
  assert.deepEqual(hunks[0].lines.slice(2, 6).map((line) => [line.kind, line.old, line.new, line.sign, line.key]), [
    ['context', 10, 10, ' ', 'R10'],
    ['removed', 11, null, '-', 'L11'],
    ['added', null, 11, '+', 'R11'],
    ['added', null, 12, '+', 'R12'],
  ]);
  assert.equal(hunks[0].lines[3].text, '        old();');
  assert.equal(hunks[1].lines.at(-1).text, '}', 'the "\\ No newline" row is not a line');
  assert.equal(hunks[1].lines.at(-1).old, 45);
  assert.equal(hunks[1].lines.at(-1).new, 45);
});

test('an added file counts from 1 on the new side and has no old numbers', () => {
  const [hunk] = WalkthroughDiff.hunks(PULL.files[0].patch);
  assert.equal(hunk.lines.length, 16);
  assert.ok(hunk.lines.every((line) => line.kind === 'added' && line.old === null));
  assert.equal(hunk.lines[15].new, 16);
});

test('a missing or cut patch has no hunks, and the file says why', () => {
  assert.deepEqual(WalkthroughDiff.hunks(''), []);
  assert.deepEqual(WalkthroughDiff.hunks(null), []);
  assert.equal(WalkthroughDiff.why(PULL.files[2]), 'no_patch');
  assert.equal(WalkthroughDiff.why({ ...planner, truncated: true }), 'truncated');
  assert.equal(WalkthroughDiff.why(planner), null);
});

test('a line is found by its key, and only new-side lines take a note', () => {
  const hunks = WalkthroughDiff.hunks(planner.patch);
  assert.deepEqual(WalkthroughDiff.locate(hunks, 'R11'), { hunk: 0, index: 4 });
  assert.deepEqual(WalkthroughDiff.locate(hunks, 'L42'), { hunk: 1, index: 2 });
  assert.equal(WalkthroughDiff.locate(hunks, 'R99'), null);
  assert.equal(WalkthroughDiff.notable('R11'), true);
  assert.equal(WalkthroughDiff.notable('L11'), false);
  assert.equal(WalkthroughDiff.notable('R0'), false);
  assert.equal(WalkthroughDiff.notable('<b>'), false);
});

test('lines before the first header are ignored, as Spring ignores them', () => {
  const hunks = WalkthroughDiff.hunks('junk\n@@ -1 +1 @@\n-a\n+b\n');
  assert.equal(hunks.length, 1);
  assert.deepEqual(hunks[0].lines.map((line) => line.key), ['L1', 'R1']);
});

// A line's indent, in characters (a tab counts four, as the grammar's tab-size), and its code from its first
// character: whoever draws the line draws the indent as padding, so a long first word starts on its own line.
test('a line splits into its indent and its code, and a blank line has no indent', () => {
  assert.deepEqual(WalkthroughDiff.split('\t\treturn x;'), { indent: 8, code: 'return x;' });
  assert.deepEqual(WalkthroughDiff.split('    public void show() {'), { indent: 4, code: 'public void show() {' });
  assert.deepEqual(WalkthroughDiff.split('x = 1;'), { indent: 0, code: 'x = 1;' });
  assert.deepEqual(WalkthroughDiff.split('  \t  '), { indent: 0, code: '' });
  assert.deepEqual(WalkthroughDiff.split(null), { indent: 0, code: '' });
  assert.equal(WalkthroughDiff.split(' '.repeat(40) + 'deep();').indent, 40, 'the whole indent: whoever draws it caps it');
  assert.equal(WalkthroughDiff.MAX_INDENT, 12);
});
