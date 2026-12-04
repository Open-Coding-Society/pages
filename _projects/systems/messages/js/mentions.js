// @mentions, the way Slack has them. Typing @ in the composer opens a menu of the people in
// the conversation (a group's members, a direct message's participants), narrowed as you
// type; picking one writes "@Their Name". A mention is plain text in the message, so Spring
// stores it unchanged. The log marks each @Name of someone it knows, and yours stand out.

// What may follow the @ while it is still being typed: letters (any script), digits, and the
// marks names carry.
const TYPING = /(?:^|[\s(])@([\p{L}\p{N}._'-]{0,30})$/u;

/**
 * Finding and marking mentions. No DOM except highlight(), which walks a message's text.
 */
export class Mentions {
  /**
   * The mention being typed at the end of `textBeforeCaret`, if any.
   * @param {string} textBeforeCaret
   * @returns {string|null} the words after the @ ('' right after typing @), or null
   */
  static typedQuery(textBeforeCaret) {
    const match = TYPING.exec(String(textBeforeCaret ?? '').replace(/ /g, ' '));
    return match ? match[1] : null;
  }

  /**
   * People to offer for a query: anyone whose name or uid holds it, starts-with first, at
   * most `limit`, without the person typing.
   * @param {Array<{name: string, uid?: string}>} people
   * @param {string} query
   * @param {{exclude?: string, limit?: number}} options exclude: your uid
   * @returns {Array<{name: string, uid?: string}>}
   */
  static matches(people, query, { exclude = '', limit = 8 } = {}) {
    const needle = String(query || '').toLowerCase();
    const seen = new Set();
    const unique = (people || []).filter(person => {
      if (!person?.name || (exclude && person.uid === exclude) || seen.has(person.name)) return false;
      seen.add(person.name);
      return `${person.name}\n${person.uid || ''}`.toLowerCase().includes(needle);
    });
    const starts = person => person.name.toLowerCase().startsWith(needle) ? 0 : 1;
    return unique.sort((a, b) => starts(a) - starts(b) || a.name.localeCompare(b.name)).slice(0, limit);
  }

  /**
   * Wraps each "@Name" of a known person in the element's text in <mark class="chat-mention">,
   * with "is-me" on your own. Text inside a link is left alone. Longer names are matched
   * first, so "@Ada Lovelace" isn't read as "@Ada".
   * @param {Node} element a message's rendered body
   * @param {Array<string>} names the people the log knows
   * @param {string} myName your name
   * @returns {number} how many mentions were marked
   */
  static highlight(element, names, myName = '') {
    const known = [...new Set((names || []).filter(name => typeof name === 'string' && name.trim()))]
      .sort((a, b) => b.length - a.length);
    if (!known.length || typeof document === 'undefined') return 0;
    const escaped = known.map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const pattern = new RegExp(`@(${escaped.join('|')})(?![\\p{L}\\p{N}])`, 'gu');
    let count = 0;
    const visit = node => {
      [...(node.childNodes || [])].forEach(child => {
        if (child.nodeType === 3) {
          count += Mentions.#markText(child, pattern, myName);
        } else if (child.nodeType === 1 && !['A', 'MARK', 'CODE', 'PRE'].includes(String(child.tagName).toUpperCase())) {
          visit(child);
        }
      });
    };
    visit(element);
    return count;
  }

  static #markText(textNode, pattern, myName) {
    const text = textNode.textContent || '';
    pattern.lastIndex = 0;
    if (!pattern.test(text)) return 0;
    pattern.lastIndex = 0;
    const parts = [];
    let from = 0;
    let count = 0;
    for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
      if (match.index > from) parts.push(document.createTextNode(text.slice(from, match.index)));
      const mark = document.createElement('mark');
      mark.className = match[1] === myName ? 'chat-mention is-me' : 'chat-mention';
      mark.textContent = match[0];
      parts.push(mark);
      from = match.index + match[0].length;
      count += 1;
    }
    if (from < text.length) parts.push(document.createTextNode(text.slice(from)));
    const parent = textNode.parentNode;
    parts.forEach(part => parent.insertBefore(part, textNode));
    parent.removeChild(textNode);
    return count;
  }
}

/**
 * The composer's @mention menu (ocs__menu), like the slash-command menu beside it: ↑ ↓ move,
 * Enter or Tab picks, Escape closes, and a click picks.
 */
export class MentionMenu {
  #composer;
  #editor;
  #people;
  #exclude;
  #menu;
  #items = [];
  #index = 0;

  /**
   * @param {object} options
   * @param {object} options.composer the rich composer (element, editor)
   * @param {HTMLElement} options.host where the menu goes (above the composer)
   * @param {Function} options.people () => the people who can be mentioned now
   * @param {string} options.exclude your uid, never offered
   */
  constructor({ composer, host, people, exclude = '' }) {
    this.#composer = composer;
    this.#editor = composer.editor;
    this.#people = people;
    this.#exclude = exclude;
    const menu = document.createElement('div');
    menu.className = 'ocs__menu dm__mentions';
    menu.setAttribute('role', 'listbox');
    menu.setAttribute('aria-label', 'People to mention');
    menu.hidden = true;
    host.appendChild(menu);
    this.#menu = menu;
    // Capture, so a pick runs before the composer's own Enter-to-send.
    composer.element.addEventListener('keydown', this.#onKeydown, true);
    this.#editor.addEventListener('input', this.#update);
    this.#editor.addEventListener('blur', this.#onBlur);
  }

  /** @returns {boolean} whether the menu is open */
  isOpen() {
    return !this.#menu.hidden;
  }

  /** Puts an @ at the caret and opens the menu: the composer's @ button. */
  start() {
    this.#editor.focus();
    const typed = typeof document.execCommand === 'function' && document.execCommand('insertText', false, '@');
    if (!typed) this.#editor.appendChild(document.createTextNode('@'));
    this.#update();
  }

  /** Closes the menu. */
  close() {
    if (!this.isOpen()) return;
    this.#menu.hidden = true;
    this.#menu.replaceChildren();
    this.#items = [];
  }

  /** Stops listening and takes the menu away. */
  destroy() {
    this.close();
    this.#composer.element.removeEventListener('keydown', this.#onKeydown, true);
    this.#editor.removeEventListener('input', this.#update);
    this.#editor.removeEventListener('blur', this.#onBlur);
    this.#menu.remove();
  }

  // The text before the caret in the node the caret is in, and that node.
  #caret() {
    const selection = document.getSelection?.();
    if (!selection || !selection.rangeCount || !selection.isCollapsed) return null;
    const node = selection.anchorNode;
    if (!node || node.nodeType !== 3 || !this.#editor.contains(node)) return null;
    return { node, offset: selection.anchorOffset, before: node.textContent.slice(0, selection.anchorOffset) };
  }

  #update = () => {
    const caret = this.#caret();
    const query = caret ? Mentions.typedQuery(caret.before) : null;
    if (query === null) {
      this.close();
      return;
    }
    const found = Mentions.matches(this.#people(), query, { exclude: this.#exclude });
    if (!found.length) {
      this.close();
      return;
    }
    this.#items = found.map((person, index) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'ocs__menu-item';
      item.setAttribute('role', 'option');
      item.tabIndex = -1;
      const glyph = document.createElement('i');
      glyph.className = 'ocs__menu-icon fas fa-at';
      glyph.setAttribute('aria-hidden', 'true');
      const name = document.createElement('b');
      name.className = 'ocs__menu-name';
      name.textContent = person.name;
      item.append(glyph, name);
      // mousedown, not click: a click would blur the editor and lose the caret first.
      item.addEventListener('mousedown', event => {
        event.preventDefault();
        this.#pick(index);
      });
      return { person, element: item };
    });
    this.#index = 0;
    this.#menu.replaceChildren(...this.#items.map(entry => entry.element));
    this.#menu.hidden = false;
    this.#highlight();
  };

  #highlight() {
    this.#items.forEach((entry, at) => entry.element.setAttribute('aria-selected', String(at === this.#index)));
  }

  #pick(index) {
    const entry = this.#items[index];
    const caret = this.#caret();
    if (!entry || !caret) {
      this.close();
      return;
    }
    const query = Mentions.typedQuery(caret.before) ?? '';
    const start = caret.offset - query.length - 1;
    const text = caret.node.textContent;
    // A no-break space after the name, so the browser doesn't drop it at the end of the line.
    caret.node.textContent = `${text.slice(0, start)}@${entry.person.name} ${text.slice(caret.offset)}`;
    const at = start + entry.person.name.length + 2;
    if (typeof document.createRange === 'function') {
      const range = document.createRange();
      range.setStart(caret.node, at);
      range.collapse(true);
      const selection = document.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    }
    this.close();
    // The composer counts its length and placeholder on input.
    this.#editor.dispatchEvent(new Event('input', { bubbles: true }));
  }

  #onKeydown = event => {
    if (!this.isOpen()) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      this.#index = (this.#index + step + this.#items.length) % this.#items.length;
      this.#highlight();
    } else if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      this.#pick(this.#index);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close();
    }
  };

  #onBlur = () => {
    // Later, so a mousedown on an item picks before the menu closes.
    setTimeout(() => {
      if (document.activeElement !== this.#editor) this.close();
    }, 150);
  };
}
