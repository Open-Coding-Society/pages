// The Slack-style tools around /dm's conversation that the page keeps in this browser
// (local-prefs.js): Save for later and the Saved items dialog, the conversation's star, and
// Copy link. Also the account card at the foot of the list and the unread count in the tab's
// title. messages-page.js makes one and hands its methods to the thread.
import { initialsFor } from './messages-model.js';
import { RecordMarkers } from './record-markers.js';
import { SavedPanel } from './saved-panel.js';
import { conversationHref } from './sidebar.js';

// How much of a saved message the Saved items dialog keeps.
const EXCERPT_LENGTH = 200;

/**
 * Saved items, the star and Copy link for the open conversation.
 */
export class WorkspaceTools {
  #elements;
  #saved;
  #starred;
  #richText;
  #me;
  #active;
  #conversationName;
  #onStarChange;
  #notice;
  #panel;

  /**
   * @param {object} options
   * @param {object} options.elements { savedButton, savedCount, savedDialog, savedList, savedStatus, star, notice }
   * @param {object} options.saved SavedItems
   * @param {object} options.starred Starred
   * @param {object} options.richText rich-text.js (replyExcerpt, for a saved message's words)
   * @param {object} options.me the account
   * @param {Function} options.active () => { kind, id } of the open conversation, or null
   * @param {Function} options.conversationName () => the open conversation's name
   * @param {Function} options.openMessage openMessage(kind, id, messageId) goes to a saved message;
   *   answers whether the conversation could open
   * @param {Function} options.onStarChange the sidebar redraws
   */
  constructor({ elements, saved, starred, richText, me, active, conversationName, openMessage, onStarChange }) {
    this.#elements = elements;
    this.#saved = saved;
    this.#starred = starred;
    this.#richText = richText;
    this.#me = me;
    this.#active = active;
    this.#conversationName = conversationName;
    this.#onStarChange = onStarChange;
    this.#notice = elements.notice;
    this.#panel = new SavedPanel({
      elements: { dialog: elements.savedDialog, list: elements.savedList, status: elements.savedStatus },
      saved,
      onChange: () => this.#showSavedCount(),
      onOpen: item => {
        if (!openMessage(item.kind, Number(item.conversationId), String(item.messageId))) {
          this.#notice.textContent = 'That conversation isn’t in your list any more.';
        }
      },
    });
    elements.savedButton.addEventListener('click', event => this.#panel.open(event.currentTarget));
    elements.star.addEventListener('click', () => this.#toggleStar());
    this.#showSavedCount();
  }

  /**
   * Says who is chatting at the foot of the list and, for a guest, shows the banner.
   * @param {object} elements { card, name, avatar, status, banner, bannerName, bannerWhy, newGuest, bannerNewGuest }
   * @param {object} me the account
   * @param {object|null} guest the GuestMode, or null when signed in
   * @param {string} why 'signed-out' or 'offline', for a guest
   */
  static showWhoIsChatting(elements, me, guest, why) {
    elements.name.textContent = me.name;
    elements.avatar.textContent = initialsFor(me.name);
    elements.status.textContent = guest ? 'Guest · kept in this browser' : 'Signed in';
    elements.card.classList.toggle('is-guest', Boolean(guest));
    if (!guest) return;
    elements.bannerName.textContent = me.name;
    elements.bannerWhy.textContent = why === 'offline' ? 'The school’s server isn’t answering, so for now' : 'You aren’t signed in, so';
    elements.banner.hidden = false;
    elements.newGuest.classList.remove('hidden');
    const newGuest = () => {
      if (!window.confirm('Become a new guest in this tab? The guest you are now stays in this browser, and you can message them.')) return;
      guest.newGuest();
      window.location.reload();
    };
    elements.newGuest.addEventListener('click', newGuest);
    elements.bannerNewGuest.addEventListener('click', newGuest);
  }

  /**
   * The tab's title counts the conversations waiting, as Slack's does.
   * @param {{groups: Array, conversations: Array}} state
   * @param {string} baseTitle the page's own title
   */
  static showUnreadInTitle(state, baseTitle) {
    const waiting = [...state.groups, ...state.conversations].filter(item => item.unreadCount > 0).length;
    document.title = waiting ? `(${waiting}) ${baseTitle}` : baseTitle;
  }

  /**
   * Saves a message of the open conversation for later, or forgets it.
   * @param {object} message message-log.js's stored message
   * @returns {boolean} whether it is saved now
   */
  toggleSaved(message) {
    const active = this.#active();
    if (!active || !message?.id) return false;
    const now = this.#saved.toggle({
      kind: active.kind, conversationId: active.id, conversationName: this.#conversationName(), messageId: message.id,
      sender: message.isSelf ? this.#me.name : message.senderName,
      excerpt: WorkspaceTools.excerptOf(message.body, this.#richText),
      sentAt: message.sentAt,
    });
    this.#showSavedCount();
    return now;
  }

  /**
   * A saved message's words: a record's line as the chat shows it (record-markers.js), or the
   * body as a reply quotes it.
   */
  static excerptOf(body, richText) {
    const record = RecordMarkers.plainText(body);
    if (record !== null) return record.length > EXCERPT_LENGTH ? `${record.slice(0, EXCERPT_LENGTH - 1).trimEnd()}…` : record;
    return typeof richText?.replyExcerpt === 'function' ? richText.replyExcerpt(body, EXCERPT_LENGTH) : '';
  }

  /** @returns {boolean} whether a message of the open conversation is saved */
  isSaved(message) {
    const active = this.#active();
    return Boolean(active) && this.#saved.has(active.kind, active.id, message.id);
  }

  /**
   * Copies a link that opens the conversation at this message (?group=12&message=345).
   * Where the clipboard refuses, the page's notice shows the link to copy by hand.
   * @returns {Promise<boolean>} whether it was copied
   */
  async copyLink(message) {
    const active = this.#active();
    if (!active || !message?.id) return false;
    const url = `${location.origin}${location.pathname}${conversationHref(active.kind, active.id)}&message=${encodeURIComponent(message.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      return true;
    } catch (error) {
      console.warn('Messages: the clipboard refused the link', error);
      this.#notice.textContent = `Copy this link: ${url}`;
      return false;
    }
  }

  /** Shows the star for the open conversation (hidden when none is open). */
  showStar() {
    const active = this.#active();
    const star = this.#elements.star;
    const on = Boolean(active) && this.#starred.has(active.kind, active.id);
    star.classList.toggle('hidden', !active);
    star.setAttribute('aria-pressed', String(on));
    star.title = on ? 'Unstar this conversation' : 'Star this conversation';
    star.setAttribute('aria-label', star.title);
    const glyph = star.querySelector('i');
    if (glyph) glyph.className = `fa${on ? 's' : 'r'} fa-star`;
  }

  #toggleStar() {
    const active = this.#active();
    if (!active) return;
    this.#starred.toggle(active.kind, active.id);
    this.showStar();
    this.#onStarChange();
  }

  #showSavedCount() {
    const count = this.#saved.list().length;
    this.#elements.savedCount.textContent = count ? String(count) : '';
  }
}
