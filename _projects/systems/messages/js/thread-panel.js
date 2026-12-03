// The thread panel, Slack's way of replying to one message without filling the chat: it opens
// beside the conversation (over it on a phone) with the message, its replies and a composer of
// its own. The replies are messages with a [[thread:…]] marker (thread-replies.js), so the
// panel only draws what the conversation already loaded (thread.js's thread()) and sends
// through the conversation (sendThreadReply). It redraws when that thread changes.
import { MentionMenu } from './mentions.js';

/**
 * The panel beside the conversation that shows one thread.
 */
export class ThreadPanel {
  /** What the panel says; the page can pass its own over these. */
  static TEXTS = Object.freeze({
    title: 'Thread',
    in: 'in {name}',
    placeholder: 'Reply in thread…',
    send: 'Reply',
    alsoSend: 'Also send to {name}',
    gone: 'That message isn’t in this conversation any more.',
    oneReply: '1 reply',
    manyReplies: '{count} replies',
  });

  #elements;
  #pane;
  #log;
  #composer;
  #mentions = null;
  #text;
  #onOpenChange;
  #conversationName = () => '';
  #parentId = null;
  #sending = false;

  /**
   * @param {object} options
   * @param {object} options.elements { panel, title, subtitle, log, form, send, alsoSend, alsoLabel, status, close, menuHost }
   * @param {object} options.pane thread.js's pane: thread(parentId), createThreadLog(element), sendThreadReply(…)
   * @param {object} options.richText rich-text.js (createRichComposer)
   * @param {Function} options.conversationName () => the open conversation's name
   * @param {Function} options.mentionPeople () => people who can be mentioned, or null for none
   * @param {string} options.myUid never offered as a mention
   * @param {Function} options.onOpenChange onOpenChange(isOpen): the page widens or narrows its layout
   * @param {object} options.texts wording over TEXTS
   */
  constructor({ elements, pane, richText, conversationName, mentionPeople = null, myUid = '', onOpenChange = () => {}, texts = {} }) {
    this.#elements = elements;
    this.#pane = pane;
    this.#text = { ...ThreadPanel.TEXTS, ...texts };
    this.#onOpenChange = onOpenChange;
    this.#conversationName = conversationName;
    this.#log = pane.createThreadLog(elements.log);
    this.#composer = richText.createRichComposer({
      placeholder: this.#text.placeholder, maxLength: 2000, onSubmit: () => this.#send(),
    });
    elements.form.insertBefore(this.#composer.element, elements.form.firstChild);
    if (mentionPeople && elements.menuHost) {
      this.#mentions = new MentionMenu({ composer: this.#composer, host: elements.menuHost, people: mentionPeople, exclude: myUid });
    }
    elements.form.addEventListener('submit', event => {
      event.preventDefault();
      this.#send();
    });
    elements.close.addEventListener('click', () => this.close());
    elements.panel.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || this.#mentions?.isOpen()) return;
      event.preventDefault();
      this.close();
    });
  }

  /** @returns {boolean} */
  isOpen() {
    return this.#parentId !== null;
  }

  /** @returns {string|null} the id of the message whose thread is open */
  parentId() {
    return this.#parentId;
  }

  /**
   * Opens a message's thread.
   * @param {object} parent the message (message-log.js's stored copy)
   * @param {string|null} focusKey a reply to scroll to and mark, or null for the newest
   */
  open(parent, focusKey = null) {
    if (!parent?.id) return;
    const changed = this.#parentId !== String(parent.id);
    this.#parentId = String(parent.id);
    this.#elements.panel.hidden = false;
    this.#onOpenChange(true);
    if (changed) {
      this.#composer.clear();
      this.#elements.alsoSend.checked = false;
      this.#say('');
    }
    this.#elements.alsoLabel.textContent = this.#fill(this.#text.alsoSend, { name: this.#conversationName() });
    this.render();
    if (focusKey) this.#log.reveal(focusKey);
    this.#composer.focus();
  }

  /** Closes the panel. */
  close() {
    if (!this.isOpen()) return;
    this.#parentId = null;
    this.#elements.panel.hidden = true;
    this.#log.clear();
    this.#onOpenChange(false);
  }

  /**
   * Redraws the open thread when its messages changed (message-log.js's onThreadActivity).
   * @param {string} parentId the thread that changed
   */
  refresh(parentId) {
    if (this.isOpen() && String(parentId) === this.#parentId) this.render();
  }

  /** Draws the open thread from the conversation's messages. */
  render() {
    const { parent, replies } = this.#pane.thread(this.#parentId);
    const log = this.#elements.log;
    const stick = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
    this.#elements.title.textContent = this.#text.title;
    this.#elements.subtitle.textContent = this.#fill(this.#text.in, { name: this.#conversationName() });
    if (!parent) {
      this.#log.showEmpty(this.#text.gone);
      return;
    }
    this.#log.clear();
    this.#log.append(ThreadPanel.#plain(parent), parent.isSelf);
    if (parent.reactions?.length) this.#log.setReactions(parent.key, parent.reactions);
    const live = replies.filter(reply => !reply.deleted).length;
    if (replies.length) {
      const divider = document.createElement('div');
      divider.className = 'chat-thread-divider';
      divider.setAttribute('role', 'separator');
      divider.textContent = live === 1 ? this.#text.oneReply : this.#fill(this.#text.manyReplies, { count: live });
      log.appendChild(divider);
    }
    replies.forEach(reply => {
      this.#log.append(ThreadPanel.#plain(reply), reply.isSelf);
      if (reply.reactions?.length) this.#log.setReactions(reply.key, reply.reactions);
    });
    if (stick || !replies.length) log.scrollTop = log.scrollHeight;
  }

  /** Takes the panel's listeners and menus away (the page never does; tests do). */
  destroy() {
    this.close();
    this.#mentions?.destroy();
    this.#composer.destroy();
    this.#log.destroy();
  }

  // A message as the panel's log should draw it: not as a thread reply (the panel is the
  // thread), so without the thread fields.
  static #plain(stored) {
    const { threadOf, alsoToChannel, isSelf, reactions, ...message } = stored;
    return message;
  }

  async #send() {
    if (this.#sending || !this.isOpen() || this.#composer.isEmpty() || this.#composer.isOverLimit()) return;
    const parentId = this.#parentId;
    const html = this.#composer.getHTML();
    this.#sending = true;
    this.#elements.send.disabled = true;
    this.#say('');
    const problem = await this.#pane.sendThreadReply(parentId, html, { alsoToChannel: this.#elements.alsoSend.checked });
    this.#sending = false;
    this.#elements.send.disabled = false;
    if (problem) {
      this.#say(problem);
      return;
    }
    // Words typed while it sent stay for the next reply.
    if (this.#composer.getHTML() === html) this.#composer.clear();
    this.#elements.alsoSend.checked = false;
    this.#composer.focus();
  }

  #say(message) {
    this.#elements.status.textContent = message;
    this.#elements.status.hidden = !message;
  }

  #fill(template, values) {
    return String(template).replace(/\{(\w+)\}/g, (slot, key) => (key in values ? String(values[key]) : slot));
  }
}
