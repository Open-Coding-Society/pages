// QuizModel: what the quiz's pages check and read with no page or network. A set is checked the way
// Spring's CallQuizSets checks it (so a page says what's wrong before Spring refuses with
// QUIZ_NOT_VALID), a file in fixtures/quiz-3.json's shape imports, and each choice has its letter and
// shape.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { QuizModel } from '../js/quiz-model.js';

const WORDS = JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e', 'puts JSON.generate(YAML.load_file(ARGV[0]))',
  fileURLToPath(new URL('../data/quiz.yml', import.meta.url))], { encoding: 'utf8', env: { ...process.env, LANG: 'en_US.UTF-8' } }));
const LIMITS = { maxQuestions: 3, maxSeconds: 60 };
const question = (overrides = {}) => ({ text: 'What is 2 + 2?', choices: ['3', '4'], answer: 1, seconds: 20, ...overrides });

test('a set with a title and good questions has no problems', () => {
  assert.deepEqual(QuizModel.problems({ title: 'Warm-up', questions: [question(), question({ code: 'int x = 4;' })] }, LIMITS), []);
});

test('each of Spring\'s rules is a problem with the field it is on, in reading order', () => {
  const first = (set) => QuizModel.problems(set, LIMITS)[0];
  assert.deepEqual(first({ title: '  ', questions: [question()] }), { question: null, field: 'title', key: 'needs_title' });
  assert.deepEqual(first({ title: 'x'.repeat(81), questions: [question()] }), { question: null, field: 'title', key: 'needs_title' });
  assert.deepEqual(first({ title: 'Quiz', questions: [] }), { question: null, field: 'questions', key: 'needs_questions' });
  assert.deepEqual(first({ title: 'Quiz', questions: [question(), question(), question(), question()] }), { question: null, field: 'questions', key: 'too_many' });
  assert.deepEqual(first({ title: 'Quiz', questions: [question({ text: '' })] }), { question: 0, field: 'text', key: 'needs_text' });
  assert.deepEqual(first({ title: 'Quiz', questions: [question({ text: 'q'.repeat(301) })] }), { question: 0, field: 'text', key: 'text_long' });
  assert.deepEqual(first({ title: 'Quiz', questions: [question({ code: 'c'.repeat(601) })] }), { question: 0, field: 'code', key: 'code_long' });
  assert.deepEqual(first({ title: 'Quiz', questions: [question({ choices: ['only'] })] }), { question: 0, field: 'choices', key: 'needs_choice' });
  assert.deepEqual(first({ title: 'Quiz', questions: [question(), question({ choices: ['a', ' '] })] }), { question: 1, field: 'choice', choice: 1, key: 'needs_choice' });
  assert.deepEqual(first({ title: 'Quiz', questions: [question({ choices: ['a', 'b'.repeat(81)] })] }), { question: 0, field: 'choice', choice: 1, key: 'choice_long' });
  assert.deepEqual(first({ title: 'Quiz', questions: [question({ answer: null })] }), { question: 0, field: 'answer', key: 'needs_right' });
  assert.deepEqual(first({ title: 'Quiz', questions: [question({ answer: 2 })] }), { question: 0, field: 'answer', key: 'needs_right' });
  assert.deepEqual(first({ title: 'Quiz', questions: [question({ seconds: 4 })] }), { question: 0, field: 'seconds', key: 'seconds_range' });
  assert.deepEqual(first({ title: 'Quiz', questions: [question({ seconds: 61 })] }), { question: 0, field: 'seconds', key: 'seconds_range' });
});

test('words are cleaned the way Spring cleans them: control characters out, ends trimmed, code keeps its lines', () => {
  assert.equal(QuizModel.clean(' Arrays\u0007 and loops \n'), 'Arrays and loops');
  assert.equal(QuizModel.cleanCode('  for (int i = 0; i < n; i++) {\n\tsum += i;\u0000\n}  '), 'for (int i = 0; i < n; i++) {\n\tsum += i;\n}');
});

test('the fixture file imports as a set, and anything else does not', () => {
  const fixture = readFileSync(fileURLToPath(new URL('./fixtures/quiz-3.json', import.meta.url)), 'utf8');
  const set = QuizModel.fromFile(fixture);
  assert.equal(set.title, 'CSA warm-up: arrays and loops');
  assert.equal(set.questions.length, 3);
  assert.deepEqual(set.questions[1], { text: 'Which loop visits every String in an ArrayList named names?', code: null, choices: ['for (String name : names)', 'for (int i = 1; i <= names.size(); i++)'], answer: 0, seconds: 20 });
  assert.equal(QuizModel.fromFile('not json'), null);
  assert.equal(QuizModel.fromFile('[1, 2]'), null);
  assert.equal(QuizModel.fromFile('{"title": "x", "questions": [{"text": "q", "choices": "abc", "answer": 0}]}'), null);
  assert.equal(QuizModel.fromFile('{"title": "x"}'), null);
});

test('a question without seconds takes Spring\'s 20', () => {
  const set = QuizModel.fromFile('{"title": "x", "questions": [{"text": "q", "choices": ["a", "b"], "answer": 0}]}');
  assert.equal(set.questions[0].seconds, 20);
});

test('each choice has its letter, shape and icon, and the right one is said in words', () => {
  assert.deepEqual(QuizModel.choice(0, WORDS), { letter: 'A', shape: 'triangle', icon: 'fa-play' });
  assert.deepEqual(QuizModel.choice(3, WORDS), { letter: 'D', shape: 'square', icon: 'fa-square' });
  assert.equal(QuizModel.choice(4, WORDS), null);
});

test('a person\'s classes are their groups that are quiz classes, each once, in capitals', () => {
  const groups = [{ id: 1, name: 'csa' }, { id: 2, name: 'Jarvis3000' }, { id: 3, name: ' CSA ' }, { id: 4, name: 'CSP' }, null, { id: 5 }];
  assert.deepEqual(QuizModel.classesOf(groups, WORDS.classes), ['CSA', 'CSP']);
  assert.deepEqual(QuizModel.classesOf(null, WORDS.classes), []);
});

test('a course in the address is a class name or nothing', () => {
  assert.equal(QuizModel.courseIn('?course=csa'), 'CSA');
  assert.equal(QuizModel.courseIn('?course=CSA&x=1'), 'CSA');
  assert.equal(QuizModel.courseIn('?course=CS%20A'), null);
  assert.equal(QuizModel.courseIn('?course=<b>'), null);
  assert.equal(QuizModel.courseIn(''), null);
});
