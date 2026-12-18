import test from 'node:test';
import assert from 'node:assert/strict';
import { buildJourneyRecord, journeyRecordMarkdown } from '../js/journey-record.js';

function rows(record, title) {
  return Object.fromEntries(record.sections.find(section => section.title === title).rows
    .map(row => [row.name, row.result]));
}

test('a new student has a record with nothing passed and nothing marked failed', () => {
  const record = buildJourneyRecord({ gameProfile: null, unlocked: [], scores: [] });
  assert.equal(record.passed, 0);
  assert.equal(record.total, 13); // 3 unlock games + 3 Forge/World checks + 7 Toolchain stations
  assert.deepEqual(rows(record, 'Unlock games'), {
    'Identity Forge': 'Not yet unlocked',
    'Toolchain Trail': 'Not yet unlocked',
    'Wayfinding World': 'Not yet unlocked',
  });
  assert.equal(rows(record, 'Stations')['Terminal Town Gate'], 'Not yet passed');
  assert.equal(rows(record, 'Level progress')['Identity Forge'], 'No progress saved');
  const results = record.sections.flatMap(section => section.rows.map(row => row.result));
  assert.ok(results.every(result => !/fail/i.test(result)));
});

test('partial progress shows unlocks, passed stations and level percentages', () => {
  const record = buildJourneyRecord({
    gameProfile: {
      onboarding_unlock_identity_forge: true,
      game_profile: {
        'identity-forge': { progress: { identityUnlocked: true, avatarSelected: true } },
        'toolchain-trail': { progress: { stations: { 'terminal-town-gate': 'complete', 'build-bridge': 'active' } } },
      },
    },
    unlocked: ['identity-forge', 'toolchain-trail'],
    scores: [
      { levelKey: 'identity-forge', percentComplete: 100, finished: true },
      { levelKey: 'toolchain-trail', percentComplete: 42.6, finished: false },
      { levelKey: 'some-future-level', percentComplete: 10, finished: false },
    ],
  });
  assert.equal(rows(record, 'Unlock games')['Toolchain Trail'], 'Unlocked');
  assert.equal(rows(record, 'Unlock games')['Wayfinding World'], 'Not yet unlocked');
  assert.equal(rows(record, 'Stations')['Avatar Forge'], 'Passed');
  assert.equal(rows(record, 'Stations')['Terminal Town Gate'], 'Passed');
  assert.equal(rows(record, 'Stations')['Build Bridge'], 'Not yet passed');
  assert.equal(rows(record, 'Level progress')['Identity Forge'], 'Finished');
  assert.equal(rows(record, 'Level progress')['Toolchain Trail'], '43% complete');
  assert.equal(rows(record, 'Level progress')['AI Review Challenge'], 'No progress saved');
  assert.equal(record.passed, 5);
});

test('the record lists only games, never the builders', () => {
  const record = buildJourneyRecord();
  const names = record.sections.flatMap(section => section.rows.map(row => row.name));
  assert.ok(!names.includes('Game Workbench'));
  assert.ok(!names.includes('UI Builder'));
});

test('bad saved data stops with a clear message instead of a wrong record', () => {
  assert.throws(() => buildJourneyRecord({ gameProfile: [], unlocked: [], scores: [] }), /game profile/);
  assert.throws(() => buildJourneyRecord({ gameProfile: null, unlocked: 'identity-forge', scores: [] }), /Unlocked/);
  assert.throws(() => buildJourneyRecord({ gameProfile: null, unlocked: [], scores: {} }), /scores/);
  assert.throws(() => buildJourneyRecord({ scores: [{ percentComplete: 50 }] }), /levelKey/);
  assert.throws(() => buildJourneyRecord({ scores: [{ levelKey: 'identity-forge', percentComplete: 140 }] }),
    /identity-forge.*0 to 100/);
});

test('the Markdown record is a readable, repeatable file for the grader', () => {
  const record = buildJourneyRecord({ unlocked: ['identity-forge'] });
  const markdown = journeyRecordMarkdown(record, '2026-12-10');
  assert.equal(markdown, journeyRecordMarkdown(record, '2026-12-10'));
  assert.match(markdown, /^# Onboarding Journey Record\n/);
  assert.match(markdown, /Recorded 2026-12-10/);
  assert.match(markdown, /Passed 1 of 13 unlocks and stations\./);
  assert.match(markdown, /## Unlock games\n\n\| Item \| Result \|\n\| :--- \| :--- \|\n\| Identity Forge \| Unlocked \|/);
  assert.match(markdown, /## Level progress/);
  assert.ok(markdown.endsWith('\n'));
});

test('table cells cannot break the Markdown table', () => {
  const markdown = journeyRecordMarkdown({
    sections: [{ title: 'Test', rows: [{ name: 'a | b', result: 'ok' }] }], passed: 0, total: 0,
  }, '2026-12-10');
  assert.match(markdown, /\| a \\\| b \| ok \|/);
});

test('the Markdown record needs a record and a date', () => {
  assert.throws(() => journeyRecordMarkdown(null, '2026-12-10'), /record/);
  assert.throws(() => journeyRecordMarkdown(buildJourneyRecord(), ''), /date/);
});
