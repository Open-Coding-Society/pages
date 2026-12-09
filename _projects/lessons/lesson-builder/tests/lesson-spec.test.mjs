// The lesson spec's defaults, permalinks and language switching.
import test from 'node:test';
import assert from 'node:assert/strict';
import { autoPermalink, blankSpec, changeLanguage, followsTitle, normalizeSpec, slugify, starterCode, topicName } from '../js/lesson-spec.js';

test('names become slugs and topics the way lessons write them', () => {
  assert.equal(slugify('Anatomy of a Class, Predict First!'), 'anatomy-of-a-class-predict-first');
  assert.equal(slugify('Caf\u00e9 D\u00e9j\u00e0 Vu'), 'cafe-deja-vu');
  assert.equal(topicName('anatomy of a class'), 'anatomy-of-a-class');
  assert.equal(topicName('Web Scraping & APIs'), 'Web-Scraping-APIs');
});

test('the permalink follows the course and title until the author changes it', () => {
  const spec = { ...blankSpec(), title: 'Loops', course: 'csp' };
  assert.equal(autoPermalink(spec), '/csp/loops/');
  assert.ok(followsTitle({ ...spec, permalink: '/csp/loops/' }));
  assert.ok(!followsTitle({ ...spec, permalink: '/csp/my-loops/' }));
  assert.equal(autoPermalink({ ...spec, course: '' }), '/lessons/loops/');
});

test('switching languages swaps untouched starter code and keeps the author\'s own', () => {
  const spec = blankSpec('java');
  spec.examples.push({ ...spec.examples[0], code: 'my own code' });
  const python = changeLanguage(spec, 'python');
  assert.equal(python.examples[0].code, starterCode('python', 'example'));
  assert.equal(python.examples[1].code, 'my own code');
  assert.equal(python.homework.code, starterCode('python', 'homework'));
});

test('a saved spec with missing or wrong fields loads with defaults', () => {
  const spec = normalizeSpec({ language: 'ruby', week: '0', weights: { mcq: '35' }, mcq: [{ q: 'Q', choices: ['A'], answer: 9 }] });
  assert.equal(spec.language, 'java');
  assert.equal(spec.week, null);
  assert.deepEqual(spec.weights, { popcorn: 20, mcq: 35, homework: 40, reflection: 20 });
  assert.deepEqual(spec.mcq[0].choices, ['A', '', '', '']);
  assert.equal(spec.mcq[0].answer, 0);
  assert.deepEqual(normalizeSpec(null), blankSpec('java'));
});
