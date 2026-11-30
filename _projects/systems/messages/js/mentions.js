// @mentions, as Slack has them. Typing "@" in the composer opens a menu of the people in the
// open conversation (a group's members, a DM's participants); picking one writes "@Their Name"
// into the message. In the log, a mention of someone in the conversation is marked, and one of
// you stands out more. Spring reads the same "@Name" text (MentionParser) and emails or texts
// the people a group message mentions.
//
// @here mentions everyone in a small group (Spring limits it to groups of up to 50 people).

const WHOLE_GROUP = Object.freeze([
  Object.freeze({ name: 'here', uid: 'here', hint: 'Everyone in this group' }),
]);

/**
 * Pure helpers for mentions: what is being typed, who matches it, and marking mentions in a
 * drawn message.
 */
export class Mentions {
  /** The most names the menu lists. */
  static LIMIT = 8;

  /**
   * The mention being typed at the end of `textBeforeCaret`, if any: "@" at the start or after
   * a space, then up to 30 characters of a name.
   * @param {string} textBeforeCaret
   * @returns {{query: string, length: number}|null} what follows the "@", and how many
   *   characters the mention takes (the "@" included), or null when no mention is being typed
   */
  static typing(textBeforeCaret) {
    const match = String(textBeforeCaret ?? '').match(/(?:^|[\s(])@([\p{L}\p{N}_.'-]{0,20}(?: [\p{L}\p{N}_.'-]{1,20})?)$/u);
    if (!match) return null;
    return { query: match[1], length: match[1].length + 1 };
  }

  /**
   * The people who match what was typed after "@": those whose name or uid starts with it come
   * before those where it is only inside a word, and you are left out.
   * @param {Array<{name: string, uid: string}>} people
   * @param {string} query
   * @param {{uid: string}} me
   * @param {{wholeGroup?: boolean}} [options] wholeGroup offers @here too
   * @returns {Array<{name: string, uid: string, hint?: string}>}
   */
  static matches(people, query, me, { wholeGroup = false } = {}) {
    const needle = String(query ?? '').trim().toLowerCase();
    const seen = new Set();
    const pool = [...(people || []), ...(wholeGroup ? WHOLE_GROUP : [])].filter(person => {
      if (!person?.uid || person.uid === me?.uid || seen.has(person.uid)) return false;
      seen.add(person.uid);
      return true;
    });
    const rank = person => {
      const name = String(person.name || '').toLowerCase();
      const uid = String(person.uid).toLowerCase();
      if (!needle) return 1;
      if (name.startsWith(needle) || uid.startsWith(needle)) return 0;
      if (name.split(/\s+/).some(part => part.startsWith(needle))) return 1;
      if (name.includes(needle) || uid.includes(needle)) return 2;
      return -1;
    };
    return pool
      .map(person => ({ person, score: rank(person) }))
      .filter(entry => entry.score >= 0)
      .sort((a, b) => a.score - b.score || String(a.person.name).localeCompare(String(b.person.name)))
      .slice(0, Mentions.LIMIT)
      .map(entry => entry.person);
  }

  /**
   * The text a picked person goes into the message as.
   * @param {{name: string, uid: string}} person
   * @returns {string} "@Name " (the uid when there's no name), with a space to keep typing after
   */
  static textFor(person) {
    return `@${person.name || person.uid} `;
  }

  /**
   * Marks each mention in a drawn message: a <mark class="chat-mention">, and "is-me" on one of
   * you. Only text nodes are touched, so nothing in the message is read as markup, and a link's
   * text is left alone.
   * @param {HTMLElement} root the message's body
   * @param {string[]} names everyone who can be mentioned, as names and uids
   * @param {string[]} myNames your own name and uid
   */
  static highlight(root, names, myNames = []) {
    const wanted = [...new Set([...(names || []), ...(myNames || []), 'here', 'channel', 'everyone']
      .map(name => String(name || '').trim()).filter(Boolean))]
      .sort((a, b) => b.length - a.length); // longest first: "@Ada Lovelace" before "@Ada"
    if (!root || !wanted.length) return;
    const escaped = wanted.map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const pattern = new RegExp(`(^|[^\\p{L}\\p{N}_])@(${escaped.join('|')})(?![\\p{L}\\p{N}_])`, 'giu');
    const mine = new Set([...(myNames || []), 'here', 'channel', 'everyone'].map(name => String(name).toLowerCase()));
    const texts = [];
    const walk = node => {
      node.childNodes.forEach(child => {
        if (child.nodeType === 3) texts.push(child);
        else if (child.nodeType === 1 && !['A', 'MARK', 'CODE', 'PRE'].includes(child.tagName)) walk(child);
      });
    };
    walk(root);
    texts.forEach(node => {
      const value = node.nodeValue;
      if (!value || !value.includes('@')) return;
      pattern.lastIndex = 0;
      const parts = [];
      let from = 0;
      let match = pattern.exec(value);
      while (match) {
        const at = match.index + match[1].length;
        if (at > from) parts.push(document.createTextNode(value.slice(from, at)));
        const mark = document.createElement('mark');
        mark.className = mine.has(match[2].toLowerCase()) ? 'chat-mention is-me' : 'chat-mention';
        mark.textContent = `@${match[2]}`;
        parts.push(mark);
        from = at + match[2].length + 1;
        match = pattern.exec(value);
      }
      if (!parts.length) return;
      if (from < value.length) parts.push(document.createTextNode(value.slice(from)));
      const parent = node.parentNode;
      parts.forEach(part => parent.insertBefore(part, node));
      parent.removeChild(node);
    });
  }
}

/**
 * The composer's "@" menu (ocs__menu, like the slash-command menu). ↑ ↓ move, Enter or Tab
 * picks, Escape closes, and a click picks too.
 */
export class MentionMenu {
  static TEXTS = Object.freeze({ label: 'People to mention', foot: '↑ ↓ to move · Enter or Tab to mention · Esc to close' });

  static #count = 0;

  #composer;
  #people;
  #me;
  #wholeGroup;
  #menu;
  #items = [];
  #index = 0;
  #typing = null;

  /**
   * @param {object} options
   * @param {object} options.composer the rich composer (element, editor)
   * @param {HTMLElement} options.host where the menu goes (above the composer)
   * @param {Function} options.people gives who can be mentioned now: [{ name, uid }]
   * @param {object} options.me who is typing ({ uid })
   * @param {Function} [options.wholeGroup] gives whether @here is offered (a group chat)
   */
  constructor({ composer, host, people, me, wholeGroup = () => false }) {
    this.#composer = composer;
    this.#people = people;
    this.#me = me;
    this.#wholeGroup = wholeGroup;
    MentionMenu.#count += 1;
    const menu = document.createElement('div');
    menu.className = 'ocs__menu dm__commands dm__mentions';
    menu.id = `messagesMentions${MentionMenu.#count}`;
    menu.setAttribute('role', 'listbox');
    menu.setAttribute('aria-label', MentionMenu.TEXTS.label);
    menu.hidden = true;
    host.appendChild(menu);
    this.#menu = menu;
    // Capture, so this runs before the composer's own Enter-to-send and the command menu.
    composer.element.addEventListener('keydown', this.#onKeydown, true);
    composer.editor.addEventListener('input', this.#update);
    composer.editor.addEventListener('blur', () => setTimeout(() => this.close(), 150));
  }

  /** Whether the menu is showing. */
  isOpen() {
    return !this.#menu.hidden;
  }

  close() {
    this.#menu.hidden = true;
    this.#typing = null;
  }

  /** Takes the menu off the page with its listeners. */
  destroy() {
    this.#composer.element.removeEventListener('keydown', this.#onKeydown, true);
    this.#composer.editor.removeEventListener('input', this.#update);
    this.#menu.remove();
  }

  // The editor's text from the start of the caret's line up to the caret.
  #textBeforeCaret() {
    const selection = document.getSelection?.();
    if (!selection || !selection.rangeCount || !selection.isCollapsed) return '';
    const range = selection.getRangeAt(0);
    if (!this.#composer.editor.contains(range.startContainer)) return '';
    const node = range.startContainer;
    if (node.nodeType !== 3) return '';
    return node.nodeValue.slice(0, range.startOffset).replace(/ /g, ' ');
  }

  #update = () => {
    const typing = Mentions.typing(this.#textBeforeCaret());
    if (!typing) {
      this.close();
      return;
    }
    const found = Mentions.matches(this.#people() || [], typing.query, this.#me, { wholeGroup: this.#wholeGroup() });
    if (!found.length) {
      this.close();
      return;
    }
    this.#typing = typing;
    this.#draw(found);
  };

  #draw(found) {
    this.#items = found;
    this.#index = 0;
    const rows = found.map((person, index) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'ocs__menu-item';
      item.setAttribute('role', 'option');
      item.id = `${this.#menu.id}-${index}`;
      const glyph = document.createElement('i');
      glyph.className = `ocs__menu-icon fas ${person.uid === 'here' ? 'fa-bullhorn' : 'fa-at'}`;
      glyph.setAttribute('aria-hidden', 'true');
      const name = document.createElement('b');
      name.className = 'ocs__menu-name';
      name.textContent = person.uid === 'here' ? '@here' : person.name || person.uid;
      const hint = document.createElement('small');
      hint.className = 'ocs__menu-hint';
      hint.textContent = person.hint || person.uid;
      item.append(glyph, name, hint);
      // mousedown, not click: a click would blur the editor first and lose the caret.
      item.addEventListener('mousedown', event => {
        event.preventDefault();
        this.#pick(index);
      });
      return item;
    });
    const foot = document.createElement('p');
    foot.className = 'ocs__menu-foot';
    foot.textContent = MentionMenu.TEXTS.foot;
    this.#menu.replaceChildren(...rows, foot);
    this.#menu.hidden = false;
    this.#mark();
  }

  #mark() {
    [...this.#menu.querySelectorAll('[role="option"]')].forEach((item, index) => {
      item.setAttribute('aria-selected', String(index === this.#index));
      item.classList.toggle('is-active', index === this.#index);
    });
  }

  #onKeydown = event => {
    if (!this.isOpen()) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      this.#index = (this.#index + step + this.#items.length) % this.#items.length;
      this.#mark();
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

  // Replaces the "@que" just typed with "@Full Name ", where the caret is.
  #pick(index) {
    const person = this.#items[index];
    const typing = this.#typing;
    if (!person || !typing) return;
    const selection = document.getSelection?.();
    if (selection?.rangeCount) {
      const range = selection.getRangeAt(0);
      const node = range.startContainer;
      if (node.nodeType === 3 && range.startOffset >= typing.length) {
        range.setStart(node, range.startOffset - typing.length);
        selection.removeAllRanges();
        selection.addRange(range);
      }
    }
    if (!document.execCommand?.('insertText', false, Mentions.textFor(person))) {
      this.#composer.editor.append(document.createTextNode(Mentions.textFor(person)));
    }
    this.close();
    this.#composer.editor.dispatchEvent(new Event('input', { bubbles: true }));
  }
}
