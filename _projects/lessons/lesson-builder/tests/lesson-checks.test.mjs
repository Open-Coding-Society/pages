// The checks the form shows beside the lesson: errors block the download, warnings coach.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkLesson, summarize } from '../js/lesson-checks.js';
import { SAMPLE_SPEC } from '../js/lesson-sample.js';
import { blankExample } from '../js/lesson-spec.js';

const problemsFor = (changes) => checkLesson({ ...SAMPLE_SPEC, ...changes });
const errorPaths = (changes) => problemsFor(changes).filter((p) => p.level === 'error').map((p) => p.path);
const warnPaths = (changes) => problemsFor(changes).filter((p) => p.level === 'warn').map((p) => p.path);

test('the sample lesson passes every check', () => {
  assert.deepEqual(checkLesson(SAMPLE_SPEC), []);
  assert.deepEqual(summarize([]), { errors: 0, warnings: 0, ready: true });
});

test('a blank lesson lists what it still needs', () => {
  const paths = errorPaths({ title: '', author: '', objective: '', permalink: '' });
  assert.deepEqual(paths, ['title', 'author', 'objective', 'permalink']);
});

test('weights must add up to 100 across at least two hacks', () => {
  assert.match(problemsFor({ weights: { popcorn: 20, mcq: 20, homework: 20, reflection: 20 } })[0].message, /80%/);
  assert.ok(errorPaths({ weights: { popcorn: 0, mcq: 0, homework: 100, reflection: 0 } }).includes('weights.popcorn'));
});

test('front matter text the converter would break is caught', () => {
  assert.deepEqual(errorPaths({ title: 'Classes: the basics' }), ['title']);
  assert.deepEqual(errorPaths({ description: 'Covers #1 topic' }), ['description']);
  assert.deepEqual(errorPaths({ author: '"Ada"' }), ['author']);
  assert.deepEqual(errorPaths({ title: 'Ratio 1:2 is fine' }), []);
});

test('Liquid tags and characters that end a runner marker are caught', () => {
  assert.deepEqual(errorPaths({ objective: 'Print {{ site.title }}' }), ['objective']);
  const examples = [{ ...SAMPLE_SPEC.examples[0], challenge: 'Run it | then change it' }];
  assert.deepEqual(errorPaths({ examples }), ['examples.0.challenge']);
  const popcorn = [{ ...SAMPLE_SPEC.popcorn[0], title: 'Label --> parts' }];
  assert.deepEqual(errorPaths({ popcorn }), ['popcorn.0.title']);
});

test('Java code needs a Main class and avoids the words the runner refuses', () => {
  const homework = { ...SAMPLE_SPEC.homework, code: 'class Account {}' };
  assert.deepEqual(errorPaths({ homework }), ['homework.code']);
  const examples = [{ ...SAMPLE_SPEC.examples[0], code: `${SAMPLE_SPEC.examples[0].code}\n// wait with Thread later` }];
  assert.match(problemsFor({ examples })[0].message, /"Thread"/);
});

test('Python and JavaScript code is not held to Java rules', () => {
  const python = { language: 'python', examples: [{ ...blankExample('python'), predict: 'What prints?' }],
    popcorn: SAMPLE_SPEC.popcorn.map((hack) => ({ ...hack, code: 'print("ok")' })),
    homework: { ...SAMPLE_SPEC.homework, code: 'print("PASS")' } };
  assert.deepEqual(errorPaths(python), []);
});

test('an MCQ answer must point at a written choice', () => {
  const mcq = [{ q: 'Pick', code: '', choices: ['A', 'B', '', ''], answer: 3, why: 'Because.' }];
  assert.deepEqual(errorPaths({ mcq }), ['mcq.0.answer']);
  const lonely = [{ q: 'Pick', code: '', choices: ['A', '', '', ''], answer: 0, why: 'Because.' }];
  assert.deepEqual(errorPaths({ mcq: lonely }), ['mcq.0.choices.0']);
});

test('an assignment needs GitHub IDs for its creators', () => {
  assert.deepEqual(errorPaths({ assignment: true }), ['creators']);
  assert.deepEqual(errorPaths({ assignment: true, creators: 'Akshaj G' }), ['creators']);
  assert.deepEqual(errorPaths({ assignment: true, creators: 'Akshaj-G, MathMemer' }), []);
});

test('engagement warnings: an opening question, three ideas, predict first, a short tech talk', () => {
  assert.deepEqual(warnPaths({ hook: '' }), ['hook']);
  const four = [...SAMPLE_SPEC.examples, ...SAMPLE_SPEC.examples];
  assert.deepEqual(warnPaths({ examples: four }), ['examples']);
  const unasked = [{ ...SAMPLE_SPEC.examples[0], predict: '' }];
  assert.deepEqual(warnPaths({ examples: unasked }), ['examples.0.predict']);
  assert.deepEqual(warnPaths({ techTalk: 'word '.repeat(121) }), ['techTalk']);
});

test('lesson text is held to OCS writing rules', () => {
  assert.deepEqual(warnPaths({ realLife: '# A big heading' }), ['realLife']);
  assert.deepEqual(warnPaths({ success: 'See\n```\ncode\n```' }), ['success']);
});

test('ready lessons in a course need their week', () => {
  assert.deepEqual(errorPaths({ status: 'ready', week: null }), ['week']);
});
