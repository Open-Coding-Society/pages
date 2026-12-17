// The line Spring writes into a call's chat when a teacher saves room notes: [[notes|<record id>]]
// <title> (Spring's CallRoomNotesChat). Messages draws a kind it doesn't know as a pill and its words,
// so a page that shows a chat, where calls are on, registers this kind with Messages' RecordMarkers
// before the chat mounts; then the title is a link to the record page (pages/notes.md). The title
// stays text, and a line whose id isn't a record number draws its words without a link.
import { CallDom } from './call-dom.js';

const RECORD_ID = /^[1-9]\d*$/;

/** CallNotesLine.register(RecordMarkers, {baseurl, label}): label is the pill's words, from data/in_call.yml. */
export class CallNotesLine {
  static KIND = 'notes';

  static register(RecordMarkers, { baseurl = '', label } = {}) {
    if (typeof RecordMarkers?.register !== 'function' || typeof RecordMarkers.textOf !== 'function') {
      throw new TypeError('CallNotesLine.register needs Messages’ RecordMarkers');
    }
    if (typeof label !== 'string' || !label.trim()) {
      throw new TypeError('CallNotesLine.register needs the label’s words (data/in_call.yml notes_line)');
    }
    const base = String(baseurl ?? '').replace(/\/+$/, '');
    RecordMarkers.register(CallNotesLine.KIND, {
      label,
      render: (record) => CallNotesLine.draw(record, { base, label, textOf: RecordMarkers.textOf }),
    });
  }

  /** The nodes after the pill: a link to the record, or the words alone for a line with no record id. */
  static draw(record, { base, label, textOf }) {
    const words = textOf(record?.body) || label;
    const args = Array.isArray(record?.args) ? record.args : [];
    if (args.length !== 1 || !RECORD_ID.test(args[0])) return [document.createTextNode(words)];
    return [CallDom.el('a', '', { text: words, attrs: { href: `${base}/calls/notes/?record=${args[0]}` } })];
  }
}
