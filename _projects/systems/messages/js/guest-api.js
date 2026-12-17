// The guest stand-in for messages-api.js. A visitor who isn't signed in still gets /dm: a
// random guest account whose groups, direct messages, reactions and small shared files are
// kept in this browser (guest-store.js). Each call answers in the shape Spring answers in,
// and publishes the frame Spring's socket would send (guest-socket.js), so thread.js, the
// sidebar and the dialogs work unchanged. Nothing here makes a network request.
import { GuestStore } from './guest-store.js';
import { RecordMarkers } from './record-markers.js';

const MIN_SEARCH_LENGTH = 2;
const MAX_SEARCH_RESULTS = 50;
const REACTIONS = Object.freeze(['like', 'love', 'haha', 'wow', 'sad', 'celebrate']);

// The helper bot's tips, matched to a word in the message, or taken in turn.
const TIPS = Object.freeze([
  { words: ['thread'], text: 'Hover any message and press the speech bubble to reply in a thread, so side conversations stay tidy.' },
  { words: ['mention', '@'], text: 'Type @ and a name to mention someone. Mentions of you are highlighted.' },
  { words: ['emoji', 'react'], text: 'Type :tada: or :fire: and it becomes 🎉 🔥 when you send. Hover a message to react.' },
  { words: ['file', 'image', 'picture', 'photo'], text: 'Paste or drop an image on the chat, or press + to attach. In a group you can share small files too.' },
  { words: ['save', 'bookmark'], text: 'Press the bookmark on a message to save it for later. Saved items are at the top of the sidebar.' },
  { words: ['star', 'favorite', 'favourite'], text: 'Star a conversation with the ☆ in its header to keep it at the top of the sidebar.' },
  { words: ['edit'], text: 'Press ↑ in an empty message box to edit your last message.' },
  { words: ['command', 'code', '/'], text: 'Type / for commands, like /code for a code block, /me and /shrug.' },
  { words: ['sign', 'login', 'account', 'real'], text: 'Sign in to message your classmates. Guest messages stay in this browser only.' },
]);

const refuse = (status, reason, message) => Object.assign(new Error(message), { status, reason });

// Plain text for a search excerpt: a record as the line the chat shows, else no tags and no
// chat markers.
const plainText = html => RecordMarkers.plainText(html) ?? String(html || '')
  .replace(/\[\[[a-z]+:[^\]]*\]\]/g, ' ')
  .replace(/<[^>]*>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ')
  .trim();

/**
 * messages-api.js's calls for a guest, answered from this browser's storage.
 */
export class GuestApi {
  /** The largest file a guest can share: localStorage holds only a few megabytes in all. */
  static MAX_FILE_BYTES = 512 * 1024;

  #store;
  #relay;
  #me;
  #now;
  #setTimer;
  #tipCount = 0;

  /**
   * @param {object} options
   * @param {GuestStore} options.store
   * @param {object} options.relay a GuestRelay (publish(topic, frame))
   * @param {object} options.me the guest (GuestStore.identity())
   * @param {Function} options.now () => Date
   * @param {Function} options.setTimer setTimer(fn, ms), for the helper's answers
   */
  constructor({ store, relay, me, now = () => new Date(), setTimer = (fn, ms) => setTimeout(fn, ms) }) {
    if (!me?.uid) throw new TypeError('GuestApi: me must be a guest from GuestStore.identity()');
    this.#store = store;
    this.#relay = relay;
    this.#me = me;
    this.#now = now;
    this.#setTimer = setTimer;
  }

  // ── People ───────────────────────────────────────────────────────────────────────
  /** @returns {Promise<object>} the guest */
  async currentPerson() {
    return { ...this.#me };
  }

  /**
   * People whose name or uid holds every typed word: the helper and the other guests made in
   * this browser.
   * @param {string} query
   * @returns {Promise<Array>}
   */
  async searchPeople(query) {
    const terms = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
    return this.#store.read().people
      .filter(person => terms.every(term => `${person.name}\n${person.uid}`.toLowerCase().includes(term)))
      .map(GuestApi.#personOut);
  }

  // ── Direct messages ────────────────────────────────────────────────────────────────
  /** @returns {Promise<Array>} your conversations, the most recent first, with unread counts */
  async conversations() {
    const data = this.#store.read();
    return data.conversations
      .filter(conversation => conversation.participantIds.includes(this.#me.id))
      .map(conversation => {
        const list = data.messages[`dm:${conversation.id}`] || [];
        return {
          id: conversation.id,
          participants: conversation.participantIds.filter(id => id !== this.#me.id)
            .map(id => GuestApi.#personOut(GuestApi.#person(data, id))),
          unreadCount: this.#unread(data, `dm:${conversation.id}`),
          lastMessageAt: list.length ? list[list.length - 1].sentAt : null,
        };
      })
      .sort((a, b) => String(b.lastMessageAt || '').localeCompare(String(a.lastMessageAt || '')));
  }

  /**
   * The conversation with exactly these people, made if it doesn't exist yet.
   * @param {Array<number>} otherPersonIds
   * @returns {Promise<object>} { id, participants }
   */
  async startConversation(otherPersonIds) {
    const ids = [...new Set([...(otherPersonIds || []).map(Number), this.#me.id])].sort((a, b) => a - b);
    if (ids.length < 2) throw refuse(400, 'no_one_to_message', 'Pick someone to message');
    return this.#store.update(data => {
      if (!ids.every(id => GuestApi.#person(data, id))) throw refuse(404, 'unknown_person', 'No such person');
      const same = data.conversations.find(conversation =>
        [...conversation.participantIds].sort((a, b) => a - b).join(',') === ids.join(','));
      if (same) return { id: same.id };
      const id = GuestStore.nextId(data, 'conversation');
      data.conversations.push({ id, participantIds: ids });
      data.messages[`dm:${id}`] = [];
      return { id };
    });
  }

  /** @returns {Promise<Array>} a conversation's messages, oldest first */
  async dmMessages(id) {
    const data = this.#store.read();
    const conversation = this.#conversation(data, id);
    return (data.messages[`dm:${conversation.id}`] || []).map(message => this.#dmOut(data, conversation.id, message));
  }

  /** Sends a direct message, and answers with its saved event. */
  async sendDm(id, body, image = null) {
    const saved = this.#store.update(data => {
      const conversation = this.#conversation(data, id);
      const message = this.#newMessage(data, `dm:${conversation.id}`, body, image);
      this.#markRead(data, `dm:${conversation.id}`, message.id);
      return { conversation, event: { ...this.#dmOut(data, conversation.id, message), type: 'message' } };
    });
    this.#relay.publish(`/topic/dm/${saved.conversation.id}`, saved.event);
    if (saved.conversation.participantIds.includes(GuestStore.HELPER.id)) this.#helperAnswers('dm', saved.conversation.id, body, null);
    return saved.event;
  }

  /** Changes the words of one of your direct messages. */
  async editDm(id, messageId, body) {
    const conversationId = this.#editOwn(`dm`, id, messageId, body);
    this.#relay.publish(`/topic/dm/${conversationId}`, { type: 'edited', id: String(messageId), conversationId, body });
    return null;
  }

  /** Deletes one of your direct messages: it stays in the chat as deleted. */
  async deleteDm(id, messageId) {
    const conversationId = this.#store.update(data => {
      const conversation = this.#conversation(data, id);
      const message = this.#ownMessage(data, `dm:${conversation.id}`, messageId);
      Object.assign(message, { deleted: true, body: '', image: null });
      return conversation.id;
    });
    this.#relay.publish(`/topic/dm/${conversationId}`, {
      type: 'deleted', id: String(messageId), conversationId, senderUid: this.#me.uid, deleted: true,
    });
    return null;
  }

  /** Marks a conversation read up to its newest message. */
  async markDmRead(id) {
    this.#store.update(data => {
      const conversation = this.#conversation(data, id);
      const list = data.messages[`dm:${conversation.id}`] || [];
      if (list.length) this.#markRead(data, `dm:${conversation.id}`, list[list.length - 1].id);
    });
    return null;
  }

  /** @returns {Promise<object>} the conversation's reactions by message id */
  async dmReactions(id) {
    const data = this.#store.read();
    return this.#reactionsOut(data, `dm:${this.#conversation(data, id).id}`);
  }

  /** Adds (on) or takes back your reaction to a direct message. */
  async setDmReaction(id, messageId, reaction, on) {
    const result = this.#react('dm', id, messageId, reaction, on);
    this.#relay.publish(`/topic/dm/${result.conversationId}`, {
      type: 'reactions', id: String(messageId), conversationId: result.conversationId, reactions: result.reactions,
    });
    return { messageId: String(messageId), reactions: result.reactions };
  }

  /** Messages in one of your conversations whose text holds the query, newest first. */
  async searchDms(query, conversationId) {
    const needle = String(query || '').trim().toLowerCase();
    if (needle.length < MIN_SEARCH_LENGTH) throw refuse(400, 'query_too_short', 'Search for at least two characters');
    const data = this.#store.read();
    const conversations = conversationId
      ? [this.#conversation(data, conversationId)]
      : data.conversations.filter(conversation => conversation.participantIds.includes(this.#me.id));
    return conversations
      .flatMap(conversation => (data.messages[`dm:${conversation.id}`] || []).map(message => ({ conversation, message })))
      .filter(({ message }) => !message.deleted && plainText(message.body).toLowerCase().includes(needle))
      .sort((a, b) => b.message.id - a.message.id)
      .slice(0, MAX_SEARCH_RESULTS)
      .map(({ conversation, message }) => {
        const author = GuestApi.#person(data, message.authorId);
        return {
          id: String(message.id), conversationId: conversation.id, senderUid: author?.uid || '',
          senderName: author?.name || 'Unknown', excerpt: plainText(message.body), sentAt: message.sentAt,
        };
      });
  }

  // ── Groups ─────────────────────────────────────────────────────────────────────────
  /** @returns {Promise<Array>} the groups this person is in */
  async myGroups(personId) {
    const data = this.#store.read();
    return data.groups.filter(group => group.memberIds.includes(Number(personId))).map(group => GuestApi.#groupOut(data, group));
  }

  /** @returns {Promise<Array>} groups whose name holds the query */
  async searchGroups(name) {
    const needle = String(name || '').trim().toLowerCase();
    const data = this.#store.read();
    return data.groups.filter(group => group.name.toLowerCase().includes(needle)).map(group => GuestApi.#groupOut(data, group));
  }

  /** Makes a group with you in it; 409 when the name is taken. */
  async createGroup({ name, period = '', course = '', memberIds = [] }) {
    const clean = String(name || '').trim();
    if (!clean) throw refuse(400, 'name_required', 'A group needs a name');
    return this.#store.update(data => {
      if (data.groups.some(group => group.name.toLowerCase() === clean.toLowerCase())) {
        throw refuse(409, 'name_taken', `There is already a group named ${clean}`);
      }
      const group = {
        id: GuestStore.nextId(data, 'group'), name: clean, course: String(course || ''), period: String(period || ''),
        memberIds: [...new Set([...memberIds.map(Number), this.#me.id])],
      };
      data.groups.push(group);
      data.messages[`group:${group.id}`] = [];
      return GuestApi.#groupOut(data, group);
    });
  }

  /** Adds someone to a group, and answers with the group. */
  async addMember(groupId, personId) {
    return this.#store.update(data => {
      const group = this.#group(data, groupId);
      if (!GuestApi.#person(data, personId)) throw refuse(404, 'unknown_person', 'No such person');
      if (!group.memberIds.includes(Number(personId))) group.memberIds.push(Number(personId));
      return GuestApi.#groupOut(data, group);
    });
  }

  /** Takes someone out of a group, and answers with the group. */
  async removeMember(groupId, personId) {
    return this.#store.update(data => {
      const group = this.#group(data, groupId);
      group.memberIds = group.memberIds.filter(id => id !== Number(personId));
      return GuestApi.#groupOut(data, group);
    });
  }

  /** @returns {Promise<Array>} a group chat's messages, oldest first, in Spring's group shape */
  async groupMessages(groupId) {
    const data = this.#store.read();
    const group = this.#group(data, groupId);
    return (data.messages[`group:${group.id}`] || []).map(message => GuestApi.#groupOutMessage(data, message));
  }

  /** Sends to a group chat, and answers with the chat's messages, as Spring does. */
  async sendGroupMessage(groupId, message, image = null) {
    const saved = this.#store.update(data => {
      const group = this.#group(data, groupId);
      const stored = this.#newMessage(data, `group:${group.id}`, message, image);
      this.#markRead(data, `group:${group.id}`, stored.id);
      return {
        group, stored, all: data.messages[`group:${group.id}`].map(each => GuestApi.#groupOutMessage(data, each)),
      };
    });
    this.#relay.publish(`/topic/group/${saved.group.id}`, {
      context: 'sendMessageServer', messageId: String(saved.stored.id), sender: this.#me.name,
      message: saved.stored.body, date: saved.stored.sentAt, image: saved.stored.image,
    });
    // The helper answers in a thread when someone in a group mentions it.
    if (saved.group.memberIds.includes(GuestStore.HELPER.id) && String(message).includes(`@${GuestStore.HELPER.name}`)) {
      this.#helperAnswers('group', saved.group.id, message, saved.stored.id);
    }
    return saved.all;
  }

  /** Changes the words of one of your group messages. */
  async editGroupMessage(groupId, messageId, message) {
    const id = this.#editOwn('group', groupId, messageId, message);
    this.#relay.publish(`/topic/group/${id}`, { context: 'editMessageServer', messageId: String(messageId), message });
    return null;
  }

  /** Deletes one of your group messages. */
  async deleteGroupMessage(groupId, messageId) {
    const id = this.#store.update(data => {
      const group = this.#group(data, groupId);
      this.#ownMessage(data, `group:${group.id}`, messageId);
      data.messages[`group:${group.id}`] = data.messages[`group:${group.id}`].filter(each => String(each.id) !== String(messageId));
      return group.id;
    });
    this.#relay.publish(`/topic/group/${id}`, { context: 'deleteMessageServer', messageId: String(messageId) });
    return null;
  }

  /** @returns {Promise<object>} a group chat's reactions by message id */
  async groupReactions(groupId) {
    const data = this.#store.read();
    return this.#reactionsOut(data, `group:${this.#group(data, groupId).id}`);
  }

  /** Adds (on) or takes back your reaction to a group message. */
  async setGroupReaction(groupId, messageId, reaction, on) {
    const result = this.#react('group', groupId, messageId, reaction, on);
    this.#relay.publish(`/topic/group/${result.conversationId}`, {
      context: 'reactionsServer', messageId: String(messageId), reactions: result.reactions,
    });
    return { messageId: String(messageId), reactions: result.reactions };
  }

  /** @returns {Promise<{unreadByGroup: object}>} unread counts of your groups with any */
  async groupUnread() {
    const data = this.#store.read();
    const unreadByGroup = {};
    data.groups.filter(group => group.memberIds.includes(this.#me.id)).forEach(group => {
      const count = this.#unread(data, `group:${group.id}`);
      if (count) unreadByGroup[group.id] = count;
    });
    return { unreadByGroup };
  }

  /** Marks a group read up to its newest message. */
  async markGroupRead(groupId) {
    this.#store.update(data => {
      const group = this.#group(data, groupId);
      const list = data.messages[`group:${group.id}`] || [];
      if (list.length) this.#markRead(data, `group:${group.id}`, list[list.length - 1].id);
    });
    return null;
  }

  // ── Shared files (groups) ──────────────────────────────────────────────────────────
  /** @returns {Promise<Array>} a group's files without their bytes */
  async groupFileIndex(groupId) {
    const data = this.#store.read();
    const group = this.#group(data, groupId);
    return (data.files[group.id] || []).map(({ path, size, uploadedBy, uploadedAt }) => ({ path, size, uploadedBy, uploadedAt }));
  }

  /** @returns {Promise<Blob>} one shared file's bytes */
  async groupFileContent(groupId, path) {
    const data = this.#store.read();
    const file = (data.files[this.#group(data, groupId).id] || []).find(each => each.path === path);
    if (!file) throw refuse(404, 'no_such_file', `No shared file at ${path}`);
    const binary = atob(file.base64);
    const bytes = new Uint8Array(binary.length);
    for (let at = 0; at < binary.length; at += 1) bytes[at] = binary.charCodeAt(at);
    return new Blob([bytes]);
  }

  /** Shares one file in a group: 409 when the path is taken, 413 over MAX_FILE_BYTES. */
  async uploadGroupFileWithProgress(groupId, filename, base64Data, { onProgress = null, signal = null } = {}) {
    if (signal?.aborted) throw Object.assign(new Error(`Sharing ${filename} was cancelled`), { name: 'AbortError' });
    const size = Math.floor(String(base64Data || '').length * 3 / 4);
    if (size > GuestApi.MAX_FILE_BYTES) {
      throw refuse(413, 'guest_file_too_large', `${filename} is over the ${GuestApi.MAX_FILE_BYTES / 1024} KB a guest can share`);
    }
    const id = this.#store.update(data => {
      const group = this.#group(data, groupId);
      const files = data.files[group.id] || (data.files[group.id] = []);
      if (files.some(file => file.path === filename)) throw refuse(409, 'path_taken', `${filename} is already shared`);
      files.push({ path: filename, size, uploadedBy: this.#me.name, uploadedAt: this.#now().toISOString(), base64: base64Data });
      return group.id;
    });
    onProgress?.(size, size);
    this.#relay.publish(`/topic/group/${id}`, { context: 'sendFileServer', sender: this.#me.name, filename, size });
    return { path: filename, size };
  }

  /** Gists need a signed-in account's GitHub connection. */
  async readGist() {
    throw refuse(401, 'guest', 'Sign in to read gists');
  }

  /** Code runs on the school's servers, which a guest can't use. */
  async runCode() {
    throw refuse(401, 'guest', 'sign in to run code');
  }

  // ── Helpers ────────────────────────────────────────────────────────────────────────
  #conversation(data, id) {
    const conversation = data.conversations.find(each => each.id === Number(id));
    if (!conversation) throw refuse(404, 'no_such_conversation', `No conversation ${id}`);
    if (!conversation.participantIds.includes(this.#me.id)) throw refuse(403, 'not_a_participant', 'Not your conversation');
    return conversation;
  }

  #group(data, id) {
    const group = data.groups.find(each => each.id === Number(id));
    if (!group) throw refuse(404, 'no_such_group', `No group ${id}`);
    return group;
  }

  #newMessage(data, key, body, image, authorId = this.#me.id) {
    const message = {
      id: GuestStore.nextId(data, 'message'), authorId, body: String(body ?? ''), image: image || null,
      sentAt: this.#now().toISOString(), edited: false,
    };
    (data.messages[key] || (data.messages[key] = [])).push(message);
    return message;
  }

  #ownMessage(data, key, messageId) {
    const message = (data.messages[key] || []).find(each => String(each.id) === String(messageId));
    if (!message) throw refuse(404, 'no_such_message', `No message ${messageId}`);
    if (message.authorId !== this.#me.id) throw refuse(403, 'not_yours', 'Only the sender can change a message');
    return message;
  }

  #editOwn(kind, id, messageId, body) {
    return this.#store.update(data => {
      const owner = kind === 'dm' ? this.#conversation(data, id) : this.#group(data, id);
      const message = this.#ownMessage(data, `${kind}:${owner.id}`, messageId);
      if (message.deleted) throw refuse(410, 'deleted', 'That message was deleted');
      Object.assign(message, { body: String(body ?? ''), edited: true });
      return owner.id;
    });
  }

  #react(kind, id, messageId, reaction, on) {
    if (!REACTIONS.includes(reaction)) throw refuse(400, 'unknown_reaction', `No reaction ${reaction}`);
    return this.#store.update(data => {
      const owner = kind === 'dm' ? this.#conversation(data, id) : this.#group(data, id);
      const key = `${kind}:${owner.id}`;
      const message = (data.messages[key] || []).find(each => String(each.id) === String(messageId));
      if (!message || message.deleted) throw refuse(404, 'no_such_message', `No message ${messageId}`);
      const forChat = data.reactions[key] || (data.reactions[key] = {});
      const forMessage = forChat[messageId] || (forChat[messageId] = {});
      const uids = new Set(forMessage[reaction] || []);
      if (on) uids.add(this.#me.uid);
      else uids.delete(this.#me.uid);
      forMessage[reaction] = [...uids];
      return { conversationId: owner.id, reactions: GuestApi.#reactionList(data, forMessage) };
    });
  }

  #reactionsOut(data, key) {
    const out = {};
    Object.entries(data.reactions[key] || {}).forEach(([messageId, byReaction]) => {
      const list = GuestApi.#reactionList(data, byReaction);
      if (list.length) out[messageId] = list;
    });
    return out;
  }

  static #reactionList(data, byReaction) {
    return REACTIONS.filter(reaction => (byReaction[reaction] || []).length).map(reaction => ({
      reaction,
      people: byReaction[reaction].map(uid => {
        const person = data.people.find(each => each.uid === uid);
        return { uid, name: person?.name || uid };
      }),
    }));
  }

  #markRead(data, key, messageId) {
    const mine = data.reads[this.#me.uid] || (data.reads[this.#me.uid] = {});
    mine[key] = Math.max(Number(mine[key]) || 0, Number(messageId) || 0);
  }

  #unread(data, key) {
    const lastRead = Number(data.reads[this.#me.uid]?.[key]) || 0;
    return (data.messages[key] || []).filter(message =>
      message.id > lastRead && message.authorId !== this.#me.id && !message.deleted).length;
  }

  #dmOut(data, conversationId, message) {
    const author = GuestApi.#person(data, message.authorId);
    return {
      id: String(message.id), conversationId, senderUid: author?.uid || '', senderName: author?.name || 'Unknown',
      senderPfp: null, body: message.deleted ? '' : message.body, sentAt: message.sentAt, edited: Boolean(message.edited),
      deleted: Boolean(message.deleted), image: message.deleted ? null : message.image,
    };
  }

  static #groupOutMessage(data, message) {
    const author = GuestApi.#person(data, message.authorId);
    return {
      id: String(message.id), author: author?.name || 'Unknown', author_uid: author?.uid || '',
      message: message.body, date: message.sentAt, image: message.image, edited: Boolean(message.edited),
    };
  }

  static #person(data, id) {
    return data.people.find(person => person.id === Number(id)) || null;
  }

  static #personOut(person) {
    return person ? { id: person.id, uid: person.uid, name: person.name, roles: [], guest: Boolean(person.guest), bot: Boolean(person.bot) } : null;
  }

  static #groupOut(data, group) {
    return {
      id: group.id, name: group.name, course: group.course, period: group.period,
      members: group.memberIds.map(id => GuestApi.#personOut(GuestApi.#person(data, id))).filter(Boolean),
    };
  }

  // The helper bot answers a moment later: a tip for a word it knows, or the next tip in turn.
  // In a group it answers in the thread of the message that mentioned it.
  #helperAnswers(kind, id, body, threadParentId) {
    const words = plainText(body).toLowerCase();
    const matched = TIPS.find(tip => tip.words.some(word => words.includes(word)));
    const tip = matched || TIPS[this.#tipCount++ % TIPS.length];
    const html = `<p>${tip.text}</p>`;
    const reply = threadParentId ? `[[thread:${threadParentId}]] ${html}` : html;
    this.#setTimer(() => {
      try {
        const saved = this.#store.update(data => {
          const owner = kind === 'dm' ? data.conversations.find(each => each.id === id) : data.groups.find(each => each.id === id);
          if (!owner) return null;
          return this.#newMessage(data, `${kind}:${id}`, reply, null, GuestStore.HELPER.id);
        });
        if (!saved) return;
        const helper = GuestStore.HELPER;
        if (kind === 'dm') {
          this.#relay.publish(`/topic/dm/${id}`, {
            type: 'message', id: String(saved.id), conversationId: id, senderUid: helper.uid, senderName: helper.name,
            senderPfp: null, body: saved.body, sentAt: saved.sentAt, edited: false, deleted: false, image: null,
          });
        } else {
          this.#relay.publish(`/topic/group/${id}`, {
            context: 'sendMessageServer', messageId: String(saved.id), sender: helper.name, message: saved.body, date: saved.sentAt, image: null,
          });
        }
      } catch (error) {
        console.warn('Messages: the chat helper could not answer', error);
      }
    }, 900);
  }
}
