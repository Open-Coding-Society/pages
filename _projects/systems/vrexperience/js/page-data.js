// What Jekyll wrote on the page for the hub, in _includes/hub_data.html.

/** What _includes/hub_data.html wrote on the page: { words, map, adventures }. map is null until its file exists. */
export function readHubData(page = document) {
  const read = (name) => JSON.parse(page.getElementById(`vr-hub-${name}`).textContent);
  return { words: read('words'), map: read('map'), adventures: read('adventures') };
}

/**
 * The school's weeks, for the breaks in the calendar: hub_data.html takes them from the site's own school calendar. null
 * when they aren't on the page or can't be read. The calendar then has no breaks and is otherwise the same.
 */
export function readSchool(page = document) {
  try {
    return JSON.parse(page.getElementById('vr-hub-school').textContent);
  } catch (_) {
    return null;
  }
}
