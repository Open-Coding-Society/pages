// The call's keys: M (mic), V (camera), H (hand) and ? (the shortcut sheet). Instant, and never
// while typing in a field or with a modifier held, so they don't fight the browser or the chat.

const KEYS = Object.freeze({ m: 'mic', v: 'camera', h: 'hand', '?': 'help' });
const TYPING = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/** new CallShortcuts({document, actions: {mic, camera, hand, help}}); destroy() when the call ends. */
export class CallShortcuts {
  static KEYS = KEYS;

  constructor({ document = globalThis.document, actions }) {
    this.document = document;
    this.actions = actions;
    this.onKey = (event) => this.pressed(event);
    document.addEventListener('keydown', this.onKey);
  }

  /** Whether a key press came from somewhere the person is typing. */
  static typing(target) {
    for (let node = target; node; node = node.parentNode ?? null) {
      if (TYPING.has(node.tagName)) return true;
      const editable = node.getAttribute?.('contenteditable');
      if (editable !== null && editable !== undefined && editable !== 'false') return true;
    }
    return false;
  }

  pressed(event) {
    if (event.ctrlKey || event.metaKey || event.altKey || CallShortcuts.typing(event.target)) return;
    const action = KEYS[String(event.key).toLowerCase()];
    const run = action ? this.actions[action] : null;
    if (!run) return;
    event.preventDefault();
    run();
  }

  destroy() {
    this.document.removeEventListener('keydown', this.onKey);
  }
}
