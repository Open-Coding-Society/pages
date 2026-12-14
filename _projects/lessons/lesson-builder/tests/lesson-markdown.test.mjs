// The editor's Markdown preview: blocks and inline spans as plain data, never HTML.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inlineSpans, markdownBlocks, safeHref } from '../js/lesson-markdown.js';

test('a lesson section splits into the blocks students will see', () => {
  const blocks = markdownBlocks([
    '## 2. Lesson Plan', '', '**Learning Objective:** Use `let`.', 'Second line.', '',
    '- one', '- two', '  continued', '', '1. first', '', '> A quote', '> more',
    '', '| Word | Example |', '| :--- | :--- |', '| `let` | a \\| b |', '', '~~~js', 'let a;', '~~~',
  ].join('\n'));
  assert.deepEqual(blocks, [
    { type: 'heading', level: 2, text: '2. Lesson Plan' },
    { type: 'paragraph', text: '**Learning Objective:** Use `let`. Second line.' },
    { type: 'list', ordered: false, items: ['one', 'two continued'] },
    { type: 'list', ordered: true, items: ['first'] },
    { type: 'quote', text: 'A quote more' },
    { type: 'table', head: ['Word', 'Example'], rows: [['`let`', 'a | b']] },
    { type: 'code', language: 'js', text: 'let a;' },
  ]);
});

test('HTML wrappers and kramdown attributes are skipped, Liquid is named, and a fence with no end still closes', () => {
  const blocks = markdownBlocks('<div class="ocs__callout" markdown="1">\n\n**Start here.**\n\n</div>\n{: .note}\n{% include x.html %}\n```py\nprint(1)');
  assert.deepEqual(blocks, [
    { type: 'paragraph', text: '**Start here.**' },
    { type: 'liquid', text: '{% include x.html %}' },
    { type: 'code', language: 'py', text: 'print(1)' },
  ]);
});

test('inline Markdown becomes spans, and HTML tags inside a line are dropped', () => {
  assert.deepEqual(inlineSpans('Use **let**, *const* or `var` with <code>x</code> <b>here</b> & [MDN](https://developer.mozilla.org).'), [
    { type: 'text', text: 'Use ' }, { type: 'strong', text: 'let' }, { type: 'text', text: ', ' },
    { type: 'em', text: 'const' }, { type: 'text', text: ' or ' }, { type: 'code', text: 'var' },
    { type: 'text', text: ' with ' }, { type: 'code', text: 'x' }, { type: 'text', text: ' here & ' },
    { type: 'link', text: 'MDN', href: 'https://developer.mozilla.org' }, { type: 'text', text: '.' },
  ]);
  assert.deepEqual(inlineSpans('a<script>alert(1)</script>b<style>p{}</style>c'), [{ type: 'text', text: 'abc' }]);
  assert.deepEqual(inlineSpans('snake_case_name stays'), [{ type: 'text', text: 'snake_case_name stays' }]);
});

test('only web, site and in-page links are followed', () => {
  assert.equal(safeHref('{{ site.baseurl }}/lesson-builder/'), '/lesson-builder/');
  assert.equal(safeHref('#hacks'), '#hacks');
  assert.equal(safeHref('javascript:alert(1)'), null);
  assert.equal(safeHref('//evil.example'), null);
  assert.deepEqual(inlineSpans('[click](javascript:alert(1))').map((span) => span.type), ['text', 'text']);
});
