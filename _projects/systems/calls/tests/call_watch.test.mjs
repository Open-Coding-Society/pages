// The room display's connection (js/call-watch.js) on a fake Galène: it joins with Spring's
// watch-only pass, asks only for shared screens, sends nothing else, and shows a share only once a
// moderator picks it (Spring marks that person onDisplay in the room's people).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { settle } from '../../messages/tests/fake-dom.mjs';
import { CallWatch } from '../js/call-watch.js';
import { createFakeGalene } from './fake-galene.mjs';

async function watching({ failures } = {}) {
  const kit = createFakeGalene({ failures, identity: 'display-id' });
  const events = [];
  const watch = new CallWatch({ ServerConnection: kit.ServerConnection, onChange: (event) => events.push(event) });
  await watch.connect('ws://localhost:8443/ws', 'ocs/call-7', 'watch-pass');
  const sc = kit.galene.connections.at(-1);
  await settle();
  return { ...kit, sc, watch, events };
}

// Spring marks whose share is on the display (CallDirectory's onDisplay) and Galène hands it on.
const pick = (sc, identity) => sc.list(Object.fromEntries(Object.entries(sc.people)
  .map(([who, entry]) => [who, { ...entry, onDisplay: who === identity }])));

const sharing = (sc, identity, name = identity) => {
  const id = sc.someoneJoins({ identity, name, camera: false, microphone: false });
  return { id, share: sc.offer(id, 'screenshare', ['video', 'audio']) };
};

test('a room display joins with its pass and asks Galène for shared screens only', async () => {
  const { sc } = await watching();
  assert.deepEqual(sc.sent, [
    { type: 'join', kind: 'join', group: 'ocs/call-7', username: undefined, data: undefined, token: 'watch-pass' },
    { type: 'request', request: { screenshare: ['video', 'audio'] } },
  ]);
});

test('nothing is on the display until a moderator picks a share', async () => {
  const { sc, watch } = await watching();
  const { share } = sharing(sc, 'ada-id', 'Ada');
  await settle();
  assert.equal(watch.shown(), null);
  pick(sc, 'ada-id');
  assert.deepEqual(watch.shown(), { identity: 'ada-id', name: 'Ada', stream: share.stream });
});

test('the pick moves from one share to another, and off', async () => {
  const { sc, watch } = await watching();
  sharing(sc, 'ada-id', 'Ada');
  const grace = sharing(sc, 'grace-id', 'Grace');
  pick(sc, 'ada-id');
  pick(sc, 'grace-id');
  assert.deepEqual(watch.shown(), { identity: 'grace-id', name: 'Grace', stream: grace.share.stream });
  pick(sc, null);
  assert.equal(watch.shown(), null);
});

test('a picked person who stops sharing leaves the display empty until they share again', async () => {
  const { sc, watch } = await watching();
  const { id, share } = sharing(sc, 'ada-id', 'Ada');
  pick(sc, 'ada-id');
  share.close();
  assert.equal(watch.shown(), null);
  const again = sc.offer(id, 'screenshare', ['video']);
  assert.equal(watch.shown().stream, again.stream);
});

test('a camera never reaches the display, even of the person picked', async () => {
  const { sc, watch } = await watching();
  // Galène sends only what was asked for; this stands in for one that sent more.
  sc.someoneJoins({ identity: 'ada-id', name: 'Ada' });
  pick(sc, 'ada-id');
  assert.equal(watch.shown(), null);
});

test('every change to the room or its streams tells the page to look again', async () => {
  const { sc, watch, events } = await watching();
  const before = events.length;
  const { share } = sharing(sc, 'ada-id', 'Ada');
  pick(sc, 'ada-id');
  share.close();
  assert.ok(events.length - before >= 3);
  assert.ok(events.slice(before).every((event) => event.type === 'screen'));
  assert.equal(watch.shown(), null);
});

test('Spring sending the display out says why: the call ended, or come again', async () => {
  for (const [why, expected] of [
    ['ENDED', { type: 'disconnected', reason: 'ended', why: 'ENDED' }],
    ['REJOIN', { type: 'disconnected', reason: 'lost', why: 'REJOIN' }],
  ]) {
    const { sc, watch, events } = await watching();
    sc.kick(why);
    await settle();
    assert.deepEqual(events.at(-1), expected, why);
    assert.equal(watch.shown(), null);
  }
});

test('only an operator\'s message counts as a reason', async () => {
  const { sc, events } = await watching();
  sc.kick('ENDED', { privileged: false });
  await settle();
  assert.deepEqual(events.at(-1), { type: 'disconnected', reason: 'lost', why: null });
});

test('the network dropping, and the page leaving, each end the watch once', async () => {
  const dropped = await watching();
  dropped.sc.drop();
  await settle();
  assert.deepEqual(dropped.events.filter((event) => event.type === 'disconnected'), [{ type: 'disconnected', reason: 'lost', why: null }]);

  const left = await watching();
  left.watch.disconnect();
  left.watch.disconnect();
  await settle();
  assert.deepEqual(left.events.filter((event) => event.type === 'disconnected'), [{ type: 'disconnected', reason: 'left', why: null }]);
  assert.equal(left.sc.closes, 1);
});

test('a pass Galène refuses, or a server it can\'t reach, rejects the connect', async () => {
  for (const failures of [{ join: 'not authorised' }, { connect: true }]) {
    const kit = createFakeGalene({ failures });
    const events = [];
    const watch = new CallWatch({ ServerConnection: kit.ServerConnection, onChange: (event) => events.push(event) });
    await assert.rejects(watch.connect('ws://localhost:8443/ws', 'ocs/call-7', 'watch-pass'), Error, JSON.stringify(failures));
    await settle();
    assert.deepEqual(events, [], 'a join that never happened is no disconnect');
    assert.equal(watch.shown(), null);
  }
});
