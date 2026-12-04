// Threads, the way Slack has them: a reply in a thread is an ordinary message whose body
// starts with a [[thread:<parent message id>]] marker, so Spring stores it with no change and
// everyone in the conversation sees the same threads (pins work the same way,
// conversation-model.js). The marker comes before any reply, files or code marker. With
// "|channel" the reply was also sent to the conversation, and shows in it too.
//
//   [[thread:345]] <p>Good idea</p>
//   [[thread:345|channel]] <p>Also posting this for everyone</p>
//
// message-log.js keeps thread replies out of the conversation and draws a summary under the
// message they answer; thread-panel.js shows a thread beside the conversation.

const PATTERN = /^\s*\[\[thread:([^|\]\s]+)(\|channel)?\]\]\s*/;

/**
 * The [[thread:…]] marker: writing it and reading it.
 */
export class ThreadMarker {
  /**
   * A body as a reply in the thread of parentId.
   * @param {string} html what the reply says (with any reply, files or code marker)
   * @param {string|number} parentId the id of the message the thread hangs from
   * @param {{alsoToChannel?: boolean}} options alsoToChannel: show it in the conversation too
   * @returns {string}
   */
  static add(html, parentId, { alsoToChannel = false } = {}) {
    const id = String(parentId ?? '').trim();
    if (!id || /[|\]\s]/.test(id)) throw new TypeError(`ThreadMarker.add: a thread needs its message's id, not ${JSON.stringify(parentId)}`);
    return `[[thread:${id}${alsoToChannel ? '|channel' : ''}]] ${html || ''}`.trim();
  }

  /**
   * A stored body read apart.
   * @param {string} body
   * @returns {{parentId: string|null, alsoToChannel: boolean, html: string}} html is the body
   *   without the marker; parentId is null for a message that isn't in a thread
   */
  static extract(body) {
    const text = String(body ?? '');
    const match = PATTERN.exec(text);
    if (!match) return { parentId: null, alsoToChannel: false, html: text };
    return { parentId: match[1], alsoToChannel: Boolean(match[2]), html: text.slice(match[0].length) };
  }
}

/**
 * What the summary under a message says about its thread.
 */
export class ThreadSummary {
  /**
   * @param {Array<object>} replies the thread's replies, oldest first (message-log.js's stored messages)
   * @param {{you: string}} names what your own messages are called
   * @returns {{count: number, lastAt: Date|null, people: Array<string>}} the replies not deleted,
   *   when the newest came, and up to three of the people who replied, newest first
   */
  static of(replies, { you = 'You' } = {}) {
    const live = (replies || []).filter(reply => !reply.deleted);
    const people = [];
    [...live].reverse().forEach(reply => {
      const name = reply.isSelf ? you : reply.senderName;
      if (name && !people.includes(name) && people.length < 3) people.push(name);
    });
    const last = live.length ? new Date(live[live.length - 1].sentAt) : null;
    return { count: live.length, lastAt: last && !Number.isNaN(last.getTime()) ? last : null, people };
  }

  /**
   * "1 reply" or "4 replies".
   * @param {number} count
   * @returns {string}
   */
  static countText(count) {
    return count === 1 ? '1 reply' : `${count} replies`;
  }
}
