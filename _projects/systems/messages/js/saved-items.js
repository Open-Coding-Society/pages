// Saved for later, as Slack has it: the bookmark on a message keeps it in your Saved list, and
// the Saved button at the top of /dm lists everything you saved, newest first, each with Open
// (the conversation, scrolled to the message) and Remove. Spring keeps the list (mvc/savedmessages),
// so it follows you to another device; only you ever see it.
import { createDialog } from './dialogs.js';

/**
 * Your saved messages: which ones they are, saving and un-saving, and the Saved dialog.
 */
export class SavedItems {
  static TEXTS = Object.freeze({
    empty: 'Nothing saved yet. Hover over a message and press the bookmark to save it for later.',
    loadFailed: 'Could not load your saved messages. Try again.',
    saveFailed: 'Could not save that message. Try again.',
    saved: 'Saved for later.',
    removed: 'Removed from saved.',
    open: 'Open',
    remove: 'Remove',
    inChat: 'in {chat}',
    gone: 'That conversation isn’t one of yours any more.',
  });

  #api;
  #elements;
  #onOpen;
  #onChange;
  #notice;
  #keys = new Set();
  #rows = [];
  #dialog = null;

  /**
   * The key one saved message is known by.
   * @param {string} kind 'dm' or 'group'
   * @param {string|number} chatId
   * @param {string|number} messageId
   * @returns {string}
   */
  static keyFor(kind, chatId, messageId) {
    return `${kind}:${chatId}:${messageId}`;
  }

  /**
   * A message as one line of plain text, for the list: its words without markup or chat
   * markers, cut to 280 characters.
   * @param {string} body
   * @param {Function} [strip] richText.stripChatMarkers
   * @returns {string}
   */
  static excerpt(body, strip = text => text) {
    const text = String(body ?? '')
      .replace(/\[\[thread:[^\]]*\]\]/g, ' ')
      .replace(/<br\s*\/?>|<\/(?:p|div|li)>/gi, ' ')
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&');
    const plain = strip(text).replace(/\s+/g, ' ').trim();
    return plain.length > 280 ? `${plain.slice(0, 279)}…` : plain;
  }

  /**
   * @param {object} options
   * @param {object} options.api messages-api.js
   * @param {object} options.elements button (opens the list), count, dialog, list, status
   * @param {Function} options.onOpen onOpen(kind, chatId, messageId): open the message
   * @param {Function} [options.onChange] onChange(kind, chatId, messageId, saved) after a save or remove
   * @param {HTMLElement} [options.notice] where "Saved for later." is said
   */
  constructor({ api, elements, onOpen, onChange = () => {}, notice = null }) {
    this.#api = api;
    this.#elements = elements;
    this.#onOpen = onOpen;
    this.#onChange = onChange;
    this.#notice = notice;
    if (elements.dialog) this.#dialog = createDialog(elements.dialog);
    elements.button?.addEventListener('click', event => this.open(event.currentTarget));
  }

  /** Reads your saved list from Spring. Best effort: a failure leaves it empty. */
  async load() {
    try {
      this.#rows = (await this.#api.savedMessages()) || [];
    } catch (error) {
      console.warn('Messages: could not load saved messages', error);
      this.#rows = [];
    }
    this.#keys = new Set(this.#rows.map(row => SavedItems.keyFor(row.type, row.chatId, row.messageId)));
    this.#showCount();
    if (this.#elements.button) this.#elements.button.disabled = false;
  }

  /**
   * Whether a message is saved.
   * @returns {boolean}
   */
  has(kind, chatId, messageId) {
    return this.#keys.has(SavedItems.keyFor(kind, chatId, messageId));
  }

  /**
   * Saves (save true) or un-saves a message. Resolves whether it is saved afterwards.
   * @param {string} kind
   * @param {number} chatId
   * @param {object} message the log's message (id, body, senderName, isSelf)
   * @param {object} details { chatName, senderName, strip }
   * @param {boolean} save
   * @returns {Promise<boolean>}
   */
  async toggle(kind, chatId, message, { chatName = '', senderName = '', strip } = {}, save = true) {
    const key = SavedItems.keyFor(kind, chatId, message.id);
    try {
      if (save) {
        const row = await this.#api.saveMessage(kind, chatId, message.id, {
          excerpt: SavedItems.excerpt(message.body, strip) || (message.image ? '🖼 Image' : ''),
          senderName,
          chatName,
        });
        this.#keys.add(key);
        this.#rows = [row || { type: kind, chatId, messageId: String(message.id), senderName, chatName }, ...this.#rows
          .filter(each => SavedItems.keyFor(each.type, each.chatId, each.messageId) !== key)];
      } else {
        await this.#api.unsaveMessage(kind, chatId, message.id);
        this.#keys.delete(key);
        this.#rows = this.#rows.filter(each => SavedItems.keyFor(each.type, each.chatId, each.messageId) !== key);
      }
    } catch (error) {
      console.warn('Messages: could not change a saved message', error);
      this.#say(SavedItems.TEXTS.saveFailed);
      return this.#keys.has(key);
    }
    this.#say(save ? SavedItems.TEXTS.saved : SavedItems.TEXTS.removed);
    this.#showCount();
    this.#onChange(kind, chatId, String(message.id), save);
    if (this.#dialog?.isOpen()) this.#render();
    return save;
  }

  /** Opens the Saved dialog. */
  open(opener) {
    this.#render();
    this.#dialog?.open(opener);
  }

  #say(text) {
    if (this.#notice) this.#notice.textContent = text;
  }

  #showCount() {
    const count = this.#elements.count;
    if (!count) return;
    count.textContent = this.#rows.length ? String(this.#rows.length) : '';
    count.hidden = !this.#rows.length;
  }

  #render() {
    const { list, status } = this.#elements;
    if (!list) return;
    status.textContent = this.#rows.length ? '' : SavedItems.TEXTS.empty;
    list.replaceChildren(...this.#rows.map(row => this.#row(row)));
  }

  #row(row) {
    const item = document.createElement('li');
    item.className = 'dm__saved-item';
    const head = document.createElement('p');
    head.className = 'dm__saved-head';
    const who = document.createElement('strong');
    who.textContent = row.senderName || 'Someone';
    head.appendChild(who);
    if (row.chatName) {
      const where = document.createElement('small');
      where.textContent = ` ${SavedItems.TEXTS.inChat.replace('{chat}', row.chatName)}`;
      head.appendChild(where);
    }
    if (row.savedAt) {
      const when = document.createElement('time');
      const date = new Date(row.savedAt);
      if (!Number.isNaN(date.getTime())) {
        when.dateTime = date.toISOString();
        when.textContent = date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
        head.appendChild(when);
      }
    }
    const words = document.createElement('p');
    words.className = 'dm__saved-text';
    words.textContent = row.excerpt || '…';
    const actions = document.createElement('div');
    actions.className = 'dm__saved-actions';
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'ocs__btn small accent';
    open.textContent = SavedItems.TEXTS.open;
    open.addEventListener('click', () => {
      this.#dialog?.close();
      if (!this.#onOpen(row.type, Number(row.chatId), String(row.messageId))) this.#say(SavedItems.TEXTS.gone);
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'ocs__btn small';
    remove.textContent = SavedItems.TEXTS.remove;
    remove.addEventListener('click', () => {
      remove.disabled = true;
      this.toggle(row.type, Number(row.chatId), { id: row.messageId, body: row.excerpt }, {}, false);
    });
    actions.append(open, remove);
    item.append(head, words, actions);
    return item;
  }
}
