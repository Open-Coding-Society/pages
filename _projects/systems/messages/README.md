# Messages

`/dm` shows your groups and your direct messages side by side. Groups moved here
from `/student/groups`, so a student reaches a group's chat, members and files the
same way they reach a direct message.

## Files

| File | What it does |
| --- | --- |
| `navigation/dm.md` | The page (`/dm`) and its ten dialogs, styled by `sass/` under `.dm`. It fills the window under the site header: `full_width: true` widens the layout, and a few lines of inline script measure the header into `--dm-top` and, on a phone, swap the list for the open conversation. The message list keeps the `chat-*` class names the course chats use, but none of their `.announcement-chat` rules. |
| `navigation/groups-redirect.md`, `navigation/group-dashboard-redirect.md` | `/student/groups/` and `/student/groups/dashboard/` send people to `/dm`. |
| `js/messages-page.js` | Starts the page: who is signed in, the two lists, opening a conversation, the group header buttons, the keyboard shortcuts, the socket. |
| `js/conversation-embed.js` | One group chat or direct message inside another page, such as a UI Builder page. See [Embedding a conversation](#embedding-a-conversation). |
| `js/thread.js` | The open conversation: loads it, follows its socket topic, sends, edits and deletes, and keeps DM read state. An embed's pane can also be read-only, use the host's wording and be destroyed. |
| `js/message-log.js` | Draws the messages: day dividers, avatars, edit and delete buttons, and the image viewer; the files a message shares come from `file-rows.js`. Also the small text helpers the pane and the embed share. |
| `js/sidebar.js` | The Groups and Direct messages lists, as `ocs__nav-card` links, each starting with an `ocs__avatar` of the name's initials. |
| `js/new-chat.js` | The New chat dialog. |
| `js/group-dialogs.js` | Find a group (search, join, make a group), and Members (Add and Remove, which a class group shows only to teachers and admins, and Delete group at the bottom, for admins). |
| `js/files-model.js` | `SharedFiles` and `FilesMarker`, static: planning a share (folders keep their paths, clutter is skipped, taken names become "name (2)"), sizes, icons and the folder tree, and the `[[files:…]]` marker. |
| `js/group-files.js` | `GroupFiles`: one group's shared files. The list without bytes, one file's bytes, a folder's files for a .zip, and uploads with progress, three at a time. |
| `js/composer-files.js` | `ComposerFiles`: the composer's Attach menu, the Files and Folder pickers, dropping files or folders on the conversation, and sharing them before the message sends. |
| `js/attachments.js` | `Attachments`: the tray above the composer: what waits to be shared, what was left out and why, and each item's upload progress. `Attachments.fromInput` and `Attachments.fromDrop` read a picker and a dropped folder. |
| `js/files-panel.js` | `FilesTab`: the Shared panel's Files tab: a group's files as folders, with breadcrumbs, a name filter, previews, downloads and a folder as .zip. |
| `js/conversation-panel.js` | `ConversationPanel`: the Shared panel. Files (groups only), Media, Links (GitHub first) and Pinned, in the grammar's tabs, each with Show in the chat. |
| `js/conversation-model.js` | `Conversation`, static: pin and unpin markers, which messages are pinned, and the links and media in the loaded messages. |
| `js/file-actions.js`, `js/file-viewer.js` | `FileActions` and `FileViewer`: what a shared file's buttons do (download, preview, open a folder, .zip), and the preview: an image, video, sound, PDF or the start of a text file. |
| `js/zip-store.js` | `ZipStore`, static: a stored (uncompressed) ZIP writer, so a shared folder downloads as one file. |
| `js/popup-menu.js` | `PopupMenu`: a menu a button opens (`ocs__menu`), with the arrow keys, Escape and click-away. |
| `js/reactions.js` | `Reactions` (the sixteen reaction kinds, in the order Spring's `Reaction` enum lists them, and the readers for Spring's reaction lists) and `ReactionChips` (the chips under a message). |
| `js/file-rows.js` | `FileRows`: the files a message shares, as `ocs__file` rows with their buttons, and small previews for a few images. |
| `js/delete-group.js` | The Delete group dialog: says what deleting takes away, and waits for the group's name. |
| `js/group-formation.js` | Form groups for a class: teachers and admins only. |
| `js/dialogs.js` | Opens and closes an `ocs__modal`; small table and button builders. |
| `js/messages-api.js` | Every Spring and Flask request. A refusal carries Spring's `reason` with its status. |
| `js/allowances.js` | What the page offers the signed-in account (`Allowances.for(me)`), mirroring Spring's rules. See [What an account is offered](#what-an-account-is-offered). |
| `js/github-links.js` | `GitHubLinks`, static: reads a GitHub link (issue, pull request, commit, repository, gist), finds the first three different ones in a message, and builds the link `/issue`, `/pr`, `/commit` and `/repo` post. |
| `js/github-source.js` | `GitHubSource`: asks api.github.com from the browser and keeps each answer 10 minutes (in memory and in localStorage under `ocs-github:`). Keeping one first removes copies older than that, because the rest of the site shares localStorage. After GitHub's rate limit it asks nothing until GitHub's reset time, or its `Retry-After`. Gists come through Spring. |
| `js/github-cards.js` | `GitHubCards`: a card (a compact `ocs__nav-card`) under a message for each GitHub link, drawn from the link at once and filled in when it scrolls near the screen. |
| `js/slash-commands.js` | `SlashCommands`, static: every slash command, its group and hint, and which ones a DM or a group gets. |
| `js/command-menu.js` | `CommandMenu`: the menu (`ocs__menu`) that opens when a message starts with `/`. Typing narrows it, ↑/↓ move, Enter or Tab picks, Esc closes. |
| `js/chat-commands.js` | `ChatCommands`: what each command does, and saving a gist. |
| `js/code-model.js` | `CodeBlocks`, static: the languages, which ones run, and the `[[code:…]]` marker. |
| `js/code-block.js` | `CodeBlock`: a code block in the log, with Copy, Run and Save as gist. |
| `js/code-composer.js` | `CodeComposer`: the code box `/code` and `/gist` open above the composer. |
| `js/help-dialog.js`, `js/shortcuts.js` | `HelpDialog` and `Shortcuts`: `/help`'s list of every command and key, and the keys themselves. |
| `js/message-search.js` | The search box in a direct message's header: debounced query for that chat, matches listed under the header with the match marked, and jumping to the one picked. |
| `js/schedule-model.js` | "Add to calendar" without the page: the plain text of a message, the date and time it mentions (today, Friday, Nov 20, 3pm...), a starting title, and the request Spring's calendar takes. A message is turned into text once, and the description it writes holds no raw `<`, because `/student/calendar` shows a description as HTML. |
| `js/schedule-dialog.js` | The dialog opened by the calendar button on a message: title, day and optional time, then saves one event to your own calendar. A reply's `[[reply:...]]` marker is left out of the text (`richText.stripChatMarkers`). |
| `js/notification-settings.js` | `NotificationSettings` and `NotificationText`: the **Email alerts** and **Text alerts** switches and **Pause** in the top bar, and the Notification settings dialog (phone and carrier, a test email or text, your status). See [Email and text alerts](#email-and-text-alerts). |
| `js/thread-model.js`, `js/thread-panel.js` | `ThreadMarker` (the `[[thread:<id>]]` marker and a thread's summary) and `ThreadPanel`, the thread pane beside the conversation. See [Threads](#threads). |
| `js/mentions.js` | `Mentions` (what is being typed after "@", who matches, marking mentions in a message) and `MentionMenu`, the composer's "@" menu. |
| `js/saved-items.js` | `SavedItems`: Save for later on each message, and the Saved dialog. |
| `js/chat-socket.js` | The STOMP-over-SockJS connection to Spring's `/ws-chat`, one for `/dm` and one for each embed. |
| `js/messages-model.js` | Pure functions: one message shape for DMs and groups, labels, roles. |
| `js/formation-model.js` | Pure functions: the steps of forming groups. |
| `sass/` | The `/dm` skin, scoped under `.dm`. File rows, menus and progress bars are the shared grammar (`ocs__file`, `ocs__menu`, `ocs__progress` in `_sass/open-coding/elements/`); `sass/` only places them; `.dm--embed` in `_layout.scss` fits an embed into its host's column. It has no palette or scale of its own: `_tokens.scss` aliases the site's theme tokens and the shared scale in `_sass/open-coding/mixins/_variables.scss`, and no partial holds a literal colour. See [Styling under a user theme](#styling-under-a-user-theme). |
| `tests/*.test.mjs` | Node tests: the models, the sidebar, the message log, the pane, the embed, the Shared panel and pins, sharing files, GitHub links and cards, the commands and code blocks, the Members dialog, the shared composer's `enterKey` and `destroy()`, `page_wiring.test.mjs` (every id the page script looks up is in `dm.md`), and `module_classes.test.mjs`, which fails if a newer module exports anything but classes. |
| `tests/fake-dom.mjs` | A small stand-in for the browser DOM that the pane, log, embed and composer tests run on. |

The modules import each other with `./` paths only. The page imports `config.js` and
`rich-text.js` with `{{ site.baseurl }}` and passes them to `startMessagesPage`, so no
module needs a `../` path that breaks when files move.

The newer modules export classes, not loose functions, the way Java keeps `Math.random`
with its kin on `Math`. Pure helpers are static methods on one class
(`SharedFiles.formatBytes(size)`, `FilesMarker.extract(body)`), and anything with state or
UI is made with `new` (`new ComposerFiles({ ... })`) and keeps its state in private fields.
Each class and method has a JSDoc comment. The older modules (the page, the pane, the log,
the embed, the models, the dialogs, Add to calendar's `schedule-*.js` and the push
notifications' `notify-button.js`) keep their function exports for now: other systems
import them by name, like the UI Builder's chat block with `mountGroupChat`.

## How a conversation works

- **Sending** goes over REST: `POST /api/dm/conversations/{id}/messages` with `{ body }`,
  or `POST /api/groups/chat/{id}/messages` with `{ message, image }` (Spring takes the
  sender from the session).
- **Receiving** goes over the socket: the page follows `/topic/dm/{id}` or
  `/topic/group/{id}` for the open conversation. It follows the topic before asking
  for the history, and holds any frame that arrives first until the history is drawn,
  so nothing posted in between is lost. If the socket connects after a conversation
  opened (a `?group=` link), the page fetches what was posted in the meantime. The
  message list skips anything it has already drawn.
- **Your own message** shows when it comes back on the topic, so it is never drawn
  twice. Offline, the page fetches the conversation after a send instead. The send
  already succeeded, so a failed fetch isn't reported as a failed send.
- **Edits and deletes** are `PATCH` and `DELETE` on the message; Spring sends the change
  to everyone on the topic.
- **Which messages are yours:** a DM carries the sender's uid. A saved group message
  stores only the sender's name, the signed-in account's, and Spring checks that name
  before an edit or delete, so the page matches your group messages by your name.
- **Read state:** opening a DM, or a message arriving while the tab is visible, posts
  `/read` and fires `dm:refresh-unread` for the navbar bell
  (`assets/js/api/dm-notifications.js`). The bell's `dm:unread` summary keeps the
  sidebar's DM counts current. Groups have their own counts
  (`GET /api/groups/chat/unread`): opening a group, or a message arriving while it is
  open, posts `/api/groups/chat/{id}/read` and fires `dm:group-read` for the bell.
- **Calls**, when the site runs Spring and `_config.yml` has `enabled: true` under `calls:`: dm.md
  adds a Call link to the thread header and a line under it, and hands
  `startMessagesPage` the calls system's `CallEntry` as `calls`. Opening a group or DM
  points the link at its call (`/calls/?group=<id>` or `?dm=<id>`). Spring's
  `{"context":"callServer","callId","state","count"}` frame on the open topic becomes a
  `call` change (`messages-model.js`), which thread.js passes to `onCall`. CallEntry shows
  "A call is on with N in it" and a Join link, but only after `GET /api/calls/{id}`
  confirms a live call in that same conversation. A call frame never becomes a message.
  With calls off, none of this is on the page and nothing is asked of Spring. See
  [the calls system](../calls/README.md).
- **The bell** counts conversations waiting: each person with unread DMs, plus each
  group with unread messages. Spring counts a group by reading its whole chat file, so
  the bell asks about groups when a page loads, when the tab comes back to the front
  and at most every two minutes, not on its 30-second DM poll. Its `dm:unread`
  summary carries the group counts too (`groups`, by group id), and the sidebar takes
  them from there instead of asking Spring again. `/dm` asks once itself, when the
  groups load.

## The Slack-style workspace

- **The top bar** runs across the page: how to find a conversation (Ctrl/Cmd+K) on the left, and on
  the right **Email alerts**, **Text alerts**, **Pause**, Notify my phone (Web Push), **Saved** and the
  settings gear. On a phone the switches keep their icon and On/Off and drop their words.
- **Messages group by sender**, as Slack's do: the same person again within five minutes, on the same
  day, joins their last message without its own avatar and name (`.is-continuation`); its time shows
  in the avatar's column on hover.
- **Bigger controls**: the bar over a message, the composer's formatting buttons and Send, and the
  reaction chips are all larger targets. The reaction picker has sixteen emoji in two rows.
- **Statuses**: your status shows under the Messages title (press it to change it), and a one-to-one
  DM shows the other person's status under their name in the list and in the conversation's header.
  Statuses are read when the page loads and every five minutes.

### Email and text alerts

Spring sends them (`docs/notifications-architecture.md` in spring); this page only says what you want.

- **What sends one**: a direct message to you, a group message that `@mentions` you (or `@here` in a
  group of up to 50), and a reply in a thread you're part of. A pin or a reaction doesn't.
- **Where they go**: an email to the address you sign in with, and a text to the phone you gave on
  `/login` (or in Notification settings). A burst of messages in one conversation is one alert: one
  email per conversation every five minutes, one text every two, and at most 20 an hour.
- **Email alerts** and **Text alerts** turn each channel on or off (`PUT /api/notifications/preferences`).
  With no phone saved, Text alerts says "Add phone" and opens Notification settings at the phone field.
- **Pause** holds every alert, push included, for 30 minutes, an hour, two hours, until 8 AM tomorrow or
  until Monday; it then says until when, and offers Resume.
- **Notification settings** saves or removes the phone and its carrier (the carrier is only asked for
  when the server has no Twilio account, since texts then go through the carrier's email gateway),
  sends a test email or text, and sets your status (a preset, or an emoji, words and when it clears).

### Threads

- **Reply in thread** on a message (or its "N replies" line) opens the thread panel beside the
  conversation: the message, how many replies, each reply, and a composer of its own (text, an
  image, @mentions). Reactions, Save, Copy link, Edit and Delete work there as in the chat. On a
  narrower screen the panel takes the conversation's place, and on a phone it covers the page.
- **A reply is a message** whose body starts with `[[thread:<message id>]]` (`ThreadMarker`), before any
  other marker, so Spring stores it like any message and everyone sees the same threads. The main log
  keeps replies but doesn't draw them; their message shows who replied, how many, and when the last
  came. An embedded chat, which has no thread panel, shows replies in line.
- Opening another conversation closes the panel. A copied link to a reply (`&msg=<id>`) opens its thread.

### Mentions, Save for later and Copy link

- **@mentions**: typing "@" opens a menu of the conversation's people (a group's members, a DM's
  participants), and `@here` in a group; ↑/↓ move, Enter or Tab pick, Esc closes. A mention of
  someone in the chat is marked in the message, and one of you is marked more strongly, with a band
  down the message's edge.
- **Save for later** (the bookmark on a message) keeps it in Spring's saved list (`/api/chat/saved`);
  the Saved button at the top lists them, newest first, with Open and Remove. A saved message has an
  accent line down its left edge.
- **Copy link** copies `/dm?group=<id>&msg=<message id>` (or `?dm=`), which opens the conversation at
  that message.

## Sharing files and folders

In a group chat, Attach (or dropping anything on the conversation) adds files or a whole
folder to the tray above the composer; Send uploads them, then sends the message. In a
direct message only an image can be attached: Spring stores shared files for groups only.

- **Paths.** A file from a folder keeps its folders: `team-site/css/main.css`. Spring
  stores it at that path under the group's shared files, so the Files tab shows the
  folder as it was.
- **What's left out.** `.git`, `node_modules`, `__pycache__`, `.venv`, `venv`,
  `.ipynb_checkpoints`, `.DS_Store` and `Thumbs.db` are skipped (a dropped folder of that
  name isn't even opened), and the tray says how many. A file over 35 MB is set aside too:
  Spring and nginx take 50 MB bodies and base64 makes a file a third bigger. A share holds
  at most 500 files, and at most 50 loose ones (more go in a folder).
- **Names already taken.** A second `report.pdf` goes up as `report (2).pdf`, and a second
  `project` folder as `project (2)`, so an older message's file isn't replaced. Send asks
  Spring for the group's list first, because the page only hears about shares in the open
  conversation: a list kept from earlier could miss a teammate's file of the same name.
  Spring never writes over a shared file either: when two people share `notes.md` at the
  same moment, the second upload is refused (409), and the page shares that file again as
  `notes (2).md`. A refused file inside a folder is left off the message, and the sender is
  told which, since renaming it alone would split its folder.
- **The message.** It starts with a `[[files:…]]` marker after any reply marker:
  `f~path~size` for a file and `d~path~count~size` for a folder, separated by `;`, with
  `%`, `[`, `]`, `|`, `;`, `~`, `<`, `>`, `&` and control characters escaped as `%XX`.
  The log shows each as an `ocs__file` row (Preview, Download; a folder's Open and .zip),
  and up to four shared images as small previews. A file that fails is left off the
  message, and the sender's status line names it; when none go up, they stay in the tray
  for the next Send. If the message itself fails after the upload, the next Send sends it
  without uploading again. While a share uploads, Attach is off and new files wait.
- **The socket.** Spring's `sendFileServer` frame names the file and its size but not its
  bytes, and the page adds nothing to the log for it (the share's message lists the files);
  it only marks the group's file list out of date.
- **The Files tab** (Shared in a group's header, or a folder's Open) lists the group's
  files as they are when it opens, as folders with breadcrumbs, filters by name, previews
  (images, video, sound, PDF, the first 512 KB of text and code), downloads one file at a
  time, and zips a folder (up to 1 GB, built in the browser). Files shared before the
  `[[files:…]]` messages are in it too.

## The Shared panel and pins

- **Shared** in the conversation header (any DM or group) opens one panel with tabs: Files
  (groups only), Media (pictures sent and image or video files shared), Links (each link
  once, GitHub first, newest first) and Pinned. Links and Pinned rows have Show in the chat,
  and a Media tile opens its picture or video. Media, Links and Pinned come from the
  messages the conversation loaded (its whole history) and follow the chat while the panel
  is open; Media downloads each shared image for its thumbnail.
- **Pins.** Each message has Pin. A pin is a message of its own whose body is just
  `[[pin:<message id>]]` (or `[[unpin:…]]`), so everyone in the conversation sees the same
  pins with no new storage. The log draws it as a one-line note ("Ada pinned a message:"
  and the message's words as a link to it) and marks the message Pinned. Pinning again
  keeps the first pin; deleting the pin message, or the pinned message, takes the pin away.
  An embed shows the pins too, but the Shared panel is `/dm`'s.

## Reactions

- Each message in a DM or a group has React, first in its action bar. It opens a menu of sixteen
  reactions: 👍 Like, ❤️ Love, 😂 Haha, 😮 Wow, 😢 Sad, 🎉 Celebrate, 👎, 🔥, 👀, ✅, 🙏, 👏, 💯, 🚀, 🤔 and 🥳. The message then shows a
  chip for each reaction it has, with the emoji, how many people left it and their names in
  the chip's title. Your own chips are filled; clicking one, or picking that reaction again,
  takes yours back. While a change is saving, that message's chips and React button wait.
- Spring keeps them (spring#302). The page reads a conversation's reactions after its
  history, and again after the socket reconnects. A reactions frame on the conversation's
  topic redraws one message's chips, and a message that a frame or your own change redrew
  since the load began keeps that newer state.
- Spring stores the key (`like`, `love`, … `thinking`, `party`), never the emoji.
  `Reactions.KINDS` in `js/reactions.js` and Spring's `Reaction` enum list the same keys in the
  same order, so change them together.
- Whether a chip is yours is decided by uid, since two people in a group can share a name. A
  message saved before ids and a deleted message take no reactions, and a read-only pane, or
  a host whose API has no reaction calls, asks for none.

## GitHub cards, slash commands and code

Both work in direct messages and group chats.

- **GitHub cards.** Each of the first three different GitHub links in a message (an issue,
  a pull request, a commit, a repository or a gist) gets a card under the message: its
  title, and for an issue or pull request whether it is open, closed or merged, who opened
  it and when, and an open pull request's checks. The browser asks api.github.com itself,
  signed out, so a private
  repository's card says so, and GitHub allows 60 of those requests an hour per network.
  That is why each answer is kept for 10 minutes and a card only asks once it scrolls near
  the screen. When the hour's requests are used up, the cards say when details come back.
  A gist's card is read through Spring.
- **Slash commands.** Typing `/` at the start of a message opens a menu grouped Share,
  GitHub, This chat and Message, and `/help` lists them all. `/file`, `/folder`, `/files` and
  `/members` are for groups; `/search` searches a direct message.
  - `/code [language]` opens a code box above the composer, and `/gist [file name]` does
    too but saves the code as a secret gist on the sender's GitHub and posts its link.
  - `/issue`, `/pr`, `/commit` and `/repo` post a GitHub link, which shows as a card. After
    one link, `#12` alone means the same repository.
  - `/newissue owner/repo title` opens GitHub's new-issue form, filled in with a link back
    to the chat.
  - `/files`, `/media`, `/links` and `/pinned` open that tab of the Shared panel, and
    `/members`, `/search` and `/help` open what the page already has.
  - `/me` and `/shrug` change the message itself.
- **Code blocks.** A code message starts with a `[[code:<language>|<code>]]` marker after
  any reply and files markers, with `%`, `[`, `]`, `|`, `<`, `>`, `&` and control
  characters escaped as `%XX`, up to 20,000 characters of code. The log draws it with Copy,
  Run for Python and JavaScript (Flask) and Java (Spring), and Save as gist; the output
  shows under the code. A direct message holds 2,000 characters, so a longer one points
  to `/gist` instead. Editing the message changes its words and leaves the code as it was.
- **Gists** need the GitHub Gist connection on Profile. Without it, Spring answers 409 and
  the page links to that part of Profile.
- **Keys.** Ctrl/Cmd+K finds a conversation (Enter opens the first one left), Alt+↑/↓
  open the conversation above or below, as the lists show them, and Ctrl/Cmd+/ opens the
  command menu. With a half-written message in the box it opens `/help` instead and leaves
  the message alone.

## Embedding a conversation

`js/conversation-embed.js` shows one conversation inside another page: a group's chat
(`mountGroupChat`) or a direct message (`mountConversation`). It builds the part of
`/dm`'s thread pane that `thread.js` needs, inside `div.dm.dm--embed` and with `/dm`'s
classes, so the same skin applies. `.dm--embed` keeps it in the host's column instead of
bleeding out of the wrapper, and gives the log a fixed height. Each embed has its own
pane and its own socket, so two on one page don't affect each other.

The build copies it with the other modules, so a page imports it from
`assets/js/projects/messages/` and hands in `config.js` and `rich-text.js`, as `/dm` does:

```html
<div id="teamChat"></div>
<script type="module">
  import * as config from '{{ site.baseurl }}/assets/js/api/config.js';
  import * as richText from '{{ site.baseurl }}/assets/js/chat/rich-text.js';
  import { mountGroupChat } from '{{ site.baseurl }}/assets/js/projects/messages/conversation-embed.js';

  const chat = await mountGroupChat(document.getElementById('teamChat'), { groupId: 12, config, richText });
  // Before the element goes: chat.destroy();
</script>
```

| Call | Options |
| --- | --- |
| `mountGroupChat(root, options)` | `groupId` (required), `config`, `richText`, `readOnly = false`, `heading = ''`, `texts = {}`, `formatBody = null` |
| `mountConversation(root, options)` | `conversationId` (required), `config`, `richText`, `heading = ''`, `texts = {}` |

- `config` is `assets/js/api/config.js`: `javaURI`, `javaWebSocketURI` and `fetchOptions`,
  `baseurl` for the sign-in link, and `springEnabled`. With `springEnabled: false` (a
  Flask-only site) the embed makes no request at all.
- An id is a positive whole number, or a string of digits.
- `readOnly` leaves out the composer, and edit and delete on your own messages.
- `heading` is shown above the log and names the chat for screen readers. Leave it empty
  when the host shows the title, as a UI Builder card does in its header.
- `formatBody(body, message)` returns what a message shows. The result still goes through
  the sanitizer, Edit still loads the body as sent, and if it throws the message shows
  as sent.
- `texts` is the host's wording for any key in the table below. Other keys, and values
  that aren't strings, are ignored, so a host can pass a bigger table.

Both return a promise of `{ state, destroy() }`. A wrong call rejects with a `TypeError`
that names the problem, and mounts nothing.

| `state` | When | The embed shows |
| --- | --- | --- |
| `ready` | Signed in to Spring | The conversation. |
| `signed-out` | `GET /api/person/get` answered 401, 403 or 404 | A link to `{baseurl}/login` worded by `texts.signIn`. No socket is opened. |
| `unavailable` | `spring: false`, or Spring didn't answer | `texts.unavailable`. |

`destroy()` stops following the topic, closes the socket (one still connecting too), takes
back the listeners the pane and its composer put on `document` and `window`, and empties
`root`. An element holds one embed at a time, so destroy it before mounting another.

| Key | Default |
| --- | --- |
| `loading` | Loading messages… |
| `emptyTitle`, `emptyHint` | No messages yet; Say hi to your group. (a DM: Say hi.) |
| `loadFailedTitle`, `loadFailedHint` | Could not load these messages; Check your connection, then reload the page. |
| `signIn` | Sign in to see this chat. |
| `unavailable` | This chat isn’t available right now. |
| `offline` | Live updates are off. Reload the page to see new messages. |
| `placeholder`, `send`, `save`, `cancel` | Type a message…; Send; Save; Cancel |
| `sendFailed` | Could not send the message. Try again. |
| `refusedNoDirectMessages` | This conversation includes a mentor, and mentors don’t use direct messages. Talk in your team’s group instead. (When Spring refuses a send with `mentor_no_direct_messages`.) |
| `editFailed` | Could not save your edit. Try again. |
| `editOfDeleted` | That message was deleted, so your edit was not saved. |
| `deleteFailed` | Could not delete the message. Try again. |
| `waitForSave` | Wait for your message to finish saving first. |
| `you`, `edited`, `deleted` | You; (edited); This message was deleted. |
| `editMessage`, `deleteMessage` | Edit message; Delete message (button labels) |
| `imageFrom` | Image from {name} |
| `imageMessage`, `filesMessage` | Image; Files (what a reply quotes when the message has no text) |
| `sharedButNotSent` | Your files are shared, but the message didn’t send. Press Send to try again. |
| `folderFiles` | {files} · {size} (a shared folder's line) |
| `previewFile`, `downloadFile`, `openFolder`, `zipFolder` | Preview {name}; Download {name}; Open {name} in Files; Download {name} as a .zip (button labels) |
| `imagePreview` | {name}, shared by {sender} |
| `openImage`, `closeImage` | View image from {name} larger; Close image (the image viewer) |
| `today`, `yesterday` | Today; Yesterday (day dividers; older days use the browser's date format) |

`{name}`, `{sender}`, `{files}` and `{size}` are filled in. `thread.js` also has `idleTitle`,
`idleHint` and `imageUnreadable`, which only `/dm` shows.

Under the embed, `createThread` takes `readOnly`, `emptyState` (`{ title, hint }`), `texts`
and `formatBody`, makes `onDmRead`, `onGroupRead` and `onFileShared` optional, and returns
`destroy()` next to `open`, `close` and `resume`. `/dm` passes none of the new options.
The composer comes from `assets/js/chat/rich-text.js`: its `destroy()` removes the
composer's `document` and `window` listeners and closes its emoji panel, and
`enterKey: 'newline'` makes Enter start a new line for form fields; chats keep the
default, `'send'`.

Things to know:

- Spring doesn't check group membership for group chat: any signed-in account can read and
  post to a group's chat by id, and anyone can subscribe to its topic. Showing a chat only
  to members is the host's choice (the UI Builder checks `viewerIsMember`), not access
  control.
- A DM embed marks the conversation read, as `/dm` does. A group embed leaves group unread
  counts alone, so the group stays on the navbar bell until it's opened in `/dm`.
- An embed has no Attach, no Members dialog and no Shared panel (`createDialog` in `dialogs.js`
  leaves a `document` listener it can't take back). Files shared in the group still list
  under their message, and preview and download from there.
- Clicking an image in an embed opens it in the log's own viewer, not a new tab. The
  viewer is built on the first click inside the embed's `.dm` root, and `destroy()` takes
  it and its Escape listener off the page, so unlike the dialogs it leaves nothing behind.
- If the connection drops, the embed says live updates are off and, like `/dm`, doesn't
  reconnect. Sending still works, and fetches the conversation afterwards.
- The composer toolbar's labels come from `rich-text.js` and read the same in every chat.

## Endpoints

Spring:

- `GET /api/person/get`, `GET /api/people/search?query=`
- `/api/dm/conversations` (list, start), `/api/dm/conversations/{id}/messages` (read,
  send, edit, delete), `POST /api/dm/conversations/{id}/read`,
  `GET /api/dm/search?q=` (your direct messages only, 2-100 characters, newest 50;
  add `&conversationId=` for one chat, which is what the page does; group chats are
  not searched)
- `POST /api/calendar/add_event` (Add to calendar: `title`, `date`, `description`, `type`, `period`; no
  `individual`, so Spring files the event under whoever is signed in -- a blank one would show it to everyone.
  The calendar keeps a date only, so a time is written into the title and description)
- `GET /api/groups/person/{personId}` (your groups), `GET /api/groups/search?name=`,
  `GET /api/groups` (Form groups only), `POST /api/groups`, `DELETE /api/groups/{id}`,
  `POST` and `DELETE /api/groups/{id}/members/{personId}`
- `/api/groups/chat/{id}/messages` (read, send, edit, delete),
  `GET /api/groups/chat/unread`, `POST /api/groups/chat/{id}/read`
- Shared files (spring#280): `POST /api/groups/chat/{id}/files` (`{filename, base64Data}`,
  sent with XMLHttpRequest for its progress; 409 when that path is already shared, and 503
  with `Retry-After` when Spring can't check S3 for the path, from spring#281), `GET /api/groups/chat/{id}/files/index` (paths,
  sizes and who shared them, no bytes) and `GET /api/groups/chat/{id}/files/content?path=`
  (one file's bytes)
- Reactions (spring#302): `GET /api/dm/conversations/{id}/reactions` and
  `GET /api/groups/chat/{id}/reactions` (each message id with `[{reaction, people: [{uid, name}]}]`), and
  `PUT` or `DELETE` `…/messages/{messageId}/reactions/{reaction}` to add or take back yours, which
  answers `{messageId, reactions}`. Live, a group's topic sends `reactionsServer` frames and a DM's
  sends `type: "reactions"` frames, each with the message's reactions after the change.
- Alerts and statuses (spring `mvc/notifications`): `GET`/`PUT /api/notifications/preferences`,
  `GET /api/notifications/carriers`, `PUT`/`DELETE /api/notifications/phone`, `PUT`/`DELETE
  /api/notifications/snooze`, `PUT`/`DELETE /api/notifications/status`, `GET
  /api/notifications/statuses?uids=`, `POST /api/notifications/test` (`{channel: "email" | "sms"}`)
- Saved for later (spring `mvc/savedmessages`): `GET /api/chat/saved`, `PUT` and `DELETE
  /api/chat/saved/{dm|group}/{chatId}/{messageId}`
- STOMP over SockJS at `/ws-chat` (port 8589 on localhost)
- Gists: `GET /api/grades/read-gist/{id}` (a gist's card) and `POST /api/grades/create-gist`
  (`{files, description}`, saved with the sender's GitHub Gist connection)
- `POST /run/java` (`{code}`, answers `{output}`)

Flask: `POST /run/python` and `POST /run/javascript` (`{code}`, answers `{output}`), and for
Form groups `POST /api/persona/evaluate-group`, `POST /api/persona/form-groups`.

GitHub: `api.github.com`, from the browser, signed out, for the cards.

## What an account is offered

Spring decides what each account may do. `Allowances` (`js/allowances.js`) mirrors its rules, so the page never offers
what Spring would refuse, and holds the words the page shows about it (`Allowances.TEXTS`). Every other Messages
module (the sidebar, the dialogs, the thread and the rest) gets its answers from the page and never checks the mentor
role; `page_wiring.test.mjs` reads each one and fails if it does.

- Spring's `MentorRules` keep an account with `ROLE_MENTOR` and no teacher or admin role to its team's groups, and
  Spring lists only the groups it may use. For that account the page hides New chat and Find or make, the empty
  thread pane says to pick a group, Leave says a member can add them back, and Members lists the group with no Remove
  or add search (its Close button gets focus). An empty Direct messages list says direct messages are off. Older
  direct messages still open, and a send there says a mentor is in the chat.
- Spring marks each member who is a mentor (`"mentor": true` in a group's members), and Members shows "(mentor)"
  for everyone (`Allowances.memberTag`).
- Spring refuses any direct message that includes an account without direct messages, so New chat leaves those
  people out of its results (`canMessage`), and says so when everyone a search found is one of them.
- A refusal carries Spring's `reason` (`messages-api.js`, uploads too). A send refused with `mentor_no_direct_messages`
  shows `refusedNoDirectMessages`, a refused New chat start and a refused member change say why, and any other
  failure still asks to try again.

## Groups the page leaves alone

- **Course chat channels** (`lessons`, `<course>-announcements`, `<course>-week-<n>`) are
  the groups the course pages chat in. They never show in Find a group.
- **Class groups** (`CSSE`, `CSP`, `CSA`, `CSH`, Spring's `courses.class-groups`) follow
  the classes on a student's Profile, and the calendar reads them. They show under
  Groups, but have no Leave or Delete, and Find a group points to the Profile instead
  of offering Join. In Members, only teachers and admins get Add and Remove there
  (`canChangeMembers`), the rule spring#309 adds to `POST` and
  `DELETE /api/groups/{id}/members/{personId}`. Everyone else sees who is in the class.

## Deleting a group

- Only site admins can delete a group, and never a class group (`canDeleteGroup`).
  Delete isn't in the conversation header with the everyday buttons. It's a "Delete
  group" section at the bottom of the group's Members dialog.
- "Delete this group" opens a dialog that warns what goes: the group's grades and any
  assignments it submitted are deleted, and its members lose the group, its chat and its
  files. Delete stays off until the group's name is typed
  (`confirmsGroupName`: capitals count, extra spaces don't). Only then does the page
  call `DELETE /api/groups/{id}`.

## Things to know

- Spring lets any signed-in user delete a group or change its members. The page offers
  Delete only to admins, and Add and Remove in a class group only to teachers and admins,
  but the API doesn't check until spring#309.
- Deleting a group deletes its Spring record: its member list, its grades and, by
  cascade, any assignments submitted as the group. Its chat and files stay in S3 under
  the group's name, where this page can't open them, since it looks groups up by id. A
  new group with the same name starts with an empty chat, since making a group writes a
  new chat file, but it lists the old group's files.
- Group names are unique across the site, and group chat history is stored by group
  name.

## Styling under a user theme

A student's theme (`assets/js/user-preferences.js`, `_sass/open-coding/theme/user-preferences.scss`)
overrides more than colours, and three of its rules decide how `sass/` is written:

- Every `p`, `span`, `div`, `small`, `label`, `li` and heading gets the text colour with
  `!important`, so a muted colour on one of them does nothing. Secondary text uses the
  `dm-quiet` mixin instead, which keeps the text colour and lowers the opacity; it reads
  the same with a theme and without one. Elements the theme leaves alone (`strong`,
  `time`, `abbr`, `kbd`, buttons) can still take a colour.
- Every `button` gets the panel background and an accent border from
  `.user-theme-active button`, and `color: inherit !important`. Button rules here start
  with `.dm ` to outrank the first, and Send sets its label colour with `!important` so
  the page colour, not the text colour, sits on the accent.
- The grammar turns every `ocs__nav-card-title` to the accent with `!important`. In a
  list of people that colours every name, so the list sets them back to the text colour
  and keeps the accent for the selected row and the unread count.

The image viewer's `z-index` is one above the site header's (`_sass/open-coding/navbar.scss`),
because it is modal and the header would otherwise sit over its close button.

## Build and test

- Registered as `systems/messages:dev` in `_projects/.makeprojects`, so `make dev` serves
  `/dm`. The generated project Makefile copies `navigation/*.md` to
  `_posts/projects/messages/` and `js/` to `assets/js/projects/messages/`, which is where a
  host imports `conversation-embed.js` from.
- `node --test _projects/systems/messages/tests/*.test.mjs`. The pane, log, embed,
  composer and file-sharing tests run on `tests/fake-dom.mjs`, which has no layout or editing engine: how
  the embed looks, and what the browser types into the composer, still need a check in a
  browser.
