// DisplayFeedbackQr: between slots, a QR to the presenter's feedback page for the gap Spring gives
// (30 seconds). SIGNED_IN opens the page itself; with the stage.feedback-guests feature it opens
// /review?topic=<page>. It comes in at the gap's beat and goes when the next slot starts, never
// names who gave feedback, and draws the code as an SVG in currentColor, with no HTML strings.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { DisplayFeedbackQr } from '../js/display-feedback-qr.js';
import { StageQr } from '../js/stage-qr.js';
import { ManualTimers, all, entryOf, motionKit, settle } from './stage-helpers.mjs';

const qrcode = createRequire(import.meta.url)('../../../../assets/js/vendor/qrcode.js');
const NOW = '2026-12-16T18:00:00Z';
const UNTIL = '2026-12-16T18:00:30Z';
const entry = entryOf('display_modules', 'feedback-qr');
const words = entry.text;

const gap = (overrides = {}) => ({
  v: 5,
  total: 3,
  current: 1,
  now: { label: 'Team Nova', position: 2 },
  next: { label: 'Team Vega', position: 3 },
  startsAt: NOW,
  startedAt: UNTIL,
  endsAt: '2026-12-16T18:03:30Z',
  blank: false,
  feedback: { label: 'Team Comet', position: 1, topic: '/capstone/comet/', from: NOW, until: UNTIL },
  finished: null,
  ...overrides,
});

function tv({ baseurl = '' } = {}) {
  const { document, window } = installFakeDom();
  document.createElementNS = (namespace, tag) => document.createElement(tag);
  window.qrcode = qrcode;
  const layer = document.createElement('section');
  layer.className = 'ocs__screen-layer';
  const timers = new ManualTimers(NOW);
  const motion = motionKit();
  const module = DisplayFeedbackQr.mount(layer, {
    baseurl, media: 'mesh', settings: { value: () => null }, entry, text: words, motion, timers, origin: 'https://pages.example',
    beat: (startsAt, fn) => motion.SyncedBeat.at(startsAt, 0, fn, { timers }),
  });
  const feed = (section, features = {}) => ({ serverTime: new Date(timers.now()).toISOString(), features, sections: section ? { stage: section } : {}, display: { shown: [] } });
  const push = async (section, features) => {
    const value = feed(section, features);
    const wanted = module.wants(value);
    module.update(value);
    await settle();
    return wanted;
  };
  return { layer, module, timers, push, feed };
}

const card = (layer) => all(layer).find((element) => element.dataset?.stage === 'feedback') ?? null;
const svgOf = (layer) => all(layer).find((element) => element.tagName === 'SVG') ?? null;

test('it wants the stage layer only during the gap', () => {
  const { module, feed } = tv();
  assert.equal(module.wants(feed(gap())), true);
  assert.equal(module.wants(feed(gap({ feedback: null }))), false);
  assert.equal(module.wants(feed(gap({ blank: true }))), false);
  assert.equal(module.wants(feed(null)), false);
  assert.equal(module.wants({ ...feed(gap()), serverTime: UNTIL }), false, 'not once the gap is over');
});

test('signed in: the code opens the presenter\'s own page', async () => {
  const { layer, push } = tv({ baseurl: '/pages' });
  await push(gap());
  const shown = card(layer);
  assert.ok(shown.classList.contains('ocs__split--aside-end'));
  assert.ok(shown.classList.contains('ocs__screen-fill'));
  assert.equal(shown.querySelector('h2').textContent, 'Tell Team Comet what you think');
  assert.equal(shown.querySelector('p').textContent, words.scan);
  const figure = shown.querySelector('figure');
  assert.ok(figure.classList.contains('ocs__qr'));
  assert.equal(figure.querySelector('figcaption').textContent, 'pages.example/pages/capstone/comet/');
  assert.equal(figure.dataset.url, 'https://pages.example/pages/capstone/comet/');
  const svg = svgOf(layer);
  assert.equal(svg.getAttribute('role'), 'img');
  assert.equal(svg.getAttribute('aria-label'), 'QR code for Team Comet’s feedback page');
  const path = svg.querySelector('path');
  assert.equal(path.getAttribute('fill'), 'currentColor', 'the grammar\'s tile colours it, in every theme');
  assert.match(path.getAttribute('d'), /^M\d+ \d+h\d+v1h-\d+z/);
});

test('with guests on, the code opens /review for the page, and says no account is needed', async () => {
  const { layer, push } = tv();
  await push(gap({ feedback: { label: 'Team Comet', position: 1, topic: '/events/demo-day/', from: NOW, until: UNTIL } }), { 'stage.feedback-guests': true });
  const figure = card(layer).querySelector('figure');
  assert.equal(figure.dataset.url, 'https://pages.example/review?topic=%2Fevents%2Fdemo-day%2F');
  assert.equal(figure.querySelector('figcaption').textContent, 'pages.example/review');
  assert.equal(card(layer).querySelector('p').textContent, words.scan_guests);
});

test('the card comes in at the gap\'s beat and goes when the next slot starts', async () => {
  const { layer, push, timers } = tv();
  const from = '2026-12-16T18:00:06.500Z';
  const until = '2026-12-16T18:00:36.500Z';
  await push(gap({ startsAt: from, startedAt: until, feedback: { label: 'Team Comet', position: 1, topic: '/capstone/comet/', from, until } }));
  assert.equal(card(layer), null, 'waiting for the beat every TV shares');
  await timers.advanceTo(from);
  assert.ok(card(layer));
  // It rises in as it lands (the grammar's ocs__enter: opacity and a rise, opacity alone under
  // reduced motion), rather than cutting in over the card that just left.
  assert.ok(card(layer).classList.contains('ocs__enter'));
  await timers.advanceTo('2026-12-16T18:00:36Z');
  assert.ok(card(layer));
  await timers.advanceTo(until);
  assert.equal(card(layer), null);
});

test('a slot with no label is its place, labels are text, and no giver is ever named', async () => {
  const { layer, push } = tv();
  await push(gap({ feedback: { label: null, position: 2, topic: '/capstone/nova/', from: NOW, until: UNTIL } }));
  assert.equal(card(layer).querySelector('h2').textContent, 'Tell Presenter 2 what you think');
  const sneaky = tv();
  await sneaky.push(gap({ feedback: { label: '<img src=x onerror=alert(1)>', position: 1, topic: '/capstone/comet/', from: NOW, until: UNTIL } }));
  assert.equal(card(sneaky.layer).querySelector('h2').textContent, 'Tell <img src=x onerror=alert(1)> what you think');
  assert.equal(all(sneaky.layer).filter((element) => element.tagName === 'IMG').length, 0);
});

test('a gap whose page isn\'t a path on this site shows no code at all', async () => {
  const { layer, module, push, feed } = tv();
  const outside = gap({ feedback: { label: 'Team Comet', position: 1, topic: 'https://evil.example/', from: NOW, until: UNTIL } });
  assert.equal(module.wants(feed(outside)), false);
  await push(outside);
  assert.equal(card(layer), null);
});

test('when the gap ends early (Next during it) the card goes at the new beat', async () => {
  const { layer, push, timers } = tv();
  await push(gap());
  assert.ok(card(layer));
  await timers.advanceTo('2026-12-16T18:00:10Z');
  const now = '2026-12-16T18:00:10Z';
  await push(gap({ v: 6, startsAt: now, startedAt: now, feedback: { label: 'Team Comet', position: 1, topic: '/capstone/comet/', from: NOW, until: now } }));
  assert.equal(card(layer), null);
});

test('destroy takes the card and every timer away', async () => {
  const { layer, module, push, timers } = tv();
  await push(gap());
  module.destroy();
  assert.equal(layer.children.length, 0);
  assert.equal(timers.waiting, 0);
});

test('the QR drawer makes one path of dark runs with a quiet zone, from the vendored library', () => {
  installFakeDom();
  globalThis.document.createElementNS = (namespace, tag) => globalThis.document.createElement(tag);
  const svg = StageQr.svg(qrcode, 'https://pages.example/capstone/comet/', 'QR code');
  const size = Number(svg.getAttribute('viewBox').split(' ')[2]);
  const code = qrcode(0, 'M');
  code.addData('https://pages.example/capstone/comet/');
  code.make();
  assert.equal(size, code.getModuleCount() + 4, 'two modules of quiet zone on each side');
  const runs = svg.querySelector('path').getAttribute('d').match(/M/g).length;
  let expected = 0;
  for (let row = 0; row < code.getModuleCount(); row += 1) {
    for (let column = 0; column < code.getModuleCount(); column += 1) {
      if (code.isDark(row, column) && (column === 0 || !code.isDark(row, column - 1))) expected += 1;
    }
  }
  assert.equal(runs, expected);
});
