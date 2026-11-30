// The thread panel: Slack's right-hand pane for one message's thread. It shows the message,
// then its replies, with a composer of its own, while the conversation stays open beside it.
// The replies are ordinary messages with a [[thread:<id>]] marker (thread-model.js): the main
// log keeps them but doesn't draw them, and this panel draws them from there with a message
// log of its own, so reactions, Save, Copy link, edit and delete work as they do in the chat.
import { readImageFile } from './dialogs.js';
import { createMessageLog } from './message-log.js';
import { MentionMenu } from './mentions.js';
import { ThreadMarker } from './thread-model.js';

/**
 * One thread at a time, in the panel beside the conversation.
 */
export class ThreadPanel {
  /** Its wording. */
  static TEXTS = Object.freeze({
    title: 'Thread',
    placeholder: 'Reply in thread…',
    send: 'Reply',
    save: 'Save',
    replies: '{count} replies',
    oneReply: '1 reply',
    noReplies: 'No replies yet. Start the thread.',
    sendFailed: 'Could not send your reply. Try again.',
    editFailed: 'Could not save your edit. Try again.',
    tooLong: 'That’s too long for a direct message.',
    gone: 'That message is no longer in this conversation.',
    imageUnreadable: 'Could not read that image. Try a different file.',
  });

  #elements;
  #thread;
  #richText;
  #me;
  #onClose;
  #log;
  #composer;
  #mentions = null;
  #parentKey = null;
  #parentId = null;
  #editing = null;
  #pending = false;
  #image = null;
  #text;

  /**
   * @param {object} options
   * @param {object} options.elements panel, title, subtitle, close, log, form, send, cancel, status,
   *   menuHost (for the "@" menu), imagePreview, imageThumb, imageRemove, imageInput, imageButton
   * @param {object} options.thread the pane from thread.js (find, repliesOf, sendRaw, editRaw,
   *   removeMessage, react, kind)
   * @param {object} options.richText assets/js/chat/rich-text.js
   * @param {object} options.me the signed-in person
   * @param {Function} [options.mentionPeople] who "@" can mention: [{ name, uid }]
   * @param {Function} [options.onSave] Save for later, as the main log has it
   * @param {Function} [options.isSaved]
   * @param {Function} [options.onCopyLink]
   * @param {Function} [options.onClose] after the panel closes
   * @param {Function} [options.subtitle] the open conversation's name, under "Thread"
   */
  constructor({
    elements, thread, richText, me, mentionPeople = null, onSave = null, isSaved = () => false, onCopyLink = null,
    onClose = () => {}, subtitle = () => '', texts = {},
  }) {
    this.#elements = elements;
    this.#thread = thread;
    this.#richText = richText;
    this.#me = me;
    this.#onClose = onClose;
    this.subtitle = subtitle;
    this.#text = { ...ThreadPanel.TEXTS, ...texts };
    this.#log = createMessageLog(elements.log, {
      richText,
      me,
      showThreadReplies: true,
      onEdit: message => this.#beginEdit(message),
      onDelete: (message, button) => thread.removeMessage(message, button),
      onReact: thread.react ? (message, reaction, on) => thread.react(this.#source(message), reaction, on) : null,
      mentionNames: mentionPeople ? () => (mentionPeople() || []).flatMap(person => [person.name, person.uid]) : null,
      onSave: onSave ? (message, saved) => onSave(this.#source(message), saved) : null,
      isSaved: message => isSaved(this.#source(message)),
      onCopyLink: onCopyLink ? (message, button) => onCopyLink(this.#source(message), button) : null,
    });
    this.#composer = richText.createRichComposer({
      placeholder: this.#text.placeholder,
      maxLength: 2000,
      onSubmit: () => this.#submit(),
      onPasteImage: file => this.#attach(file),
    });
    // Where the main composer goes too: before the controls, which line up beneath it.
    const anchor = elements.cancel?.parentNode === elements.form ? elements.cancel : elements.form.firstChild;
    elements.form.insertBefore(this.#composer.element, anchor);
    elements.form.classList.add('chat-form--rich');
    if (mentionPeople && elements.menuHost) {
      this.#mentions = new MentionMenu({
        composer: this.#composer,
        host: elements.menuHost,
        people: () => (this.isOpen() ? mentionPeople() : []),
        me,
        wholeGroup: () => thread.kind() === 'group',
      });
    }
    elements.form.addEventListener('submit', event => {
      event.preventDefault();
      this.#submit();
    });
    elements.close.addEventListener('click', () => this.close());
    elements.cancel?.addEventListener('click', () => this.#resetEdit());
    elements.imageButton?.addEventListener('click', () => elements.imageInput?.click());
    elements.imageInput?.addEventListener('change', event => {
      this.#attach(event.target.files?.[0]);
      event.target.value = '';
    });
    elements.imageRemove?.addEventListener('click', () => this.#clearImage());
    elements.panel.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || this.#mentions?.isOpen()) return;
      event.preventDefault();
      if (this.#editing) this.#resetEdit();
      else this.close();
    });
  }

  /** Whether a thread is showing. */
  isOpen() {
    return !this.#elements.panel.hidden;
  }

  /** The id of the message whose thread is showing, or null. */
  parentId() {
    return this.isOpen() ? this.#parentId : null;
  }

  /**
   * Shows a message's thread and puts the cursor in its composer.
   * @param {object} message a message from the main log (it has key and id)
   */
  open(message) {
    if (!message?.id) return;
    if (this.#parentId !== String(message.id)) {
      this.#resetEdit();
      this.#clearImage();
    }
    this.#parentKey = message.key;
    this.#parentId = String(message.id);
    this.#elements.panel.hidden = false;
    this.#elements.panel.closest('.dm')?.classList.add('has-thread');
    this.#render();
    this.#composer.focus();
  }

  close() {
    if (!this.isOpen()) return;
    this.#elements.panel.hidden = true;
    this.#elements.panel.closest('.dm')?.classList.remove('has-thread');
    this.#parentKey = null;
    this.#parentId = null;
    this.#resetEdit();
    this.#clearImage();
    this.#log.clear();
    this.#onClose();
  }

  /**
   * Draws the thread again when it is the one showing (a reply came, a reaction changed).
   * @param {string} parentId
   */
  refresh(parentId) {
    if (this.isOpen() && String(parentId) === this.#parentId) this.#render();
  }

  // The main log's copy of a message the panel drew: that is the one with the conversation's state.
  #source(message) {
    return this.#thread.find(message.key) || message;
  }

  #render() {
    const parent = this.#thread.find(this.#parentKey);
    const { elements } = this;
    if (!parent) {
      this.#log.showEmpty(this.#text.gone);
      return;
    }
    const replies = this.#thread.repliesOf(this.#parentId);
    const atBottom = this.#nearBottom();
    this.#log.clear();
    this.#log.append({ ...parent }, parent.isSelf);
    const shown = replies.filter(reply => !reply.deleted);
    const divider = document.createElement('div');
    divider.className = 'chat-day dm__side-divider';
    divider.setAttribute('role', 'separator');
    divider.textContent = !shown.length ? this.#text.noReplies
      : shown.length === 1 ? this.#text.oneReply
        : this.#text.replies.replace('{count}', String(shown.length));
    elements.log.appendChild(divider);
    replies.forEach(reply => this.#log.append({ ...reply }, reply.isSelf));
    [parent, ...replies].forEach(message => {
      if (message.reactions?.length) this.#log.setReactions(message.key, message.reactions);
    });
    elements.title.textContent = this.#text.title;
    elements.subtitle.textContent = this.subtitle() || '';
    if (atBottom) elements.log.scrollTop = elements.log.scrollHeight;
  }

  #nearBottom() {
    const log = this.#elements.log;
    return !log.childElementCount || log.scrollHeight - log.scrollTop - log.clientHeight < 60;
  }

  get elements() {
    return this.#elements;
  }

  #status(message) {
    this.#elements.status.textContent = message;
    this.#elements.status.hidden = !message;
  }

  #beginEdit(message) {
    if (this.#pending || !message || message.deleted) return;
    this.#editing = this.#source(message);
    this.#composer.setHTML(ThreadMarker.extract(this.#editing.body).html);
    this.#elements.send.textContent = this.#text.save;
    if (this.#elements.cancel) this.#elements.cancel.hidden = false;
    this.#composer.focus();
  }

  #resetEdit() {
    this.#editing = null;
    this.#composer.clear();
    this.#elements.send.textContent = this.#text.send;
    if (this.#elements.cancel) this.#elements.cancel.hidden = true;
    this.#status('');
  }

  async #attach(file) {
    if (!file || this.#editing) return;
    if (file.type && !file.type.startsWith('image/')) return;
    try {
      this.#image = await readImageFile(file);
    } catch {
      this.#status(this.#text.imageUnreadable);
      return;
    }
    if (this.#elements.imageThumb) this.#elements.imageThumb.src = this.#image;
    this.#elements.imagePreview?.classList.remove('hidden');
  }

  #clearImage() {
    this.#image = null;
    this.#elements.imagePreview?.classList.add('hidden');
    this.#elements.imageThumb?.removeAttribute('src');
  }

  async #submit() {
    if (this.#pending || !this.#parentId || this.#composer.isOverLimit()) return;
    if (this.#composer.isEmpty() && !this.#image) return;
    const html = this.#composer.getHTML();
    const body = ThreadMarker.add(html, this.#parentId);
    const editing = this.#editing;
    this.#pending = true;
    this.#elements.send.disabled = true;
    this.#status('');
    try {
      if (editing) {
        await this.#thread.editRaw(editing, body);
        this.#resetEdit();
      } else {
        await this.#thread.sendRaw(body, this.#image);
        if (this.#composer.getHTML() === html) this.#composer.clear();
        this.#clearImage();
      }
      this.#elements.log.scrollTop = this.#elements.log.scrollHeight;
    } catch (error) {
      console.warn('Messages: could not save the thread reply', error);
      this.#status(error?.tooLong ? this.#text.tooLong : (editing ? this.#text.editFailed : this.#text.sendFailed));
    } finally {
      this.#pending = false;
      this.#elements.send.disabled = false;
    }
  }

  /** Takes the panel's listeners and menus off the page. */
  destroy() {
    this.#mentions?.destroy();
    this.#composer.destroy();
    this.#log.destroy();
  }
}
