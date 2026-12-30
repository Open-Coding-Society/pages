// The calendar page's .ics download (CalendarExport.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CalendarExport } from '../js/CalendarExport.js';

const now = new Date('2026-12-29T18:05:09Z');
const event = (changes = {}) => ({
  id: '12', title: 'Sprint review', start: new Date(2026, 11, 31), extendedProps: { description: 'Bring notes', period: 'CSA' }, ...changes,
});
const unfold = (ics) => ics.replace(/\r\n /g, '');

test('an event is an all-day entry that ends the next day, across a year end', () => {
  const ics = CalendarExport.toIcs([event()], now);
  assert.match(ics, /^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n/);
  assert.match(ics, /\r\nEND:VCALENDAR\r\n$/);
  for (const line of ['UID:event-12@calendar.opencodingsociety.com', 'DTSTAMP:20261229T180509Z', 'DTSTART;VALUE=DATE:20261231',
    'DTEND;VALUE=DATE:20270101', 'SUMMARY:Sprint review', 'DESCRIPTION:Bring notes', 'CATEGORIES:CSA']) {
    assert.ok(ics.includes(`\r\n${line}\r\n`), line);
  }
});

test('the same event keeps its UID, and a break with the same id has another', () => {
  assert.equal(CalendarExport.uid(event()), CalendarExport.uid(event({ title: 'Renamed' })));
  assert.notEqual(CalendarExport.uid(event()), CalendarExport.uid(event({ extendedProps: { isBreak: true } })));
});

test('text is escaped, so a title cannot add lines of its own', () => {
  const ics = CalendarExport.toIcs([event({ title: 'A, B; C\\D\r\nEND:VEVENT' })], now);
  assert.ok(ics.includes('SUMMARY:A\\, B\\; C\\\\D\\nEND:VEVENT\r\n'));
  assert.equal(ics.match(/^END:VEVENT/gm).length, 1);
});

test('an HTML description becomes plain text, and a "<" that is not a tag stays', () => {
  assert.equal(CalendarExport.plainText('<p>Read &amp; <b>run</b></p><p>x &lt; 3<br>done</p>'), 'Read & run\nx < 3\ndone');
  assert.equal(CalendarExport.plainText('if x < 3 and y > 2'), 'if x < 3 and y > 2');
  assert.equal(CalendarExport.plainText('&amp;lt;'), '&lt;');
  assert.equal(CalendarExport.plainText(null), '');
});

test('long lines are folded at 75 bytes without splitting a character', () => {
  const title = '📅 é '.repeat(40);
  const ics = CalendarExport.toIcs([event({ title })], now);
  for (const line of ics.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, line);
  assert.ok(!ics.includes('\ufffd'));
  assert.ok(unfold(ics).includes(`SUMMARY:${title}`));
});

test('events come out by date, and one without a date is left out', () => {
  const ics = CalendarExport.toIcs([
    event({ id: '2', title: 'Later' }), event({ id: '1', title: 'Sooner', start: new Date(2026, 0, 2) }), event({ id: '3', title: 'No date', start: null }),
  ], now);
  assert.deepEqual(ics.match(/SUMMARY:.*/g), ['SUMMARY:Sooner', 'SUMMARY:Later']);
});

test('the page has the button and its status line, and exports the events on the calendar', async () => {
  const page = await readFile(new URL('../index.md', import.meta.url), 'utf8');
  assert.match(page, /<button type="button" id="calendar-export"/);
  assert.match(page, /id="calendar-export-status"[^>]*role="status"/);
  assert.match(page, /CalendarExport\.exportable\(calendar\.getEvents\(\)\)/);
});
