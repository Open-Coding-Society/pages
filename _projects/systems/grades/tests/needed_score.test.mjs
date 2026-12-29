// "What do I need?" in the Grade Calculator: the score it gives has to reach the target.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const file = await readFile(new URL('../js/analytics/grade-calculator.js', import.meta.url), 'utf8');
const math = file.slice(file.indexOf('function counts('), file.indexOf('export function letter(')).replace(/^export /gm, '');
const neededScore = new Function(`${math}\nreturn neededScore;`)();

const sheet = (earned, possible, worth) => ({ entries: [
  { name: 'So far', earned, possible, whatIf: false },
  { name: 'Next', earned: null, possible: worth, whatIf: false },
] });

test('the score shown reaches the target', () => {
  // 85.5% of 63 points is 53.865; 92.5% is 58.275. Each needs its last tenth rounded up.
  for (let earned = 0; earned <= 50; earned += 1) {
    for (const target of [60, 70, 80, 90, 85.5, 92.5]) {
      const answer = neededScore(sheet(earned, 50, 13), 1, target);
      if (answer.status !== 'reachable') continue;
      assert.ok((earned + answer.needed) / 63 * 100 >= target - 1e-6, `${earned}/50, ${target}%: ${answer.needed}`);
      assert.ok(answer.needed <= 13);
    }
  }
  // 84% of 61 points is 51.24, so 1.2 more than 50 would fall short.
  assert.equal(neededScore(sheet(50, 50, 11), 1, 84).needed, 1.3);
});

test('an exact score is not rounded up', () => {
  assert.equal(neededScore(sheet(80, 100, 100), 1, 90).needed, 100);
  assert.equal(neededScore(sheet(45, 50, 50), 1, 90).needed, 45);
});
