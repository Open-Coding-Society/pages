// The open conversation's messages, drawn with the chat-* class names the course chats
// use and styled for /dm in sass/_thread.scss: a divider for each day, then each message
// with its avatar, sender and time, a Reply button, and edit and delete buttons on your
// own messages (none in a read-only log). A reply shows a quote of the message it
// answers, from the [[reply:...]] marker at the start of its body (assets/js/chat/chat-reply.js).
// Reactions (reactions.js) are chips under a message and a React button that opens a menu.
// Records (record-markers.js, which reads a call's through call-record.js) draw through
// record-notes.js: a call's start and end as lines on a timeline, a team's notes as messages
// whose words follow a pill.
import { CodeBlock } from './code-block.js';
import { CodeBlocks } from './code-model.js';
import { Conversation } from './conversation-model.js';
import { FileRows } from './file-rows.js';
import { FilesMarker } from './files-model.js';
import { Mentions } from './mentions.js';
import { dayKey, dayLabel, initialsFor, pfpSrc, tintFor } from './messages-model.js';
import { PopupMenu } from './popup-menu.js';
import { ReactionChips, Reactions } from './reactions.js';
import { RecordMarkers } from './record-markers.js';
import { RecordNotes } from './record-notes.js';
import { ThreadMarker, ThreadSummary } from './thread-replies.js';

// Messages from one person this close together read as one block, the way Slack groups them.
const GROUP_WINDOW_MS = 5 * 60 * 1000;

// What the log says, worded for /dm. A host passes its own wording for any of these in
// `texts`; {name} is filled in.
export const LOG_TEXTS = Object.freeze({
  you: 'You',
  edited: '(edited)',
  editMessage: 'Edit message',
  addToCalendar: 'Add to calendar',
  deleteMessage: 'Delete message',
  replyMessage: 'Reply',
  imageFrom: 'Image from {name}',
  openImage: 'View image from {name} larger',
  closeImage: 'Close image',
  deleted: 'This message was deleted.',
  today: 'Today',
  yesterday: 'Yesterday',
  folderFiles: '{files} · {size}',
  previewFile: 'Preview {name}',
  downloadFile: 'Download {name}',
  openFolder: 'Open {name} in Files',
  zipFolder: 'Download {name} as a .zip',
  imagePreview: '{name}, shared by {sender}',
  copyCode: 'Copy',
  copied: 'Copied',
  copyFailed: 'Select and copy it',
  runCode: 'Run',
  running: 'Running…',
  output: 'Output',
  runFailed: 'Could not run it: {reason}',
  noOutput: '(no output)',
  saveGist: 'Save as gist',
  savedGist: 'Saved to your gists:',
  pinMessage: 'Pin',
  unpinMessage: 'Unpin',
  pinned: 'Pinned',
  pinnedNote: '{name} pinned a message:',
  unpinnedNote: '{name} unpinned a message:',
  aMessage: 'a message',
  addReaction: 'Add reaction',
  reactionLike: 'Like',
  reactionLove: 'Love',
  reactionHaha: 'Haha',
  reactionWow: 'Wow',
  reactionSad: 'Sad',
  reactionCelebrate: 'Celebrate',
  reactionPeople: '{reaction}: {names}',
  reactionCount: '{reaction}, {count}: {names}',
  replyInThread: 'Reply in thread',
  saveMessage: 'Save for later',
  unsaveMessage: 'Remove from saved',
  copyLink: 'Copy link to message',
  linkCopied: 'Link copied',
  oneReply: '1 reply',
  manyReplies: '{count} replies',
  lastReply: 'Last reply {time}',
  viewThread: 'View thread',
  inThread: 'replied to a thread:',
  // What records say (record-markers.js) and their controls (record-notes.js).
  ...RecordMarkers.TEXTS,
  ...RecordNotes.TEXTS,
});

// Fills a text's {slot}s, the way the UI Builder's registry text marks them. A slot with
// no value stays as written, so a missing value shows instead of vanishing.
export function fillText(template, values = {}) {
  return String(template).replace(/\{(\w+)\}/g, (slot, name) => (Object.hasOwn(values, name) ? String(values[name]) : slot));
}

// A host's wording laid over the defaults. Only keys the defaults have, and only strings,
// so a host can pass a bigger table (all of its registry text) without breaking a label.
export function withTexts(defaults, texts = {}) {
  if (texts === null || typeof texts !== 'object' || Array.isArray(texts)) {
    throw new TypeError('texts must be an object of strings');
  }
  const merged = {};
  Object.keys(defaults).forEach(key => {
    merged[key] = Object.hasOwn(texts, key) && typeof texts[key] === 'string' ? texts[key] : defaults[key];
  });
  return merged;
}

// What a message shows: its body, or what the host's formatBody(body, message) makes of
// it. Only the display changes (Edit still loads the body as sent), and the result still
// goes through the sanitizer, so formatBody can't add markup a message couldn't hold.
export function shownBody(message, formatBody) {
  if (!formatBody) return message.body;
  try {
    return formatBody(message.body, { ...message });
  } catch (error) {
    console.warn('Messages: formatBody failed, so the message shows as it was sent', error);
    return message.body;
  }
}

// A body without its reply marker, and the reply it carries. A host whose richText
// predates replies shows bodies as stored.
function splitReply(richText, body) {
  return typeof richText.extractReplyMarker === 'function'
    ? richText.extractReplyMarker(body)
    : { reply: null, html: body };
}

// onFile(action, item, control), when given, is what a shared file's buttons do ('preview',
// 'download', 'folder', 'zip'); thumbnail(item) resolves a URL for an image's inline preview.
// linkCards(html) returns a box of previews for the links in a message's text (the GitHub
// cards, GitHubCards.forBody), or null when there are none. runCode(language, code)
// resolves a code block's output (the /run routes the lesson runners use); saveGist(language,
// code) resolves the URL of a secret gist made from it. onPin(message, isPinned), when
// given, adds Pin/Unpin to each message; which messages are pinned comes from the
// [[pin:…]] messages the log holds (conversation-model.js), each drawn as a one-line note.
// onReact(message, reactionKey, on), when given, adds a React button to each message and
// makes its chips clickable; it returns a Promise, and the message's reaction controls wait
// for it. setReactions(key, list) draws a message's chips from Spring's list.
// onChange() is called after each append, edit and delete (the Shared panel redraws).
//
// Threads ([[thread:<id>]], thread-replies.js): with `threads`, a reply in a thread stays out
// of the log and the message it answers shows a summary ("3 replies"); onOpenThread(parent,
// focusKey) opens the thread, and onThreadActivity(parentId) says a thread's messages changed.
// Without `threads` (an embed), a thread reply shows in the log with a note that it is one.
// onSave(message) saves a message for later and answers whether it is saved now; isSaved(message)
// says whether it is. onCopyLink(message) copies a link to it. mentionNames() lists the people
// whose @mentions the log marks.
//
// Records: joinCalls lets a call's start offer Join while setLiveCalls(roomIds) says the call is
// live (thread.js checks). Join links to callLink(call) when given (the calls system's
// CallEntry.linkFor on /dm; null shows no Join), or else to the call page under baseurl.
// append(message, isSelf, { live: true }) is a message that arrived over the socket, which
// lands (record-notes.js).
export function createMessageLog(element, {
  richText, me, onEdit, onDelete, onReply = null, onSchedule = null, readOnly = false, texts = {}, formatBody = null,
  onFile = null, thumbnail = null, linkCards = null, runCode = null, saveGist = null, onPin = null, onReact = null,
  onChange = () => {}, threads = false, onOpenThread = null, onThreadActivity = () => {}, onSave = null, isSaved = null,
  onCopyLink = null, mentionNames = null, baseurl = '', joinCalls = false, callLink = null,
}) {
  if (formatBody !== null && typeof formatBody !== 'function') {
    throw new TypeError('createMessageLog: formatBody must be a function or null');
  }
  if (callLink !== null && typeof callLink !== 'function') {
    throw new TypeError('createMessageLog: callLink must be a function or null');
  }
  const text = withTexts(LOG_TEXTS, texts);
  const messages = new Map();
  const keyById = new Map(); // a message's id → its key, for its pin mark
  let pinnedIds = new Set();
  let lastDay = null;
  const fileRows = new FileRows({ onFile, thumbnail, text });
  const pickers = new Map(); // a message's key → its React button's menu
  const chipRows = new Map(); // a message's key → its ReactionChips
  const reacting = new Set(); // keys of messages whose reaction is saving
  const repliesByParent = new Map(); // a thread's parent id → the keys of its replies, oldest first
  let lastRow = null; // { senderKey, isSelf, when } of the message drawn last, for grouping
  const records = new RecordNotes({ element, text, baseurl, joinCalls, callLink, onReveal: key => reveal(key) });

  const rowFor = key => element.querySelector(`[data-key="${CSS.escape(key)}"]`);
  const isNearBottom = () => element.scrollHeight - element.scrollTop - element.clientHeight < 40;

  // A log that gets shorter keeps its latest message in view: on a phone the header wraps
  // when a group's Team room link or a call's notice appears after the log has drawn, and the
  // composer's status line takes a line under it. Whether the log shows its foot is kept as you
  // scroll, since by the time it has shrunk it no longer does; a shrink of a few pixels still
  // counts as near the bottom, so it isn't asked again.
  let showsFoot = true;
  const onScroll = () => { showsFoot = isNearBottom(); };
  element.addEventListener('scroll', onScroll);
  const sizeWatch = typeof globalThis.ResizeObserver === 'function'
    ? new globalThis.ResizeObserver(() => {
      if (showsFoot) element.scrollTop = element.scrollHeight;
    })
    : null;
  sizeWatch?.observe(element);

  function destroyPickers() {
    pickers.forEach(picker => picker.destroy());
    pickers.clear();
    chipRows.clear();
    reacting.clear();
  }

  function clear() {
    destroyPickers();
    records.clear();
    element.replaceChildren();
    messages.clear();
    keyById.clear();
    pinnedIds = new Set();
    lastDay = null;
    lastRow = null;
    repliesByParent.clear();
  }

  // Clicking a sent image opens it over the conversation instead of in a new tab. The
  // backdrop is built once, on the first click, and lives in the `.dm` root rather than
  // in the log, which scrolls and would clip it; sass/_thread.scss styles it under `.dm`,
  // so it has to sit inside that root to be styled at all. position:fixed then covers the
  // viewport from there. Escape is listened for only while it is open, so a log in an
  // embed leaves no document listener behind once it closes (see destroy()).
  let viewer = null;
  let viewerImage = null;
  // Which message's image is on show, so markDeleted can tell whether it is this one.
  // The message's key, not its src: an image is usually a data URL, and a browser
  // reflects a relative href back as an absolute one, so neither compares reliably.
  let viewerKey = null;
  let viewerReturnFocus = null;

  function onViewerKeydown(event) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    closeViewer();
  }

  function buildViewer() {
    viewer = document.createElement('div');
    viewer.className = 'chat-image-viewer hidden';
    viewer.setAttribute('role', 'dialog');
    viewer.setAttribute('aria-modal', 'true');

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'chat-image-viewer-close';
    close.setAttribute('aria-label', text.closeImage);
    close.title = text.closeImage;
    const glyph = document.createElement('i');
    glyph.className = 'fas fa-xmark';
    glyph.setAttribute('aria-hidden', 'true');
    close.appendChild(glyph);
    close.addEventListener('click', closeViewer);

    viewerImage = document.createElement('img');
    viewerImage.className = 'chat-image-viewer-image';
    // The image closes it too: the cursor over it is a zoom-out magnifier, so clicking
    // what you just clicked to open is the obvious way back.
    viewerImage.addEventListener('click', closeViewer);

    // Only the backdrop itself, so a click on the image or the button is not counted twice.
    viewer.addEventListener('click', event => {
      if (event.target === viewer) closeViewer();
    });

    viewer.append(close, viewerImage);
    (element.closest('.dm') || document.body).appendChild(viewer);
  }

  function openViewer(source, alt, opener, key) {
    if (!viewer) buildViewer();
    viewerKey = key ?? null;
    viewerImage.src = source;
    viewerImage.alt = alt;
    viewer.setAttribute('aria-label', alt);
    viewer.classList.remove('hidden');
    viewerReturnFocus = opener || null;
    document.addEventListener('keydown', onViewerKeydown);
    viewer.querySelector('.chat-image-viewer-close')?.focus?.();
  }

  function closeViewer() {
    if (!viewer || viewer.classList.contains('hidden')) return;
    viewer.classList.add('hidden');
    viewerKey = null;
    document.removeEventListener('keydown', onViewerKeydown);
    // Back to the thumbnail that opened it, so keyboard focus does not fall to <body>.
    viewerReturnFocus?.focus?.();
    viewerReturnFocus = null;
  }

  // Takes the viewer off the page with its listener. thread.js calls this from its own
  // destroy(), so an embed that is torn down while an image is open leaves nothing behind.
  function destroy() {
    destroyPickers();
    records.destroy();
    sizeWatch?.disconnect();
    element.removeEventListener('scroll', onScroll);
    closeViewer();
    viewer?.remove();
    viewer = null;
    viewerImage = null;
  }

  // Scrolls one message into view and marks it .is-found, which sass/_thread.scss
  // washes with the accent and fades. Only the newest find keeps the mark. Returns
  // whether the message is in the log.
  function reveal(key) {
    const row = rowFor(key);
    if (!row) {
      // A reply kept in its thread is shown there instead.
      const stored = messages.get(key);
      const parentKey = stored?.threadOf ? keyById.get(stored.threadOf) : undefined;
      if (parentKey === undefined || !onOpenThread) return false;
      onOpenThread(messages.get(parentKey), key);
      return true;
    }
    element.querySelectorAll('.is-found').forEach(found => found.classList.remove('is-found'));
    // A call's line takes the timeline's own tint for a moment instead.
    if (records.flash(key)) {
      row.scrollIntoView({ block: 'center' });
      return true;
    }
    // Reading a layout property between taking the class off and putting it back makes
    // the browser restart the fade when the same message is found twice in a row.
    void row.offsetWidth;
    row.classList.add('is-found');
    row.scrollIntoView({ block: 'center' });
    return true;
  }

  function showEmpty(title, hint = '') {
    clear();
    const empty = document.createElement('div');
    empty.className = 'chat-empty';
    empty.dataset.empty = 'true';
    const icon = document.createElement('i');
    icon.className = 'fas fa-comments';
    icon.setAttribute('aria-hidden', 'true');
    const heading = document.createElement('p');
    heading.className = 'chat-empty-title';
    heading.textContent = title;
    empty.append(icon, heading);
    if (hint) {
      const detail = document.createElement('span');
      detail.className = 'chat-empty-hint';
      detail.textContent = hint;
      empty.appendChild(detail);
    }
    element.appendChild(empty);
  }

  // dayLabel says Today or Yesterday for the last two days, which a host may word its own way.
  function dayText(date) {
    const label = dayLabel(date);
    if (label === 'Today') return text.today;
    if (label === 'Yesterday') return text.yesterday;
    return label;
  }

  // An <abbr>, not a <span>: the preset themes recolor every span's text.
  function avatarFor(message, isSelf) {
    const name = isSelf ? me.name : message.senderName;
    const avatar = document.createElement('abbr');
    avatar.className = isSelf ? 'chat-avatar' : `chat-avatar ${tintFor(name)}`;
    avatar.setAttribute('aria-hidden', 'true');
    const initials = initialsFor(name);
    const src = pfpSrc(isSelf ? me.pfp : message.senderPfp);
    if (!src) {
      avatar.textContent = initials;
      return avatar;
    }
    const image = document.createElement('img');
    image.src = src;
    image.alt = '';
    image.loading = 'lazy';
    image.addEventListener('error', () => {
      image.remove();
      avatar.textContent = initials;
    }, { once: true });
    avatar.appendChild(image);
    return avatar;
  }

  function editedTag() {
    const tag = document.createElement('span');
    tag.className = 'chat-msg-edited';
    tag.textContent = text.edited;
    return tag;
  }

  // What rich-text.js's renderDeletedMessage draws, in the log's own wording.
  function showDeleted(body) {
    body.replaceChildren(document.createTextNode(text.deleted));
    body.classList.add('is-deleted');
  }

  // The body's reply quote (if any) goes just before the body; formatBody sees the rest.
  // Clicking the quote scrolls to the original and marks it, as a search result does.
  // A code block goes after the body, then the files shared with the message. Returns what
  // it showed (after formatBody), without the quote's, the files' and the code's markers,
  // which is what the cards are made from: a link inside code makes no card.
  function renderBody(body, stored) {
    const { reply, html: withFiles } = splitReply(richText, stored.body);
    const { items, html: withCode } = FilesMarker.extract(withFiles);
    const { language, code, html } = CodeBlocks.extractMarker(withCode);
    const main = body.parentNode;
    main.querySelector('.chat-reply-quote')?.remove();
    main.querySelector('.chat-code')?.remove();
    if (reply && typeof richText.renderReplyQuote === 'function') {
      main.insertBefore(richText.renderReplyQuote(reply, { onJump: id => reveal(String(id)) }), body);
    }
    body.replaceChildren();
    // A team's note (an agenda item, a question, minutes) is its pill, then its words as text.
    stored.note = RecordMarkers.parse(html);
    const row = main.parentNode;
    if (stored.note) row?.setAttribute('data-record', stored.note.kind);
    else row?.removeAttribute('data-record');
    const shown = stored.note ? records.drawNote(body, stored.note) : shownBody({ ...stored, body: html }, formatBody);
    if (!stored.note) richText.renderRichMessage(body, shown);
    if (mentionNames) Mentions.highlight(body, mentionNames(), me?.name || '');
    let after = body;
    if (code !== null) {
      after = new CodeBlock(language, code, { runCode, saveGist, text }).element;
      main.insertBefore(after, body.nextSibling);
    }
    fileRows.render(main, after, items, stored.isSelf ? text.you : stored.senderName);
    return shown;
  }

  // Previews of the links in the message's own text, after everything else it shows and
  // before its reactions and action bar, so a link only inside a reply's quote makes none.
  function renderCards(main, html) {
    main.querySelector('.chat-cards')?.remove();
    const cards = linkCards ? linkCards(html) : null;
    if (!cards) return;
    cards.classList.add('chat-cards');
    const next = main.querySelector('.chat-thread-summary') || main.querySelector('.chat-reactions') || main.querySelector('.chat-msg-actions');
    if (next) main.insertBefore(cards, next);
    else main.appendChild(cards);
  }

  // ── Reactions ──────────────────────────────────────────────────────────────────────────
  // A message can take reactions once it is saved (it has an id), until it is deleted.
  const canReact = stored => Boolean(onReact) && !readOnly && Boolean(stored?.id) && !stored.deleted && !stored.pinNote && !stored.recordLine;
  const isMine = (key, reaction) => Reactions.isMine(
    messages.get(key)?.reactions?.find(entry => entry.reaction === reaction), me?.uid,
  );

  function chipsFor(key) {
    if (!chipRows.has(key)) {
      chipRows.set(key, new ReactionChips({ text, me, onToggle: (reaction, on) => react(key, reaction, on, 'chip') }));
    }
    return chipRows.get(key);
  }

  // One change at a time on each message: its chips and React button are disabled until
  // onReact settles, and anything picked meanwhile is ignored.
  function react(key, reaction, on, from) {
    const stored = messages.get(key);
    if (!canReact(stored) || reacting.has(key)) return;
    reacting.add(key);
    showReacting(key, true);
    let saving;
    try {
      saving = Promise.resolve(onReact(stored, reaction, on));
    } catch (error) {
      saving = Promise.reject(error);
    }
    saving
      .catch(error => console.warn('Messages: a reaction was not saved', error))
      .finally(() => {
        reacting.delete(key);
        showReacting(key, false);
        refocus(key, reaction, from);
      });
  }

  // The picked menu item went away, and a chip or the button was disabled while it saved, so
  // focus may have fallen off the page: put it back on that chip or on the React button.
  function refocus(key, reaction, from) {
    if (document.activeElement && document.activeElement !== document.body) return;
    const main = rowFor(key)?.querySelector('.chat-msg-main');
    if (!main) return;
    const chip = from === 'chip' ? main.querySelector('.chat-reactions')?.querySelector(`[data-reaction="${reaction}"]`) : null;
    (chip || main.querySelector('[data-action="react"]'))?.focus();
  }

  function showReacting(key, busy) {
    const main = rowFor(key)?.querySelector('.chat-msg-main');
    if (!main) return;
    const button = main.querySelector('[data-action="react"]');
    if (button) button.disabled = busy;
    chipRows.get(key)?.setDisabled(main, busy);
  }

  // The React button's menu: the six reactions, drawn like the composer's Attach menu.
  function reactionPicker(key, button, container) {
    // Built as it opens, so each item says whether that reaction is yours (picking it takes yours back).
    const picker = new PopupMenu({
      button,
      container,
      label: text.addReaction,
      orientation: 'horizontal',
      items: () => Reactions.KINDS.map(kind => ({
        glyph: kind.emoji,
        label: text[kind.textKey],
        checked: isMine(key, kind.key),
        onPick: () => react(key, kind.key, !isMine(key, kind.key), 'menu'),
      })),
    });
    // PopupMenu's own listeners come first, so the menu is open by the time these measure it.
    button.addEventListener('click', () => placePicker(picker, container));
    button.addEventListener('keydown', () => placePicker(picker, container));
    return picker;
  }

  // The menu opens under the action bar, but near the foot of the log it would be cut off
  // there (a phone shows only a few messages), so it opens above when that has more room.
  function placePicker(picker, actions) {
    if (!picker.isOpen()) return;
    const room = element.getBoundingClientRect();
    const bar = actions.getBoundingClientRect();
    const below = room.bottom - bar.bottom;
    const above = bar.top - room.top;
    actions.classList.toggle('is-menu-above', below < picker.element.getBoundingClientRect().height && above > below);
  }

  // Draws a message's reactions from Spring's list (Reactions.normalize reads it), after
  // what the message shows and before its action bar. A message that can't take reactions
  // (no id, deleted, a pin or call note) draws none; where you can't react, the chips only show.
  function setReactions(key, list) {
    const stored = messages.get(key);
    if (!stored?.id || stored.deleted || stored.pinNote || stored.recordLine || stored.recordMark) return;
    stored.reactions = Reactions.normalize(list);
    if (threads) onThreadActivity(stored.threadOf || String(stored.id));
    const main = rowFor(key)?.querySelector('.chat-msg-main');
    if (!main) return;
    const chips = chipsFor(key);
    chips.render(main, main.querySelector('.chat-msg-actions'), stored.reactions);
    if (reacting.has(key) || !canReact(stored)) chips.setDisabled(main, true);
  }

  function actionButton(icon, label, handler) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chat-msg-action';
    button.setAttribute('aria-label', label);
    button.title = label;
    const glyph = document.createElement('i');
    glyph.className = `fas ${icon}`;
    glyph.setAttribute('aria-hidden', 'true');
    button.appendChild(glyph);
    if (handler) button.addEventListener('click', () => handler(button));
    return button;
  }

  // Which messages are pinned is worked out again only when a pin message comes or goes, a
  // message is deleted or edited, and only rows whose state changed are touched, so a long
  // chat loads without going over every row for every message.
  function refreshPins() {
    const before = pinnedIds;
    pinnedIds = new Set(Conversation.currentPins([...messages.values()]).map(pin => String(pin.message.id)));
    new Set([...before, ...pinnedIds]).forEach(id => {
      if (before.has(id) !== pinnedIds.has(id)) showPinned(id);
    });
  }

  // A message's Pinned mark in its header, and its Pin button's label.
  function showPinned(id) {
    const key = keyById.get(id);
    const row = key === undefined ? null : rowFor(key);
    const stored = key === undefined ? null : messages.get(key);
    if (!row || stored?.pinNote || stored?.recordLine) return;
    const pinned = pinnedIds.has(id);
    row.classList.toggle('is-pinned', pinned);
    const mark = row.querySelector('.chat-msg-pinned');
    if (pinned && !mark) {
      const tag = document.createElement('b');
      tag.className = 'chat-msg-pinned';
      const glyph = document.createElement('i');
      glyph.className = 'fas fa-thumbtack';
      glyph.setAttribute('aria-hidden', 'true');
      tag.append(glyph, ` ${text.pinned}`);
      row.querySelector('.chat-msg-meta')?.appendChild(tag);
    } else if (!pinned && mark) {
      mark.remove();
    }
    const button = row.querySelector('[data-action="pin"]');
    if (button) {
      const label = pinned ? text.unpinMessage : text.pinMessage;
      button.setAttribute('aria-label', label);
      button.title = label;
      button.setAttribute('aria-pressed', String(pinned));
    }
  }

  // A pin or unpin message is a one-line note: who did it, and the message's words as a
  // link to it (cut like a reply's quote).
  function appendPinNote(message, pin, isSelf) {
    lastRow = null;
    messages.set(message.key, { ...messages.get(message.key), isSelf, pinNote: pin });
    const row = document.createElement('div');
    row.className = 'chat-pin-note';
    row.dataset.key = message.key;
    const line = document.createElement('p');
    line.className = 'chat-system';
    const glyph = document.createElement('i');
    glyph.className = 'fas fa-thumbtack';
    glyph.setAttribute('aria-hidden', 'true');
    const name = isSelf ? text.you : message.senderName;
    line.append(glyph, ` ${fillText(pin.action === 'pin' ? text.pinnedNote : text.unpinnedNote, { name })} `);
    const targetKey = keyById.get(pin.id);
    const target = targetKey === undefined ? null : messages.get(targetKey);
    const words = target && !target.deleted ? Conversation.plainText(splitReply(richText, target.body).html) : '';
    const jump = document.createElement('button');
    jump.type = 'button';
    jump.className = 'chat-system-link';
    jump.textContent = words ? (words.length > 90 ? `${words.slice(0, 89)}…` : words) : text.aMessage;
    jump.addEventListener('click', () => {
      const key = keyById.get(pin.id);
      if (key !== undefined) reveal(key);
    });
    line.appendChild(jump);
    row.appendChild(line);
    element.appendChild(row);
  }

  // ── Threads ────────────────────────────────────────────────────────────────────────
  const repliesFor = parentId => [...(repliesByParent.get(String(parentId)) || [])].map(key => messages.get(key)).filter(Boolean);

  function addReply(stored) {
    const parentId = String(stored.threadOf);
    if (!repliesByParent.has(parentId)) repliesByParent.set(parentId, []);
    repliesByParent.get(parentId).push(stored.key);
  }

  // A thread reply stays out of the log when the log shows threads, the message it answers is
  // here, and it wasn't also sent to the conversation.
  const keptInThread = stored => threads && Boolean(stored.threadOf) && !stored.alsoToChannel && keyById.has(stored.threadOf);

  // The summary under a message whose thread has replies: who replied, how many, and when the
  // newest came. Clicking it opens the thread.
  function refreshThreadSummary(parentId) {
    if (!threads) return;
    const key = keyById.get(String(parentId));
    const main = key === undefined ? null : rowFor(key)?.querySelector('.chat-msg-main');
    if (!main) return;
    main.querySelector('.chat-thread-summary')?.remove();
    const summary = ThreadSummary.of(repliesFor(parentId), { you: text.you });
    if (!summary.count) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chat-thread-summary';
    const faces = document.createElement('b');
    faces.className = 'chat-thread-faces';
    faces.setAttribute('aria-hidden', 'true');
    summary.people.forEach(name => {
      const face = document.createElement('abbr');
      face.className = `chat-thread-face ${tintFor(name)}`;
      face.textContent = initialsFor(name);
      faces.appendChild(face);
    });
    const count = document.createElement('strong');
    count.className = 'chat-thread-count';
    count.textContent = summary.count === 1 ? text.oneReply : fillText(text.manyReplies, { count: summary.count });
    button.append(faces, count);
    if (summary.lastAt) {
      const last = document.createElement('small');
      last.className = 'chat-thread-last';
      last.textContent = fillText(text.lastReply, { time: `${dayText(summary.lastAt)} ${summary.lastAt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` });
      button.appendChild(last);
    }
    const view = document.createElement('em');
    view.className = 'chat-thread-view';
    view.textContent = text.viewThread;
    button.appendChild(view);
    button.addEventListener('click', () => onOpenThread?.(messages.get(key), null));
    const next = main.querySelector('.chat-reactions') || main.querySelector('.chat-msg-actions');
    if (next) main.insertBefore(button, next);
    else main.appendChild(button);
  }

  // A thread reply shown in the log says it is one, and links to the thread where it can.
  function threadContext(stored) {
    const line = document.createElement('p');
    line.className = 'chat-thread-context';
    const glyph = document.createElement('i');
    glyph.className = 'fas fa-turn-up fa-rotate-90';
    glyph.setAttribute('aria-hidden', 'true');
    line.append(glyph, ` ${text.inThread} `);
    const parentKey = keyById.get(stored.threadOf);
    const parent = parentKey === undefined ? null : messages.get(parentKey);
    if (parent && onOpenThread && threads) {
      const words = parent.deleted ? text.deleted : Conversation.plainText(splitReply(richText, parent.body).html);
      const jump = document.createElement('button');
      jump.type = 'button';
      jump.className = 'chat-system-link';
      jump.textContent = words ? (words.length > 60 ? `${words.slice(0, 59)}…` : words) : text.viewThread;
      jump.addEventListener('click', () => onOpenThread(messages.get(parentKey), stored.key));
      line.appendChild(jump);
    }
    return line;
  }

  // Your last message the composer's ↑ can edit: not deleted, not a pin, not in a thread, and
  // not a record (Spring writes a call's as the person who started it) or minutes.
  function lastOwnMessage() {
    return [...messages.values()].reverse()
      .find(stored => stored.isSelf && stored.id && !stored.deleted && !stored.pinNote && !stored.threadOf
        && !stored.recordLine && !stored.recordMark && stored.note?.kind !== 'minutes') || null;
  }

  // Save for later's label follows whether the message is saved.
  function showSaved(button, saved) {
    const label = saved ? text.unsaveMessage : text.saveMessage;
    button.setAttribute('aria-label', label);
    button.title = label;
    button.setAttribute('aria-pressed', String(Boolean(saved)));
    button.querySelector('i').className = `fa${saved ? 's' : 'r'} fa-bookmark`;
  }

  // A divider when the day changes. Only a message that shows something gets one.
  function dayLine(when) {
    if (!when || dayKey(when) === lastDay) return;
    lastRow = null;
    lastDay = dayKey(when);
    const divider = document.createElement('div');
    divider.className = 'chat-day';
    divider.setAttribute('role', 'separator');
    divider.textContent = dayText(when);
    element.appendChild(divider);
  }

  // A call's line, or a note that shows nothing of its own (a question's answered mark). Returns
  // whether the message was one of them.
  function appendRecord(message, stored, when, { live, nearBottom }) {
    const record = message.deleted ? null : RecordMarkers.parse(stored.body);
    if (!record || (!RecordNotes.isLine(record) && RecordNotes.shows(record))) return false;
    if (message.id !== undefined && message.id !== null) keyById.set(String(message.id), message.key);
    if (RecordNotes.isLine(record)) {
      stored.recordLine = true;
      dayLine(when);
      lastRow = null;
      records.addCall(stored, record, { live, nearBottom });
      if (nearBottom) element.scrollTop = element.scrollHeight;
    } else {
      stored.recordMark = true;
      records.addNote(stored, record, null, { live });
    }
    onChange();
    return true;
  }

  function append(message, isSelf, { live = false } = {}) {
    if (messages.has(message.key)) return;
    element.querySelector('[data-empty]')?.remove();
    const stickToBottom = isNearBottom();
    // A thread's marker comes off the body here, so everything after sees only the message.
    const thread = ThreadMarker.extract(message.body);
    const stored = { ...message, body: thread.html, isSelf };
    if (thread.parentId) Object.assign(stored, { threadOf: thread.parentId, alsoToChannel: thread.alsoToChannel });
    messages.set(message.key, stored);
    if (stored.threadOf) addReply(stored);
    if (keptInThread(stored)) {
      if (message.id !== undefined && message.id !== null) keyById.set(String(message.id), message.key);
      refreshThreadSummary(stored.threadOf);
      onThreadActivity(stored.threadOf);
      onChange();
      return;
    }

    const sentAt = message.sentAt ? new Date(message.sentAt) : null;
    const when = sentAt && !Number.isNaN(sentAt.getTime()) ? sentAt : null;
    if (appendRecord(message, stored, when, { live, nearBottom: stickToBottom })) return;
    dayLine(when);

    // An edited message is never a pin (Conversation.currentPins), so it draws as text.
    const pin = message.deleted || message.edited ? null : Conversation.extractPinMarker(stored.body);
    if (pin?.action) {
      appendPinNote(message, pin, isSelf);
      refreshPins();
      if (stickToBottom) element.scrollTop = element.scrollHeight;
      onChange();
      return;
    }
    if (message.id !== undefined && message.id !== null) keyById.set(String(message.id), message.key);

    const row = document.createElement('div');
    row.className = isSelf ? 'chat-msg is-self' : 'chat-msg';
    row.dataset.key = message.key;
    // Slack's grouping: the same person again within a few minutes shows without their name
    // and avatar (sass/_thread.scss hides them; they stay for screen readers and tests).
    const quoted = Boolean(splitReply(richText, stored.body).reply);
    if (lastRow && when && lastRow.senderKey === message.senderKey && lastRow.isSelf === isSelf
      && when - lastRow.when < GROUP_WINDOW_MS && when >= lastRow.when && !stored.threadOf && !quoted) {
      row.classList.add('is-continued');
    }
    lastRow = when ? { senderKey: message.senderKey, isSelf, when } : null;
    const main = document.createElement('div');
    main.className = 'chat-msg-main';
    const meta = document.createElement('div');
    meta.className = 'chat-msg-meta';
    const sender = document.createElement('span');
    sender.className = 'chat-msg-sender';
    sender.textContent = isSelf ? text.you : message.senderName;
    meta.appendChild(sender);
    if (when) {
      const time = document.createElement('time');
      time.className = 'chat-msg-time';
      time.dateTime = when.toISOString();
      time.textContent = when.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
      meta.appendChild(time);
    }
    if (message.edited && !message.deleted) meta.appendChild(editedTag());

    const body = document.createElement('span');
    body.className = 'chat-msg-body';
    main.appendChild(meta);
    if (stored.threadOf) main.appendChild(threadContext(stored));
    main.appendChild(body);
    if (message.deleted) {
      showDeleted(body);
    } else {
      const shown = renderBody(body, messages.get(message.key));
      if (message.image) {
        const imageSource = pfpSrc(message.image);
        const imageLink = document.createElement('a');
        imageLink.className = 'chat-msg-image-link';
        // Still a real link to the image: middle-click, Ctrl/Cmd-click and the context
        // menu's "Open in new tab" keep working, and the handler below leaves those alone.
        // A plain left click is taken over and shows the viewer instead.
        imageLink.href = imageSource;
        imageLink.target = '_blank';
        imageLink.rel = 'noopener noreferrer';
        imageLink.setAttribute('aria-label', fillText(text.openImage, { name: message.senderName }));
        imageLink.title = fillText(text.openImage, { name: message.senderName });
        imageLink.addEventListener('click', event => {
          if (event.defaultPrevented) return;
          if ((event.button ?? 0) !== 0) return;
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          openViewer(imageSource, fillText(text.imageFrom, { name: message.senderName }), imageLink, message.key);
        });
        const image = document.createElement('img');
        image.className = 'ocs__image-frame';
        image.src = imageSource;
        image.alt = fillText(text.imageFrom, { name: message.senderName });
        image.loading = 'lazy';
        // An image has no height until it loads, so the scroll to the newest message
        // below happens before it takes its room and would leave it cut off at the foot
        // of the log. If the log was at the bottom when the message arrived, go back
        // there once the image has its size.
        if (stickToBottom) {
          image.addEventListener('load', () => {
            element.scrollTop = element.scrollHeight;
          }, { once: true });
        }
        imageLink.appendChild(image);
        main.appendChild(imageLink);
      }
      renderCards(main, shown);
    }
    // A message saved before ids existed can't be replied to, edited or deleted. Anyone's
    // message can go on your calendar, so that button is not limited to your own.
    if (!readOnly && message.id && !message.deleted) {
      const buttons = [];
      // React comes first; its menu (a PopupMenu) opens it, so it has no handler of its own.
      const reactButton = onReact ? actionButton('fa-face-smile', text.addReaction, null) : null;
      if (reactButton) {
        reactButton.dataset.action = 'react';
        buttons.push(reactButton);
      }
      if (threads && onOpenThread && !stored.threadOf) {
        const threadButton = actionButton('fa-comment-dots', text.replyInThread, () => onOpenThread(messages.get(message.key), null));
        threadButton.dataset.action = 'thread';
        buttons.push(threadButton);
      }
      if (onReply) buttons.push(actionButton('fa-reply', text.replyMessage, () => onReply(messages.get(message.key))));
      if (onSave) {
        const saveButton = actionButton('fa-bookmark', text.saveMessage, button => showSaved(button, onSave(messages.get(message.key))));
        saveButton.dataset.action = 'save';
        showSaved(saveButton, Boolean(isSaved?.(stored)));
        buttons.push(saveButton);
      }
      if (onPin) {
        const pinButton = actionButton('fa-thumbtack', text.pinMessage, () => onPin(messages.get(message.key), pinnedIds.has(String(message.id))));
        pinButton.dataset.action = 'pin';
        pinButton.setAttribute('aria-pressed', 'false');
        buttons.push(pinButton);
      }
      if (onSchedule) buttons.push(actionButton('fa-calendar-plus', text.addToCalendar, button => onSchedule(messages.get(message.key), button)));
      if (onCopyLink) {
        buttons.push(actionButton('fa-link', text.copyLink, async button => {
          const copied = await onCopyLink(messages.get(message.key));
          if (!copied) return;
          button.title = text.linkCopied;
          button.classList.add('is-done');
          setTimeout(() => {
            button.title = text.copyLink;
            button.classList.remove('is-done');
          }, 1600);
        }));
      }
      if (isSelf) {
        // Minutes are the call's lines, which the composer can't hold; they can only be taken back.
        if (stored.note?.kind !== 'minutes') buttons.push(actionButton('fa-pen', text.editMessage, () => onEdit(messages.get(message.key))));
        buttons.push(actionButton('fa-trash', text.deleteMessage, button => onDelete(messages.get(message.key), button)));
      }
      if (buttons.length) {
        const actions = document.createElement('div');
        actions.className = 'chat-msg-actions';
        actions.append(...buttons);
        main.appendChild(actions);
        if (reactButton) pickers.set(message.key, reactionPicker(message.key, reactButton, actions));
      }
    }

    row.append(avatarFor(message, isSelf), main);
    element.appendChild(row);
    if (stored.note) {
      row.dataset.record = stored.note.kind;
      records.addNote(stored, stored.note, row, { live, nearBottom: stickToBottom });
    }
    if (message.id !== undefined && message.id !== null && pinnedIds.has(String(message.id))) showPinned(String(message.id));
    if (message.id !== undefined && message.id !== null && repliesByParent.has(String(message.id))) refreshThreadSummary(String(message.id));
    if (stored.threadOf) {
      refreshThreadSummary(stored.threadOf);
      onThreadActivity(stored.threadOf);
    }
    if (stickToBottom) element.scrollTop = element.scrollHeight;
    onChange();
  }

  function updateBody(key, body) {
    const stored = messages.get(key);
    // A pin note has no body to draw again; a pin isn't changed by editing. Spring refuses any
    // edit of a call's record.
    if (!stored || stored.deleted || stored.pinNote || stored.recordLine) return;
    if (stored.recordMark) {
      // An answered mark has nothing on screen: it only marks its question, or no longer does.
      stored.body = ThreadMarker.extract(body).html;
      stored.edited = true;
      const record = RecordMarkers.parse(stored.body);
      records.redrawn(key, record && !RecordNotes.shows(record) ? record : null);
      onChange();
      return;
    }
    // An edit keeps the message where it was: its thread marker comes off like on append.
    stored.body = ThreadMarker.extract(body).html;
    stored.edited = true;
    refreshPins();
    if (threads) onThreadActivity(stored.threadOf || String(stored.id));
    const row = rowFor(key);
    if (row) {
      const bodyElement = row.querySelector('.chat-msg-body');
      renderCards(bodyElement.parentNode, renderBody(bodyElement, stored));
      const meta = row.querySelector('.chat-msg-meta');
      if (!meta.querySelector('.chat-msg-edited')) meta.appendChild(editedTag());
      if (records.has(key)) records.redrawn(key, stored.note);
      else if (stored.note) records.addNote(stored, stored.note, row);
    }
    onChange();
  }

  function markDeleted(key) {
    const stored = messages.get(key);
    // A deleted record takes its line with it; a question it marked is open again.
    if (stored?.recordLine || stored?.recordMark) {
      stored.deleted = true;
      records.forget(key);
      onChange();
      return;
    }
    // A deleted pin message takes its pin, and its note, with it.
    if (stored?.pinNote) {
      stored.deleted = true;
      rowFor(key)?.remove();
      refreshPins();
      onChange();
      return;
    }
    if (stored) {
      stored.deleted = true;
      stored.body = '';
      stored.reactions = [];
      stored.note = null;
      records.forget(key);
      if (stored.threadOf) refreshThreadSummary(stored.threadOf);
      if (threads) onThreadActivity(stored.threadOf || String(stored.id));
    }
    // A deleted message takes no reactions: its menu goes (and stops listening), its chips too.
    pickers.get(key)?.destroy();
    pickers.delete(key);
    chipRows.delete(key);
    refreshPins(); // a deleted message is no longer pinned
    const row = rowFor(key);
    if (!row) return;
    row.removeAttribute('data-record');
    showDeleted(row.querySelector('.chat-msg-body'));
    row.querySelector('.chat-reactions')?.remove();
    row.querySelector('.chat-reply-quote')?.remove();
    row.querySelector('.chat-code')?.remove();
    row.querySelector('.chat-files')?.remove();
    row.querySelector('.chat-file-gallery')?.remove();
    row.querySelector('.chat-cards')?.remove();
    row.querySelector('.chat-msg-actions')?.remove();
    row.querySelector('.chat-msg-edited')?.remove();
    // If the viewer is showing the image of the message just deleted, close it rather
    // than leave it open over a conversation that no longer has that image.
    if (viewerKey === key) closeViewer();
    row.querySelector('.chat-msg-image-link')?.remove();
    onChange();
  }

  // A line between messages that isn't anyone's message. `link` turns part of the line
  // into a control: { label, onClick }, a button rather than an anchor.
  function note(message, link) {
    lastRow = null;
    element.querySelector('[data-empty]')?.remove();
    const stickToBottom = isNearBottom();
    const line = document.createElement('p');
    line.className = 'chat-system';
    line.textContent = message;
    if (link) {
      const control = document.createElement('button');
      control.type = 'button';
      control.className = 'chat-system-link';
      control.textContent = link.label;
      control.addEventListener('click', () => link.onClick(control));
      line.append(' ', control);
    }
    element.appendChild(line);
    if (stickToBottom) element.scrollTop = element.scrollHeight;
  }

  return {
    clear, showEmpty, append, updateBody, markDeleted, note, reveal, destroy, setReactions,
    // Which rooms have a live call the viewer may join (GET /api/calls/live), for Join, and
    // whether any call's start shows, so the pane only asks then.
    setLiveCalls: roomIds => records.setLiveCalls(roomIds),
    hasCallStarts: () => records.hasCallStarts(),
    has: key => messages.has(key),
    get: key => messages.get(key),
    // The messages as loaded, oldest first, pin notes included (the Shared panel reads them).
    list: () => [...messages.values()],
    isPinned: id => pinnedIds.has(String(id)),
    // A thread: the message it hangs from (null when it isn't loaded) and its replies, oldest first.
    thread: parentId => {
      const parentKey = keyById.get(String(parentId));
      return { parent: parentKey === undefined ? null : messages.get(parentKey) || null, replies: repliesFor(parentId) };
    },
    lastOwnMessage,
    // For tests and a host that wants to close the viewer itself.
    isViewerOpen: () => Boolean(viewer) && !viewer.classList.contains('hidden'),
    closeViewer,
  };
}
