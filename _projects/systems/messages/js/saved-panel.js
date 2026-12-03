// Saved items (Slack's "Save for later"): the dialog that lists the messages you saved, newest
// saved first, each with the conversation it is in, who wrote it and its words. Open goes to
// the message in its conversation; Remove forgets it. What is saved lives in this browser
// (local-prefs.js's SavedItems).
import { createDialog } from './dialogs.js';

/**
 * The Saved items dialog.
 */
export class SavedPanel {
  /** What the dialog says. */
  static TEXTS = Object.freeze({
    empty: 'Nothing saved yet. Hover a message and press the bookmark to keep it here.',
    open: 'Open',
    remove: 'Remove',
    count: '{count} saved',
    from: '{sender} in {conversation}',
  });

  #elements;
  #saved;
  #onOpen;
  #onChange;
  #dialog;

  /**
   * @param {object} options
   * @param {object} options.elements { dialog, list, status }
   * @param {object} options.saved SavedItems
   * @param {Function} options.onOpen onOpen(item): go to the message
   * @param {Function} options.onChange called after an item is removed (the count changes)
   */
  constructor({ elements, saved, onOpen, onChange = () => {} }) {
    this.#elements = elements;
    this.#saved = saved;
    this.#onOpen = onOpen;
    this.#onChange = onChange;
    this.#dialog = createDialog(elements.dialog);
  }

  /** Opens the dialog. @param {HTMLElement} opener focus goes back here */
  open(opener) {
    this.render();
    this.#dialog.open(opener);
  }

  /** Closes the dialog. */
  close() {
    this.#dialog.close();
  }

  /** Draws the list. */
  render() {
    const items = this.#saved.list();
    const { list, status } = this.#elements;
    status.textContent = items.length ? SavedPanel.#fill(SavedPanel.TEXTS.count, { count: items.length }) : SavedPanel.TEXTS.empty;
    list.replaceChildren(...items.map(item => this.#row(item)));
  }

  #row(item) {
    const row = document.createElement('article');
    row.className = 'dm__saved-item';
    const head = document.createElement('p');
    head.className = 'dm__saved-from';
    head.textContent = SavedPanel.#fill(SavedPanel.TEXTS.from, {
      sender: item.sender || 'Someone', conversation: item.conversationName || 'a conversation',
    });
    const when = item.sentAt ? new Date(item.sentAt) : null;
    if (when && !Number.isNaN(when.getTime())) {
      const time = document.createElement('time');
      time.dateTime = when.toISOString();
      time.textContent = when.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
      head.append(' · ', time);
    }
    const words = document.createElement('p');
    words.className = 'dm__saved-text';
    words.textContent = item.excerpt || '…';
    const actions = document.createElement('div');
    actions.className = 'ocs__links';
    const open = SavedPanel.#button(SavedPanel.TEXTS.open, 'ocs__btn small accent fill', () => {
      this.close();
      this.#onOpen(item);
    });
    const remove = SavedPanel.#button(SavedPanel.TEXTS.remove, 'ocs__btn small', () => {
      this.#saved.remove(item.kind, item.conversationId, item.messageId);
      this.render();
      this.#onChange();
    });
    actions.append(open, remove);
    row.append(head, words, actions);
    return row;
  }

  static #button(label, className, onClick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = label;
    button.addEventListener('click', onClick);
    return button;
  }

  static #fill(template, values) {
    return String(template).replace(/\{(\w+)\}/g, (slot, key) => (key in values ? String(values[key]) : slot));
  }
}
