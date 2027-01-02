// What Build with AI offers (data/ui_builder_kinds.yml), what a person picked (ai-choices.js) and the
// page that stands beside the steps (ai-sample.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AiChoices } from '../js/ai-choices.js';
import { AiKinds } from '../js/ai-kinds.js';
import { AiSample } from '../js/ai-sample.js';
import { PageLooks } from '../js/page-looks.js';
import { validatePage } from '../js/page-rules.js';
import { counterIds, loadAiRegistry, needsRuby } from './helpers.mjs';

const everything = { capabilities: { spring: true } };
const accentsOf = (registry) => registry.page_fields.find(({ id }) => id === 'accent').options.map(({ value }) => value);

test('every kind has all its words, and its look, parts and questions exist', needsRuby, () => {
  const registry = loadAiRegistry();
  const looks = PageLooks.list(registry).map(({ key }) => key);
  const parts = AiKinds.parts(registry, everything).map(({ key }) => key);
  const kinds = registry.ai.kinds;
  assert.ok(kinds.some(({ key }) => key === AiKinds.OTHER), 'there is one for anything else');
  assert.equal(new Set(kinds.map(({ key }) => key)).size, kinds.length, 'no kind twice');
  for (const kind of kinds) {
    for (const field of ['key', 'label', 'help', 'icon', 'title', 'lead', 'title_example', 'about', 'about_example', 'ask']) assert.equal(typeof kind[field], 'string', `${kind.key}.${field}`);
    assert.ok(looks.includes(kind.look), `${kind.key}: ${kind.look}`);
    for (const part of kind.parts) assert.ok(parts.includes(part), `${kind.key}: ${part}`);
    for (const question of kind.questions) assert.ok(question.key && question.label && question.example, `${kind.key}: ${question.key}`);
    for (const course of kind.courses) assert.ok(registry.courses.some(({ value }) => value === course), `${kind.key}: ${course}`);
  }
});

test('every color says what it is good for, and every theme to look at it in is named', needsRuby, () => {
  const registry = loadAiRegistry();
  assert.deepEqual(Object.keys(registry.ai.moods).sort(), accentsOf(registry).sort());
  assert.ok(registry.ai.themes.length > 2);
});

test('the search box knows a kind by any word for it', needsRuby, () => {
  const kinds = AiKinds.list(loadAiRegistry());
  const first = (words) => (AiKinds.search(kinds, words)[0] || {}).key;
  assert.equal(first('night at the museum'), 'museum');
  assert.equal(first('n@tm'), 'museum');
  assert.equal(first('Capst'), 'capstone');
  assert.equal(first('spring'), 'spring');
  assert.equal(first('popcorn hack'), 'teach');
  assert.equal(AiKinds.search(kinds, '').length, kinds.length);
  assert.deepEqual(AiKinds.search(kinds, 'zzzz'), []);
});

test('a site without Spring is not offered a part it cannot draw', needsRuby, () => {
  const registry = loadAiRegistry();
  const cannot = registry.ai.parts.filter(({ sample }) => registry.blocks[sample.type].needs === 'spring').map(({ key }) => key);
  const offered = AiKinds.parts(registry, { capabilities: {} }).map(({ key }) => key);
  for (const key of cannot) assert.ok(!offered.includes(key), key);
});

test('the page beside the steps is a real page for every kind, look and color', needsRuby, () => {
  const registry = loadAiRegistry();
  for (const kind of registry.ai.kinds) {
    for (const look of PageLooks.list(registry)) {
      const choices = new AiChoices(registry, { kind: kind.key, look: look.key, parts: registry.ai.parts.map(({ key }) => key) });
      const page = AiSample.page(registry, choices, { ...everything, ids: counterIds() });
      assert.deepEqual(validatePage(page, registry, { baseurl: '', pageOrigin: 'https://pages.example.com' }), [], `${kind.key} in ${look.key}`);
      assert.equal(page.page.accent, look.accent);
      const drawn = page.sections.flatMap((section) => section.cells.flatMap((cell) => cell.blocks)).length;
      assert.equal(drawn, 1 + 2 * registry.ai.parts.length, 'a header, then a heading and an example for each part');
    }
  }
});

test('every part can be found on the page to scroll to, also one that shares its section', needsRuby, () => {
  const registry = loadAiRegistry();
  const parts = registry.ai.parts.map(({ key }) => key);
  const page = AiSample.page(registry, new AiChoices(registry, { kind: 'museum', parts }), { ...everything, ids: counterIds() });
  const sections = page.sections.map((section) => section.cells.flatMap((cell) => cell.blocks.map(({ id }) => id)));
  assert.ok(page.sections.some(({ type }) => type === 'columns'), 'some do share one');
  for (const key of parts) assert.ok(sections.some((ids) => ids.includes(AiSample.blockOf(key))), key);
});

test('the page has their own words, and says what kind it is', needsRuby, () => {
  const registry = loadAiRegistry();
  const choices = new AiChoices(registry, { kind: 'museum', title: ' Creek Watch ', about: 'It texts neighbors.' });
  const page = AiSample.page(registry, choices, { ...everything, ids: counterIds(), signature: 'Ada' });
  const hero = page.sections[0].cells[0].blocks[0].settings;
  assert.equal(hero.title, 'Creek Watch');
  assert.equal(hero.lead, 'It texts neighbors.');
  assert.equal(hero.badge, AiKinds.find(registry, 'museum').label);
  assert.equal(page.page.byline, 'Ada');
});

test('a page opened without the AI has everything they wrote, and always saves', needsRuby, () => {
  const registry = loadAiRegistry();
  const { limits } = registry.ai;
  const wordsOf = (page) => JSON.stringify(page.sections);
  const ownOf = ({ kind, values }) => ({ heading: 'In your words', answers: kind.questions.map(({ key, label }) => ({ label, answer: values.answers[key] || '' })) });
  for (const kind of registry.ai.kinds) {
    const answers = Object.fromEntries(kind.questions.map(({ key }) => [key, 'a'.repeat(limits.answer_max)]));
    const choices = new AiChoices(registry, { kind: kind.key, other: 'o'.repeat(60), title: 't'.repeat(120), about: 'b'.repeat(limits.prompt_max), answers, parts: registry.ai.parts.map(({ key }) => key) });
    const page = AiSample.page(registry, choices, { ...everything, ids: counterIds(), own: ownOf(choices) });
    assert.deepEqual(validatePage(page, registry, { baseurl: '', pageOrigin: 'https://pages.example.com' }), [], kind.key);
    assert.ok(wordsOf(page).includes(choices.values.about), `${kind.key}: what it is, in full`);
    for (const { label } of kind.questions) assert.ok(wordsOf(page).includes(label), `${kind.key}: ${label}`);
  }
  const short = new AiChoices(registry, { kind: 'museum', about: 'It texts <neighbors>.', answers: { try: 'Tip water in.\nWatch the map.', ask: '  ' } });
  const given = { ...everything, ids: counterIds() };
  const words = wordsOf(AiSample.page(registry, short, { ...given, own: ownOf(short) }));
  assert.ok(words.includes('Tip water in.<br>Watch the map.') && !words.includes('What do you hope they ask you?'), 'only what was answered');
  assert.equal(words.split('texts').length, 2, 'a short text is in the header, not twice');
  const brief = new AiChoices(registry, { kind: 'museum', about: 'Short' });
  assert.ok(!wordsOf(AiSample.page(registry, brief, { ...given, own: ownOf(brief) })).includes('In your words'), 'no heading over nothing');
  assert.ok(!wordsOf(AiSample.page(registry, short, given)).includes('Tip water'), 'an AI would put them where they belong');
});

test('a peek shows and leaves without a trace; a look under the mouse shows in its own color', needsRuby, () => {
  const registry = loadAiRegistry();
  const choices = new AiChoices(registry, { kind: 'museum', accent: 'rose' });
  const heard = [];
  choices.on((changed) => heard.push([...changed]));
  assert.equal(choices.accent, 'rose');
  choices.peek({ look: 'blueprint' });
  assert.deepEqual([choices.look, choices.accent], ['blueprint', 'sky']);
  choices.peek();
  assert.deepEqual([choices.look, choices.accent], ['museum', 'rose']);
  choices.set({ accent: 'rose' });
  assert.deepEqual(heard, [['peek'], ['peek']], 'nothing changed, so nothing was said');
  assert.equal(new AiChoices(registry).accent, 'theme', 'nothing picked yet: the color the visitor has');
});

test('a broken copy from the browser still makes a form', needsRuby, () => {
  const registry = loadAiRegistry();
  const { values, parts, kind } = new AiChoices(registry, { kind: 7, answers: [1], tools: 'x', parts: { a: 1 }, course: 3, name: 'no' });
  assert.equal(values.kind, '');
  assert.deepEqual(values.answers, {});
  assert.deepEqual(values.tools, []);
  assert.equal(values.course, null);
  assert.equal(values.name, true);
  assert.deepEqual(parts, kind.parts);
});

test('the more they say, the fuller the bar, and the hint asks for what helps most', needsRuby, () => {
  const registry = loadAiRegistry();
  const material = (values) => new AiChoices(registry, { kind: 'museum', ...values }).material;
  const about = 'It texts neighbors when the creek is about to flood and shows a map.';
  const answers = Object.fromEntries(AiKinds.find(registry, 'museum').questions.map(({ key }) => [key, 'Pour water on the sensor.']));
  assert.equal(material({}).next, 'about');
  assert.equal(material({ about }).next, 'answers');
  assert.equal(material({ about, answers }).next, 'repo');
  assert.equal(material({ about, answers, repo: 'https://github.com/ada/creek' }).next, 'plenty');
  assert.ok(material({}).points < material({ about }).points && material({ about }).points < material({ about, answers }).points);
});
