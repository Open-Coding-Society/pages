// The TV's code view (no screen spec yet, so its rules are the lane spec's): about 12 lines at row
// size centred on the sharer's line, long lines wrapping with a hanging indent (the grammar's
// ocs__listing), the current line on the now edge, "and N more lines" at meta size, text only and
// never run, and the sharer as a role, never a name.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { DisplayCode } from '../js/display-code.js';

const TEXT = { title: 'Shared code', shared_by: 'Shared by a {role}', more: 'and {count} more lines', one_more: 'and 1 more line', roles: { teacher: 'teacher', mentor: 'mentor', student: 'student' } };
const forty = Array.from({ length: 40 }, (_, index) => `line ${index + 1}`);

function mount() {
  const { document } = installFakeDom();
  const layer = document.createElement('section');
  const sibling = document.createElement('div');
  layer.appendChild(sibling);
  document.body.appendChild(layer);
  let heard = null;
  const handle = DisplayCode.mount(layer, { text: TEXT, document, relay: { on: (channel, fn) => { heard = [channel, fn]; return () => { heard = null; }; } } });
  return { layer, sibling, handle, heard: () => heard };
}

const feed = (code) => ({ serverTime: '2026-12-17T18:00:00Z', sections: code ? { code } : {} });

test('the window is twelve lines centred on the sharer’s line, the same way Spring cuts it', () => {
  assert.deepEqual(DisplayCode.window(forty.join('\n'), 20), { first: 14, line: 20, total: 40, lines: forty.slice(13, 25) });
  assert.equal(DisplayCode.window(forty.join('\n'), 1).first, 1);
  assert.equal(DisplayCode.window(forty.join('\n'), 40).first, 29);
  assert.equal(DisplayCode.window('a\nb', 9).line, 2);
  assert.equal(DisplayCode.window('x'.repeat(400), 1).lines[0].length, 160);
});

test('the feed’s lines show numbered from where they start, the sharer’s line on the now edge', () => {
  const tv = mount();
  assert.equal(tv.handle.wants(feed(null)), false);
  const code = { lines: forty.slice(13, 25), first: 14, line: 20, total: 40, language: 'java', title: 'Loops', role: 'student' };
  assert.equal(tv.handle.wants(feed(code)), true);
  tv.handle.update(feed(code));
  const list = tv.layer.querySelector('.ocs__listing');
  assert.equal(list.getAttribute('start'), '14');
  assert.equal(list.querySelectorAll('li').length, 12);
  assert.equal(tv.layer.querySelector('.ocs__listing-line--now').textContent, 'line 20');
  assert.match(tv.layer.textContent, /and 28 more lines/);
  assert.match(tv.layer.textContent, /Shared by a student/);
  assert.equal(tv.layer.querySelector('.ocs__listing-more').tagName, 'P');
});

test('a short file says nothing about more lines', () => {
  const tv = mount();
  tv.handle.update(feed({ lines: ['a', 'b'], first: 1, line: 1, total: 2, language: 'text', title: '', role: 'teacher' }));
  assert.equal(tv.layer.querySelector('.ocs__listing-more'), null);
});

test('code and its title stay text, and the sharer is a role however the feed names them', () => {
  const tv = mount();
  const evil = '<img src=x onerror=alert(1)>';
  tv.handle.update(feed({ lines: [evil], first: 1, line: 1, total: 1, language: 'html', title: '<b>Ada Lovelace</b>', role: 'Ada Lovelace' }));
  assert.equal(tv.layer.querySelectorAll('img').length, 0);
  assert.equal(tv.layer.querySelector('li').textContent, evil);
  assert.match(tv.layer.textContent, /Shared by a student/);
});

test('the relay’s copy shows at once, cut the same way, and Stop takes it away', async () => {
  const tv = mount();
  const [channel, fn] = tv.heard();
  assert.equal(channel, 'code');
  fn({ channel: 'code', data: { language: 'java', title: '', line: 20, text: forty.join('\n') } });
  assert.equal(tv.layer.querySelector('.ocs__listing').getAttribute('start'), '14');
  fn({ channel: 'code', data: { stopped: true } });
  assert.equal(tv.layer.querySelector('.ocs__listing'), null);
  assert.deepEqual(Array.from(tv.layer.children), [tv.sibling], 'the shared layer keeps everything else');
  await settle();
});

test('the TV’s lines carry their code’s own indent for the hanging wrap, the same as the call’s', () => {
  const { layer, handle } = mount();
  handle.update(feed({ first: 1, line: 2, total: 3, lines: ['if (ok) {', '    run();', '}'], title: 'A.java', role: 'student' }));
  assert.deepEqual(Array.from(layer.querySelectorAll('li')).map((item) => item.style.getPropertyValue('--ocs-listing-indent')), ['', '4', '']);
});

// A TV is only so tall, and a long line wraps: while the lines overflow the listing, the line
// farthest from the sharer's gives way (the end first on a tie), the numbering follows the first line
// left, the sharer's line stays, and "and N more lines" counts every line not shown. A listing the
// TV hasn't laid out yet (its layer hidden) fits once the TV shows it or changes its size.
function sized(list, { height, perLine }) {
  let clientHeight = height;
  Object.defineProperty(list, 'clientHeight', { get: () => clientHeight, configurable: true });
  Object.defineProperty(list, 'scrollHeight', { get: () => Math.max(clientHeight, list.children.length * perLine), configurable: true });
  return { resize: (value) => { clientHeight = value; } };
}

test('lines that would run off the TV give way farthest from the sharer’s line first', () => {
  const { layer, handle } = mount();
  sized(handle.list, { height: 100, perLine: 10 });
  handle.update(feed({ lines: forty.slice(2, 14), first: 3, line: 9, total: 17, title: 'Loops', role: 'student' }));
  const items = Array.from(layer.querySelectorAll('li'));
  assert.deepEqual(items.map((item) => item.textContent), forty.slice(3, 13), 'line 3 and line 14 gave way');
  assert.equal(layer.querySelector('.ocs__listing').getAttribute('start'), '4');
  assert.equal(layer.querySelector('.ocs__listing-line--now').textContent, 'line 9');
  assert.match(layer.textContent, /and 7 more lines/);
});

test('a listing laid out later, or resized, fits then', () => {
  const { document } = installFakeDom();
  const layer = document.createElement('section');
  document.body.appendChild(layer);
  const observed = [];
  class FakeResizeObserver {
    constructor(fn) { this.fn = fn; observed.push(this); }
    observe(target) { this.target = target; }
    disconnect() { this.target = null; }
  }
  const handle = DisplayCode.mount(layer, { text: TEXT, document, ResizeObserver: FakeResizeObserver });
  const size = sized(handle.list, { height: 0, perLine: 10 });
  handle.update(feed({ lines: forty.slice(0, 12), first: 1, line: 1, total: 12, title: 'Loops', role: 'student' }));
  assert.equal(layer.querySelectorAll('li').length, 12, 'not laid out yet: nothing to measure');
  assert.doesNotMatch(layer.textContent, /more line/);
  size.resize(80);
  observed[0].fn();
  assert.deepEqual(Array.from(layer.querySelectorAll('li')).map((item) => item.textContent), forty.slice(0, 8), 'from the sharer’s first line down');
  assert.match(layer.textContent, /and 4 more lines/);
  size.resize(120);
  observed[0].fn();
  assert.equal(layer.querySelectorAll('li').length, 12, 'a taller TV shows them all again');
  assert.doesNotMatch(layer.textContent, /more line/);
  handle.destroy();
  assert.equal(observed[0].target, null, 'stops watching');
});
