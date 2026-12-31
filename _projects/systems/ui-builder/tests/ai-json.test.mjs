import test from 'node:test';
import assert from 'node:assert/strict';
import { AiJson } from '../js/ai-json.js';

test('reads plain JSON, and JSON in a code fence or between words', () => {
  const page = { title: 'Flood Watch', sections: [{ done: true, n: -1.5, none: null }] };
  const json = JSON.stringify(page);
  assert.deepEqual(AiJson.read(json), page);
  assert.deepEqual(AiJson.read('```json\n' + json + '\n```'), page);
  assert.deepEqual(AiJson.read(`Here you go: ${json} Hope it helps!`), page);
});

test('puts back a bracket the model forgot', () => {
  // What Gemini really answered: the items list closes, then the column, but not the row of columns.
  assert.deepEqual(AiJson.read('{"sections":[{"columns":[[{"block":"link_cards","items":[{"title":"Code"}]}]}],"byline":"Jordan"}'),
    { sections: [{ columns: [[{ block: 'link_cards', items: [{ title: 'Code' }] }]] }], byline: 'Jordan' });
});

test('loses only the block it cannot read', () => {
  // "block":"checklist","items" run together: also a real answer.
  const read = AiJson.read('{"sections":[[{"block":"checklistitems":[{"text":"a"}]},{"block":"text","body":"b"}]]}');
  assert.deepEqual(read.sections[0][1], { block: 'text', body: 'b' });
  assert.equal(read.sections[0].length, 2);
});

test('keeps what arrived when the answer stops early, and skips stray characters', () => {
  assert.deepEqual(AiJson.read('{"title":"Flood","sections":[{"layout":"one"},{"layout":"hal'), { title: 'Flood', sections: [{ layout: 'one' }, { layout: 'hal' }] });
  assert.deepEqual(AiJson.read('{"a":[1,2,],}'), { a: [1, 2] });
  assert.deepEqual(AiJson.read('{"a":1]]}'), { a: 1 });
  assert.deepEqual(AiJson.read('{"a":"line\nbreak \\"quoted\\" \\u0041",,"b":2'), { a: 'line\nbreak "quoted" A', b: 2 });
});

test('gives null for an answer with no object, and never changes a prototype', () => {
  assert.equal(AiJson.read('I cannot do that.'), null);
  assert.equal(AiJson.read(''), null);
  assert.equal(AiJson.read(null), null);
  const read = AiJson.read('{"__proto__":{"admin":true},"a":1');
  assert.equal(read.admin, undefined);
  assert.equal({}.admin, undefined);
});

test('ends on hostile nesting', () => {
  assert.ok(AiJson.read(`{"a":${'['.repeat(5000)}`));
});
