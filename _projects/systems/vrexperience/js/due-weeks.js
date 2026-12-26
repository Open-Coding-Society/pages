// Which day each assignment belongs on, the weeks a month is drawn with, and the days without school. No DOM, no clock
// and no fetch.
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

// --- days without school -----------------------------------------------------------------------------------------------

const YEAR_WEEKS = 60; // more than any school year has, so a mistyped year in the file can't make this go on and on
const isDay = (text) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(dayDate(text).getTime());
const mondayOf = (day) => addDays(day, -((dayDate(day).getUTCDay() + 6) % 7));

/**
 * The days off in a school year, in order, as [{from, to, name}]. name is null when the file has none.
 *
 * `school` is what _includes/hub_data.html takes from _data/school_calendar.yml: { weeks: [{monday, holidays, skip_week}] },
 * the weeks with school. `holidays` are for that Monday. A week between the first and the last that isn't listed, or that
 * is skipped, is off from Monday to Friday, and weeks off in a row are one break. Without a file there are no breaks.
 */
export function schoolBreaks(school) {
  const listed = Array.isArray(school?.weeks) ? school.weeks.filter(({ monday }) => isDay(monday)) : [];
  const weeks = new Map(listed.map((week) => [mondayOf(week.monday), week]));
  const mondays = [...weeks.keys()].sort();
  const breaks = [];
  for (let number = 0; number < YEAR_WEEKS && mondays.length; number += 1) {
    const monday = addDays(mondays[0], number * 7);
    if (monday > mondays.at(-1)) break;
    const week = weeks.get(monday);
    const name = [week?.holidays ?? []].flat().join(', ') || null;
    const before = breaks.at(-1);
    if (week && !week.skip_week) {
      if (name) breaks.push({ from: monday, to: monday, name });
    } else if (before?.to === addDays(monday, -3) && before.name === name) { // it ended on the Friday before
      before.to = addDays(monday, 4);
    } else {
      breaks.push({ from: monday, to: addDays(monday, 4), name });
    }
  }
  return breaks;
}

/** The break a day is in, or undefined. A weekend never has school, so it is an ordinary weekend in a break too. */
export function breakOn(breaks, day) {
  const isWeekend = [0, 6].includes(dayDate(day).getUTCDay());
  return isWeekend ? undefined : breaks.find(({ from, to }) => from <= day && day <= to);
}

/** The breaks to name in the list of days `ahead`: from the one that is on `today` to the last that starts before that list ends. */
export const breaksAhead = (breaks, ahead, today) => breaks.filter(({ from, to }) => to >= today && from <= (ahead.at(-1)?.day ?? today));
