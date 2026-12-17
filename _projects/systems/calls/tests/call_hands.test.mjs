// CallHands: raised hands in the order they went up, from the room's state; the Hand button and H
// send raise or lower on the hand channel; staff lower them all; one polite announcement per raise.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CallHands } from '../js/call-hands.js';
import { readStrings } from './helpers.mjs';

const t = readStrings().text;

function setUp(self = 'me-id') {
  const sent = [];
  const relay = { send: async (channel, payload) => { sent.push([channel, payload]); } };
  const announced = [];
  const hands = new CallHands({ relay, self, strings: readStrings(), announce: (text) => announced.push(text) });
  return { hands, sent, announced };
}

test('the order of raised hands reads 1st, 2nd, 3rd... in English ordinals', () => {
  const { hands } = setUp();
  hands.update(['ada-1', 'bo-2', 'cy-3', 'di-4']);
  const up = (order) => t.hand_up.replace('{order}', order);
  assert.equal(hands.labelFor('ada-1'), up('1st'));
  assert.equal(hands.labelFor('bo-2'), up('2nd'));
  assert.equal(hands.labelFor('cy-3'), up('3rd'));
  assert.equal(hands.labelFor('di-4'), up('4th'));
  assert.equal(hands.labelFor('ed-5'), null);
  assert.deepEqual([11, 12, 13, 21, 22, 23, 101].map((n) => CallHands.ordinal(t, n)), ['11th', '12th', '13th', '21st', '22nd', '23rd', '101st']);
  assert.equal(hands.position('cy-3'), 3);
  assert.deepEqual(hands.sortFirst([{ identity: 'x' }, { identity: 'bo-2' }, { identity: 'ada-1' }]).map((p) => p.identity), ['ada-1', 'bo-2', 'x']);
});

test('raising and lowering your own hand go on the hand channel; Lower all is one message', async () => {
  const { hands, sent } = setUp();
  assert.equal(hands.raised, false);
  await hands.toggle();
  hands.update(['me-id']);
  assert.equal(hands.raised, true);
  await hands.toggle();
  await hands.lowerFor('ada-1');
  await hands.lowerAll();
  assert.deepEqual(sent, [['hand', { action: 'raise' }], ['hand', { action: 'lower' }], ['hand', { action: 'lower', identity: 'ada-1' }], ['hand', { action: 'lower-all' }]]);
});

test('each new raise is announced once, politely, and never your own', () => {
  const { hands, announced } = setUp();
  const names = { 'ada-1': 'Ada', 'bo-2': 'Bo', 'me-id': 'Me' };
  hands.update(['ada-1'], names);
  hands.update(['ada-1'], names);
  hands.update(['ada-1', 'me-id', 'bo-2'], names);
  hands.update(['bo-2'], names);
  hands.update(['bo-2', 'ada-1'], names);
  assert.deepEqual(announced, [t.hand_raised.replace('{name}', 'Ada'), t.hand_raised.replace('{name}', 'Bo'), t.hand_raised.replace('{name}', 'Ada')]);
});
