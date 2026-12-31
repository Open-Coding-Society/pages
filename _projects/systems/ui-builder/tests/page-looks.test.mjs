// A page's color, what is behind it, its motion and the looks that set all of them (page-looks.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { contentRenderers } from '../js/blocks-content.js';
import { AiThemes } from '../js/editor-ai-themes.js';
import { PageLooks } from '../js/page-looks.js';
import { normalizePage, updatePageSettings } from '../js/page-model.js';
import { renderPage } from '../js/render.js';
import { SectionStyle } from '../js/section-style.js';
import { toHTML } from '../js/vnode.js';
import { createDocument } from './fixtures/live/dom.mjs';
import { counterIds, loadRegistry, needsRuby } from './helpers.mjs';

const htmlOf = (page, registry) => toHTML(renderPage(page, { registry, mode: 'export', baseurl: '', pageOrigin: 'https://pages.example.com', renderers: contentRenderers }));
const stack = (...types) => ({ type: 'stack', cells: [{ blocks: types.map((type) => ({ type })) }] });
const pageOf = (registry, ...sections) => normalizePage({ page: { title: 'T' }, sections }, registry, { ids: counterIds() });
const stylesOf = (page) => page.sections.map((section) => section.settings.style);
const optionsOf = (registry, id) => registry.page_fields.find((field) => field.id === id).options.map(({ value }) => value);

test('a page made before pages had a style is drawn exactly as it was', needsRuby, () => {
  const registry = loadRegistry();
  const saved = pageOf(registry, stack('hero', 'text'));
  const { accent, backdrop, motion, ...older } = saved.page;
  assert.match(htmlOf({ ...saved, page: older }, registry), /<article class="ocs__container ocs__stack" data-ui-page/);
  assert.equal(htmlOf(saved, registry), htmlOf({ ...saved, page: older }, registry));
});

test('color, backdrop and motion are the grammar\'s classes; anything else is ignored', needsRuby, () => {
  const registry = loadRegistry();
  const page = pageOf(registry, stack('text'));
  assert.match(htmlOf(updatePageSettings(page, registry, { accent: 'gold', backdrop: 'dots', motion: 'gentle' }), registry), /<article class="ocs__container ocs__stack ocs__accent--gold ocs__backdrop ocs__backdrop--dots ocs__reveal"/);
  for (const bad of ['gold evil', '"><script>', '__proto__', 'constructor', 7]) {
    assert.match(htmlOf({ ...page, page: { ...page.page, accent: bad } }, registry), /<article class="ocs__container ocs__stack" data-ui-page/, String(bad));
  }
});

test('the colors are the same in the theme engine, the Sass and the registry', needsRuby, () => {
  const read = (path) => readFileSync(new URL(`../../../../${path}`, import.meta.url), 'utf8');
  const colors = optionsOf(loadRegistry(), 'accent').filter((name) => name !== 'theme').sort();
  const sass = read('_sass/open-coding/elements/accents/_main.scss').match(/\$page-colors:([^;]+);/)[1].match(/[a-z]+/g).filter((name) => name !== 'theme').sort();
  const engine = [...read('assets/js/user-preferences.js').match(/const PAGE_COLORS = \{([\s\S]*?)\n {2}\};/)[1].matchAll(/^ {4}([a-z]+):/gm)].map(([, name]) => name).sort();
  assert.deepEqual(sass, colors);
  assert.deepEqual(engine, colors);
});

test('every look names styles, colors and backdrops there are, and no two are alike', needsRuby, () => {
  const registry = loadRegistry();
  const styles = registry.frames.stack.fields.find(({ id }) => id === 'style').options.map(({ value }) => value);
  const seen = new Set();
  for (const look of PageLooks.list(registry)) {
    assert.ok(look.label && look.help, look.key);
    for (const id of ['accent', 'backdrop', 'motion']) assert.ok(optionsOf(registry, id).includes(look[id]), `${look.key}.${id}`);
    for (const style of [look.header, look.ending, ...look.parts]) assert.ok(styles.includes(style), `${look.key}: ${style}`);
    const { key, label, help, ...rest } = look;
    seen.add(JSON.stringify(rest));
  }
  assert.equal(seen.size, PageLooks.list(registry).length);
});

test('a look styles the header, the parts in turn and the ending, and never touches a word', needsRuby, () => {
  const registry = loadRegistry();
  const page = pageOf(registry, stack('hero'), stack('text'), stack('text'), stack('text'), stack('text'));
  const look = PageLooks.list(registry).find(({ key }) => key === 'museum');
  const styled = PageLooks.apply(page, registry, 'museum');
  assert.deepEqual(stylesOf(styled), [look.header, look.parts[0], look.parts[1], look.parts[0], look.ending]);
  assert.deepEqual(styled.sections.map(({ cells }) => cells), page.sections.map(({ cells }) => cells));
  assert.equal(PageLooks.apply(page, registry, 'nope'), page);
  assert.equal(PageLooks.current(styled, registry), 'museum');
  assert.equal(PageLooks.current(updatePageSettings(styled, registry, { accent: 'rose' }), registry), null, 'changed by hand');
});

test('a style that would hide a block becomes a tint', () => {
  assert.equal(SectionStyle.fitting('outline', ['heading', 'card']), 'tint');
  assert.equal(SectionStyle.fitting('bold', ['heading', 'code']), 'tint');
  assert.equal(SectionStyle.fitting('bold', ['heading', 'text']), 'bold');
  assert.equal(SectionStyle.fitting('fade', ['kanban']), 'fade');
});

test('"See it as" draws one element in another theme, and gives it back', () => {
  const doc = createDocument();
  const target = doc.createElement('div');
  const themes = new AiThemes({ doc, say: (key) => key, target, themes: { names: ['Light', 'Green'], colors: (name) => (name === 'Light' ? { '--pref-bg-color': '#fff', '--only-light': '1' } : { '--pref-bg-color': '#154734' }) } });
  const pressed = () => [...themes.element.querySelectorAll('button')].filter((button) => button.getAttribute('aria-pressed') === 'true').map((button) => button.textContent);
  assert.deepEqual(pressed(), ['ai_theme_mine']);
  themes.show('Light');
  assert.equal(target.style.getPropertyValue('--pref-bg-color'), '#fff');
  assert.deepEqual(pressed(), ['Light']);
  themes.show('Green');
  assert.equal(target.style.getPropertyValue('--only-light'), '', 'nothing of the last theme stays');
  themes.show('');
  assert.equal(target.style.getPropertyValue('--pref-bg-color'), '');
  assert.deepEqual(pressed(), ['ai_theme_mine']);
  assert.equal(new AiThemes({ doc, say: (key) => key, target, themes: { names: [], colors: () => ({}) } }).element.hidden, true);
});
