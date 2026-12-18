// The conversation pane. It loads the open group chat or direct message, follows its
// topic on the socket, and sends, edits and deletes through REST. For a direct message
// it also keeps read state current: opening it, or a message arriving while the tab is
// visible, marks it read and tells the navbar bell (assets/js/api/dm-notifications.js).
// /dm makes one pane for the page. conversation-embed.js makes one per embedded chat,
// which is why a pane can be read-only, use its host's wording and be destroyed.
// Replies carry a [[reply:...]] marker at the start of their body (chat-reply.js,
// reached through `richText`); an image pasted into the composer is attached like one
// picked with the Image control or dropped on the composer.
// Records (record-markers.js) draw through the log. With joinCalls, the pane asks Spring which
// calls are live (api.liveCalls) while a call's start shows: once per history load, again after
// a reconnect and when the tab comes back, never per line or per call frame (a busy call sends
// one each time someone joins). A start that arrives live offers Join at once.
import { classifyDmEvent, classifyDmStatus, classifyGroupEvent, dmMessage, groupMessage } from './messages-model.js';
import { ChatCommands } from './chat-commands.js';
import { CodeBlocks } from './code-model.js';
import { CodeComposer } from './code-composer.js';
import { CommandMenu } from './command-menu.js';
import { Conversation } from './conversation-model.js';
import { ComposerFiles } from './composer-files.js';
import { readImageFile } from './dialogs.js';
import { FileActions } from './file-actions.js';
import { FileViewer } from './file-viewer.js';
import { EmojiShortcodes } from './emoji-shortcodes.js';
import { FilesMarker } from './files-model.js';
import { MentionMenu } from './mentions.js';
import { createMessageLog, withTexts } from './message-log.js';
import { Reactions } from './reactions.js';
import { RecordMarkers } from './record-markers.js';
import { SlashCommands } from './slash-commands.js';
import { ThreadMarker } from './thread-replies.js';
import { TypingIndicator, TypingSignal } from './typing-indicator.js';

// What the pane says, worded for /dm. A host passes its own wording for any of these in
// `texts`.
// Which of the texts below a refusal from Spring shows, by the reason Spring gives. Any other failure says
// to try again.
const REFUSAL_TEXTS = Object.freeze({
  mentor_no_direct_messages: 'refusedNoDirectMessages',
  // A guest's messages live in localStorage (guest-store.js), which holds a few megabytes.
  guest_storage_full: 'guestStorageFull',
});

export const THREAD_TEXTS = Object.freeze({
  idleTitle: 'Pick a conversation',
  idleHint: 'Or start a new chat, or find a group to join.',
  loading: 'Loading messages…',
  loadFailedTitle: 'Could not load these messages',
  loadFailedHint: 'Check your connection, then pick the conversation again.',
  placeholder: 'Type a message…',
  send: 'Send',
  save: 'Save',
  sendFailed: 'Could not send the message. Try again.',
  refusedNoDirectMessages: 'This conversation includes a mentor, and mentors don’t use direct messages. Talk in your team’s group instead.',
  editFailed: 'Could not save your edit. Try again.',
  editOfDeleted: 'That message was deleted, so your edit was not saved.',
  deleteFailed: 'Could not delete the message. Try again.',
  waitForSave: 'Wait for your message to finish saving first.',
  pinFailed: 'Could not change the pin. Try again.',
  reactFailed: 'Could not save your reaction. Try again.',
  imageUnreadable: 'Could not read that image. Try a different file.',
  imageOnly: 'Drop an image or screenshot here.',
  imageWhileEditing: 'Images can’t be added while you edit a message.',
  imageMessage: '🖼 Image',
  filesMessage: '📎 Files',
  sharedButNotSent: 'Your files are shared, but the message didn’t send. Press Send to try again.',
  codeMessage: '💻 Code',
  badGitHubRef: 'Write it like owner/repo#12, owner/repo@abc1234 or owner/repo, or paste a GitHub link.',
  newIssueNeedsRepo: 'Say which repository first: /newissue owner/repo What went wrong',
  newIssueBody: 'From the OCS chat “{chat}”: {link}',
  tooLongForDm: 'That’s too long for a direct message. Save it as a gist instead (/gist).',
  gistConnect: 'Connect GitHub on your Profile to save gists:',
  gistConnectLink: 'GitHub Gist connection',
  gistFailed: 'Could not save the gist. Try again.',
  guestStorageFull: 'This browser has no room left for guest messages. Delete a few images, or sign in.',
  // /agenda and /ask with nothing after them (chat-commands.js).
  agendaNeedsWords: 'Type what you want on the agenda after /agenda',
  askNeedsWords: 'Type your question after /ask',
  // Spring keeps [[call:…]] for the records a call writes and refuses any message holding one.
  refusedCallRecord: 'That message has text only the call can write.',
  // The line under the composer while someone else writes (typing-indicator.js).
  ...TypingIndicator.TEXTS,
});

// What an open conversation with no messages says, unless the host passes `emptyState`.
export const EMPTY_STATES = Object.freeze({
  dm: Object.freeze({ title: 'No messages yet', hint: 'Say hi.' }),
  group: Object.freeze({ title: 'No messages yet', hint: 'Say hi to your group.' }),
});

// groupFiles(id) is that group's GroupFiles (group-files.js): with it, shared files under a
// message open and download, and a composer with an Attach button can share files and
// folders. onOpenFolder(groupId, path) opens a shared folder in the Shared panel's Files tab.
export function createThread({
  elements, api, socket, richText, me,
  onDmRead = () => {}, onGroupRead = () => {}, onFileShared = () => {}, onCall = () => {},
  readOnly = false, onSchedule = null, emptyState = null, texts = {}, formatBody = null,
  groupFiles = null, onOpenFolder = null, viewer: sharedViewer = null, linkCards = null,
  runCode = null, onCommand = () => {}, profileUrl = '/profile', onChanged = () => {},
  // The Slack-style extras /dm turns on (an embed leaves them off): threads beside the chat
  // (thread-panel.js), Save for later and Copy link on each message, drafts kept per
  // conversation (local-prefs.js), and @mentions of mentionPeople().
  threads = false, onOpenThread = null, onThreadActivity = () => {}, onSaveMessage = null, isMessageSaved = null,
  onCopyLink = null, drafts = null, mentionPeople = null,
  // An embed's command menu offers only the commands marked embed (slash-commands.js).
  embedCommands = false,
  // Join on a call's start line (record-notes.js): on only where the host links to calls, never
  // in a chat beside a call. Join goes to callLink(call) when given (/dm passes the calls
  // system's link), else to the call page under baseurl, the site's.
  joinCalls = false, baseurl = '', callLink = null,
}) {
  if (emptyState !== null && (typeof emptyState !== 'object' || typeof emptyState.title !== 'string')) {
    throw new TypeError('createThread: emptyState must be null or { title, hint }');
  }
  const text = withTexts(THREAD_TEXTS, texts);

  // A group message's only sender field is a display name, so that is what marks yours.
  const kinds = {
    dm: {
      load: id => api.dmMessages(id).then(list => (list || []).map(dmMessage)),
      send: (id, html, image) => api.sendDm(id, html, image),
      supportsImages: true,
      edit: (id, messageId, html) => api.editDm(id, messageId, html),
      remove: (id, messageId) => api.deleteDm(id, messageId),
      reactions: id => api.dmReactions(id),
      react: (id, messageId, reaction, on) => api.setDmReaction(id, messageId, reaction, on),
      topic: id => `/topic/dm/${id}`,
      // Typing frames come on their own topic, which only participants may follow.
      statusTopic: id => `/topic/dm/${id}/status`,
      typing: (id, on) => api.setDmTyping(id, on),
      selfKey: me.uid,
    },
    group: {
      load: id => api.groupMessages(id).then(list => (list || []).map(groupMessage)),
      send: (id, html, image) => api.sendGroupMessage(id, html, image),
      supportsImages: true,
      edit: (id, messageId, html) => api.editGroupMessage(id, messageId, html),
      remove: (id, messageId) => api.deleteGroupMessage(id, messageId),
      reactions: id => api.groupReactions(id),
      react: (id, messageId, reaction, on) => api.setGroupReaction(id, messageId, reaction, on),
      topic: id => `/topic/group/${id}`,
      typing: (id, on) => api.setGroupTyping(id, on),
      selfKey: me.name,
    },
  };
  // Reactions need Spring's four reaction calls; a host whose API predates them, or a
  // read-only pane, shows none.
  const reactionsOn = !readOnly
    && ['dmReactions', 'setDmReaction', 'groupReactions', 'setGroupReaction'].every(name => typeof api[name] === 'function');
  // Every reactions frame, and the answer to your own change, counts one change and marks its
  // message. A reactions load or an answer that started before a message's last change is older
  // than what that message shows, so it leaves the message as it is.
  let reactionChanges = 0;
  const reactionChangedAt = new Map(); // a message's key → reactionChanges at its last change
  const markReactionChange = key => reactionChangedAt.set(key, ++reactionChanges);
  const changedSince = (key, mark) => (reactionChangedAt.get(key) || 0) > mark;

  let current = null; // { kind, id, loaded, catchUp } for the open conversation
  let openCount = 0; // a newer open makes an older one that is still loading stop
  let editing = null; // the message being edited
  let pending = null; // 'send' or 'edit' while that request is in flight
  let early = []; // frames that arrived before the open conversation's history
  let unseenWhileHidden = false;
  let pendingImage = null; // a data URL attached to the next message, or null
  let replyingTo = null; // { id, sender, excerpt } the next message replies to
  let editingReply = null; // the reply marker of the message being edited, kept on save
  let editingFiles = []; // the files the message being edited lists, kept on save
  let editingCode = null; // { language, code } of the message being edited, kept on save
  let editingThread = null; // { parentId, alsoToChannel } of a thread reply being edited, kept on save
  let editingNote = null; // the marker of a note being edited ("[[agenda]]"), kept on save
  let liveCheck = 0; // a newer check of which calls are live makes an older answer stale
  let draftTimer = null;
  let unsentFiles = null; // files already shared whose message didn't send yet
  let dragDepth = 0;
  let destroyed = false;

  // Replies need chat-reply.js's helpers; a host with an older rich-text.js has none.
  const canReply = typeof richText.addReplyMarker === 'function';

  // Shared files open from the group they were shared in; the viewer lives in the page's .dm root.
  const openGroupFiles = () => (groupFiles && current?.kind === 'group' ? groupFiles(current.id) : null);
  const viewer = sharedViewer || (groupFiles ? new FileViewer({ root: elements.messages.closest?.('.dm') || document.body }) : null);
  const fileActions = groupFiles ? new FileActions({
    filesFor: openGroupFiles,
    viewer,
    notify: message => showFormMessage(message),
    onOpenFolder: onOpenFolder ? path => onOpenFolder(current?.id, path) : null,
  }) : null;

  // A read-only pane shows the conversation but can't change it: no composer, and no
  // reply, edit or delete.
  const logOptions = {
    richText, me, onEdit: beginEdit, onDelete: deleteMessage, onReply: canReply ? beginReply : null,
    onSchedule, readOnly, texts, formatBody, linkCards, runCode, callLink,
    onPin: readOnly ? null : (message, pinned) => togglePin(message, pinned),
    onReact: reactionsOn ? (message, reaction, on) => react(message, reaction, on) : null,
    onChange: () => noteChange(),
    // Any code block in the chat can be saved to your own gists (commands is made below).
    saveGist: readOnly || !api.createGist ? null
      : (language, code) => commands.saveGist(language, code, `snippet.${CodeBlocks.languageOf(language)?.extension || 'txt'}`),
    onFile: fileActions ? (action, item, control) => fileActions.handle(action, item, control) : null,
    thumbnail: fileActions ? item => fileActions.thumbnail(item) : null,
    threads: threads && !readOnly && Boolean(onOpenThread),
    onOpenThread: readOnly ? null : onOpenThread,
    onThreadActivity,
    onSave: readOnly ? null : onSaveMessage,
    isSaved: isMessageSaved,
    onCopyLink,
    mentionNames: mentionPeople ? () => [...mentionPeople().map(person => person?.name), me.name] : null,
    baseurl,
    joinCalls,
  };
  const log = createMessageLog(elements.messages, logOptions);

  // A second log for the thread panel (thread-panel.js): it draws a thread's messages with the
  // same buttons, and each button acts on the conversation's own copy of that message, so an
  // edit keeps its thread and a reaction reaches both.
  function createThreadLog(element) {
    const own = message => log.get(message?.key) || message;
    return createMessageLog(element, {
      ...logOptions,
      threads: false,
      onOpenThread: null,
      onReply: null,
      onChange: () => {},
      onThreadActivity: () => {},
      onEdit: message => beginEdit(own(message)),
      onDelete: (message, button) => deleteMessage(own(message), button),
      onPin: logOptions.onPin ? (message, pinned) => togglePin(own(message), pinned) : null,
      onReact: logOptions.onReact ? (message, reaction, on) => react(own(message), reaction, on) : null,
      onSave: logOptions.onSave ? message => logOptions.onSave(own(message)) : null,
      isSaved: isMessageSaved ? message => isMessageSaved(own(message)) : null,
      onCopyLink: onCopyLink ? message => onCopyLink(own(message)) : null,
    });
  }
  // Pasted images go where the Image control's would, so only where that control exists.
  const composer = readOnly
    ? null
    : richText.createRichComposer({
      placeholder: text.placeholder, maxLength: 2000, onSubmit: () => submit(),
      onPasteImage: elements.imageInput ? pasteImage : null,
    });
  if (composer) {
    elements.form.classList.add('chat-form--rich');
    elements.form.insertBefore(composer.element, elements.cancelEdit);
  }
  // The Attach menu and file sharing, where the page has an Attach button for them.
  const composerFiles = composer && groupFiles && elements.attachButton ? new ComposerFiles({
    elements: {
      attachButton: elements.attachButton, menuHost: elements.attachMenuHost || elements.form,
      imageInput: elements.imageInput, filesInput: elements.filesInput, folderInput: elements.folderInput,
      tray: elements.tray, dropZone: elements.dropZone || elements.form, dropHint: elements.dropHint,
    },
    groupFiles,
    onImage: file => pasteImage(file),
    showMessage: message => showFormMessage(message),
  }) : null;
  // The code box (/code, /gist) and the slash-command menu sit above the composer too.
  const codeBox = composer && elements.codeHost ? new CodeComposer({
    host: elements.codeHost,
    onSubmit: () => submit(),
    onClose: () => composer.focus(),
  }) : null;
  // Typing @ offers the people in the conversation.
  const mentionMenu = composer && elements.commandHost && mentionPeople ? new MentionMenu({
    composer, host: elements.commandHost, people: () => mentionPeople(), exclude: me.uid,
  }) : null;
  const commandMenu = composer && elements.commandHost ? new CommandMenu({
    composer,
    host: elements.commandHost,
    kindOf: () => (current?.loaded && !editing ? current.kind : null),
    onRun: (command, args) => commands.run(command, args),
    embed: embedCommands,
  }) : null;
  // What the slash commands do (chat-commands.js).
  const commands = composer ? new ChatCommands({
    elements, composer, codeBox, api, me, text, profileUrl, onCommand,
    conversation: () => (current ? { kind: current.kind, id: current.id } : null),
    send: html => sendHtml(html),
    say: message => showFormMessage(message),
  }) : null;
  // "Replying to …" sits just above the composer.
  const replyBar = composer && canReply ? richText.createReplyBar({ onCancel: clearReply }) : null;
  if (replyBar) {
    if (elements.form.parentNode) elements.form.parentNode.insertBefore(replyBar.element, elements.form);
    else elements.form.insertBefore(replyBar.element, elements.form.firstChild);
  }

  // "Alex is typing…" just above the composer. /dm passes its own line; an embed gets one made here,
  // after its composer. Signals go out only from a composer whose API has the typing calls (a
  // guest's doesn't), so a read-only pane or an older host sends none.
  const typingElement = elements.typing || (composer && elements.form.parentNode ? document.createElement('p') : null);
  if (typingElement && !elements.typing) elements.form.parentNode.insertBefore(typingElement, elements.form.nextSibling);
  const typingLine = typingElement ? new TypingIndicator({ element: typingElement, texts: text }) : null;
  const typingSignal = composer && ['setDmTyping', 'setGroupTyping'].every(name => typeof api[name] === 'function')
    ? new TypingSignal({ send: (kind, id, on) => kinds[kind].typing(id, on) })
    : null;

  const isOpen = (kind, id) => current?.kind === kind && current.id === id;
  const isMine = (kind, message) => message.senderKey === kinds[kind].selfKey;

  function showFormMessage(message) {
    elements.formStatus.textContent = message;
    elements.formStatus.hidden = !message;
  }

  // Icon and label go straight in the button: the preset themes recolor span text.
  function setSendLabel(icon, label) {
    const glyph = document.createElement('i');
    glyph.className = `fas ${icon}`;
    glyph.setAttribute('aria-hidden', 'true');
    elements.send.replaceChildren(glyph, ` ${label}`);
  }

  // Only saving an edit locks the composer. A send leaves it open, so the cursor stays
  // in it and you can start the next message.
  function refreshComposer() {
    if (!composer) return;
    const loaded = Boolean(current?.loaded);
    composer.setEnabled(loaded && pending !== 'edit');
    elements.send.disabled = !loaded || pending !== null;
    elements.cancelEdit.hidden = !editing;
    elements.cancelEdit.disabled = pending === 'edit';
    setSendLabel(editing ? 'fa-save' : 'fa-paper-plane', editing ? text.save : text.send);
    // Attaching isn't offered while editing, which rewrites the text of a sent message.
    composerFiles?.setContext({ kind: current?.kind ?? null, id: current?.id ?? null, loaded, editing: Boolean(editing) });
  }

  // ── Attaching an image ───────────────────────────────────────────────────────
  // Optional elements: a site running without the attach controls in its markup still
  // works, it just cannot attach.
  function clearImage() {
    pendingImage = null;
    if (elements.imageInput) elements.imageInput.value = '';
    if (elements.imagePreview) elements.imagePreview.classList.add('hidden');
    if (elements.imageThumb) elements.imageThumb.removeAttribute('src');
  }

  async function pickImage(file) {
    if (!file) return;
    if (file.type && !file.type.startsWith('image/')) {
      clearImage();
      showFormMessage(text.imageOnly);
      return;
    }
    try {
      pendingImage = await readImageFile(file);
    } catch (error) {
      console.warn('Messages: could not read that image', error);
      clearImage();
      showFormMessage(text.imageUnreadable);
      return;
    }
    if (elements.imageThumb) elements.imageThumb.src = pendingImage;
    if (elements.imagePreview) elements.imagePreview.classList.remove('hidden');
    showFormMessage('');
    refreshComposer();
  }

  // A pasted image waits like a picked one, wherever the conversation can store images.
  function pasteImage(file) {
    if (!current?.loaded || !kinds[current.kind]?.supportsImages) return;
    if (editing) {
      showFormMessage(text.imageWhileEditing);
      return;
    }
    pickImage(file);
  }

  function clearReply() {
    replyingTo = null;
    replyBar?.hide();
  }

  // An image-only message has no text to quote, so its quote says so.
  function beginReply(message) {
    if (!composer || pending === 'edit' || !current?.loaded || !message?.id || message.deleted) return;
    if (editing) resetEdit();
    const { html } = richText.extractReplyMarker(message.body);
    replyingTo = {
      id: message.id,
      sender: message.isSelf ? me.name : message.senderName,
      // A record quotes as the words it shows ("Agenda · Demo the login page").
      excerpt: RecordMarkers.plainText(html, texts) || richText.replyExcerpt(html)
        || (message.image ? text.imageMessage : '')
        || (FilesMarker.extract(html).items.length ? text.filesMessage : '')
        || (CodeBlocks.extractMarker(FilesMarker.extract(html).html).code !== null ? text.codeMessage : ''),
    };
    replyBar.show(replyingTo);
    showFormMessage('');
    composer.focus();
  }

  function resetEdit() {
    const wasEditing = Boolean(editing);
    editing = null;
    editingReply = null;
    editingFiles = [];
    editingCode = null;
    editingThread = null;
    editingNote = null;
    clearReply();
    composer?.clear();
    clearImage();
    showFormMessage('');
    // An edit borrowed the box; the conversation's draft comes back when it is done.
    if (wasEditing) restoreDraft();
    refreshComposer();
  }

  // ── Drafts (local-prefs.js) ─────────────────────────────────────────────────────
  // What's typed in a conversation is kept for it, and put back when you return to it.
  function saveDraft() {
    clearTimeout(draftTimer);
    if (!drafts || !composer || !current || editing) return;
    drafts.set(current.kind, current.id, composer.getHTML());
  }

  function restoreDraft() {
    if (!drafts || !composer || !current) return;
    const draft = drafts.get(current.kind, current.id);
    if (draft) composer.setHTML(draft);
  }

  function beginEdit(message) {
    if (!composer || pending || !message || message.deleted) return;
    // Rewriting a sent message isn't writing a new one.
    typingSignal?.stop();
    clearReply();
    editing = message;
    // The quote isn't editable text: it is set aside and put back on save.
    const { reply, html } = canReply ? richText.extractReplyMarker(message.body) : { reply: null, html: message.body };
    editingReply = reply;
    // So is the list of files it shared: an edit changes the words, not what was shared.
    const { items, html: afterFiles } = FilesMarker.extract(html);
    editingFiles = items;
    // And so is its code block, which the editor can't show as text.
    const { language, code, html: words } = CodeBlocks.extractMarker(afterFiles);
    editingCode = code === null ? null : { language, code };
    // A thread reply keeps its thread (message-log.js took the marker off its body).
    editingThread = message.threadOf ? { parentId: message.threadOf, alsoToChannel: Boolean(message.alsoToChannel) } : null;
    // A note's marker (an agenda item, a question) isn't editable text either.
    const note = RecordMarkers.splitNote(words);
    editingNote = note?.marker || null;
    composer.setHTML(note ? note.html : words);
    showFormMessage('');
    refreshComposer();
    composer.focus();
  }

  async function markRead(id) {
    onDmRead(id);
    try {
      await api.markDmRead(id);
      window.dispatchEvent(new Event('dm:refresh-unread'));
    } catch (error) {
      console.warn('Messages: could not mark the conversation read', error);
    }
  }

  // Adds anything saved that isn't on screen yet, without clearing what is. Best effort:
  // a failure only means the page waits for the socket or the next open.
  async function loadNew(kind, id) {
    try {
      const messages = await kinds[kind].load(id);
      if (!isOpen(kind, id)) return;
      messages.forEach(message => log.append(message, isMine(kind, message)));
    } catch (error) {
      console.warn('Messages: could not fetch new messages', error);
    }
  }

  // Every message's reactions, once the history is drawn and again after a reconnect.
  // A message whose reactions changed since this began keeps the newer ones, and one whose
  // reactions were all taken back meanwhile loses its chips. A load for a chat that's no longer
  // open (a catch-up that finished after you moved on) asks for nothing.
  async function loadReactions(kind, id, ticket) {
    if (!reactionsOn || destroyed || ticket !== openCount || !isOpen(kind, id)) return;
    const startedAt = reactionChanges;
    let map;
    try {
      map = await kinds[kind].reactions(id);
    } catch (error) {
      if (!destroyed && ticket === openCount) console.warn('Messages: could not load reactions', error);
      return;
    }
    if (destroyed || ticket !== openCount || !isOpen(kind, id)) return;
    const found = Reactions.normalizeMap(map);
    log.list().forEach(message => {
      if (!message.id || changedSince(message.key, startedAt)) return;
      const list = found.get(String(message.id)) || [];
      if (list.length || message.reactions?.length) log.setReactions(message.key, list);
    });
  }

  // Shares what waits in the tray before the message goes. Resolves the items for its
  // [[files:…]] marker, [] when nothing waits, or null when the message should stay unsent.
  async function shareFirst() {
    if (unsentFiles) return unsentFiles;
    if (!composerFiles?.hasFiles()) return [];
    const shared = await composerFiles.share();
    return shared ? shared.items : null;
  }

  // asCommand false sends what a command made (/me's words) without reading it as one.
  // What a refused send or edit says: the words for Spring's reason or, for a message holding a
  // call's record (Spring refuses those without a reason), why. '' for any other failure.
  function refusalText(error, outgoing) {
    const refusal = REFUSAL_TEXTS[error?.reason];
    if (refusal) return text[refusal];
    const refused = error?.status === 400 || error?.status === 403;
    return refused && String(outgoing ?? '').includes('[[call:') ? text.refusedCallRecord : '';
  }

  async function submit({ asCommand = true } = {}) {
    // A finished slash command runs instead of sending ("/issue a/b#3" from the Send button).
    const typed = asCommand && !editing ? commandMenu?.typedCommand() : null;
    if (typed && !pending && current?.loaded) {
      composer.clear();
      commands.run(typed.command, typed.args);
      return;
    }
    // An image, files or a code block on their own are a message, so an empty composer is
    // only a reason to stop when nothing is attached. Editing stays text-only.
    const sendingImage = !editing && pendingImage;
    const sendingFiles = !editing && (Boolean(unsentFiles) || Boolean(composerFiles?.hasFiles()));
    const code = !editing ? codeBox?.value() : null;
    // Code the box can't send (over its limit, which its hint says) holds the words back too,
    // so they never go without it.
    if (!editing && !code && codeBox?.hasCode()) return;
    if (pending || !current?.loaded || composer.isOverLimit()) return;
    // An edit may take out all of a code message's words: its code is still a message.
    if (composer.isEmpty() && !sendingImage && !sendingFiles && !code && !(editing && editingCode)) return;
    if (sendingFiles && composerFiles?.problem()) return; // the tray says why
    const { kind, id } = current;
    const target = editing;
    const typedHtml = composer.getHTML();
    // :tada: becomes 🎉 (emoji-shortcodes.js), in the words only.
    const html = EmojiShortcodes.replace(typedHtml);
    const reply = target ? editingReply : replyingTo;
    const thread = target ? editingThread : null;
    const hadFocus = composer.element.contains(document.activeElement);
    pending = target ? 'edit' : 'send';
    showFormMessage('');
    refreshComposer();
    // Only a share waits before the send: a plain message goes out at once.
    // An edit keeps the files its message lists; only a share waits before a send.
    let files = [];
    if (target) files = editingFiles;
    else if (sendingFiles) files = await shareFirst();
    if (destroyed) return;
    if (files === null) {
      pending = null;
      refreshComposer();
      return;
    }
    // An edited note keeps its marker in front of its words.
    const noted = target && editingNote ? `${editingNote} ${html}` : html;
    // A code block goes in the message as its marker; a gist is saved first, and its link goes.
    let withCode = target && editingCode ? CodeBlocks.addMarker(noted, editingCode.language, editingCode.code) : noted;
    if (code?.mode === 'code') {
      withCode = CodeBlocks.addMarker(html, code.language, code.code);
    } else if (code?.mode === 'gist') {
      const url = await commands.saveGist(code.language, code.code, code.filename);
      if (destroyed) return;
      if (!url) {
        pending = null;
        refreshComposer();
        return;
      }
      withCode = html ? `${html} ${url}` : url;
    }
    const withFiles = FilesMarker.add(withCode, files);
    const withReply = reply ? richText.addReplyMarker(withFiles, reply) : withFiles;
    const outgoing = thread ? ThreadMarker.add(withReply, thread.parentId, { alsoToChannel: thread.alsoToChannel }) : withReply;
    // Spring keeps a direct message to 2,000 characters, so a longer one never goes.
    if (kind === 'dm' && outgoing.length > ChatCommands.DM_MAX_LENGTH) {
      pending = null;
      refreshComposer();
      showFormMessage(text.tooLongForDm);
      return;
    }
    let saved = null;
    try {
      if (target) await kinds[kind].edit(id, target.id, outgoing);
      else saved = await kinds[kind].send(id, outgoing, sendingImage || null);
    } catch (error) {
      pending = null;
      console.warn('Messages: could not save the message', error);
      if (target && log.get(target.key)?.deleted) {
        resetEdit();
        showFormMessage(text.editOfDeleted);
      } else if (!target && files.length) {
        // The files are up; the next Send tries the message again without uploading them twice.
        unsentFiles = files;
        refreshComposer();
        showFormMessage(text.sharedButNotSent);
      } else {
        refreshComposer();
        showFormMessage(refusalText(error, outgoing) || (target ? text.editFailed : text.sendFailed));
      }
      return;
    }
    unsentFiles = null;
    // Code changed while the message was saving stays in the box for the next one.
    if (code && codeBox.value()?.code === code.code) codeBox.close();
    // A pane destroyed while the message was saving has nothing left to update or fetch.
    if (destroyed) return;
    pending = null;
    if (target) {
      log.updateBody(target.key, outgoing);
      resetEdit();
      if (hadFocus) composer.focus();
      return;
    }
    // The message itself takes you off everyone's typing line.
    typingSignal?.reset();
    // The attachment and the reply went with that message; the next one starts clean.
    if (sendingImage) clearImage();
    if (reply && reply === replyingTo) clearReply();
    // Keep anything typed while the message was sending, as the conversation's draft.
    if (composer.getHTML() === typedHtml) composer.clear();
    if (isOpen(kind, id)) saveDraft();
    else drafts?.clear(kind, id);
    refreshComposer();
    // Your message comes back on the socket, but a socket that subscribed a moment ago can miss
    // it, so what the send answered goes on screen too (the log skips messages it has). Offline
    // nothing comes back, so fetch it.
    showSaved(kind, id, saved);
    if (!socket.isConnected()) loadNew(kind, id);
  }

  // Sends a message a command made (a GitHub link, /me, /shrug) as if it had been typed.
  function sendHtml(html) {
    composer.setHTML(html);
    submit({ asCommand: false });
  }

  // A reply in a thread, from the thread panel's own composer. Resolves '' once it is sent,
  // or the words that say why it wasn't.
  async function sendThreadReply(parentId, html, { alsoToChannel = false } = {}) {
    if (!current?.loaded || readOnly) return text.sendFailed;
    const { kind, id } = current;
    const outgoing = ThreadMarker.add(EmojiShortcodes.replace(html), parentId, { alsoToChannel });
    if (kind === 'dm' && outgoing.length > ChatCommands.DM_MAX_LENGTH) return text.tooLongForDm;
    try {
      const saved = await kinds[kind].send(id, outgoing, null);
      if (destroyed || !isOpen(kind, id)) return '';
      showSaved(kind, id, saved);
      if (!socket.isConnected()) loadNew(kind, id);
      return '';
    } catch (error) {
      console.warn('Messages: could not send the thread reply', error);
      return refusalText(error, outgoing) || text.sendFailed;
    }
  }

  // A group send answers with the chat's messages, a DM send with the saved message's event.
  // onChanged(kind, id) after the open conversation's messages change, once per burst: a
  // history of a hundred messages loading is one change, so the Shared panel draws once.
  let changeQueued = false;
  function noteChange() {
    if (changeQueued) return;
    changeQueued = true;
    queueMicrotask(() => {
      changeQueued = false;
      if (current && !destroyed) onChanged(current.kind, current.id);
    });
  }

  // Pins or unpins a message by sending a pin message ([[pin:<id>]], conversation-model.js),
  // so everyone in the conversation sees the same pins.
  async function togglePin(message, pinned) {
    if (!current?.loaded || !message?.id) return false;
    if (pending) {
      showFormMessage(text.waitForSave);
      return false;
    }
    const { kind, id } = current;
    showFormMessage('');
    try {
      const body = pinned ? Conversation.unpinMarker(message.id) : Conversation.pinMarker(message.id);
      const saved = await kinds[kind].send(id, body, null);
      if (destroyed || !isOpen(kind, id)) return true;
      showSaved(kind, id, saved);
      if (!socket.isConnected()) loadNew(kind, id);
      return true;
    } catch (error) {
      console.warn('Messages: could not change the pin', error);
      if (!destroyed && isOpen(kind, id)) showFormMessage(text.pinFailed);
      return false;
    }
  }

  // Adds (on) or takes back your reaction. Spring answers with the message's reactions,
  // which are newer than any reactions load still on its way.
  async function react(message, reaction, on) {
    if (!current?.loaded || !message?.id) return;
    const { kind, id } = current;
    const startedAt = reactionChanges;
    if (elements.formStatus.textContent === text.reactFailed) showFormMessage('');
    try {
      const saved = await kinds[kind].react(id, message.id, reaction, on);
      if (destroyed || !isOpen(kind, id)) return;
      // A frame that came while this saved is at least as new: your own change sends one too.
      if (changedSince(message.key, startedAt)) return;
      markReactionChange(message.key);
      log.setReactions(message.key, saved?.reactions ?? []);
    } catch (error) {
      console.warn('Messages: could not save the reaction', error);
      if (!destroyed && isOpen(kind, id)) showFormMessage(text.reactFailed);
    }
  }

  function showSaved(kind, id, saved) {
    if (kind === 'group' && Array.isArray(saved)) {
      saved.map(groupMessage).forEach(message => log.append(message, isMine(kind, message)));
    } else if (kind === 'dm' && saved && typeof saved === 'object') {
      const change = classifyDmEvent(saved, id, key => log.has(key));
      if (change.type === 'message') log.append(change.message, true);
    }
  }

  async function deleteMessage(message, button) {
    if (pending || !current || !message || message.deleted) return;
    const { kind, id } = current;
    button.disabled = true;
    showFormMessage('');
    try {
      await kinds[kind].remove(id, message.id);
      log.markDeleted(message.key);
      if (editing?.key === message.key) resetEdit();
      if (kind === 'dm') {
        window.dispatchEvent(new CustomEvent('dm:message-deleted', { detail: { conversationId: id, messageId: message.id } }));
      }
    } catch (error) {
      console.warn('Messages: could not delete the message', error);
      button.disabled = false;
      showFormMessage(text.deleteFailed);
    }
  }

  function handleEvent(kind, id, event) {
    if (!isOpen(kind, id)) return;
    if (!current.loaded) {
      early.push(event);
      return;
    }
    const change = kind === 'group' ? classifyGroupEvent(event) : classifyDmEvent(event, id, key => log.has(key));
    switch (change.type) {
      case 'message':
        // What the socket brings arrived live, so a record line lands (record-notes.js).
        log.append(change.message, isMine(kind, change.message), { live: true });
        if (isMine(kind, change.message)) break;
        // Their message arrived, so they are no longer typing it.
        typingLine?.hide(change.message.senderKey);
        // Arriving in the conversation you are looking at means you have read it. A
        // group advances its read marker the same way a DM does, or a message received
        // while the group was open would still be counted as unread on the next load.
        if (document.visibilityState !== 'visible') {
          unseenWhileHidden = true;
          break;
        }
        if (kind === 'dm') markRead(id);
        else onGroupRead(id);
        break;
      case 'edit':
        log.updateBody(change.id, change.body);
        break;
      case 'delete':
        log.markDeleted(change.id);
        if (editing?.key === change.id && pending !== 'edit') resetEdit();
        // Someone else deleting a message can change your unread count.
        if (kind === 'dm' && change.senderUid !== me.uid) window.dispatchEvent(new Event('dm:refresh-unread'));
        break;
      // Someone's reaction (or yours, from another tab) changed a message's chips.
      case 'reactions':
        if (!reactionsOn) break;
        markReactionChange(change.id);
        log.setReactions(change.id, change.reactions);
        break;
      // A file went up. The message that shares it lists it, so the log adds nothing; the
      // group's file list is just out of date.
      case 'file':
        groupFiles?.(id)?.refresh();
        onFileShared(id);
        break;
      case 'error':
        showFormMessage(change.text);
        break;
      // A call in this conversation started, changed or ended: /dm's CallEntry, when calls are on.
      case 'call':
        onCall(kind, id, change);
        break;
      case 'typing':
        showTyping(kind, change);
        break;
      default:
        break;
    }
  }

  // Someone else started or stopped typing here. Your own frames (another tab of yours) aren't shown.
  function showTyping(kind, change) {
    if (!typingLine || !change.key || change.key === kinds[kind].selfKey) return;
    if (change.typing) {
      typingLine.show(change.key, change.name);
      placeTypingLine();
    } else {
      typingLine.hide(change.key);
    }
  }

  // The line floats just above the composer, or above the reply bar when that shows (sass/_composer.scss).
  // Measured when it shows, since the composer grows with what you type.
  function placeTypingLine() {
    const box = typingElement?.offsetParent;
    const anchor = replyBar && !replyBar.element.hidden ? replyBar.element : elements.form;
    if (!box || !anchor || anchor.offsetParent !== box || !Number.isFinite(anchor.offsetTop)) return;
    typingElement.style.bottom = `${Math.max(0, box.clientHeight - anchor.offsetTop)}px`;
  }

  // A frame from a DM's status topic. Typing is live, so it never waits for the history.
  function handleStatus(kind, id, event) {
    if (!isOpen(kind, id)) return;
    const change = classifyDmStatus(event, id);
    if (change.type === 'typing') showTyping(kind, change);
  }

  // Opening a conversation follows its topic before asking for its history, so nothing
  // posted in between is missed; frames that beat the history wait in `early`.
  function follow() {
    if (!current) return;
    const { kind, id } = current;
    const status = kinds[kind].statusTopic && typingLine
      ? { statusTopic: kinds[kind].statusTopic(id), onStatus: event => handleStatus(kind, id, event) }
      : undefined;
    socket.follow(kinds[kind].topic(id), event => handleEvent(kind, id, event), status);
  }

  // Called once the socket connects. A conversation opened before then asked for its
  // history without following its topic, so it fetches whatever was posted since.
  function resume() {
    if (!current) return;
    follow();
    if (current.loaded) {
      // Reactions left or taken back while offline come after the messages that were missed.
      const { kind, id } = current;
      const ticket = openCount;
      loadNew(kind, id).then(() => {
        refreshLiveCalls();
        return loadReactions(kind, id, ticket);
      });
    } else {
      current.catchUp = true;
    }
  }

  // Asks Spring which calls the viewer may join, but only while a call's start shows; the log
  // then offers Join on the newest start of each live one. A failed check leaves Join as it was.
  async function refreshLiveCalls() {
    if (!joinCalls || typeof api.liveCalls !== 'function' || !current?.loaded || !log.hasCallStarts()) return;
    const { kind, id } = current;
    const check = ++liveCheck;
    try {
      const calls = await api.liveCalls();
      if (destroyed || check !== liveCheck || !isOpen(kind, id)) return;
      log.setLiveCalls((Array.isArray(calls) ? calls : []).map(call => call?.id));
    } catch (error) {
      console.warn('Messages: could not check which calls are live', error);
    }
  }

  function setHeading(title, subtitle) {
    elements.title.textContent = title;
    elements.subtitle.textContent = subtitle;
  }

  // Returns whether the conversation opens; its messages then load in the background.
  function open(kind, id, { title, subtitle }) {
    if (isOpen(kind, id) && current.loaded) return true;
    if (pending) {
      showFormMessage(text.waitForSave);
      return false;
    }
    saveDraft();
    const ticket = ++openCount;
    current = { kind, id, loaded: false, catchUp: false };
    unsentFiles = null;
    // Like the text, a code block being written belongs to the conversation it was begun in.
    codeBox?.close();
    fileActions?.clear();
    // The page hears about shares only in the open conversation, so a group's list kept from
    // an earlier visit may miss files shared meanwhile; the next read fetches it again.
    if (kind === 'group') groupFiles?.(id)?.refresh();
    early = [];
    unseenWhileHidden = false;
    typingLine?.clear();
    typingSignal?.setTarget({ kind, id });
    setHeading(title, subtitle);
    resetEdit();
    restoreDraft();
    follow();
    log.showEmpty(text.loading);
    load(kind, id, ticket);
    return true;
  }

  async function load(kind, id, ticket) {
    let messages;
    try {
      messages = await kinds[kind].load(id);
    } catch (error) {
      if (ticket !== openCount) return;
      console.warn('Messages: could not load the conversation', error);
      log.showEmpty(text.loadFailedTitle, text.loadFailedHint);
      return;
    }
    if (ticket !== openCount) return;
    current.loaded = true;
    log.clear();
    if (!messages.length) {
      const empty = emptyState || EMPTY_STATES[kind];
      log.showEmpty(empty.title, empty.hint);
    }
    messages.forEach(message => log.append(message, isMine(kind, message)));
    // The log skips any early frame whose message the history already drew.
    const waiting = early;
    early = [];
    waiting.forEach(event => handleEvent(kind, id, event));
    refreshComposer();
    refreshLiveCalls();
    if (current.catchUp) {
      loadNew(kind, id).then(() => {
        refreshLiveCalls();
        return loadReactions(kind, id, ticket);
      });
    } else {
      loadReactions(kind, id, ticket);
    }
    if (kind === 'dm') markRead(id);
    if (current.reveal) log.reveal(current.reveal);
  }

  // Scrolls the open conversation to one message and marks it: what a search result
  // asks for. Asked while the history is still loading, it happens once that arrives.
  function showMessage(key) {
    if (!current) return;
    if (current.loaded) log.reveal(key);
    else current.reveal = key;
  }

  function close() {
    saveDraft();
    openCount += 1;
    current = null;
    early = [];
    typingLine?.clear();
    typingSignal?.setTarget(null);
    socket.unfollow();
    setHeading(text.idleTitle, '');
    log.showEmpty(text.idleTitle, text.idleHint);
    resetEdit();
  }

  function onVisibilityChange() {
    if (document.visibilityState !== 'visible') return;
    // A call may have started or ended while the tab was hidden.
    refreshLiveCalls();
    if (!unseenWhileHidden) return;
    unseenWhileHidden = false;
    if (current?.kind === 'dm') markRead(current.id);
    else if (current?.kind === 'group') onGroupRead(current.id);
  }

  // For a pane removed while the page stays open (an embed). Nothing still loading draws
  // into it, it follows no topic, and the listeners it put on the document go with it;
  // the ones on its own elements go when the host drops those elements.
  function destroy() {
    destroyed = true;
    openCount += 1;
    current = null;
    early = [];
    typingSignal?.destroy();
    typingLine?.destroy();
    if (typingElement && !elements.typing) typingElement.remove();
    socket.unfollow();
    document.removeEventListener('visibilitychange', onVisibilityChange);
    clearTimeout(draftTimer);
    composer?.destroy();
    composerFiles?.destroy();
    commandMenu?.destroy();
    mentionMenu?.destroy();
    codeBox?.destroy();
    fileActions?.clear();
    // A viewer the page handed in is the page's to keep.
    if (!sharedViewer) viewer?.destroy();
    // Takes the image viewer and its Escape listener off the page too.
    log.destroy();
  }

  document.addEventListener('visibilitychange', onVisibilityChange);

  if (composer) {
    elements.form.addEventListener('submit', event => {
      event.preventDefault();
      submit();
    });
    elements.cancelEdit.addEventListener('click', resetEdit);
    elements.imageInput?.addEventListener('change', event => {
      pasteImage(event.target.files?.[0]);
      event.target.value = '';
    });
  }
  // Without file sharing (an embed), an image dropped on the composer is attached the old way.
  if (composer && !composerFiles) {
    const setDragging = active => {
      elements.form.classList.toggle('is-dragging', active);
      if (elements.dropHint) elements.dropHint.setAttribute('aria-hidden', String(!active));
    };
    elements.form.addEventListener('dragenter', event => {
      event.preventDefault();
      dragDepth += 1;
      setDragging(true);
    });
    elements.form.addEventListener('dragover', event => {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    });
    elements.form.addEventListener('dragleave', () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) setDragging(false);
    });
    elements.form.addEventListener('drop', event => {
      event.preventDefault();
      dragDepth = 0;
      setDragging(false);
      pickImage(event.dataTransfer?.files?.[0]);
    });
  }
  if (composer) {
    elements.imageRemove?.addEventListener('click', () => {
      clearImage();
      refreshComposer();
    });
    composer.element.addEventListener('keydown', event => {
      if (event.key === 'Escape' && editing && pending !== 'edit') {
        event.preventDefault();
        resetEdit();
      } else if (event.key === 'Escape' && replyingTo) {
        event.preventDefault();
        clearReply();
      } else if (event.key === 'ArrowUp' && canEditLast(event)) {
        // Slack's ↑: in an empty box, edit your last message.
        const last = log.lastOwnMessage();
        if (!last) return;
        event.preventDefault();
        beginEdit(last);
      }
    });
    // Others see that you are writing a new message (not an edit), until you clear it or pause.
    if (typingSignal) {
      // On the composer's element: the editor's input events bubble to it.
      composer.element.addEventListener('input', () => {
        if (current?.loaded && !editing) typingSignal.noteInput(!composer.isEmpty());
      });
    }
    // A draft is kept a moment after the typing stops.
    if (drafts) {
      composer.editor.addEventListener('input', () => {
        clearTimeout(draftTimer);
        draftTimer = setTimeout(saveDraft, 300);
      });
    }
  }

  function canEditLast(event) {
    return !event.shiftKey && !event.altKey && !event.metaKey && !event.ctrlKey && !editing && !pending
      && Boolean(current?.loaded) && composer.isEmpty() && !pendingImage && !codeBox?.hasCode()
      && !commandMenu?.isOpen() && !mentionMenu?.isOpen();
  }

  // Runs a slash command by name, as the composer's toolbar buttons do (/code).
  function runCommand(name) {
    const command = SlashCommands.ALL.find(each => each.name === name);
    if (!command || !commands || !current?.loaded || editing) return false;
    commands.run(command, '');
    return true;
  }

  close();

  return {
    open, close, resume, setHeading, showMessage, destroy, togglePin, sendThreadReply, createThreadLog, runCommand,
    // The thread a message starts (message-log.js's thread()), for the thread panel.
    thread: parentId => log.thread(parentId),
    // Opens the @mention menu, as the composer's @ button does.
    startMention: () => (current?.loaded && mentionMenu ? (mentionMenu.start(), true) : false),
    focusComposer: () => composer?.focus(),
    current: () => (current ? { kind: current.kind, id: current.id } : null),
    // The open conversation's messages as loaded, oldest first: the Shared panel reads its
    // media, links and pins from them.
    messages: () => (current?.loaded ? log.list() : []),
    isPinned: messageId => log.isPinned(messageId),
    // Ctrl or Cmd+/ (shortcuts.js) opens the commands as if / had been typed. With a draft
    // in the box the menu would replace it, so /help lists the commands instead.
    showCommands: () => commandMenu?.open() || onCommand('help'),
  };
}
