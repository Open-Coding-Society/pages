// What Build with AI keeps in this browser. The form, in this tab only, so going back or signing in
// doesn't lose the words; and per page the lines still to check, so a reload doesn't lose those.
// Storage that is full or blocked just means nothing is kept; nothing here throws.

const FORM = 'ocs:ui-builder:v2:ai-form';
const NOTES = 'ocs:ui-builder:v1:ai-notes';
const MOST_PAGES = 10;

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

export class AiMemory {
  #session;
  #local;
  #now;

  // session, local: sessionStorage and localStorage, or null where the browser blocks them.
  constructor({ session = null, local = null, now = Date.now } = {}) {
    this.#session = session;
    this.#local = local;
    this.#now = now;
  }

  // The form as it was. One person's words are never shown to the next one on a shared computer;
  // what was typed before signing in is.
  form(personId = null) {
    const kept = AiMemory.#read(this.#session, FORM);
    return isObject(kept) && isObject(kept.values) && (kept.personId === null || kept.personId === personId) ? kept.values : {};
  }

  keepForm(values, personId = null) {
    AiMemory.#write(this.#session, FORM, { personId, values });
  }

  // A page AI wrote: {lines, hidden, unchecked}, or null for any other page. key: DraftStore.keyFor(ref).
  notes(key) {
    const kept = AiMemory.#read(this.#local, NOTES);
    const record = isObject(kept) && Object.prototype.hasOwnProperty.call(kept, key) ? kept[key] : null;
    if (!isObject(record) || !Array.isArray(record.lines)) return null;
    return { hidden: record.hidden === true, unchecked: record.unchecked === true, lines: record.lines.filter((line) => isObject(line) && typeof line.nodeId === 'string' && typeof line.text === 'string') };
  }

  keepNotes(key, { lines, hidden = false, unchecked = false }) {
    const kept = AiMemory.#read(this.#local, NOTES);
    const all = Object.entries({ ...(isObject(kept) ? kept : {}), [key]: { lines, hidden, unchecked, at: this.#now() } });
    AiMemory.#write(this.#local, NOTES, Object.fromEntries(all.sort(([, a], [, b]) => (b.at || 0) - (a.at || 0)).slice(0, MOST_PAGES)));
  }

  static #read(storage, name) {
    try {
      return storage ? JSON.parse(storage.getItem(name)) : null;
    } catch (_) {
      return null;
    }
  }

  static #write(storage, name, value) {
    try {
      if (storage) storage.setItem(name, JSON.stringify(value));
    } catch (_) {
      // not kept
    }
  }
}
