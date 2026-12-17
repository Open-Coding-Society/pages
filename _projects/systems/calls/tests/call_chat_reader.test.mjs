// CallChatReader: a capstone team's chat read for a mentor hour (the last minutes, the questions
// still open, the last call), with Messages' RecordMarkers handed in the way the page hands it in.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { RecordMarkers } from '../../messages/js/record-markers.js';
import { CallChatReader } from '../js/call-chat-reader.js';
import { CallsApi, CallsApiError } from '../js/calls-api.js';
import { CONFIG, answer, scriptedFetch } from './helpers.mjs';
import { ESCAPED_XSS, GROUP_ID, XSS, quietChat, teamChat } from './mentor_hour_fixtures.mjs';

const read = (messages) => CallChatReader.fromMessages(messages, { groupId: GROUP_ID, RecordMarkers });

test('the newest minutes are the briefing\'s, read as text lines, markup kept as words', () => {
  const { minutes } = read(teamChat());
  assert.equal(minutes.id, '108');
  assert.equal(minutes.author, 'Ada Lovelace');
  assert.equal(minutes.at.toISOString(), '2026-12-09T16:17:00.000Z');
  assert.deepEqual(minutes.lines, [
    { label: 'Wins', text: 'Demo order set' },
    { label: 'Next steps', text: 'Write the pitch' },
    { label: 'Next steps', text: XSS },
  ]);
});

test('a question stays open until a later [[ask:answered]] names it; the oldest open one comes first', () => {
  const { asks } = read(teamChat());
  assert.deepEqual(asks.map((ask) => ask.id), ['105', '110', '111']);
  assert.deepEqual(asks[0], { id: '105', text: 'Should RSVPs live in Flask?', author: 'Grace Hopper', at: new Date('2026-12-04T18:00:00Z') });
  // The team's words are text: an escaped tag reads as the characters typed.
  assert.equal(asks[2].text, `${XSS} what does this do?`);
});

test('the last call is the newest end of this group\'s room; another group\'s call is left out', () => {
  const { lastCall } = read(teamChat());
  assert.equal(lastCall.roomId, 7);
  assert.equal(lastCall.purpose, 'board');
  assert.equal(lastCall.startedAt.toISOString(), '2026-12-09T16:00:00.000Z');
  assert.equal(lastCall.endedAt.toISOString(), '2026-12-09T16:18:00.000Z');
  assert.equal(lastCall.count, 4); // three named, one more Spring left out
});

test('kinds the briefing doesn\'t use, plain messages and broken records change nothing', () => {
  const noise = [
    ...teamChat(),
    { id: '300', author: 'X', message: '[[ask:answered|not an id!]] nope', date: '2026-12-12T10:00:00Z' },
    { id: '301', author: 'X', message: '[[minutes]]', date: '2026-12-12T10:01:00Z' },
    { id: '302', author: 'X', message: '[[call:ended|7|GROUP|12|garbage]]', date: '2026-12-12T10:02:00Z' },
    { id: '303', author: 'X', message: null, date: '2026-12-12T10:03:00Z' },
    null,
  ];
  const { minutes, asks, lastCall } = read(noise);
  assert.equal(minutes.id, '108', 'an empty [[minutes]] is not the newest minutes');
  assert.equal(asks.length, 3);
  assert.equal(lastCall.endedAt.toISOString(), '2026-12-09T16:18:00.000Z');
});

test('the sequence is read in time order, whatever order it arrives in', () => {
  const shuffled = [...teamChat()].reverse();
  const { minutes, asks, lastCall } = read(shuffled);
  assert.equal(minutes.id, '108');
  assert.deepEqual(asks.map((ask) => ask.id), ['105', '110', '111']);
  assert.equal(lastCall.endedAt.toISOString(), '2026-12-09T16:18:00.000Z');
});

test('a team with no records yet has no minutes, no questions and no last call', () => {
  assert.deepEqual(read(quietChat()), { minutes: null, asks: [], lastCall: null });
  assert.deepEqual(read([]), { minutes: null, asks: [], lastCall: null });
  assert.deepEqual(read(undefined), { minutes: null, asks: [], lastCall: null });
});

test('read() asks Spring for the group\'s chat once and reads it', async () => {
  const { fetch, calls } = scriptedFetch(CONFIG.javaURI, () => answer(200, teamChat()));
  const api = new CallsApi({ javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, fetch });
  const briefing = await CallChatReader.read(api, { groupId: GROUP_ID, RecordMarkers });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].url, `${CONFIG.javaURI}/api/groups/chat/12/messages`);
  assert.equal(calls[0].init.credentials, 'include');
  assert.equal(briefing.minutes.id, '108');
});

test('read() passes Spring\'s refusal on, and refuses a group id that isn\'t one', async () => {
  const { fetch } = scriptedFetch(CONFIG.javaURI, () => answer(403, { reason: 'NOT_A_MEMBER' }));
  const api = new CallsApi({ javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, fetch });
  await assert.rejects(CallChatReader.read(api, { groupId: GROUP_ID, RecordMarkers }), (error) => error instanceof CallsApiError && error.reason === 'NOT_A_MEMBER');
  await assert.rejects(CallChatReader.read(api, { groupId: '12; drop', RecordMarkers }), TypeError);
  await assert.rejects(CallChatReader.read(api, { groupId: GROUP_ID, RecordMarkers: null }), TypeError);
});

test('the fixture\'s escaped markup is the composer\'s, so the reader is what turns it into words', () => {
  assert.ok(teamChat().some((message) => message.message.includes(ESCAPED_XSS)));
});
