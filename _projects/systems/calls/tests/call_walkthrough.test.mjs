// The pull request walkthrough panel: anyone opens a pull request link and presents it; everyone reads the same
// hunk at their own size and follows the presenter (Back to the presenter after looking around); the presenter's
// keys move the room (never while typing, at most once per calls.walk.min-interval-ms); a note on a line goes to the
// chat through the relay's review channel and every laptop marks it; Copy as GitHub review gives the Markdown. A
// pull request's title, paths, lines and notes are text, never HTML.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { fakeEvent, installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { GitHubLinks } from '../../messages/js/github-links.js';
import { CallGitHub } from '../js/call-github.js';
import { CallWalkthrough } from '../js/call-walkthrough.js';
import { WalkthroughReview } from '../js/walkthrough-review.js';
import { answer } from './helpers.mjs';
import { clockTimers, recordingMotion } from './room-tv-harness.mjs';

const PULL = JSON.parse(readFileSync(new URL('./fixtures/pull-7.json', import.meta.url), 'utf8'));
const REGISTRY = readFileSync(new URL('../data/call_panels/walkthrough.yml', import.meta.url), 'utf8');
const NOW = Date.parse('2026-12-17T18:00:00Z');
const PLANNER = 'src/planner/Planner.java';

// The panel's words, read from its registry file (flat keys and one level of maps), so the test uses what ships.
function words() {
  const text = {};
  let map = null;
  REGISTRY.split('\n').slice(REGISTRY.split('\n').indexOf('text:') + 1).forEach((row) => {
    const nested = /^ {4}([a-z_]+): (.*)$/.exec(row);
    const top = /^ {2}([a-z_]+):(?: (.*))?$/.exec(row);
    const value = (raw) => raw.replace(/^'(.*)'$/, '$1').replace(/''/g, "'");
    if (nested && map) text[map][nested[1]] = value(nested[2]);
    else if (top && top[2] === undefined) { map = top[1]; text[map] = {}; } else if (top) { map = null; text[top[1]] = value(top[2]); }
  });
  return text;
}
const TEXT = words();

function walkOf(changes = {}) {
  return { url: PULL.url, number: 7, presenter: 'id-ada', role: 'student', file: PLANNER, hunk: 0, line: null, seq: 1, headSha: PULL.headSha, ...changes };
}

async function mount({ identity = 'id-niko', canModerate = false, walk = null, review = null, pull = PULL, clipboard = 'ok' } = {}) {
  const { document, window } = installFakeDom();
  const slot = document.createElement('section');
  document.body.appendChild(slot);
  const requests = [];
  const reads = [];
  const relayed = [];
  const listeners = new Map();
  const sections = { walk, review };
  const timers = clockTimers(NOW);
  const copied = [];
  const board = { writeText: async (text) => { if (clipboard !== 'ok') throw new Error('denied'); copied.push(text); } };
  const api = {
    javaURI: 'http://localhost:8585',
    fetchOptions: { credentials: 'include', headers: { 'X-Origin': 'client' } },
    send: async (url) => { reads.push(url); return answer(200, typeof pull === 'function' ? pull() : pull); },
    request: async (method, path, body) => { requests.push({ method, path, body }); return method === 'PUT' ? walkOf({ ...body, presenter: identity }) : null; },
  };
  const relay = {
    send: async (channel, payload) => { relayed.push({ channel, payload }); },
    on: (channel, fn) => { listeners.set(channel, fn); return () => listeners.delete(channel); },
  };
  const state = { section: (name) => sections[name] ?? null, get: () => ({ sections }) };
  const handle = CallWalkthrough.mount(slot, {
    text: TEXT, room: { id: 41, canModerate, media: 'mesh' }, api, relay, timers, now: () => timers.now(), motion: recordingMotion(),
    self: { identity, roles: [] }, state, records: { GitHubLinks }, clipboard: board,
    settings: { value: (key) => ({ github: true, walkthrough: true, 'walk.min-interval-ms': 300 })[key] ?? null },
    reason: () => null, reasonWords: (code) => `words for ${code}`,
    people: { snapshot: () => ({ people: [{ identity: 'id-ada', name: 'Ada' }, { identity: 'id-niko', name: 'Niko' }] }) },
  });
  handle.update(state);
  await settle();
  await settle();
  const set = async (name, value) => { sections[name] = value; handle.update(state); await settle(); await settle(); };
  return { document, window, slot, handle, requests, reads, relayed, listeners, timers, set, copied };
}

const rows = (panel) => panel.slot.querySelectorAll('.ocs__diff-line');
const key = (panel, k, target = null) => panel.window.dispatchEvent(fakeEvent('keydown', { key: k, target: target ?? panel.document.body }));

const openLink = (panel) => panel.slot.querySelector('[data-call="walk-open"]').click();

test('idle, the walkthrough is one button over the stage; it opens the link field, and Cancel closes it', async () => {
  const panel = await mount();
  assert.ok(panel.slot.querySelector('h3') === null, 'no section heading over one button (out of the page: grammar display rules beat hidden)');
  assert.equal(panel.slot.querySelectorAll('button').length, 1);
  const open = panel.slot.querySelector('[data-call="walk-open"]');
  assert.equal(open.getAttribute('aria-expanded'), 'false');
  assert.ok(panel.slot.querySelector('[data-call="walk-link"]') === null);
  openLink(panel);
  const field = panel.slot.querySelector('[data-call="walk-link"]');
  assert.ok(field.className.split(' ').includes('ocs__input'), 'the grammar’s input');
  const help = panel.slot.querySelector(`[id="${field.getAttribute('aria-describedby')}"]`);
  assert.match(help.textContent, /Walk through a pull request together/);
  assert.equal(panel.slot.querySelector('[data-call="walk-open"]').getAttribute('aria-expanded'), 'true');
  panel.slot.querySelector('[data-call="walk-cancel"]').click();
  assert.ok(panel.slot.querySelector('[data-call="walk-link"]') === null);
  assert.equal(panel.slot.querySelector('[data-call="walk-open"]').getAttribute('aria-expanded'), 'false');
  await panel.set('walk', walkOf());
  assert.equal(panel.slot.querySelector('h3')?.textContent, TEXT.title, 'a walkthrough has its heading');
  assert.ok(panel.slot.firstChild === panel.slot.querySelector('.ocs__card-header'), 'above the walkthrough');
});

test('the note box is the grammar’s input', async () => {
  const panel = await mount({ walk: walkOf() });
  [...rows(panel)].find((row) => row.getAttribute('data-line') === 'R11').querySelector('[data-call="walk-line"]').click();
  await settle();
  panel.slot.querySelector('[data-call="walk-note"]').click();
  assert.ok(panel.slot.querySelector('[data-call="walk-note-text"]').className.split(' ').includes('ocs__input'));
});

test('with no walkthrough, a pull request link starts one and this page presents it', async () => {
  const panel = await mount();
  openLink(panel);
  assert.match(panel.slot.textContent, /Walk through a pull request together/);
  const field = panel.slot.querySelector('[data-call="walk-link"]');
  field.value = '  https://github.com/ocs-demo/comm-and-cap/pull/7  ';
  panel.slot.querySelector('[data-call="walk-start"]').click();
  await settle();
  assert.deepEqual(panel.requests.at(-1), { method: 'PUT', path: '/41/walk', body: { url: PULL.url } });
});

test('a link that isn’t a pull request says so and asks nothing', async () => {
  const panel = await mount();
  openLink(panel);
  panel.slot.querySelector('[data-call="walk-link"]').value = 'https://github.com/ocs-demo/comm-and-cap/blob/main/README.md';
  panel.slot.querySelector('[data-call="walk-start"]').click();
  await settle();
  assert.equal(panel.requests.length, 0);
  assert.match(panel.slot.textContent, /words for GITHUB_LINK_NOT_ALLOWED/);
});

test('the room’s walk opens the pull request at the presenter’s hunk, with its checks and files', async () => {
  const panel = await mount({ walk: walkOf({ line: 'R11' }) });
  assert.equal(panel.reads.length, 1);
  assert.match(panel.reads[0], /\/api\/github\/pull\?call=41&url=https%3A%2F%2Fgithub.com%2Focs-demo%2Fcomm-and-cap%2Fpull%2F7$/);
  const text = panel.slot.textContent;
  assert.match(text, /#7 Week view for the planner/);
  assert.match(text, /Checks: 1 failing/);
  assert.match(text, /test/);
  assert.match(text, /Presented by the student/);
  assert.equal(panel.slot.querySelectorAll('[data-call="walk-file"]').length, 3);
  const selected = panel.slot.querySelector('.ocs__diff-line--selected');
  assert.equal(selected.getAttribute('data-line'), 'R11');
  assert.equal(selected.querySelector('code').textContent, 'weekView();');
  assert.equal(selected.style.getPropertyValue('--ocs-diff-indent'), '8');
  assert.equal(rows(panel).length, 10, 'the presenter’s hunk: 3 unchanged, 1 removed, 3 added, 3 unchanged');
});

test('a viewer follows the presenter, looks around with the keys, and goes back', async () => {
  const panel = await mount({ walk: walkOf() });
  await panel.set('walk', walkOf({ hunk: 1, seq: 2 }));
  assert.match(panel.slot.querySelector('.ocs__diff').textContent, /old\(\) is gone/);
  key(panel, 'p');
  await settle();
  assert.equal(panel.requests.length, 0, 'a viewer’s keys never move the room');
  assert.match(panel.slot.querySelector('.ocs__diff').textContent, /weekView\(\)/);
  const back = panel.slot.querySelector('[data-call="walk-back"]');
  assert.ok(back, 'Back to the presenter shows once the view leaves the presenter');
  await panel.set('walk', walkOf({ hunk: 0, seq: 3, file: 'src/planner/WeekView.java' }));
  assert.match(panel.slot.querySelector('.ocs__diff').textContent, /weekView\(\)/, 'not following, the view stays');
  panel.slot.querySelector('[data-call="walk-back"]').click();
  await settle();
  assert.match(panel.slot.querySelector('.ocs__diff').textContent, /public class WeekView/);
  assert.ok(panel.slot.querySelector('[data-call="walk-back"]') === null);
});

test('the presenter’s keys move the room, at most once per interval, and never from a field', async () => {
  const panel = await mount({ identity: 'id-ada', walk: walkOf({ file: 'src/planner/WeekView.java' }) });
  key(panel, 'j');
  await settle();
  assert.deepEqual(panel.requests.at(-1), { method: 'PUT', path: '/41/walk', body: { url: PULL.url, file: PLANNER, hunk: 0 } });
  key(panel, 'n');
  key(panel, 'n');
  await settle();
  assert.equal(panel.requests.length, 1, 'held until the interval passes');
  await panel.timers.advance(300);
  await settle();
  assert.equal(panel.requests.length, 2);
  assert.deepEqual(panel.requests.at(-1).body, { url: PULL.url, file: 'docs/planner.md', hunk: 0 }, 'only the latest place goes');
  const box = panel.document.createElement('textarea');
  panel.slot.appendChild(box);
  await panel.timers.advance(1000);
  key(panel, 'k', box);
  await settle();
  assert.equal(panel.requests.length, 2, 'typing never moves the room');
});

test('a note on a line goes to the relay’s review channel; every laptop marks it from the room’s notes', async () => {
  const panel = await mount({ walk: walkOf() });
  const line = [...rows(panel)].find((row) => row.getAttribute('data-line') === 'R11');
  line.querySelector('[data-call="walk-line"]').click();
  await settle();
  panel.slot.querySelector('[data-call="walk-note"]').click();
  const box = panel.slot.querySelector('[data-call="walk-note-text"]');
  box.value = 'Name it for the week';
  panel.slot.querySelector('[data-call="walk-note-post"]').click();
  await settle();
  assert.deepEqual(panel.relayed, [{ channel: 'review', payload: { path: PLANNER, line: 'R11', text: 'Name it for the week' } }]);
  await panel.set('review', { url: PULL.url, notes: [{ id: 1, path: PLANNER, line: 'R11', text: 'Name it for the week', role: 'mentor' }] });
  const marked = [...rows(panel)].find((row) => row.getAttribute('data-line') === 'R11');
  assert.ok(marked.querySelector('.ocs__diff-note'), 'a note marker in the gutter');
  assert.match(panel.slot.querySelector('[data-call="walk-notes"]').textContent, /Name it for the week/);
});

test('a removed line can be pointed at but takes no note', async () => {
  const panel = await mount({ walk: walkOf() });
  [...rows(panel)].find((row) => row.getAttribute('data-line') === 'L11').querySelector('[data-call="walk-line"]').click();
  await settle();
  assert.ok(panel.slot.querySelector('[data-call="walk-note"]') === null);
  assert.match(panel.slot.textContent, /Notes go on lines that are in the pull request’s version/);
});

test('Copy as GitHub review puts the Markdown on the clipboard and says how many', async () => {
  const notes = [{ id: 1, path: PLANNER, line: 'R11', text: 'Name it for the week', role: 'mentor' }, { id: 2, path: PLANNER, line: 'R12', text: 'and test it', role: 'teacher' }];
  const panel = await mount({ walk: walkOf(), review: { url: PULL.url, notes } });
  panel.slot.querySelector('[data-call="walk-copy"]').click();
  await settle();
  assert.deepEqual(panel.copied, [WalkthroughReview.markdown(PULL, notes)]);
  const live = panel.slot.querySelector('[data-call="walk-copied"]');
  assert.equal(live.getAttribute('aria-live'), 'polite');
  assert.equal(live.textContent, 'Copied 2 notes');
});

test('when the page can’t copy, the Markdown shows in a box to select', async () => {
  const notes = [{ id: 1, path: PLANNER, line: 'R11', text: 'Name it for the week', role: 'mentor' }];
  const panel = await mount({ walk: walkOf(), review: { url: PULL.url, notes }, clipboard: 'denied' });
  panel.slot.querySelector('[data-call="walk-copy"]').click();
  await settle();
  const box = panel.slot.querySelector('[data-call="walk-copy-box"]');
  assert.equal(box.value, WalkthroughReview.markdown(PULL, notes));
  assert.equal(box.getAttribute('readonly'), '');
});

test('the end of the walkthrough keeps Copy and Open the pull request on GitHub', async () => {
  const notes = [{ id: 1, path: PLANNER, line: 'R11', text: 'Name it', role: 'mentor' }];
  const panel = await mount({ walk: walkOf(), review: { url: PULL.url, notes } });
  await panel.set('walk', null);
  assert.match(panel.slot.textContent, /The walkthrough ended/);
  assert.ok(panel.slot.querySelector('[data-call="walk-copy"]'));
  assert.equal(panel.slot.querySelector('[data-call="walk-open"]').getAttribute('href'), `${PULL.url}/files`);
});

test('a pull request link opened anywhere in the call starts a walkthrough', async () => {
  const panel = await mount();
  const result = await CallGitHub.open('https://github.com/ocs-demo/comm-and-cap/pull/7', { records: { GitHubLinks } });
  assert.equal(result.opened, true);
  assert.deepEqual(panel.requests.at(-1), { method: 'PUT', path: '/41/walk', body: { url: PULL.url } });
  panel.handle.destroy();
  const after = await CallGitHub.open('https://github.com/ocs-demo/comm-and-cap/pull/7', { records: { GitHubLinks } });
  assert.equal(after.opened, false, 'a panel that left takes its opener with it');
});

test('a pull request’s title, paths, lines and notes are text, never HTML', async () => {
  const evil = '<img src=x onerror=alert(1)>';
  const pull = { ...PULL, title: evil, files: [{ ...PULL.files[1], path: `src/${evil}.java`, patch: `@@ -1 +1 @@\n-${evil}\n+${evil}` }] };
  const panel = await mount({ walk: walkOf({ file: `src/${evil}.java` }), pull, review: { url: PULL.url, notes: [{ id: 1, path: `src/${evil}.java`, line: 'R1', text: evil, role: 'mentor' }] } });
  assert.equal(panel.slot.querySelectorAll('img').length, 0);
  assert.match(panel.slot.textContent, /<img src=x onerror=alert\(1\)>/);
});

test('Follow is a toggle: off, the view stays put while the presenter moves; on, it goes back to them', async () => {
  const panel = await mount({ walk: walkOf() });
  const follow = () => panel.slot.querySelector('[data-call="walk-follow"]');
  assert.equal(follow().getAttribute('aria-pressed'), 'true');
  follow().click();
  await settle();
  assert.equal(follow().getAttribute('aria-pressed'), 'false');
  await panel.set('walk', walkOf({ hunk: 1, seq: 2 }));
  assert.match(panel.slot.querySelector('.ocs__diff').textContent, /weekView\(\)/, 'not following, the view stays');
  assert.ok(panel.slot.querySelector('[data-call="walk-back"]'));
  follow().click();
  await settle();
  assert.equal(follow().getAttribute('aria-pressed'), 'true');
  assert.match(panel.slot.querySelector('.ocs__diff').textContent, /old\(\) is gone/);
  const presenter = await mount({ identity: 'id-ada', walk: walkOf() });
  assert.ok(presenter.slot.querySelector('[data-call="walk-follow"]') === null, 'the presenter has nobody to follow');
});

test('picking a line keeps the view there, so a note being written doesn’t move away', async () => {
  const panel = await mount({ walk: walkOf() });
  [...rows(panel)].find((row) => row.getAttribute('data-line') === 'R12').querySelector('[data-call="walk-line"]').click();
  await settle();
  panel.slot.querySelector('[data-call="walk-note"]').click();
  panel.slot.querySelector('[data-call="walk-note-text"]').value = 'half a thought';
  panel.slot.querySelector('[data-call="walk-note-text"]').dispatchEvent(fakeEvent('input'));
  await panel.set('walk', walkOf({ hunk: 1, seq: 2 }));
  assert.equal(panel.slot.querySelector('.ocs__diff-line--selected').getAttribute('data-line'), 'R12');
  assert.equal(panel.slot.querySelector('[data-call="walk-note-text"]').value, 'half a thought');
});

test('each note also shows under its line, for phones, with the role and never a name', async () => {
  const notes = [{ id: 1, path: PLANNER, line: 'R11', text: 'Name it for the week', role: 'mentor' }];
  const panel = await mount({ walk: walkOf(), review: { url: PULL.url, notes } });
  const all = [...panel.slot.querySelector('.ocs__diff').children];
  const at = all.findIndex((row) => row.getAttribute('data-line') === 'R11');
  const under = all[at + 1];
  assert.ok(under.classList.contains('ocs__diff-line--note'));
  assert.match(under.textContent, /From the mentor/);
  assert.match(under.textContent, /Name it for the week/);
  assert.equal(rows(panel).filter((row) => !row.classList.contains('ocs__diff-line--note')).length, 10);
});

// The highlight travels, never the code: the line's accent edge and tint are its ::before, so the frames run on
// that layer alone, from the last line's place and height to this one's. A browser that can't animate a ::before
// shows the new line at once.
test('a follower’s highlight settles from the last line to the presenter’s new one, and the code stays still', async () => {
  const { document } = installFakeDom();
  const proto = Object.getPrototypeOf(document.createElement('li'));
  const rect = proto.getBoundingClientRect;
  const animate = proto.animate;
  const effect = globalThis.KeyframeEffect;
  class FakeKeyframeEffect {}
  Object.defineProperty(FakeKeyframeEffect.prototype, 'pseudoElement', { get() { return null; } });
  globalThis.KeyframeEffect = FakeKeyframeEffect;
  const moved = [];
  proto.getBoundingClientRect = function place() {
    const line = /^R(\d+)$/.exec(this.getAttribute?.('data-line') ?? '');
    const top = line ? Number(line[1]) * 20 : 0;
    const height = line?.[1] === '13' ? 40 : 20;
    return { left: 0, top, right: 0, bottom: top + height, width: 0, height };
  };
  proto.animate = function record(frames, options) { moved.push({ line: this.getAttribute('data-line'), frames, options }); return { finished: Promise.resolve() }; };
  try {
    const panel = await mount({ walk: walkOf({ line: 'R11' }) });
    await panel.set('walk', walkOf({ line: 'R13', seq: 2 }));
    assert.equal(moved.length, 1);
    assert.equal(moved[0].line, 'R13');
    assert.equal(moved[0].options.pseudoElement, '::before', 'the highlight moves, not the line');
    assert.deepEqual(moved[0].frames, [{ translate: '0px -40px', scale: '1 0.5' }, { translate: '0px 0px', scale: '1 1' }]);
    assert.equal(moved[0].options.duration, 300);
    moved.length = 0;
    const presenter = await mount({ identity: 'id-ada', walk: walkOf({ line: 'R11' }) });
    key(presenter, 'n');
    await settle();
    assert.equal(moved.length, 0, 'nothing moves on the page whose keys moved it');
    delete globalThis.KeyframeEffect;
    const older = await mount({ walk: walkOf({ line: 'R11' }) });
    await older.set('walk', walkOf({ line: 'R13', seq: 2 }));
    assert.equal(moved.length, 0, 'no ::before animation, so the new line shows at once');
  } finally {
    proto.getBoundingClientRect = rect;
    proto.animate = animate;
    if (effect) globalThis.KeyframeEffect = effect; else delete globalThis.KeyframeEffect;
  }
});

test('other room changes leave the walkthrough alone, and a note being typed keeps its box and focus', async () => {
  const panel = await mount({ walk: walkOf() });
  [...rows(panel)].find((row) => row.getAttribute('data-line') === 'R12').querySelector('[data-call="walk-line"]').click();
  await settle();
  panel.slot.querySelector('[data-call="walk-note"]').click();
  const box = panel.slot.querySelector('[data-call="walk-note-text"]');
  box.focus();
  await panel.set('hands', [{ identity: 'id-ada' }]);
  assert.ok(panel.slot.querySelector('[data-call="walk-note-text"]') === box, 'nothing redrawn for a raised hand');
  await panel.set('walk', walkOf({ hunk: 1, seq: 2 }));
  assert.equal(panel.document.activeElement?.getAttribute('data-call'), 'walk-note-text', 'focus stays in the note box');
});

test('new commits since the walkthrough was opened: the presenter reloads it, everyone else is told', async () => {
  const opened = 'a'.repeat(40);
  const presenter = await mount({ identity: 'id-ada', walk: walkOf({ headSha: opened }) });
  assert.match(presenter.slot.textContent, /New commits since you opened this\. Reload\?/);
  presenter.slot.querySelector('[data-call="walk-reload"]').click();
  await settle();
  await settle();
  assert.deepEqual(presenter.requests.at(-1), { method: 'PUT', path: '/41/walk', body: { url: PULL.url, file: PLANNER, hunk: 0, reload: true } });
  assert.doesNotMatch(presenter.slot.textContent, /New commits/, 'the room now walks the version this page reads');
  const follower = await mount({ walk: walkOf({ headSha: opened }) });
  assert.match(follower.slot.textContent, /New commits since this was opened/);
  assert.ok(follower.slot.querySelector('[data-call="walk-reload"]') === null);
});

// New commits are news about now: one ocs__banner line with Reload in it, over the walkthrough rather than in it. The
// walkthrough redraws on every step, and a banner put back in drops in again each time (@starting-style).
test('new commits are one banner line over the walkthrough, with Reload in it, that drops in once', async () => {
  const opened = 'a'.repeat(40);
  const presenter = await mount({ identity: 'id-ada', walk: walkOf({ headSha: opened }) });
  const banner = presenter.slot.querySelector('.ocs__banner');
  assert.ok(banner, 'a banner');
  assert.equal(banner.getAttribute('role'), 'status');
  assert.match(banner.querySelector('.ocs__banner-text').textContent, /New commits since you opened this\. Reload\?/);
  assert.ok(banner.querySelector('.ocs__banner-action[data-call="walk-reload"]'), 'Reload sits in the line');
  assert.equal(presenter.slot.querySelectorAll('.ocs__callout').length, 0);
  assert.ok(banner.parentNode === presenter.slot, 'over the walkthrough, out of the part that redraws');
  const header = presenter.slot.querySelector('.ocs__card-header');
  assert.ok(header.nextSibling === banner, 'under the walkthrough\'s heading');
  await presenter.set('walk', walkOf({ headSha: opened, seq: 2, hunk: 1 }));
  assert.ok(presenter.slot.querySelector('.ocs__banner') === banner, 'a step leaves the same line in place');
  presenter.slot.querySelector('[data-call="walk-reload"]').click();
  await settle();
  await settle();
  assert.deepEqual(presenter.requests.at(-1), { method: 'PUT', path: '/41/walk', body: { url: PULL.url, file: PLANNER, hunk: 1, reload: true } }, 'from where the room is now');
  assert.ok(presenter.slot.querySelector('.ocs__banner') === null, 'gone once the room walks this version');
  const follower = await mount({ walk: walkOf({ headSha: opened }) });
  assert.match(follower.slot.querySelector('.ocs__banner-text').textContent, /New commits since this was opened/);
  assert.ok(follower.slot.querySelector('.ocs__banner').querySelector('button') === null, 'words only for everyone else');
  await follower.set('walk', null);
  assert.ok(follower.slot.querySelector('.ocs__banner') === null, 'gone when the walkthrough ends');
});

test('when the presenter reloads, every page reads the pull request again', async () => {
  let current = PULL;
  const panel = await mount({ walk: walkOf(), pull: () => current });
  assert.equal(panel.reads.length, 1);
  current = { ...PULL, headSha: 'b'.repeat(40) };
  await panel.set('walk', walkOf({ headSha: 'b'.repeat(40), seq: 2 }));
  assert.equal(panel.reads.length, 2);
  assert.doesNotMatch(panel.slot.textContent, /New commits/);
  await panel.set('walk', walkOf({ headSha: 'b'.repeat(40), seq: 3, hunk: 1 }));
  assert.equal(panel.reads.length, 2, 'a move reads nothing');
});

// A narrow walkthrough wraps long lines. Each line's own indent is padding (--ocs-diff-indent, in characters, at most
// 12, as the shared code listing draws it) and its code starts at its first character, so a long first word starts
// on its line instead of leaving the line empty, and a wrapped line hangs under its code.
test('a line’s indent is padding and its code starts at its first character', async () => {
  const deep = `${' '.repeat(20)}return Result.failed("Enter your uid first.");`;
  const pull = { ...PULL, files: PULL.files.map((file) => (file.path === PLANNER ? { ...file, patch: file.patch.replace('        old();', deep) } : file)) };
  const panel = await mount({ walk: walkOf(), pull });
  const line = (key) => [...rows(panel)].find((row) => row.getAttribute('data-line') === key);
  assert.equal(line('R11').querySelector('code').textContent, 'weekView();');
  assert.equal(line('R11').style.getPropertyValue('--ocs-diff-indent'), '8');
  assert.equal(line('R10').querySelector('code').textContent, 'public void show() {');
  assert.equal(line('R10').style.getPropertyValue('--ocs-diff-indent'), '4');
  assert.equal(line('R9').querySelector('code').textContent, '');
  assert.equal(line('R9').style.getPropertyValue('--ocs-diff-indent'), '', 'a blank line has no indent');
  assert.equal(line('L11').querySelector('code').textContent, 'return Result.failed("Enter your uid first.");');
  assert.equal(line('L11').style.getPropertyValue('--ocs-diff-indent'), '12', 'a deep line keeps room for its code');
});

test('a line’s pick button holds both its numbers, so an added line shows its number to pick', async () => {
  const panel = await mount({ walk: walkOf() });
  const added = [...rows(panel)].find((row) => row.className.includes('ocs__diff-line--added'));
  const pick = added.querySelector('[data-call="walk-line"]');
  const numbers = [...pick.querySelectorAll('.ocs__diff-number')].map((cell) => cell.textContent);
  assert.equal(numbers.length, 2);
  assert.equal(numbers[0], '');
  assert.match(numbers[1], /^\d+$/);
});

test('the walkthrough’s parts sit in a box the grammar lays out by its own width; its notes column is a div, never an aside', async () => {
  const panel = await mount({ walk: walkOf() });
  const layout = panel.slot.querySelector('.ocs__walk-layout');
  assert.ok(layout, 'the grid of the parts');
  assert.ok(layout.parentNode.className.split(' ').includes('ocs__walk'), 'inside the size container, which a container query can measure');
  assert.deepEqual([...layout.children].map((child) => child.className.split(' ')[0]), ['ocs__walk-summary', 'ocs__walk-files', 'ocs__walk-diff', 'ocs__walk-notes']);
  assert.ok(panel.slot.querySelector('aside') === null, 'sidebars are div: the site styles aside');
  assert.ok(panel.slot.querySelector('.ocs__tree') === null, 'files and notes are flat lists, not a tree with a guide line');
  assert.ok(panel.slot.querySelector('[data-call="walk-file-picker"]').className.split(' ').includes('ocs__input'), 'the phone’s picker is the grammar’s select');
});

test('failing checks are named after their count', async () => {
  const panel = await mount({ walk: walkOf() });
  assert.match(panel.slot.textContent, /Checks: 1 failing/);
  assert.match(panel.slot.textContent, /Failing: test/);
});
