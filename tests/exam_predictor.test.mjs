import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const page = readFileSync(new URL('../navigation/predictors/exam-predictor.html', import.meta.url), 'utf8');

test('the manual calculator reads its own performance task slider', () => {
  // Like getElementById, keep the first element with each id.
  const elements = {};
  for (const [tag, id] of page.matchAll(/<\w+[^>]*\sid="([^"]+)"[^>]*>/g)) {
    elements[id] ??= tag.startsWith('<input')
      ? { value: tag.match(/\svalue="([^"]*)"/)?.[1] ?? '' }
      : { textContent: '' };
  }
  const [, script] = page.match(/<script>([\s\S]*?)<\/script>/);
  vm.runInNewContext(script, { window: {}, document: { getElementById: id => elements[id] } });

  assert.equal(elements.compositeDisplay.textContent, 90);
  assert.equal(elements.predictedScore.textContent, 5);
});

test('no id is used twice', () => {
  const ids = [...page.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), []);
});
