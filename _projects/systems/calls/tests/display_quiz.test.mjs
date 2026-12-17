// DisplayQuiz: the class quiz on the room TV, in the takeover layer. Before the first question, the
// code for phones; then the question at room scale with its ring of time on the server's clock and
// how many answered; the reveal marks the right answer by shape and word with a bar per answer; at
// the end, team totals. It names nobody, and text from Spring shows as text.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { DisplayQuiz } from '../js/display-quiz.js';
import { ManualTimers, all, entryOf, motionKit, settle } from './stage-helpers.mjs';

const qrcode = createRequire(import.meta.url)('../../../../assets/js/vendor/qrcode.js');
const QUIZ_WORDS = JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e', 'puts JSON.generate(YAML.load_file(ARGV[0]))',
  fileURLToPath(new URL('../data/quiz.yml', import.meta.url))], { encoding: 'utf8', env: { ...process.env, LANG: 'en_US.UTF-8' } }));
const NOW = '2026-12-17T18:00:00Z';
const at = (seconds) => new Date(Date.parse(NOW) + seconds * 1000).toISOString();
const entry = entryOf('display_modules', 'quiz');
const W = entry.text;
const QUESTION = { text: 'What is scores.length?', code: 'int[] scores = new int[5];', choices: ['4', '5', '6', 'It depends'], seconds: 20 };
const section = (over = {}) => ({
  state: 'question', title: 'Arrays warm-up', count: 3, index: 0, question: QUESTION, endsAt: at(20), open: true,
  answered: 4, teamsAnswered: 2, teamsPlaying: 3, callId: 41, course: 'CSA', ...over,
});

function tv() {
  const { document, window } = installFakeDom();
  document.createElementNS = (namespace, tag) => document.createElement(tag);
  window.qrcode = qrcode;
  const layer = document.createElement('section');
  layer.className = 'ocs__screen-layer ocs__screen-layer--takeover';
  const timers = new ManualTimers(NOW);
  const motion = motionKit();
  const module = DisplayQuiz.mount(layer, {
    baseurl: '/preview', origin: 'https://pages.example', media: 'mesh', settings: { value: () => null }, entry, text: W,
    motion, timers,
  });
  const feed = (quiz, serverTime = new Date(timers.now()).toISOString()) => ({ serverTime, sections: quiz ? { quiz } : {}, display: { shown: [] } });
  const push = async (quiz, serverTime) => {
    const value = feed(quiz, serverTime);
    const wanted = module.wants(value);
    module.update(value);
    await settle();
    return wanted;
  };
  return { layer, module, timers, push, feed };
}

const hook = (layer, name) => all(layer).find((element) => element.dataset?.quiz === name) ?? null;
const keys = (layer) => all(layer).filter((element) => element.classList?.contains('ocs__pad-key'));
const rows = (layer) => all(layer).filter((element) => element.classList?.contains('ocs__bar-row'));

test('it wants the takeover layer only while the class has a quiz', () => {
  const { module, feed } = tv();
  assert.equal(module.wants(feed(section())), true);
  assert.equal(module.wants(feed(section({ state: 'ended', teams: [] }))), true);
  assert.equal(module.wants(feed(null)), false);
  assert.equal(module.wants({ sections: { quiz: { title: 'no state' } } }), false);
  assert.equal(module.wants(null), false);
});

test('before the first question the TV shows the code for phones and where to go', async () => {
  const { layer, push } = tv();
  await push(section({ state: 'waiting', index: -1, question: undefined, endsAt: undefined, open: false }));
  assert.equal(all(layer).find((element) => element.classList?.contains('ocs__takeover-bar')).textContent, 'Quiz · Arrays warm-up');
  assert.equal(all(layer).find((element) => element.tagName === 'H2').textContent, W.get_ready);
  const figure = all(layer).find((element) => element.tagName === 'FIGURE');
  assert.equal(figure.dataset.url, 'https://pages.example/preview/calls/play/?course=CSA');
  assert.ok(layer.textContent.includes('pages.example/preview/calls/play/'));
  assert.ok(all(layer).some((element) => element.tagName === 'SVG'), 'the code is drawn');
});

test('the address in the sentence breaks after a slash, never inside a word', async () => {
  // A room-size address runs past a line: it broke as ".../calls/pla" + "y/?course=CSA".
  const { layer, push } = tv();
  await push(section({ state: 'waiting', index: -1, question: undefined, endsAt: undefined, open: false }));
  const address = 'pages.example/preview/calls/play/?course=CSA';
  const line = all(layer).find((element) => element.tagName === 'P' && element.textContent.includes(address));
  assert.equal(line.textContent, W.join.replace('{address}', address));
  const parts = [...line.childNodes].map((node) => (node.tagName === 'WBR' ? '|' : node.textContent)).join('');
  assert.equal(parts, W.join.replace('{address}', 'pages.example/|preview/|calls/|play/|?course=CSA'));
});

test('answers with a long word (a line of code) or more than two lines sit one under another on the TV', async () => {
  // Two across, a key holds about 13 characters a line at room scale: grid[r].length broke mid-word.
  const pad = (layer) => all(layer).find((element) => element.classList?.contains('ocs__pad'));
  const code = tv();
  await code.push(section({ question: { ...QUESTION, choices: ['grid[r].length', 'grid[r].length - 1', 'grid.length - 1'] } }));
  assert.ok(pad(code.layer).classList.contains('ocs__pad--column'));
  const prose = tv();
  await prose.push(section({ question: { ...QUESTION, choices: ['It loops over every item once', 'It never stops', 'Yes', 'No'] } }));
  assert.ok(pad(prose.layer).classList.contains('ocs__pad--column'), 'an answer longer than two lines');
  const short = tv();
  await short.push(section({ question: { ...QUESTION, choices: ['It depends on n', 'Always', 'Never', 'Once'] } }));
  assert.ok(!pad(short.layer).classList.contains('ocs__pad--column'), 'short answers keep two across');
  assert.equal(DisplayQuiz.stacked(['grid[r].length']), true);
  assert.equal(DisplayQuiz.stacked(['an enhanced for loop']), false);
});

test('a question shows at room scale with its code, a read-only pad and the time on a ring', async () => {
  const { layer, push } = tv();
  await push(section());
  assert.ok(layer.textContent.includes('Question 1 of 3'));
  assert.equal(hook(layer, 'text').textContent, QUESTION.text);
  assert.equal(all(layer).find((element) => element.tagName === 'CODE').textContent, QUESTION.code);
  const pad = all(layer).find((element) => element.classList?.contains('ocs__pad'));
  assert.ok(pad.classList.contains('ocs__pad--show'));
  assert.ok(!pad.classList.contains('ocs__pad--column'), 'the TV keeps its keys two across');
  assert.deepEqual(keys(layer).map((key) => key.querySelector('b').textContent), ['A', 'B', 'C', 'D']);
  assert.deepEqual(keys(layer).map((key) => key.querySelector('i').className), ['fas fa-fw fa-play', 'fas fa-fw fa-diamond', 'fas fa-fw fa-circle', 'fas fa-fw fa-square']);
  const ring = hook(layer, 'left');
  assert.ok(ring.classList.contains('ocs__countdown--ring'));
  assert.ok(ring.textContent.startsWith('0:20'));
  assert.equal(ring.style.getPropertyValue('--ocs-countdown-left'), '1');
});

test('the ring counts down on the server\'s clock, warns in the last ten seconds and says when time is up', async () => {
  const { layer, push, timers } = tv();
  await push(section(), at(5));
  const ring = hook(layer, 'left');
  assert.ok(ring.textContent.startsWith('0:15'), 'this TV runs 5 s behind the server');
  assert.equal(ring.style.getPropertyValue('--ocs-countdown-left'), '0.75');
  await timers.advance(6000);
  assert.ok(ring.textContent.startsWith('0:09'));
  assert.ok(ring.classList.contains('ocs__countdown--warn'));
  await timers.advance(9000);
  assert.ok(ring.textContent.includes(W.time_up));
  assert.ok(ring.classList.contains('ocs__countdown--over'));
  assert.equal(timers.waiting, 0, 'the ring stops ticking at zero');
});

test('the count of answers changes in place and turns over, never naming anyone', async () => {
  const { layer, push } = tv();
  await push(section());
  const pad = all(layer).find((element) => element.classList?.contains('ocs__pad'));
  const answered = hook(layer, 'answered');
  assert.equal(answered.getAttribute('aria-label'), '4');
  await push(section({ answered: 9, teamsAnswered: 3 }));
  assert.equal(all(layer).find((element) => element.classList?.contains('ocs__pad')), pad, 'the question isn\'t drawn again');
  assert.equal(hook(layer, 'answered').getAttribute('aria-label'), '9');
  assert.ok(all(hook(layer, 'answered')).some((cell) => cell.hasAttribute('data-changed')));
  assert.equal(hook(layer, 'teams').getAttribute('aria-label'), '3 of 3');
});

test('the reveal marks the right answer by shape and word and draws a bar for each answer\'s count', async () => {
  const { layer, push } = tv();
  await push(section());
  await push(section({ state: 'revealed', open: false, answered: 12, reveal: { answer: 1, counts: [2, 9, 1, 0] } }));
  const right = keys(layer).filter((key) => key.classList.contains('ocs__pad-key--right'));
  assert.equal(right.length, 1);
  assert.equal(right[0].querySelector('b').textContent, 'B');
  assert.ok(right[0].textContent.includes(W.right));
  assert.ok(keys(layer).filter((key) => key !== right[0]).every((key) => key.getAttribute('aria-disabled') === 'true'));
  const bars = rows(layer);
  assert.equal(bars.length, 4);
  assert.deepEqual(bars.map((row) => row.querySelector('.ocs__bar-value').textContent), ['2', '9', '1', '0']);
  assert.equal(bars[1].querySelector('.ocs__bar-meta').textContent, W.right);
  assert.equal(bars[0].querySelector('.ocs__bar-meta').textContent, '');
  assert.ok(bars.every((row) => row.querySelector('i').classList.contains('fa-fw')), 'the bars\' letters line up too');
  const progress = bars[1].querySelector('progress');
  assert.equal(progress.getAttribute('max'), '12');
  assert.equal(progress.getAttribute('value'), '9');
});

test('the reveal keeps the ring, stopped and calm, with the bars under it, so the question and the pad stay where they were', async () => {
  // The aside is as wide as what it holds (min-content in a screen). Alone, the bars shrank it to a
  // sliver that cut their shapes in half and pulled the question onto a new line.
  const { layer, push, timers } = tv();
  await push(section(), at(5));
  const ring = hook(layer, 'left');
  assert.ok(ring.textContent.startsWith('0:15'));
  await timers.advance(16000);
  assert.ok(ring.classList.contains('ocs__countdown--over'), 'time ran out first');
  await push(section({ state: 'revealed', open: false, answered: 12, reveal: { answer: 1, counts: [2, 9, 1, 0] } }), at(22));
  assert.equal(hook(layer, 'left'), ring, 'the same ring');
  assert.ok(ring.textContent.startsWith('0:00'));
  assert.ok(ring.textContent.includes(W.time_up));
  assert.equal(ring.style.getPropertyValue('--ocs-countdown-left'), '0');
  assert.ok(!ring.classList.contains('ocs__countdown--warn') && !ring.classList.contains('ocs__countdown--over'), 'no warning tone at the reveal');
  const list = all(layer).find((element) => element.classList?.contains('ocs__bar-list'));
  assert.equal(list.parentNode, ring.parentNode);
  assert.equal(ring.nextSibling, list, 'the bars sit under the ring');
  assert.equal(hook(layer, 'answered'), null, 'the bars carry the counts now');
  await timers.advance(5000);
  assert.ok(ring.textContent.startsWith('0:00'), 'the clock stopped');
  assert.equal(timers.waiting, 0);
});

test('a TV that first sees a question already revealed draws the stopped ring too', async () => {
  const { layer, push } = tv();
  await push(section({ state: 'revealed', open: false, answered: 3, reveal: { answer: 0, counts: [3, 0, 0, 0] } }));
  const ring = hook(layer, 'left');
  assert.ok(ring, 'a ring keeps the aside its width');
  assert.ok(ring.textContent.startsWith('0:00'));
  assert.equal(ring.nextSibling, all(layer).find((element) => element.classList?.contains('ocs__bar-list')));
});

test('at the end the TV shows team totals, largest first as Spring sends them, and no people', async () => {
  const { layer, push } = tv();
  await push(section({ state: 'ended', question: undefined, endsAt: undefined, teams: [{ name: 'Team 2', points: 3 }, { name: 'Team 1', points: 1 }] }));
  const readout = all(layer).find((element) => element.classList?.contains('ocs__readout'));
  assert.ok(readout.classList.contains('ocs__readout--large'));
  const items = all(readout).filter((element) => element.classList?.contains('ocs__readout-item'));
  assert.deepEqual(items.map((item) => [item.querySelector('dt').textContent, item.querySelector('dd').textContent]), [['Team 2', '3 points'], ['Team 1', '1 point']]);
  assert.equal(all(layer).find((element) => element.tagName === 'H2').textContent, W.totals);
});

test('questions, choices, titles and team names from Spring show as text, never as markup', async () => {
  const { layer, push } = tv();
  await push(section({ title: '<img src=x>', question: { text: '<script>alert(1)</script>', choices: ['<b>a</b>', 'b'], seconds: 20 } }));
  assert.equal(all(layer).filter((element) => ['IMG', 'SCRIPT'].includes(element.tagName)).length, 0);
  assert.equal(hook(layer, 'text').textContent, '<script>alert(1)</script>');
  assert.ok(keys(layer)[0].textContent.includes('<b>a</b>'));
  await push(section({ state: 'ended', question: undefined, teams: [{ name: '<i>x</i>', points: 2 }] }));
  assert.ok(layer.textContent.includes('<i>x</i>'));
});

test('when the quiz goes, the layer empties, and destroy lets go of the clock', async () => {
  const { layer, push, module, timers } = tv();
  await push(section());
  assert.ok(timers.waiting > 0);
  assert.equal(await push(null), false);
  assert.equal(layer.childNodes.length, 0);
  assert.equal(timers.waiting, 0);
  await push(section());
  module.destroy();
  assert.equal(timers.waiting, 0);
  assert.equal(layer.childNodes.length, 0);
});

test('the registry puts it in the takeover layer on both call setups, with the quiz\'s letters and shapes', () => {
  assert.equal(entry.layer, 'takeover');
  assert.equal(entry.media, 'any');
  assert.equal(entry.class, 'DisplayQuiz');
  assert.deepEqual(entry.choices, QUIZ_WORDS.choices.map(({ letter, icon }) => ({ letter, icon })));
});
