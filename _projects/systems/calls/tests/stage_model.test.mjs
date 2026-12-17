// StageModel: the run of show's arithmetic, shared by the lineup panel, the presenter cue, the
// clicker and the room TV. Slot clocks against the server's time, over time, the warn minute, the
// last ten seconds, Next and Previous at the edges, the synced start and the finished readout.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { StageModel } from '../js/stage-model.js';

const at = (iso) => Date.parse(iso);
const START = '2026-12-16T18:00:00Z';
const slot = (overrides = {}) => ({
  v: 3,
  lineup: [
    { id: 's1', label: 'Team Comet', identity: 'ada', minutes: 4, topic: '/capstone/comet/' },
    { id: 's2', label: null, identity: 'niko', minutes: 3, topic: null },
    { id: 's3', label: 'Team Vega', identity: null, minutes: 2, topic: null },
  ],
  current: 0,
  startsAt: START,
  startedAt: START,
  endsAt: '2026-12-16T18:04:00Z',
  blank: false,
  feedback: null,
  finished: null,
  ...overrides,
});

test('a slot counts down in minutes and seconds, from the server\'s clock', () => {
  const clock = StageModel.clock('2026-12-16T18:04:00Z', at('2026-12-16T18:00:00Z'));
  assert.deepEqual(clock, { seconds: 240, over: false, warn: false, lastTen: false, text: '4:00' });
  assert.equal(StageModel.clock('2026-12-16T18:04:00Z', at('2026-12-16T18:01:47.600Z')).text, '2:13', 'part of a second left counts as a second');
  assert.equal(StageModel.clock('2026-12-16T18:20:00Z', at('2026-12-16T18:00:00Z')).text, '20:00');
});

test('the warn minute starts at 0:59 and the last ten seconds at 0:10', () => {
  const ends = '2026-12-16T18:04:00Z';
  assert.equal(StageModel.clock(ends, at('2026-12-16T18:03:00Z')).warn, false, '1:00 is not yet the warn minute');
  assert.equal(StageModel.clock(ends, at('2026-12-16T18:03:01Z')).warn, true);
  assert.equal(StageModel.clock(ends, at('2026-12-16T18:03:01Z')).text, '0:59');
  assert.equal(StageModel.clock(ends, at('2026-12-16T18:03:49Z')).lastTen, false);
  assert.equal(StageModel.clock(ends, at('2026-12-16T18:03:50Z')).lastTen, true);
});

test('at zero the slot runs over, counting up from +0:01', () => {
  const ends = '2026-12-16T18:04:00Z';
  assert.deepEqual(StageModel.clock(ends, at(ends)), { seconds: 1, over: true, warn: false, lastTen: false, text: '+0:01' });
  assert.equal(StageModel.clock(ends, at('2026-12-16T18:04:22.500Z')).text, '+0:23');
  assert.equal(StageModel.clock(ends, at('2026-12-16T18:06:05Z')).text, '+2:06');
});

test('a missing or broken end time is no clock at all', () => {
  assert.equal(StageModel.clock(null, Date.now()), null);
  assert.equal(StageModel.clock('soon', Date.now()), null);
});

test('the ring empties from 1 to 0 and the bar fills from 0 to 1 over the slot', () => {
  const started = '2026-12-16T18:00:00Z';
  const ends = '2026-12-16T18:04:00Z';
  assert.equal(StageModel.left(started, ends, at(started)), 1);
  assert.equal(StageModel.left(started, ends, at('2026-12-16T18:01:00Z')), 0.75);
  assert.equal(StageModel.left(started, ends, at('2026-12-16T18:09:00Z')), 0, 'over time stays empty');
  assert.equal(StageModel.left(started, ends, at('2026-12-16T17:59:00Z')), 1, 'a slot that hasn\'t begun is full');
  assert.equal(StageModel.elapsed(started, ends, at('2026-12-16T18:03:00Z')), 0.75);
});

test('the phase: building, a slot, the feedback gap, blank and finished', () => {
  const now = at('2026-12-16T18:01:00Z');
  assert.equal(StageModel.phase(null, now), 'none');
  assert.equal(StageModel.phase(slot({ current: -1, startsAt: null, startedAt: null, endsAt: null }), now), 'building');
  assert.equal(StageModel.phase(slot(), now), 'slot');
  assert.equal(StageModel.phase(slot({ blank: true }), now), 'blank');
  const gap = slot({ current: 1, feedback: { entry: 's1', from: '2026-12-16T18:00:50Z', until: '2026-12-16T18:01:20Z' }, startedAt: '2026-12-16T18:01:20Z' });
  assert.equal(StageModel.phase(gap, now), 'feedback');
  assert.equal(StageModel.phase(gap, at('2026-12-16T18:01:20Z')), 'slot', 'the QR goes when the next slot starts');
  const finished = { slots: 3, plannedSeconds: 540, ranSeconds: 600, from: '2026-12-16T18:10:00Z', until: '2026-12-16T18:11:00Z' };
  assert.equal(StageModel.phase(slot({ current: 3, startedAt: null, endsAt: null, finished }), now), 'finished');
});

test('who is on, who is next and the words for a slot with no label', () => {
  const stage = slot();
  const people = [{ identity: 'ada', name: 'Ada Lovelace' }, { identity: 'niko', name: 'Niko Tesla' }];
  assert.equal(StageModel.onNow(stage).id, 's1');
  assert.equal(StageModel.upNext(stage).id, 's2');
  assert.equal(StageModel.upNext(slot({ current: 2 })), null);
  assert.equal(StageModel.onNow(slot({ current: -1 })), null);
  assert.equal(StageModel.onNow(slot({ current: 3 })), null);
  assert.equal(StageModel.nameOf(stage.lineup[0], people, 'Presenter {n}', 0), 'Team Comet');
  assert.equal(StageModel.nameOf(stage.lineup[1], people, 'Presenter {n}', 1), 'Niko Tesla', 'a person added with no team name shows their name on laptops');
  assert.equal(StageModel.nameOf(stage.lineup[1], [], 'Presenter {n}', 1), 'Presenter 2', 'someone who left is their place in the lineup');
  assert.equal(StageModel.tvName({ label: null, position: 2 }, 'Presenter {n}'), 'Presenter 2', 'the TV never has a name');
  assert.equal(StageModel.tvName({ label: 'Team <b>Nova</b>', position: 1 }, 'Presenter {n}'), 'Team <b>Nova</b>');
});

test('the finished readout says how far over or under the plan the show ran', () => {
  const words = { over: '{n} min over', over_one: '1 min over', under: '{n} min under', under_one: '1 min under', on_time: 'Right on time' };
  const numbers = StageModel.finishedNumbers({ slots: 3, plannedSeconds: 540, ranSeconds: 660 });
  assert.deepEqual(numbers, { slots: 3, plannedMinutes: 9, ranMinutes: 11, difference: 2 });
  assert.equal(StageModel.differenceWords(numbers.difference, words), '2 min over');
  assert.equal(StageModel.differenceWords(-1, words), '1 min under');
  assert.equal(StageModel.differenceWords(-3, words), '3 min under');
  assert.equal(StageModel.differenceWords(0, words), 'Right on time');
  assert.equal(StageModel.finishedNumbers({ slots: 2, plannedSeconds: 240, ranSeconds: 265 }).difference, 0, 'under half a minute is on time');
  assert.equal(StageModel.finishedNumbers({ slots: 1, plannedSeconds: 60, ranSeconds: 31 }).ranMinutes, 1, 'minutes round to the nearest');
  assert.equal(StageModel.finishedNumbers(null), null);
});

test('minutes stay between 1 and 60', () => {
  assert.equal(StageModel.minutes(0), 1);
  assert.equal(StageModel.minutes(61), 60);
  assert.equal(StageModel.minutes(4.6), 5);
  assert.equal(StageModel.minutes('7'), 7);
  assert.equal(StageModel.minutes('lots', 5), 5, 'a value that isn\'t a number takes the default');
});

test('moving a slot up or down stops at the ends and keeps everything else', () => {
  const lineup = slot().lineup;
  assert.deepEqual(StageModel.move(lineup, 2, -1).map((entry) => entry.id), ['s1', 's3', 's2']);
  assert.deepEqual(StageModel.move(lineup, 0, -1).map((entry) => entry.id), ['s1', 's2', 's3'], 'the first can\'t go up');
  assert.deepEqual(StageModel.move(lineup, 2, 1).map((entry) => entry.id), ['s1', 's2', 's3'], 'the last can\'t go down');
  assert.deepEqual(lineup.map((entry) => entry.id), ['s1', 's2', 's3'], 'the lineup itself is untouched');
});

test('the lineup Spring takes: trimmed labels, bounded minutes, ids it gave, nothing else', () => {
  const body = StageModel.requests([
    { id: 's1', label: '  Team Comet ', identity: 'ada', minutes: 99, topic: '/capstone/comet/', extra: 'x' },
    { label: '', identity: 'niko', minutes: 3 },
    { id: 'local-7', label: 'Team Vega', identity: null, minutes: 2, topic: 'https://example.com/' },
  ]);
  assert.deepEqual(body, [
    { id: 's1', label: 'Team Comet', identity: 'ada', minutes: 60, topic: '/capstone/comet/' },
    { id: null, label: null, identity: 'niko', minutes: 3, topic: null },
    { id: 'local-7', label: 'Team Vega', identity: null, minutes: 2, topic: null },
  ]);
});

test('a slot\'s feedback page is a path on this site, or nothing', () => {
  assert.equal(StageModel.topic('/capstone/comet/'), '/capstone/comet/');
  assert.equal(StageModel.topic('/events/demo-day/'), '/events/demo-day/');
  ['https://example.com/', '//example.com/x', '/a/../b', 'javascript:alert(1)', '', null, `/${'x'.repeat(130)}`]
    .forEach((value) => assert.equal(StageModel.topic(value), null, String(value)));
});

test('a team\'s link gives its page without the #part, and only a path on this site', () => {
  assert.equal(StageModel.pageTopic('/capstone/comet/#team-room'), '/capstone/comet/');
  assert.equal(StageModel.pageTopic('/capstone/comet/'), '/capstone/comet/');
  ['https://example.com/#team-room', '#team-room', null, 42].forEach((value) => assert.equal(StageModel.pageTopic(value), null, String(value)));
});

test('a synced start: a moment waits for the server time every screen shares', () => {
  const offset = 2000; // this device runs two seconds behind the server
  assert.equal(StageModel.serverNow(offset, at('2026-12-16T18:00:00Z')), at('2026-12-16T18:00:02Z'));
  assert.equal(StageModel.waitFor('2026-12-16T18:00:06.500Z', offset, at('2026-12-16T18:00:00Z')), 4500);
  assert.equal(StageModel.waitFor('2026-12-16T17:59:00Z', offset, at('2026-12-16T18:00:00Z')), 0, 'a moment already past runs at once');
});

test('requests turn control characters in a label into spaces, as Spring refuses them', () => {
  const [entry] = StageModel.requests([{ label: 'Team\tComet\n', minutes: 3 }]);
  assert.equal(entry.label, 'Team Comet');
  assert.equal(StageModel.requests([{ label: `${'x'.repeat(70)}`, minutes: 3 }])[0].label.length, 60);
});
