// The Preview button in the course page's "Sync to Calendar" window shows what Sync will save.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (name) => readFile(new URL(`../js/${name}`, import.meta.url), 'utf8');
const [api, builder, ui] = await Promise.all(['CalendarApi.js', 'EventBuilder.js', 'CalendarUI.js'].map(read));

// Two lessons are checked in week 1: one moved to Wednesday as P0, one left as it was.
const ITEMS = [
  { id: 'w1-formative-loops', title: 'Loops', priority: 'P0', date: '2026-08-19' },
  { id: 'w1-formative-arrays', title: 'Arrays', priority: 'P2', date: '2026-08-17' },
];

async function preview(saved) {
  const elements = {};
  const byId = (id) => (elements[id] ??= { style: {}, innerHTML: '', textContent: '' });
  const checkbox = (item) => ({ dataset: { week: '1', type: 'formative', title: item.title, url: '', id: item.id, defaultDate: '2026-08-17' } });
  const week = { dataset: { week: '1' }, querySelectorAll: () => ITEMS.map(checkbox) };
  Object.assign(byId('sync-week-list'), {
    querySelectorAll: (selector) => (selector === '.sync-week-group' ? [week] : ITEMS.map(checkbox)),
    querySelector: (selector) => {
      const item = ITEMS.find(({ id }) => selector.includes(id));
      return { value: selector.startsWith('.item-date-input') ? item.date : item.priority };
    },
  });
  const show = new Function('document', 'window', 'fetch', `
    const SITE_BASEURL = '';
    const getReadingDate = () => '2026-08-17';
    const getAssessmentDate = () => '2026-08-21';
    const formatDateDisplay = (date) => date;
    ${api}
    ${builder}
    ${ui}
    loadApiConfig = async () => ({ javaURI: 'https://spring.test', fetchOptions: {} });
    currentSyncModalData = { sprintKey: 'Sprint1', course: 'csa', startWeek: 1, endWeek: 3 };
    return showCalendarPreview;
  `)({ getElementById: byId, querySelector: () => null }, { location: { origin: 'https://site.test' } },
    async () => ({ ok: true, status: 200, json: async () => saved }));
  await show();
  return elements;
}

test('each item is listed with its own date and priority', async () => {
  const elements = await preview([]);
  const html = elements['proposed-changes-list'].innerHTML;
  assert.match(html, /\[P0\] 📚 Loops - CSA<\/div>\s*<div class="event-date">2026-08-19/);
  assert.match(html, /\[P2\] 📚 Arrays - CSA<\/div>\s*<div class="event-date">2026-08-17/);
  assert.equal(elements['add-count'].textContent, 2);
});

test('an event that was synced before is an update, not another add', async () => {
  const elements = await preview([{ id: 7, title: '[P2] 📚 Arrays - CSA', date: '2026-08-17', period: 'CSA' }]);
  assert.equal(elements['update-count'].textContent, 1);
  assert.equal(elements['add-count'].textContent, 1);
});
