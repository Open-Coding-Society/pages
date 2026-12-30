// ============================================
// CalendarExport.js
// RESPONSIBILITY: Turn the events shown on the calendar page into an iCalendar (.ics) file that
// Google Calendar, Apple Calendar and Outlook can import.
// It does NOT: make API calls, choose which events to export, or touch the DOM, except download().
// (EventBuilder.js writes the sprint pages' own .ics, from sprint items with no event id.)
// ============================================

const MAX_LINE_BYTES = 75; // RFC 5545: a longer line is folded onto the next one
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#039': "'", nbsp: ' ' };

const twoDigits = (number) => String(number).padStart(2, '0');

export class CalendarExport {
  /**
   * The .ics text for some events. Every event is all day, as on the page. The UID comes from the
   * event's id, so importing a newer file updates an event instead of adding it twice.
   * @param {Array<{id: *, title: string, start: Date, extendedProps: object}>} events - FullCalendar's events
   * @param {Date} now - when the file is made
   * @returns {string}
   */
  static toIcs(events, now = new Date()) {
    const stamp = `${now.toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;
    const lines = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Open Coding Society//Calendar//EN',
      'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Open Coding Society',
    ];
    for (const event of CalendarExport.exportable(events)) {
      const props = event.extendedProps || {};
      const nextDay = new Date(event.start.getFullYear(), event.start.getMonth(), event.start.getDate() + 1);
      const description = CalendarExport.plainText(props.description);
      const category = props.groupName || props.period;
      lines.push(
        'BEGIN:VEVENT',
        `UID:${CalendarExport.uid(event)}`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${CalendarExport.day(event.start)}`,
        `DTEND;VALUE=DATE:${CalendarExport.day(nextDay)}`,
        `SUMMARY:${CalendarExport.escape(event.title || 'Untitled event')}`,
      );
      if (description) lines.push(`DESCRIPTION:${CalendarExport.escape(description)}`);
      if (category) lines.push(`CATEGORIES:${CalendarExport.escape(category)}`);
      lines.push('TRANSP:TRANSPARENT', 'END:VEVENT'); // all-day class events don't mark you as busy
    }
    lines.push('END:VCALENDAR');
    return `${lines.map(CalendarExport.fold).join('\r\n')}\r\n`;
  }

  /** The events that have a date, earliest first. */
  static exportable(events) {
    return events.filter((event) => event.start instanceof Date && !Number.isNaN(event.start.getTime()))
      .sort((a, b) => a.start - b.start);
  }

  /** Breaks and events are numbered separately in Spring, so the kind is part of the UID. */
  static uid(event) {
    const kind = event.extendedProps?.isBreak ? 'break' : 'event';
    const id = event.id || `${CalendarExport.day(event.start)}-${event.title}`;
    return `${kind}-${encodeURIComponent(id)}@calendar.opencodingsociety.com`;
  }

  /** YYYYMMDD on the viewer's clock, the day the page shows the event on. */
  static day(date) {
    return `${date.getFullYear()}${twoDigits(date.getMonth() + 1)}${twoDigits(date.getDate())}`;
  }

  /** A description as plain text: it may hold HTML from the event editor. */
  static plainText(html) {
    return String(html ?? '')
      .replace(/<br\s*\/?>|<\/(?:p|div|li|h[1-6])>/gi, '\n')
      .replace(/<\/?[a-z][^>]*>/gi, '')
      .replace(/&(#0?39|[a-z]+);/gi, (entity, name) => ENTITIES[name.toLowerCase()] ?? entity)
      .replace(/\r\n?/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  static escape(text) {
    return String(text).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n?|\n/g, '\\n');
  }

  /** Splits a long line between characters, each following line starting with a space. */
  static fold(line) {
    const encoder = new TextEncoder();
    let folded = '';
    let bytes = 0;
    for (const character of line) {
      const size = encoder.encode(character).length;
      if (bytes + size > MAX_LINE_BYTES) {
        folded += '\r\n ';
        bytes = 1;
      }
      folded += character;
      bytes += size;
    }
    return folded;
  }

  /** Saves the text as a file from the browser. */
  static download(ics, fileName) {
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }
}
