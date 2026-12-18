// A standup line in a team chat: "[[standup]] Did: …", "[[standup]] Next: …" and "[[standup]] Blocked: …",
// one message each, posted from a capstone call's lobby (the Capstone system's js/call-standup.js and
// docs/github-loop.md). Messages draws a kind it doesn't know as a pill and its words; a page that shows
// team chats registers this one so each line reads under the Standup pill with its field in bold, and a
// student's three lines, one after another, read as one standup. Every word stays text.
const FIELDS = Object.freeze(['did', 'next', 'blocked']);

/** StandupNote.register(RecordMarkers, { label, words }): words are the standup's did_label, next_label and blocked_label. */
export class StandupNote {
  static KIND = 'standup';

  static register(RecordMarkers, { label, words = {} } = {}) {
    if (typeof RecordMarkers?.register !== 'function' || typeof RecordMarkers.textOf !== 'function') {
      throw new TypeError('StandupNote.register needs Messages’ RecordMarkers');
    }
    if (typeof label !== 'string' || !label.trim()) {
      throw new TypeError('StandupNote.register needs the label’s words (the standup panel’s text.record)');
    }
    const labels = FIELDS.map(field => words?.[`${field}_label`]).filter(name => typeof name === 'string' && name.trim());
    RecordMarkers.register(StandupNote.KIND, {
      label,
      render: record => StandupNote.draw(record, { labels, textOf: RecordMarkers.textOf }),
    });
  }

  /** The nodes after the pill: the field's name in bold, then its words; a line with no known field, its words. */
  static draw(record, { labels, textOf }) {
    const text = textOf(record?.body);
    const colon = text.indexOf(': ');
    if (colon < 1 || !labels.includes(text.slice(0, colon))) return [document.createTextNode(text)];
    const field = document.createElement('strong');
    field.textContent = text.slice(0, colon);
    return [field, document.createTextNode(text.slice(colon))];
  }
}
