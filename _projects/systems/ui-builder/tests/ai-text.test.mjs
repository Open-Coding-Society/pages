import test from 'node:test';
import assert from 'node:assert/strict';
import { AiText } from '../js/ai-text.js';

const MORE = String.fromCharCode(0x2026);

test('a line is plain text without Markdown or tags', () => {
  assert.equal(AiText.line('## **Flood** Watch', 80), 'Flood Watch');
  assert.equal(AiText.line('<b>Call</b>\n `size()` &amp; go', 80), 'Call size() & go');
  assert.equal(AiText.line('[Our code](https://github.com/a/b)', 80), 'Our code');
  assert.equal(AiText.line(42, 80), '42');
  assert.equal(AiText.line({ a: 1 }, 80), '');
});

test('names with underscores and math with stars stay as they are', () => {
  assert.equal(AiText.line('api_key and 2 * 3 * 4', 80), 'api_key and 2 * 3 * 4');
});

test('code in a sentence is not markup', () => {
  assert.equal(AiText.line('ArrayList<String> and __init__ and Map<String, List<Integer>>', 80), 'ArrayList<String> and __init__ and Map<String, List<Integer>>');
  assert.equal(AiText.paragraph('Use <T> in a <b>class</b>.<br/>Then __this part__ too.', 80), 'Use <T> in a class.\nThen this part too.');
  assert.equal(AiText.rich('An ArrayList<String> <b>grows</b> <span class="x">by itself</span><script>x()</script>.', 200), 'An ArrayList&lt;String&gt; <b>grows</b> by itselfx().');
});

test('character codes are read as a browser reads them, and plain text stays plain as rich text', () => {
  assert.equal(AiText.readable('&#104;ttps://a.b &#x3C;i&#62; &lt;'), 'https://a.b <i> &lt;');
  assert.equal(AiText.readable({}), '');
  assert.equal(AiText.asRich('a < b &#104;\nc'), 'a &lt; b &amp;#104;<br>c');
});

test('a paragraph keeps its line breaks', () => {
  assert.equal(AiText.paragraph('One.<br>Two.  \n\n\n\nThree.', 200), 'One.\nTwo.\n\nThree.');
});

test('long text ends at a sentence, or at a word with an ellipsis', () => {
  assert.equal(AiText.clip('The map is live. It shows each sensor and more words here.', 30), 'The map is live.');
  assert.equal(AiText.clip('A very long title about the water in the creek', 20), `A very long title${MORE}`);
  assert.ok(AiText.clip('x'.repeat(50), 20).length <= 20);
});

test('rich text turns Markdown into the tags the builder keeps', () => {
  assert.equal(AiText.rich('We use **Flask**.\n\nIt works.', 500), 'We use <b>Flask</b>.<br><br>It works.');
  assert.equal(AiText.rich('Steps:\n- One\n- Two\nDone.', 500), 'Steps:<ul><li>One</li><li>Two</li></ul>Done.');
  assert.equal(AiText.rich('1. One\n2. Two', 500), '<ol><li>One</li><li>Two</li></ol>');
});

test('rich text drops tags and attributes that are not on the list, and closes what is open', () => {
  assert.equal(AiText.rich('<p onclick="x()">Hi <script>alert(1)</script><a href="https://x.example">there</a></p>', 500), 'Hi alert(1)there');
  assert.equal(AiText.rich('<strong class="a">Bold', 500), '<b>Bold</b>');
  assert.equal(AiText.rich('</b>5 < 6 & 7', 500), '5 &lt; 6 &amp; 7');
});

test('rich text over its limit becomes shorter plain text, never a cut tag', () => {
  const out = AiText.rich(`<b>${'Water rises fast here. '.repeat(40)}</b>`, 400);
  assert.ok(out.length <= 400);
  assert.doesNotMatch(out, /</);
});

test('code keeps its spaces and loses the fence around it', () => {
  assert.equal(AiText.code('```java\nint x = 1;\n  x++;\n```', 200), 'int x = 1;\n  x++;');
});

test('taking the tags out leaves none behind, however they are nested', () => {
  assert.equal(AiText.withoutTags('We <b>meet</b> on<br>Tuesday'), 'We meet onTuesday');
  assert.equal(AiText.withoutTags('no tags, 3 > 2'), 'no tags, 3 > 2');
  for (const nested of ['<scr<script>ipt>x</scr</script>ipt>', '<<b>script>x', 'a <script', '<!<!-- a -->-- b']) assert.doesNotMatch(AiText.withoutTags(nested), /</);
});
