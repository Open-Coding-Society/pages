import test from 'node:test';
import assert from 'node:assert/strict';
import { AiBrief } from '../js/ai-brief.js';
import { AiCraft } from '../js/ai-craft.js';
import { loadAiRegistry, needsRuby } from './helpers.mjs';

const LONG = 'The sensor reads the water level and sends it to our server. '.repeat(10);
const block = (type, settings = {}) => ({ type, settings });
const heading = (text, level = '2') => block('heading', { text, level, subtitle: '' });
const text = (body = LONG) => block('text', { body });
const points = (...titles) => block('keypoints', { items: titles.map((title) => ({ title, text: `${title} in one sentence.` })) });
const one = (...blocks) => ({ layout: 'one', style: 'plain', columns: [blocks] });
const beside = (layout, ...columns) => ({ layout, style: 'plain', columns });

function finish(sections, given = {}) {
  const brief = new AiBrief(loadAiRegistry(), { prompt: 'x', ...given });
  return AiCraft.finish({ settings: { title: 'Flood Watch', description: 'Text alerts.', byline: '' }, sections }, brief);
}
const shape = (sections) => sections.map((section) => `${section.layout}: ${section.columns.map((column) => column.map((item) => item.type).join(' ')).join(' | ')}`);

test('one header, first and alone, however many the AI wrote', needsRuby, () => {
  const { sections } = finish([one(heading('How'), text()), one(block('hero', { title: 'Flood Watch', links: [] }), points('A')), one(block('hero', { title: 'Again' }))]);
  assert.deepEqual(shape(sections), ['one: hero', 'one: heading text', 'one: heading keypoints']);
  assert.equal(sections[0].columns[0][0].settings.title, 'Flood Watch');
});

test('a page without a header gets one from its title, with the project\'s own links', needsRuby, () => {
  const repo = { url: 'https://github.com/a/b', site: 'https://b.example.org', boardUrl: '', about: '', languages: [], readme: '', pictures: [], name: 'b' };
  const hero = finish([one(text())], { repo }).sections[0].columns[0][0].settings;
  assert.equal(hero.title, 'Flood Watch');
  assert.equal(hero.lead, 'Text alerts.');
  assert.deepEqual(hero.links, [{ label: 'Try it', url: 'https://b.example.org' }, { label: 'See the code', url: 'https://github.com/a/b' }]);
});

test('every part opens with a heading, and none is left with nothing under it', needsRuby, () => {
  const { sections } = finish([one(block('hero', { title: 'F' })), one(points('A', 'B')), one(heading('Empty')), one(heading('Two'), heading('In a row'), text())]);
  assert.deepEqual(shape(sections), ['one: hero', 'one: heading keypoints', 'one: heading text']);
  assert.equal(sections[1].columns[0][0].settings.text, 'What it does');
  assert.equal(sections[2].columns[0][0].settings.text, 'In a row');
});

test('a card\'s own title goes when a heading right above it says the same', needsRuby, () => {
  const { sections } = finish([one(heading('Who made this'), block('team', { title: 'Our team', items: [{ name: 'Maya' }] })), one(heading('Watch'), block('video', { title: 'Demo', url: 'x' }))]);
  assert.equal(sections[1].columns[0][1].settings.title, '');
  assert.equal(sections[2].columns[0][1].settings.title, 'Demo', 'a video needs its title');
});

test('one link card alone becomes a card with a button', needsRuby, () => {
  const { sections } = finish([one(heading('Code'), block('link_cards', { items: [{ title: 'GitHub', text: 'All of it.', url: 'https://github.com/a/b' }] }))]);
  assert.deepEqual(sections[1].columns[0][1], block('card', { title: 'GitHub', body: 'All of it.', links: [{ label: 'Open it', url: 'https://github.com/a/b' }] }));
});

test('columns end at about the same height', needsRuby, () => {
  const { sections } = finish([
    beside('halves', [heading('Long'), text(), text(`${LONG} more`)], [heading('Tip'), block('callout', { body: 'Bring a coat.' })]),
    beside('halves', [heading('A'), points('A', 'B')], [heading('B'), points('C', 'D')]),
    beside('halves', [heading('C'), points('E', 'F', 'G', 'H', 'I', 'J')], [heading('D'), points('K')]),
  ]);
  assert.equal(sections[1].layout, 'sidebar_right', 'a short note goes in the narrow column');
  assert.equal(sections[2].layout, 'halves');
  assert.equal(sections[3].layout, 'one', 'too uneven to stand side by side');
});

test('something wide leaves its column for a row of its own, with its heading', needsRuby, () => {
  const { sections } = finish([beside('halves', [heading('Table'), block('table', { data: 'a | b' })], [heading('Text'), text()])]);
  assert.deepEqual(shape(sections), ['one: hero', 'one: heading text', 'one: heading table']);
});

test('a layout always has as many columns as it says', needsRuby, () => {
  const { sections } = finish([
    beside('thirds', [heading('A'), points('A')], [heading('B'), points('B')]),
    beside('halves', [heading('C'), points('C')], []),
    { layout: 'one', style: 'plain', columns: [[heading('D'), points('D')], [points('E')]] },
  ]);
  assert.deepEqual(sections.map((section) => [section.layout, section.columns.length]), [['one', 1], ['halves', 2], ['one', 1], ['one', 1]]);
});

test('backgrounds come and go: never two in a row, never none, never on the header', needsRuby, () => {
  const style = (value, ...blocks) => ({ ...one(...blocks), style: value });
  const all = finish([style('tint', block('hero', { title: 'F' })), style('tint', heading('A'), points('A')), style('card', heading('B'), points('B')), style('tint', heading('C'), points('C')), style('tint', heading('D'), points('D'))]).sections.map((section) => section.style);
  assert.equal(all[0], 'plain');
  for (let index = 1; index < all.length; index += 1) assert.ok(all[index] === 'plain' || all[index - 1] === 'plain', all.join(' '));
  const none = finish([one(heading('A'), points('A')), one(heading('B'), points('B')), one(heading('C'), points('C'))]).sections.map((section) => section.style);
  assert.equal(none.filter((value) => value !== 'plain').length, 1);
});

test('cards never sit on a background of their own color', needsRuby, () => {
  const { sections } = finish([one(heading('A'), points('A')), { ...one(heading('Q'), block('faq', { items: [{ question: 'Q', answer: 'A' }] })), style: 'card' }]);
  assert.equal(sections[2].style, 'tint');
});

test('what was said once isn\'t said again', needsRuby, () => {
  const { sections } = finish([one(heading('A'), text('The map is live.')), one(heading('B'), text('<b>The map is live.</b>')), one(heading('C'), points('C'))]);
  assert.deepEqual(shape(sections), ['one: hero', 'one: heading text', 'one: heading keypoints']);
});

test('no more live blocks than a page may have', needsRuby, () => {
  const registry = loadAiRegistry();
  const many = Array.from({ length: registry.limits.live_blocks + 4 }, (_, index) => one(heading(`H${index}`), block('feedback', { title: `F${index}`, prompt: `P${index}` })));
  const live = finish(many).sections.flatMap((section) => section.columns.flat()).filter((item) => registry.blocks[item.type].live);
  assert.equal(live.length, registry.limits.live_blocks);
});
