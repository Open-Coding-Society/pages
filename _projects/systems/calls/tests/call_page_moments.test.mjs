// The call page's moments, each on the real page: the event a room belongs to, a teacher letting
// you in, a pause, the network going, the readout when it ends, the chat's new lines, hands,
// reactions, the two views, the keys and the panels beside the call.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fakeEvent, settle } from '../../messages/tests/fake-dom.mjs';
import { answer } from './helpers.mjs';
import { ME, ROOM, TOKEN, cellOf, click, hook, joinCall, open, pills, roomWith, sc, spring } from './page-harness.mjs';

// The motion kit's parts the page calls, writing down what they were asked to do.
function fakeKit() {
  const log = [];
  return {
    log,
    Motion: {
      async transition(update, { types = [] } = {}) {
        log.push(`transition ${types.join(' ')}`);
        await update();
      },
      // The kit's move, written down: a tile on the page keeps its video playing (moveBefore).
      flip(container, mutate) {
        mutate((node, before = null) => {
          log.push(`move ${node.getAttribute('data-identity')}`);
          container.insertBefore(node, before);
        });
      },
      move(parent, node, before = null) {
        log.push(`move into ${parent.getAttribute('data-call')} ${node.getAttribute('data-identity')}`);
        parent.insertBefore(node, before);
      },
      leave() { return Promise.resolve(); },
      firstFrame() { return Promise.resolve(); },
    },
    Toasts: { show(text, { tone = 'neutral' } = {}) { log.push(`toast ${tone}: ${text}`); } },
    SoundCues: { enabled: false, play(name) { log.push(`sound ${name}`); return false; } },
    Feedback: { pending(button, label) { log.push(`pending ${label}`); return () => log.push('restored'); } },
    Haptics: { tap() {} },
  };
}

// A MutationObserver the test triggers by hand (the fake DOM has none). Checks for a missing node
// use assert.ok(x === null): a failed assert.equal prints the whole fake document.
function manualObservers() {
  const made = [];
  class Observer {
    constructor(callback) {
      this.callback = callback;
      this.target = null;
      made.push(this);
    }

    observe(target) { this.target = target; }

    disconnect() { this.target = null; }
  }
  const added = (target, nodes) => made.filter((o) => o.target === target).forEach((o) => o.callback([{ addedNodes: nodes }]));
  return { Observer, made, added };
}

const STANDUP = answer(200, { ...ROOM, purpose: 'standup' });
const sent = (env, channel) => env.calls.filter((c) => c.path === '/api/calls/relay' && c.body.channel === channel).map((c) => c.body.payload);

test('a room opened from an event links back to it, and a standup says so in the header', async () => {
  const env = await open({ search: '?group=12&purpose=standup&event=%2Fevents%2Fdemo-day%2F', routes: spring({ 'POST /api/calls': STANDUP }) });
  const back = hook(env.root, 'event');
  assert.equal(back.getAttribute('href'), '/events/demo-day/');
  assert.equal(back.textContent, env.t.back_to_event);
  assert.ok(pills(hook(env.root, 'header-actions')).includes(env.strings.purposes.standup.label));
  const opened = env.calls.find((c) => c.method === 'POST' && c.path === '/api/calls');
  assert.equal(opened.body.purpose, 'standup');
});

test('a link to an event that isn\'t one of this site\'s pages gets no Back to the event', async () => {
  const env = await open({ search: '?group=12&event=https%3A%2F%2Fexample.com%2F' });
  assert.ok(hook(env.root, 'event') === null);
});

test('a teacher letting you in says so, plays the cue, and moves you in with the ocs-admit transition', async () => {
  const kit = fakeKit();
  const env = await open({
    motion: kit,
    routes: spring({
      'POST /api/calls/7/token': [answer(403, { reason: 'WAITING_FOR_SUPERVISOR' }), answer(200, TOKEN)],
      'GET /api/calls/7': [roomWith(1), roomWith(2)],
    }),
  });
  await click(hook(env.root, 'join'));
  assert.equal(env.page.state, 'waiting');
  assert.equal(hook(env.root, 'status-pill').textContent, env.t.waiting_pill);
  assert.equal(hook(env.root, 'status-pill').hidden, false);
  await env.timers.runAll();
  assert.equal(env.page.state, 'ready');
  assert.ok(kit.log.includes(`toast neutral: ${env.t.admitted}`));
  assert.ok(kit.log.includes('sound admit'));
  assert.ok(kit.log.includes('transition ocs-admit'));
  assert.equal(hook(env.root, 'status-pill').textContent, env.t.live);
});

test('anyone who goes straight in gets no admitted moment', async () => {
  const kit = fakeKit();
  const env = await joinCall({ motion: kit });
  assert.ok(!kit.log.some((line) => line.startsWith('transition') || line === 'sound admit'));
  assert.ok(kit.log.includes(`pending ${env.t.joining}`), 'Join showed its pending state');
});

test('a pause shows its banner over the lobby, with Join off, until the teacher resumes you', async () => {
  const env = await joinCall({ routes: spring({ 'GET /api/calls/7': [roomWith(1, true), roomWith(1, false)] }) });
  sc(env).kick('PAUSED');
  await settle();
  await settle();
  const banner = hook(env.root, 'banner-paused');
  assert.ok(banner, 'the paused banner');
  assert.equal(banner.querySelector('.ocs__banner-text').textContent, env.reasons.PAUSED.text ?? env.t.paused_by_teacher);
  assert.equal(hook(env.root, 'join').disabled, true, 'Join waits for the teacher');
  const said = env.reasons.PAUSED.text ?? env.t.paused_by_teacher;
  assert.equal(env.root.textContent.split(said).length - 1, 1, 'the page says why once, in the banner, not again in the lobby');
  await env.timers.runAll();
  assert.equal(env.page.state, 'ready');
  assert.ok(hook(env.root, 'banner-paused') === null, 'the banner goes when you are back in');
});

test('the network going shows Reconnecting, and coming back takes it away with a toast', async () => {
  const kit = fakeKit();
  const windowTarget = new EventTarget();
  const env = await joinCall({ motion: kit, windowTarget });
  windowTarget.dispatchEvent(new Event('offline'));
  const banner = hook(env.root, 'banner-reconnecting');
  assert.equal(banner.querySelector('.ocs__banner-text').textContent, env.t.reconnecting);
  windowTarget.dispatchEvent(new Event('online'));
  await settle(); // the banner fades out (Motion.leave), then goes
  assert.ok(hook(env.root, 'banner-reconnecting') === null);
  assert.ok(kit.log.includes(`toast neutral: ${env.t.back_in}`));
  env.page.destroy();
  windowTarget.dispatchEvent(new Event('offline'));
  assert.ok(hook(env.root, 'banner-reconnecting') === null, 'a page that is gone stops listening');
});

test('the readout after a call says how long and how many, and links back to the chat', async () => {
  let clock = Date.UTC(2026, 11, 16, 18, 0);
  const env = await joinCall({ now: () => clock });
  sc(env).someoneJoins({ identity: 'ada-id', name: 'Ada' });
  await settle();
  clock += 12 * 60 * 1000;
  await click(hook(env.root, 'leave'));
  assert.equal(env.page.state, 'ended');
  const readout = hook(env.root, 'ended-readout');
  const values = Object.fromEntries(readout.querySelectorAll('.ocs__readout-item').map((item) => [item.querySelector('dt').textContent, item.querySelector('dd').textContent]));
  assert.equal(values[env.t.call_length], env.t.minutes.replace('{count}', '12'));
  assert.equal(values[env.t.people], '2');
  assert.equal(hook(env.root, 'back-to-chat').getAttribute('href'), '/dm?group=12');
  assert.ok(hook(env.root, 'rejoin'));
});

test('a capstone team\'s call ends with a link to the team\'s page', async () => {
  const routes = spring({ 'GET /capstone/teams.json': answer(200, [{ group: 'Team Turing', title: 'Team Turing', url: '/capstone/2026/turing/' }]) });
  const env = await joinCall({ routes, teamsUrl: '/capstone/teams.json' });
  await click(hook(env.root, 'leave'));
  await settle();
  assert.equal(hook(env.root, 'team-room').getAttribute('href'), '/capstone/2026/turing/');
});

test('new chat lines while People is open count on the Chat tab, and opening Chat clears them', async () => {
  const observers = manualObservers();
  const env = await joinCall({ MutationObserver: observers.Observer });
  const chatTab = hook(env.root, 'tab-chat');
  await click(hook(env.root, 'tab-people'));
  const holder = env.embed.mounts[0].element;
  const line = () => Object.assign(env.root.ownerDocument.createElement('div'), { className: 'chat-msg' });
  observers.added(holder, [line(), line()]);
  assert.equal(chatTab.querySelector('b').textContent, '2');
  await click(chatTab);
  assert.ok(chatTab.querySelector('b') === null);
  observers.added(holder, [line()]);
  assert.ok(chatTab.querySelector('b') === null, 'lines you can see don\'t count');
});

test('beside the call: Chat, People and Tools; in the lobby only the chat', async () => {
  const env = await open();
  const tabs = () => hook(env.root, 'aside').querySelectorAll('[role="tab"]').filter((tab) => !tab.closest('[hidden]'));
  assert.equal(hook(env.root, 'tab-people').closest('.ocs__tabs').hidden, true, 'no tabs in the lobby');
  assert.equal(hook(env.root, 'aside').hidden, false, 'the chat is beside the lobby');
  await click(hook(env.root, 'join'));
  sc(env).list({ ...ME });
  await settle();
  assert.deepEqual(tabs().map((tab) => tab.getAttribute('data-tab')), ['chat', 'people', 'tools']);
  await click(hook(env.root, 'tab-tools'));
  assert.ok(hook(env.root, 'shortcuts'), 'Tools has the keyboard shortcuts');
});

test('Raise hand goes through Spring\'s hand channel, and the room\'s order shows on the tile and in People', async () => {
  const env = await joinCall();
  const ada = sc(env).someoneJoins({ identity: 'ada-id', name: 'Ada' });
  await settle();
  await click(hook(env.root, 'hand'));
  assert.deepEqual(sent(env, 'hand'), [{ action: 'raise' }]);
  sc(env).setGroupData({ v: 1, seq: 5, serverTime: new Date().toISOString(), people: sc(env).people, hands: ['ada-id', 'me-id'] });
  await settle();
  assert.equal(hook(env.root, 'hand').getAttribute('aria-pressed'), 'true');
  assert.ok(pills(cellOf(env.root, 'ada-id')).includes(env.t.hand_up.replace('{order}', '1st')));
  assert.ok(pills(cellOf(env.root, 'me-id')).includes(env.t.hand_up.replace('{order}', '2nd')));
  const rows = hook(env.root, 'people').querySelectorAll('[data-person]').map((row) => row.getAttribute('data-person'));
  assert.deepEqual(rows.slice(0, 2), ['ada-id', 'me-id'], 'hands up first, in order');
  assert.ok(ada);
});

test('a reaction rides the call\'s own channel and shows on your tile; one from Ada shows on hers', async () => {
  const env = await joinCall();
  const ada = sc(env).someoneJoins({ identity: 'ada-id', name: 'Ada' });
  await settle();
  await click(hook(env.root, 'react'));
  assert.equal(hook(env.root, 'reactions').hidden, false);
  await click(hook(env.root, 'reactions').querySelector('[data-reaction="clap"]'));
  const fast = sc(env).sent.filter((m) => m.type === 'usermessage' && m.kind === 'ocs-fast');
  assert.deepEqual(fast.at(-1).value, { channel: 'react', data: { id: 'clap' } });
  assert.equal(sent(env, 'react').length, 0, 'not through Spring');
  assert.ok(pills(cellOf(env.root, 'me-id')).includes(env.t.reactions.clap));
  sc(env).fastFrom(ada, { channel: 'react', data: { id: 'laugh' } });
  await settle();
  assert.ok(pills(cellOf(env.root, 'ada-id')).includes(env.t.reactions.laugh));
});

test('Speaker view puts one person large and the rest in a strip; Gallery puts them back', async () => {
  const env = await joinCall();
  sc(env).someoneJoins({ identity: 'ada-id', name: 'Ada' });
  await settle();
  await click(hook(env.root, 'view-speaker'));
  const grid = hook(env.root, 'cells');
  assert.ok(grid.classList.contains('ocs__grid--strip'));
  assert.ok(['ocs__grid--col2', 'ocs__grid--standard', 'cols-4'].every((name) => !grid.classList.contains(name)), 'the strip alone lays out the rest');
  const spotlight = hook(env.root, 'spotlight');
  assert.equal(spotlight.hidden, false);
  assert.equal(spotlight.querySelectorAll('figure.ocs__pane').length, 1);
  const large = spotlight.querySelector('figure.ocs__pane');
  assert.ok(large.classList.contains('ocs__pane--spotlight'), 'the large tile fits the screen with the strip and toolbar under it');
  assert.ok(grid.children.every((tile) => !tile.classList.contains('ocs__pane--spotlight')));
  await click(hook(env.root, 'view-gallery'));
  assert.ok(!grid.classList.contains('ocs__grid--strip'));
  assert.equal(hook(env.root, 'spotlight').hidden, true);
  assert.ok(!large.classList.contains('ocs__pane--spotlight'), 'back in the gallery, a tile like the others');
});

test('tiles that change places, and the speaker\'s tile, move with the kit, so their videos keep playing', async () => {
  const kit = fakeKit();
  const env = await joinCall({ motion: kit });
  sc(env).someoneJoins({ identity: 'cy-id', name: 'Cy' });
  await settle();
  sc(env).someoneJoins({ identity: 'ada-id', name: 'Ada' });
  await settle();
  const order = () => hook(env.root, 'cells').querySelectorAll('figure.ocs__pane').map((tile) => tile.getAttribute('data-identity'));
  assert.deepEqual(order(), ['ada-id', 'cy-id', 'me-id']);
  assert.ok(kit.log.includes('move cy-id') && kit.log.includes('move me-id'), 'the tiles already there moved with the kit');
  await click(hook(env.root, 'view-speaker'));
  const spot = hook(env.root, 'spotlight').querySelector('figure.ocs__pane').getAttribute('data-identity');
  assert.ok(kit.log.includes(`move into spotlight ${spot}`), 'the speaker\'s tile moved into the spotlight with the kit');
  kit.log.length = 0;
  await click(hook(env.root, 'view-gallery'));
  assert.ok(kit.log.includes(`move ${spot}`), 'and back into the grid with the kit');
  assert.deepEqual(order(), ['ada-id', 'cy-id', 'me-id']);
  assert.equal(hook(env.root, 'spotlight').querySelectorAll('figure.ocs__pane').length, 0);
});

test('M turns the mic off and on, and ? opens the keyboard sheet; keys in a text box are typing', async () => {
  const env = await joinCall();
  const press = (key, target = env.root.ownerDocument.body) => {
    const event = Object.assign(fakeEvent('keydown'), { key, target });
    env.root.ownerDocument.dispatchEvent(event);
  };
  const mic = hook(env.root, 'mic');
  assert.equal(mic.getAttribute('aria-pressed'), 'true');
  press('m');
  await settle();
  assert.equal(mic.getAttribute('aria-pressed'), 'false');
  const box = env.root.ownerDocument.createElement('textarea');
  press('m', box);
  await settle();
  assert.equal(mic.getAttribute('aria-pressed'), 'false', 'typing an m sends no shortcut');
  press('?');
  assert.ok(hook(env.root, 'shortcut-sheet').hasAttribute('open'));
});

test('in a call the browser tab says so, and the title comes back when it ends', async () => {
  const env = await open();
  const doc = env.root.ownerDocument;
  doc.title = 'Calls';
  await click(hook(env.root, 'join'));
  sc(env).list({ ...ME });
  await settle();
  assert.equal(doc.title, env.t.in_call_title.replace('{room}', 'Team Turing'));
  await click(hook(env.root, 'leave'));
  assert.equal(doc.title, 'Calls');
});
