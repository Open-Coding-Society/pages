import assert from 'node:assert/strict';
import test from 'node:test';
import { addDays, addMonths, datedList, localDay, monthOf, monthWeeks, openingMonth, splitByDue } from '../js/due-weeks.js';

/** Runs `work` as if the computer were in another time zone. Node reads TZ again each time it is set. */
function inZone(zone, work) {
  const before = process.env.TZ;
  process.env.TZ = zone;
  try {
    return work();
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
}
const ZONES = ['UTC', 'America/Los_Angeles', 'Asia/Kolkata', 'Pacific/Kiritimati', 'Pacific/Pago_Pago', 'America/Sao_Paulo', 'Australia/Lord_Howe'];
const due = (id, due_at) => ({ id, due_at });
const ids = (days) => days.map(({ day, items }) => [day, items.map(({ id }) => id)]);

test('a due time lands on the reader’s own day, not the server’s', () => {
  const night = '2027-01-11T07:59:00Z'; // 11:59 PM on Sunday in San Diego
  assert.equal(inZone('America/Los_Angeles', () => localDay(night)), '2027-01-10');
  assert.equal(inZone('UTC', () => localDay(night)), '2027-01-11');
  assert.equal(inZone('America/Los_Angeles', () => localDay('2026-07-01T06:59:00Z')), '2026-06-30', 'in summer time');
  assert.equal(inZone('America/Los_Angeles', () => localDay('2026-07-01T07:59:00Z')), '2026-07-01', 'in summer time');
});

test('a Date works as well as a text, and no readable time is no day', () => {
  assert.equal(localDay(new Date(2026, 11, 25, 13)), '2026-12-25');
  for (const none of [null, undefined, '', 'soon']) assert.equal(localDay(none), null);
});

test('a month is whole weeks from Sunday with no day missing or twice, in every zone and every month', () => {
  for (const zone of ZONES) {
    inZone(zone, () => {
      for (let month = '2024-01'; month < '2028-01'; month = addMonths(month, 1)) {
        const weeks = monthWeeks(month);
        const days = weeks.flat();
        assert.ok(weeks.every((week) => week.length === 7));
        assert.equal(new Date(`${days[0]}T00:00:00Z`).getUTCDay(), 0, `${month} starts on a Sunday`);
        days.slice(1).forEach((day, index) => assert.equal(day, addDays(days[index], 1)));
        const [year, number] = month.split('-').map(Number);
        assert.equal(days.filter((day) => monthOf(day) === month).length, new Date(Date.UTC(year, number, 0)).getUTCDate(), `${zone} ${month}`);
        assert.ok(monthOf(weeks[0][6]) === month && monthOf(weeks.at(-1)[0]) === month, 'no week without a day of the month');
      }
    });
  }
});

test('winter break and the new year are ordinary weeks', () => {
  assert.deepEqual(monthWeeks('2026-12').at(-1), ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  assert.deepEqual(monthWeeks('2027-01')[0], monthWeeks('2026-12').at(-1));
  assert.equal(monthWeeks('2026-02').length, 4, 'February 2026 is exactly four weeks');
});

test('months and days step over year ends and leap days', () => {
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(addMonths('2026-01', -1), '2025-12');
  assert.equal(addMonths('2026-03', -27), '2023-12');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2027-01-01', -1), '2026-12-31');
});

test('weekends, breaks and both clock changes each keep their own day', () => {
  inZone('America/Los_Angeles', () => {
    const items = [
      due('undated', null),
      due('break', '2026-12-29T07:59:00Z'),
      due('sunday', '2026-12-21T07:59:00Z'),
      due('saturday', '2026-12-20T07:59:00Z'),
      due('clocks forward', '2027-03-15T06:59:00Z'), // Sunday, March 14, 11:59 PM
      due('clocks back', '2026-11-02T07:59:00Z'), // Sunday, November 1, 11:59 PM
      due('unreadable', 'soon'),
    ];
    const { days, undated } = splitByDue(items);
    assert.deepEqual(ids(days), [
      ['2026-11-01', ['clocks back']], ['2026-12-19', ['saturday']], ['2026-12-20', ['sunday']],
      ['2026-12-28', ['break']], ['2027-03-14', ['clocks forward']],
    ]);
    assert.deepEqual(undated.map(({ id }) => id), ['undated', 'unreadable'], 'nothing is dropped');
    for (const { day } of days) assert.ok(monthWeeks(monthOf(day)).flat().includes(day));
  });
});

test('several on one day are together, by time', () => {
  inZone('UTC', () => {
    const { days } = splitByDue([due('late', '2027-01-08T23:00:00Z'), due('early', '2027-01-08T08:00:00Z'), due('also early', '2027-01-08T08:00:00Z')]);
    assert.deepEqual(ids(days), [['2027-01-08', ['early', 'also early', 'late']]]);
  });
});

test('the list runs from today on, then back from yesterday', () => {
  const days = ['2026-12-20', '2026-12-24', '2026-12-25', '2027-01-08'].map((day) => ({ day, items: [] }));
  const { ahead, earlier } = datedList(days, '2026-12-25');
  assert.deepEqual(ahead.map(({ day }) => day), ['2026-12-25', '2027-01-08']);
  assert.deepEqual(earlier.map(({ day }) => day), ['2026-12-24', '2026-12-20']);
  assert.equal(days[0].day, '2026-12-20', 'the days given stay in order');
});

test('it opens on the month of the next thing due, or of today', () => {
  const days = [{ day: '2026-11-30', items: [] }, { day: '2027-02-01', items: [] }];
  assert.equal(openingMonth(days, '2026-12-25'), '2027-02');
  assert.equal(openingMonth(days, '2027-03-01'), '2027-03');
  assert.equal(openingMonth([], '2026-12-25'), '2026-12');
});
