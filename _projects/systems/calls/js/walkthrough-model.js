// Pull request walkthrough (docs/code-together.md): a place in the pull request ({file, hunk, line}) and how it
// moves. J/K or the arrows step files, N/P step hunks (past a file's last hunk into the next file), and the room's
// walk section is the presenter's place, so a late joiner lands on it. Keys never act while someone types in a
// field, nor with a modifier held, so the browser's own shortcuts keep working.
import { WalkthroughDiff } from './walkthrough-diff.js';

const KEYS = { j: ['file', 1], arrowright: ['file', 1], k: ['file', -1], arrowleft: ['file', -1], n: ['hunk', 1], p: ['hunk', -1] };
const FIELDS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/** new WalkthroughModel(pull): place(walk), step(place, 'file' | 'hunk', ±1); keyAction, presenting, sameWalk, notesOf. */
export class WalkthroughModel {
  constructor(pull) {
    this.pull = pull;
    this.files = (Array.isArray(pull?.files) ? pull.files : []).map((file) => ({ ...file, hunks: WalkthroughDiff.hunks(file.patch) }));
  }

  file(path) {
    return this.files.find((file) => file.path === path) ?? null;
  }

  /** A place this pull request has: the file (else the first), its hunk clamped, and a line only if that hunk shows it. */
  place({ file = null, hunk = 0, line = null } = {}) {
    const chosen = this.file(file) ?? this.files[0] ?? null;
    if (!chosen) return { file: null, hunk: 0, line: null };
    const last = Math.max(0, chosen.hunks.length - 1);
    const index = Math.min(Math.max(0, Number.isInteger(hunk) ? hunk : 0), last);
    const shown = typeof line === 'string' && chosen.hunks[index]?.lines.some((each) => each.key === line);
    return { file: chosen.path, hunk: index, line: shown ? line : null };
  }

  /** One step: a file (to its first hunk) or a hunk (across files at either end). The ends stay put. */
  step(place, kind, delta) {
    const at = this.files.findIndex((file) => file.path === place.file);
    if (at < 0) return this.place({});
    if (kind === 'file') {
      const next = Math.min(Math.max(0, at + delta), this.files.length - 1);
      return next === at ? { ...place } : { file: this.files[next].path, hunk: 0, line: null };
    }
    const hunks = Math.max(1, this.files[at].hunks.length);
    const hunk = place.hunk + delta;
    if (hunk >= 0 && hunk < hunks) return { file: place.file, hunk, line: null };
    const next = at + delta;
    if (next < 0 || next >= this.files.length) return { ...place };
    const last = Math.max(0, this.files[next].hunks.length - 1);
    return { file: this.files[next].path, hunk: delta > 0 ? 0 : last, line: null };
  }

  /** A key press as ['file' | 'hunk', ±1], or null: never in a field or with Ctrl, Alt or Cmd held. */
  static keyAction(event) {
    if (!event || event.ctrlKey || event.altKey || event.metaKey) return null;
    const target = event.target ?? null;
    if (target && (FIELDS.has(target.tagName) || target.isContentEditable === true || target.closest?.('[contenteditable]'))) return null;
    return KEYS[String(event.key ?? '').toLowerCase()] ?? null;
  }

  static presenting(walk, identity) {
    return Boolean(walk && identity && walk.presenter === identity);
  }

  /** Whether two walk sections are the same walkthrough (the same pull request), at any position. */
  static sameWalk(a, b) {
    return Boolean(a && b && a.url === b.url);
  }

  /** The room's review section as notes of this walkthrough: [{id, path, line, text, role}], well-formed only. */
  static notesOf(section, url) {
    if (!section || section.url !== url || !Array.isArray(section.notes)) return [];
    return section.notes.filter((note) => note && Number.isInteger(note.id) && typeof note.path === 'string'
      && WalkthroughDiff.notable(note.line) && typeof note.text === 'string');
  }

  static notesAt(notes, path, line) {
    return notes.filter((note) => note.path === path && note.line === line);
  }
}
