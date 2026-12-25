// Which day each assignment belongs on, and the weeks a month is drawn with. No DOM, no clock and no fetch.
//
// A day is 'YYYY-MM-DD' and a month 'YYYY-MM', so they compare and sort as text. Only localDay() uses the reader's
// time zone. The rest counts whole days in UTC, where every day has 24 hours, so a clock change can't skip or repeat one.

const DAY_MS = 24 * 60 * 60 * 1000;
const two = (number) => String(number).padStart(2, '0');

/** The reader's own day for a time from the server or a Date, or null when there is no readable time. */
export function localDay(time) {
  const at = new Date(time ?? NaN);
  if (Number.isNaN(at.getTime())) return null;
  return `${String(at.getFullYear()).padStart(4, '0')}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
}

/** A day as a Date at 00:00 UTC. Format it with timeZone 'UTC', or it can read as the day before. */
export const dayDate = (day) => new Date(`${day}T00:00:00Z`);

export const monthOf = (day) => day.slice(0, 7);

export const addDays = (day, count) => new Date(dayDate(day).getTime() + count * DAY_MS).toISOString().slice(0, 10);

export function addMonths(month, count) {
  const [year, number] = month.split('-').map(Number);
  const months = year * 12 + number - 1 + count;
  return `${String(Math.floor(months / 12)).padStart(4, '0')}-${two((months % 12) + 1)}`;
}

/** The weeks that cover a month, Sunday to Saturday like the site's /calendar, with the days around it filled in. */
export function monthWeeks(month) {
  const first = `${month}-01`;
  const last = addDays(`${addMonths(month, 1)}-01`, -1);
  const weeks = [];
  for (let sunday = addDays(first, -dayDate(first).getUTCDay()); sunday <= last; sunday = addDays(sunday, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, index) => addDays(sunday, index)));
  }
  return weeks;
}

/**
 * Anything with a `due_at`, as {days: [{day, items}], undated}: the days in order, each with its items by time.
 * A due_at that can't be read counts as undated, so the item still shows.
 */
export function splitByDue(items) {
  const undated = items.filter(({ due_at: due }) => localDay(due) === null);
  const dated = items.filter(({ due_at: due }) => localDay(due) !== null).sort((a, b) => new Date(a.due_at) - new Date(b.due_at));
  const days = new Map();
  for (const item of dated) {
    const day = localDay(item.due_at);
    days.set(day, [...(days.get(day) ?? []), item]);
  }
  return { days: [...days].map(([day, list]) => ({ day, items: list })), undated };
}

/** The days as a list to read down: from `today` on, soonest first, then the earlier ones, latest first. */
export function datedList(days, today) {
  return { ahead: days.filter(({ day }) => day >= today), earlier: days.filter(({ day }) => day < today).reverse() };
}

/** The month to open on: that of the next day with something due, or of `today` when nothing is. */
export function openingMonth(days, today) {
  return monthOf(datedList(days, today).ahead[0]?.day ?? today);
}
