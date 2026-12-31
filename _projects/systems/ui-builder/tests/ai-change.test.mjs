// Change with AI on a page that exists: what the person made stays theirs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { AiBrief } from '../js/ai-brief.js';
import { AiAnswerError, AiPage } from '../js/ai-page.js';
import { normalizePage, validatePage } from '../js/page-model.js';
import { counterIds, loadAiRegistry, needsRuby } from './helpers.mjs';

const ORIGIN = 'https://pages.opencodingsociety.com';
const keep = (id) => ({ keep: id });
const one = (...list) => ({ layout: 'one', style: 'plain', columns: [list] });
const blocks = (page) => page.sections.flatMap((section) => section.cells.flatMap((cell) => cell.blocks));

// Four sections: a header, a hidden draft, a picture with no link yet, and a heading on its own.
function setup() {
  const registry = loadAiRegistry();
  const section = (id, list, more = {}) => ({ id, type: 'stack', settings: {}, cells: [{ blocks: list }], ...more });
  const page = normalizePage({ page: { title: 'Flood Watch' }, sections: [
    section('s-header1', [{ id: 'b-header1', type: 'hero', settings: { title: 'Flood Watch' } }]),
    section('s-hidden1', [{ id: 'b-hidden1', type: 'heading', settings: { text: 'Not ready' } }, { id: 'b-hidden2', type: 'text', settings: { body: 'Budget notes.' } }], { hidden: true }),
    section('s-photos1', [{ id: 'b-photos1', type: 'text', settings: { body: 'The creek.' } }, { id: 'b-photos2', type: 'image', settings: { src: '', alt: '' } }, { id: 'b-secret1', type: 'text', settings: { body: 'Old words.' }, hidden: true }]),
    section('s-coming1', [{ id: 'b-coming1', type: 'heading', settings: { text: 'Coming soon' } }]),
  ] }, registry, { ids: counterIds() });
  assert.ok(validatePage(page, registry, { pageOrigin: ORIGIN }).some((issue) => issue.nodeId === 'b-photos2'), 'the picture really is unfinished');
  const change = (answer, sectionId = null) => {
    const brief = new AiBrief(registry, { prompt: 'Make the title shorter', outline: AiPage.outline(page, registry, { sectionId }) });
    return AiPage.change(answer, page, brief, { ids: counterIds(), types: brief.blocks({ spring: true }, [...new Set(blocks(page).map((block) => block.type))]), baseurl: '', pageOrigin: ORIGIN, sectionId });
  };
  return { registry, page, change };
}
const TITLE = one({ id: 'b-header1', block: 'hero', title: 'Flood' });
const REST = [one(keep('b-hidden1'), keep('b-hidden2')), one(keep('b-photos1'), keep('b-photos2'), keep('b-secret1')), one(keep('b-coming1'))];

test('what the answer keeps is exactly as it was: hidden, half finished or a heading alone', needsRuby, () => {
  const { page, change } = setup();
  const after = change({ sections: [TITLE, ...REST] });
  assert.equal(after.sections[0].cells[0].blocks[0].settings.title, 'Flood');
  assert.deepEqual(after.sections.slice(1), page.sections.slice(1));
});

test('changing one section leaves the others alone, whatever state they are in', needsRuby, () => {
  const { page, change } = setup();
  const after = change({ sections: [TITLE] }, 's-header1');
  assert.deepEqual(after.sections.slice(1), page.sections.slice(1));
});

test('a hidden part that is rewritten stays hidden', needsRuby, () => {
  const { page, change } = setup();
  const seen = AiPage.outline(page, loadAiRegistry());
  assert.equal(seen.sections[1].hidden, true, 'the AI is told');
  const [, , photos, coming] = [null, null, ...REST.slice(1)];
  const byId = change({ sections: [TITLE, one({ id: 'b-hidden2', block: 'text', body: 'New words.' }), one(keep('b-photos1'), keep('b-photos2'), { id: 'b-secret1', block: 'text', body: 'Newer words.' }), coming] });
  assert.equal(byId.sections[1].hidden, true);
  assert.equal(blocks(byId).find((block) => block.id === 'b-secret1').hidden, true);
  const byMark = change({ sections: [TITLE, { ...one({ block: 'text', body: 'New words.' }), hidden: true }, photos, coming] });
  assert.equal(byMark.sections[1].hidden, true);
  const alone = change({ sections: [one({ block: 'text', body: 'All new.' }), one({ block: 'text', body: 'And more.' })] }, 's-hidden1');
  assert.deepEqual(alone.sections.slice(1, 3).map((section) => section.hidden), [true, true]);
  assert.equal(alone.sections[1].id, 's-hidden1');
});

test('an answer that broke off, or keeps a block that is not there, never costs the page its other parts', needsRuby, () => {
  const { change } = setup();
  const whole = JSON.stringify({ sections: [TITLE, ...REST] });
  assert.throws(() => change(whole.slice(0, whole.indexOf('b-photos2') + 11)), AiAnswerError);
  assert.throws(() => change({ sections: [TITLE, one(keep('b-hiden1')), ...REST.slice(1)] }), AiAnswerError);
  assert.throws(() => change({ sections: [one(keep('b-coming1'))] }, 's-header1'), AiAnswerError, 'a block of another section');
  assert.equal(change(whole.slice(0, -1)).sections.length, 4, 'only its last bracket is missing: nothing was lost');
});

test('a whole answer may take something off, and a block kept twice is there once', needsRuby, () => {
  const { page, change } = setup();
  assert.equal(change({ sections: [TITLE, ...REST.slice(0, 2)] }).sections.length, page.sections.length - 1);
  const twice = change({ sections: [TITLE, ...REST, one(keep('b-photos1'))] });
  assert.equal(blocks(twice).length, blocks(page).length);
});
