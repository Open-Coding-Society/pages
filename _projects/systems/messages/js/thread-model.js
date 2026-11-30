// Threads, as Slack has them: replies that sit under one message instead of in the main
// conversation. Like a reply's quote or a pin, a thread reply is an ordinary message whose
// body starts with a marker, so Spring stores it with no new column and everyone in the chat
// sees the same threads:
//
//   [[thread:<parent message id>]] <the reply's own html>
//
// The thread marker always comes first, before any [[reply:…]], [[files:…]] or [[code:…]]
// marker. Spring reads it too (MentionParser.threadParent), to tell the people in a thread
// about a new reply, and PushNotificationService leaves it out of a phone notification.

const THREAD_PATTERN = /^\s*\[\[thread:([A-Za-z0-9-]{1,64})\]\]\s*/;

/**
 * Reading and writing the thread marker. Pure: no DOM.
 */
export class ThreadMarker {
  /**
   * The body to send for a reply in a thread.
   * @param {string} html what was typed (it may already carry other markers)
   * @param {string|number} parentId the id of the message the thread is under
   * @returns {string}
   */
  static add(html, parentId) {
    const id = String(parentId ?? '').trim();
    if (!/^[A-Za-z0-9-]{1,64}$/.test(id)) {
      throw new TypeError(`ThreadMarker.add: a thread needs its message's id, not ${JSON.stringify(parentId)}`);
    }
    return `[[thread:${id}]] ${html || ''}`.trim();
  }

  /**
   * A stored body, taken apart.
   * @param {string} body
   * @returns {{parentId: string|null, html: string}} the parent's id (null for a message in the
   *   main conversation) and the body without the marker
   */
  static extract(body) {
    const text = String(body ?? '');
    const match = text.match(THREAD_PATTERN);
    if (!match) return { parentId: null, html: text };
    return { parentId: match[1], html: text.slice(match[0].length) };
  }

  /**
   * Whether a body is a thread reply.
   * @param {string} body
   * @returns {boolean}
   */
  static isReply(body) {
    return THREAD_PATTERN.test(String(body ?? ''));
  }

  /**
   * What a thread's summary line says under its message.
   * @param {Array<{senderName: string, sentAt: string, isSelf: boolean, deleted: boolean}>} replies
   *   the thread's replies, oldest first
   * @returns {{count: number, names: string[], lastAt: Date|null}} replies that weren't deleted,
   *   up to three different people who wrote them (newest first), and when the last one came
   */
  static summary(replies) {
    const shown = (replies || []).filter(reply => reply && !reply.deleted);
    const names = [];
    for (let i = shown.length - 1; i >= 0 && names.length < 3; i -= 1) {
      const name = shown[i].isSelf ? 'You' : shown[i].senderName;
      if (name && !names.includes(name)) names.push(name);
    }
    const last = shown.length ? new Date(shown[shown.length - 1].sentAt) : null;
    return { count: shown.length, names, lastAt: last && !Number.isNaN(last.getTime()) ? last : null };
  }
}
