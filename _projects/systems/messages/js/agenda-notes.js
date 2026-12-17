// A team's notes for its next mentor call, written as chat messages: an agenda item (/agenda), a
// question for the mentor (/ask), the minutes Mentor Hour posts after the call, and the mark that
// says a question was answered. Each is an ordinary message whose body starts with its marker,
// so Spring stores it unchanged; RecordMarkers (record-markers.js) reads them back.
//
//   [[agenda]] Demo the login page
//   [[ask]] How do we test the socket?
//   [[minutes]]\nWins: Login works\nBlockers: The socket drops
//   [[ask:answered|<the question's message id>]]

const NOTE_KINDS = new Set(['agenda', 'ask']);
const MESSAGE_ID = /^[A-Za-z0-9_-]{1,64}$/;

const oneLine = text => String(text ?? '').replace(/\s+/g, ' ').trim();
// A message's body is HTML, so minutes written from plain text escape it (RecordMarkers decodes).
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escapeHtml = text => text.replace(/[&<>"]/g, character => ESCAPES[character]);

/**
 * Writes a team's notes, used like Java's Math: AgendaNotes.body('ask', html).
 */
export class AgendaNotes {
  /**
   * An agenda item or a question: its marker, then its words.
   * @param {'agenda'|'ask'} kind
   * @param {string} html the words, already escaped as the composer sends them
   * @returns {string} the message's body
   */
  static body(kind, html) {
    if (!NOTE_KINDS.has(kind)) throw new TypeError(`AgendaNotes.body: kind must be agenda or ask, not ${String(kind)}`);
    const words = String(html ?? '').trim();
    if (!words) throw new TypeError(`AgendaNotes.body: a note needs words after [[${kind}]]`);
    return `[[${kind}]] ${words}`;
  }

  /**
   * Minutes: one "Label: text" line per section (a line with no label is plain words). A label
   * loses any colon and every line its line breaks, so each section stays one line. Both are
   * plain text (a form's values) and go into the body escaped.
   * @param {Array<{label?: string, text: string}>} lines
   * @returns {string} the message's body
   */
  static minutes(lines) {
    const written = (Array.isArray(lines) ? lines : [])
      .map(line => ({ label: oneLine(line?.label).replace(/:/g, ''), text: oneLine(line?.text) }))
      .filter(line => line.text)
      .map(line => escapeHtml(line.label ? `${line.label}: ${line.text}` : line.text));
    if (!written.length) throw new TypeError('AgendaNotes.minutes: minutes need at least one line with words');
    return ['[[minutes]]', ...written].join('\n');
  }

  /**
   * The mark that says a question was answered.
   * @param {string|number} messageId the question's message id
   * @returns {string} the message's body
   */
  static answered(messageId) {
    const id = messageId === null || messageId === undefined ? '' : String(messageId);
    if (!MESSAGE_ID.test(id)) throw new TypeError(`AgendaNotes.answered: ${JSON.stringify(messageId)} is not a message id`);
    return `[[ask:answered|${id}]]`;
  }
}
