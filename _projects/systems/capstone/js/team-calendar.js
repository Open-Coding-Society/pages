/**
 * Shows the team's upcoming events from the central calendar.
 * The calendar's existing visibility rules still apply.
 */
export class TeamCalendar {
  constructor(root, { groupName, javaURI, fetchOptions, texts, fetch = globalThis.fetch.bind(globalThis), today = () => {
    const now = new Date();
    return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
  } }) {
    this.root = root;
    this.groupName = groupName;
    this.javaURI = javaURI;
    this.fetchOptions = fetchOptions;
    this.texts = texts;
    this.fetch = fetch;
    this.today = today;
    this.requestNumber = 0;
  }

  static date(value) {
    if (Array.isArray(value) && value.length === 3) {
      return value.map((part, index) => String(part).padStart(index ? 2 : 4, '0')).join('-');
    }
    return typeof value === 'string' ? value.slice(0, 10) : '';
  }

  /** An event's title without the calendar's priority prefix ([P0] to [P3]). The team room's Up next reads it too. */
  static title(event) {
    return String(event?.title || '').replace(/^\[P[0-3]\]\s*/, '');
  }

  static upcoming(events, groupName, today) {
    return events.filter(event => {
      const date = TeamCalendar.date(event.date);
      return event.groupName === groupName && /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= today;
    }).sort((a, b) => TeamCalendar.date(a.date).localeCompare(TeamCalendar.date(b.date)));
  }

  async refresh() {
    const request = ++this.requestNumber;
    this.root.textContent = this.texts.loading;
    try {
      const response = await this.fetch(`${this.javaURI}/api/calendar/events`, this.fetchOptions);
      if (request !== this.requestNumber) return;
      if (response.status === 401 || response.status === 403) {
        this.root.textContent = this.texts.signIn;
        return;
      }
      if (!response.ok) throw new Error(`Calendar events returned HTTP ${response.status}`);
      const events = await response.json();
      if (request !== this.requestNumber) return;
      if (!Array.isArray(events)) throw new Error('Calendar events response is not a list');
      const upcoming = TeamCalendar.upcoming(events, this.groupName, this.today());
      if (!upcoming.length) {
        this.root.textContent = this.texts.empty;
        return;
      }
      const list = document.createElement('ul');
      upcoming.forEach(event => {
        const item = document.createElement('li');
        item.textContent = `${TeamCalendar.date(event.date)} — ${TeamCalendar.title(event)}`;
        list.appendChild(item);
      });
      this.root.replaceChildren(list);
    } catch (error) {
      if (request !== this.requestNumber) return;
      console.warn('Capstone team calendar could not load', error);
      this.root.textContent = this.texts.unavailable;
    }
  }
}
