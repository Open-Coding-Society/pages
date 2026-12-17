// BroadcastModel: what the console, the TV and the station read from Spring's answers, with no DOM:
// which sources work here, whether Go live is ready and why not, the countdown to the server's
// startsAt, Cancel's window, each screen's state and the station's request states.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { BroadcastModel } from '../js/broadcast-model.js';
import { readRegistry } from './helpers.mjs';

const words = JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e', 'puts JSON.generate(YAML.load_file(ARGV[0]))',
  fileURLToPath(new URL('../data/broadcasts.yml', import.meta.url))], { encoding: 'utf8' }));
const LIMITS = { titleLength: 40, cardLength: 90, maxLive: 4, maxMinutes: 60, cancelBeforeSeconds: 2 };
const GALENE_SOURCES = { CARD: { available: true, reason: null }, SCREEN: { available: true, reason: null }, CAMERA: { available: true, reason: null }, ENCODER: { available: false, reason: 'INGEST_OFF' } };
const MESH_SOURCES = { CARD: { available: true, reason: null }, SCREEN: { available: false, reason: 'MEDIA_UNAVAILABLE' }, CAMERA: { available: false, reason: 'MEDIA_UNAVAILABLE' }, ENCODER: { available: false, reason: 'MEDIA_UNAVAILABLE' } };

const T0 = Date.parse('2026-12-16T18:00:00Z');
const at = (ms) => new Date(T0 + ms).toISOString();

test('the four sources come in order, each saying whether it works here and why not', () => {
  assert.deepEqual(BroadcastModel.sources({ sources: GALENE_SOURCES }, words).map((s) => [s.kind, s.available, s.line]), [
    ['CARD', true, words.text.card_line],
    ['SCREEN', true, words.text.screen_line],
    ['CAMERA', true, words.text.camera_line],
    ['ENCODER', false, words.text.encoder_off],
  ]);
  assert.deepEqual(BroadcastModel.sources({ sources: MESH_SOURCES }, words).map((s) => [s.kind, s.available, s.line]), [
    ['CARD', true, words.text.card_line],
    ['SCREEN', false, words.text.needs_media_server],
    ['CAMERA', false, words.text.needs_media_server],
    ['ENCODER', false, words.text.needs_media_server],
  ]);
  // A Spring that left a source out, or sent nothing, offers nothing but what it named.
  assert.deepEqual(BroadcastModel.sources({}, words).map((s) => s.available), [false, false, false, false]);
});

test('only screen, camera and encoder carry media and need the release box', () => {
  assert.deepEqual(BroadcastModel.KINDS, ['CARD', 'SCREEN', 'CAMERA', 'ENCODER']);
  assert.deepEqual(BroadcastModel.KINDS.map((kind) => BroadcastModel.needsReleases(kind)), [false, true, true, true]);
  assert.equal(BroadcastModel.needsReleases('RADIO'), false);
});

test('a card needs a title, and both lines keep to Spring\'s limits, counted the way Spring counts', () => {
  assert.deepEqual(BroadcastModel.cardIssues({ title: '  ', body: '' }, LIMITS), { title: 'needs_title', body: null });
  assert.deepEqual(BroadcastModel.cardIssues({ title: 'Assembly moved to 10:30', body: 'Go straight to the gym after second period.' }, LIMITS), { title: null, body: null });
  assert.deepEqual(BroadcastModel.cardIssues({ title: 'x'.repeat(41), body: 'y'.repeat(91) }, LIMITS), { title: 'too_long', body: 'too_long' });
  // Spring strips the ends before it counts, so trailing spaces never push a line over.
  assert.deepEqual(BroadcastModel.cardIssues({ title: `${'x'.repeat(40)}   `, body: ` ${'y'.repeat(90)} ` }, LIMITS), { title: null, body: null });
  assert.equal(BroadcastModel.count('  27 characters, then more  ', LIMITS.titleLength), '24/40');
});

test('Go live says the first thing missing, and nothing once everything is ready', () => {
  const ready = { kind: 'CARD', source: { available: true }, card: { title: 'Assembly at 10', body: '' }, screens: [1], releases: false, captured: false, busy: false };
  assert.equal(BroadcastModel.whyNot(ready, LIMITS), null);
  assert.equal(BroadcastModel.whyNot({ ...ready, source: { available: false } }, LIMITS), 'why_not_available');
  assert.equal(BroadcastModel.whyNot({ ...ready, card: { title: '', body: '' } }, LIMITS), 'why_not_title');
  assert.equal(BroadcastModel.whyNot({ ...ready, card: { title: 'ok', body: 'y'.repeat(91) } }, LIMITS), 'why_not_long');
  assert.equal(BroadcastModel.whyNot({ ...ready, screens: [] }, LIMITS), 'why_not_screens');
  assert.equal(BroadcastModel.whyNot({ ...ready, busy: true }, LIMITS), 'why_not_busy');
  const camera = { ...ready, kind: 'CAMERA', card: { title: 'Assembly', body: '' }, captured: true };
  assert.equal(BroadcastModel.whyNot(camera, LIMITS), 'why_not_releases', 'a camera waits for the release box');
  assert.equal(BroadcastModel.whyNot({ ...camera, releases: true }, LIMITS), null);
  assert.equal(BroadcastModel.whyNot({ ...camera, releases: true, captured: false }, LIMITS), 'why_not_source', 'a camera that isn\'t on yet');
  const encoder = { ...ready, kind: 'ENCODER', card: { title: 'Assembly', body: '' }, releases: true };
  assert.equal(BroadcastModel.whyNot(encoder, LIMITS), null, 'an encoder starts streaming after Go live');
});

test('the countdown runs to the server\'s startsAt, whatever this clock says', () => {
  const broadcast = { startsAt: at(6500), cancelUntil: at(4500), endsAt: at(6500 + 3600000), state: 'COUNTING' };
  // This laptop's clock runs 3 s behind the server: offset +3000.
  assert.equal(BroadcastModel.secondsLeft(broadcast.startsAt, 3000, T0 - 3000), 7);
  assert.equal(BroadcastModel.secondsLeft(broadcast.startsAt, 0, T0 + 5600), 1);
  assert.equal(BroadcastModel.secondsLeft(broadcast.startsAt, 0, T0 + 6600), 0);
  assert.equal(BroadcastModel.phase(broadcast, 0, T0), 'counting');
  assert.equal(BroadcastModel.canCancel(broadcast, 0, T0 + 4400), true);
  assert.equal(BroadcastModel.canCancel(broadcast, 0, T0 + 4500), false, 'Cancel goes 2 s before the beat');
  assert.equal(BroadcastModel.phase(broadcast, 0, T0 + 4600), 'locked');
  assert.equal(BroadcastModel.phase(broadcast, 0, T0 + 6500), 'live');
  assert.equal(BroadcastModel.phase({ ...broadcast, state: 'ENDED' }, 0, T0 + 7000), 'ended');
  assert.equal(BroadcastModel.phase({ ...broadcast, state: 'CANCELLED' }, 0, T0 + 1000), 'ended');
  assert.equal(BroadcastModel.elapsed(broadcast.startsAt, 0, T0 + 6500 + 754000), '12:34');
  assert.equal(BroadcastModel.elapsed(broadcast.startsAt, 0, T0 + 6500 + 3723000), '1:02:03');
  assert.equal(BroadcastModel.elapsed(broadcast.startsAt, 0, T0), '0:00');
});

test('each screen\'s state reads as words, with sound off said only where it matters', () => {
  const time = (iso) => new Date(iso).toISOString().slice(11, 16);
  const rows = BroadcastModel.screenRows({
    screens: [
      { id: 1, name: 'Room 101 TV', room: 'CSA', state: 'SHOWING', offlineSince: null, soundBlocked: true },
      { id: 2, name: 'Hallway', room: 'Front office', state: 'STARTING', offlineSince: null, soundBlocked: false },
      { id: 3, name: 'Library', room: 'Library', state: 'OFFLINE', offlineSince: '2026-12-16T17:02:00Z', soundBlocked: false },
    ],
  }, words, time);
  assert.deepEqual(rows.map((row) => [row.id, row.label, row.tone, row.sound]), [
    [1, words.text.showing, 'good', words.text.sound_off],
    [2, words.text.starting_state, 'warn', null],
    [3, 'Offline since 17:02', 'bad', null],
  ]);
  assert.equal(BroadcastModel.showingLine({ showing: 1, screens: [{}, {}] }, words), '1 of 2 showing');
});

test('an ended broadcast says how many screens showed it', () => {
  assert.equal(BroadcastModel.endedLine({ showing: 14, endedBecause: 'ENDED' }, words), 'Broadcast ended on 14 screens');
  assert.equal(BroadcastModel.endedLine({ showing: 1, endedBecause: 'ENDED' }, words), words.text.ended_on_one);
  assert.equal(BroadcastModel.endedLine({ showing: 0, endedBecause: 'ENDED' }, words), words.text.ended_on_none);
  assert.equal(BroadcastModel.endedLine({ showing: 0, endedBecause: 'CANCELLED' }, words), words.text.cancelled);
  assert.equal(BroadcastModel.endedLine({ showing: 3, endedBecause: 'SOURCE_GONE' }, words), words.text.ended_source);
  assert.equal(BroadcastModel.endedLine({ showing: 3, endedBecause: 'TIME_UP' }, words, { maxMinutes: 60 }), 'The broadcast reached its 60-minute limit and ended.');
});

test('the TV band names a role, never a person', () => {
  assert.equal(BroadcastModel.band({ band: 'TEACHER' }, words), `${words.text.on_air} · ${words.text.band_teacher}`);
  assert.equal(BroadcastModel.band({ band: 'STUDENT' }, words), `${words.text.on_air} · ${words.text.band_student}`);
  assert.equal(BroadcastModel.band({ band: 'TEACHER', fromName: 'Mort' }, words).includes('Mort'), false);
});

test('screens group by room, rooms in name order, and the chosen ones stay chosen across answers', () => {
  const screens = [
    { id: 3, name: 'Library', room: 'Library', online: true },
    { id: 1, name: 'Room 101 TV', room: 'CSA', online: true },
    { id: 2, name: 'Back wall', room: 'CSA', online: false, offlineSince: '2026-12-16T17:02:00Z' },
  ];
  assert.deepEqual(BroadcastModel.byRoom(screens).map((group) => [group.room, group.screens.map((s) => s.id)]), [['CSA', [1, 2]], ['Library', [3]]]);
  assert.deepEqual(BroadcastModel.keepChosen(new Set([1, 9]), screens), new Set([1]), 'a screen that was unpaired drops out');
  assert.deepEqual(BroadcastModel.keepChosen(null, screens), new Set([1, 3]), 'the first answer chooses every screen that is online');
});

test('a station request\'s state has a tone and the student\'s line', () => {
  assert.deepEqual(['WAITING', 'APPROVED', 'LIVE', 'DECLINED', 'CANCELLED', 'ENDED'].map((state) => BroadcastModel.requestTone(state)),
    ['warn', 'good', 'good', 'bad', 'neutral', 'neutral']);
  const station = readRegistry().call_panels.find((item) => item.id === 'station').entry;
  assert.equal(BroadcastModel.requestLine('LIVE', station), station.text.station_live);
  assert.equal(BroadcastModel.requestLine('NOPE', station), station.text.station_waiting);
});

test('a refusal becomes its reason code, or NETWORK when nothing answered', () => {
  assert.equal(BroadcastModel.reasonOf({ status: 400, reason: 'RELEASES_REQUIRED' }), 'RELEASES_REQUIRED');
  assert.equal(BroadcastModel.reasonOf({ status: 0, reason: 'NETWORK' }), 'NETWORK');
  assert.equal(BroadcastModel.reasonOf(new Error('boom')), 'NETWORK');
});

test('a live broadcast reads as whose it is and the rooms it is on, three rooms at most', () => {
  const screens = (...rooms) => rooms.map((room, index) => ({ id: index + 1, name: 'TV', room }));
  assert.equal(BroadcastModel.whereLine({ band: 'TEACHER', mine: false, screens: screens('Cafeteria') }, words), `${words.text.band_teacher} · Cafeteria`);
  assert.equal(BroadcastModel.whereLine({ band: 'STUDENT', mine: false, screens: screens('Gym', 'Library') }, words), `${words.text.band_student} · Gym, Library`);
  // Yours, whatever its band; a room with two TVs counts once.
  assert.equal(BroadcastModel.whereLine({ band: 'TEACHER', mine: true, screens: screens('Room 101', 'Room 101', 'Room 104') }, words), `${words.text.live_by_you} · Room 101, Room 104`);
  assert.equal(BroadcastModel.whereLine({ band: 'TEACHER', mine: false, screens: screens('A', 'B', 'C', 'D', 'E') }, words),
    `${words.text.band_teacher} · A, B, C ${words.text.more_rooms.replace('{count}', '2')}`);
  assert.equal(BroadcastModel.whereLine({ band: 'TEACHER', mine: false, screens: [] }, words), words.text.band_teacher);
});
