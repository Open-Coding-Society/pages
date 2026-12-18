# Messages

`/dm` shows your groups and your direct messages side by side. Groups moved here
from `/student/groups`, so a student reaches a group's chat, members and files the
same way they reach a direct message.

## Files

| File | What it does |
| --- | --- |
| `pages/dm.md` | The page (`/dm`), published to `navigation/projects/messages/dm.md`, its thread panel and its nine dialogs, styled by `sass/` under `.dm`. It fills the window under the site header: `full_width: true` widens the layout, and a few lines of inline script measure the header into `--dm-top` and, on a phone, swap the list for the open conversation. The message list keeps the `chat-*` class names the course chats use, but none of their `.announcement-chat` rules. |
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
| `js/reactions.js` | `Reactions` (the six reaction kinds, in the order Spring's `Reaction` enum lists them, and the readers for Spring's reaction lists) and `ReactionChips` (the chips under a message). |
| `js/file-rows.js` | `FileRows`: the files a message shares, as `ocs__file` rows with their buttons, and small previews for a few images. |
| `js/delete-group.js` | The Delete group dialog: says what deleting takes away, and waits for the group's name. |
| `js/group-formation.js` | Form groups for a class: teachers and admins only. |
| `js/dialogs.js` | Opens and closes an `ocs__modal`; small table and button builders. |
| `js/messages-api.js` | Every Spring and Flask request. A refusal carries Spring's `reason` with its status. |
| `js/allowances.js` | What the page offers the signed-in account (`Allowances.for(me)`), mirroring Spring's rules. See [What an account is offered](#what-an-account-is-offered). |
| `js/github-links.js` | `GitHubLinks`, static: reads a GitHub link (issue, pull request with its files and commits pages, commit, repository, a file and its lines as `blob`, a GitHub Pages site as `pages`, gist) exactly as Spring's `GitHubLinkRules` does, held to the same answers by `tests/fixtures/github-links.json`; finds the first three different ones a card can show in a message (a file link shows its repository's card); and builds the link `/issue`, `/pr`, `/commit` and `/repo` post. |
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
| `js/schedule-model.js` | "Add to calendar" without the page: the plain text of a message, the date and time it mentions (today, Friday, Nov 20, 3pm...), a starting title, and the request Spring's calendar takes. A message is turned into text once, and the description it writes holds no raw `<`, because `/calendar` shows a description as HTML. |
| `js/schedule-dialog.js` | The dialog opened by the calendar button on a message: title, day and optional time, then saves one event to your own calendar. A reply's `[[reply:...]]` marker is left out of the text (`richText.stripChatMarkers`). |
| `js/chat-socket.js` | The STOMP-over-SockJS connection to Spring's `/ws-chat`, one for `/dm` and one for each embed. A DM also follows its status topic (`follow(topic, onEvent, { statusTopic, onStatus })`). The Help Desk reuses it for `/topic/help-desk`. |
| `js/typing-indicator.js` | `TypingIndicator` (the "Grace is typing…" line under the composer, `role=status`) and `TypingSignal` (tells Spring you started or stopped typing, at most every 3 s, and stops after 5 s idle, on send, on edit and when you leave the conversation). |
| `js/messages-model.js` | Pure functions: one message shape for DMs and groups, labels, roles. |
| `js/call-record.js` | `CallRecord`, static: reads the `[[call:…]]` records Spring writes into a chat when a call starts and ends, and how many minutes a call ran. See [How a conversation works](#how-a-conversation-works). |
| `js/formation-model.js` | Pure functions: the steps of forming groups. |
| `sass/` | The `/dm` skin, scoped under `.dm`. File rows, menus and progress bars are the shared grammar (`ocs__file`, `ocs__menu`, `ocs__progress` in `_sass/open-coding/elements/`); `sass/` only places them; `.dm--embed` in `_layout.scss` fits an embed into its host's column. It has no palette or scale of its own: `_tokens.scss` aliases the site's theme tokens and the shared scale in `_sass/open-coding/mixins/_variables.scss`, and no partial holds a literal colour. See [Styling under a user theme](#styling-under-a-user-theme). |
| `js/guest-store.js`, `js/guest-api.js`, `js/guest-socket.js`, `js/guest-mode.js` | Guest mode: `GuestStore` (the guest's account and every conversation, as one JSON document in localStorage), `GuestApi` (messages-api.js's calls answered from it, in Spring's shapes), `GuestRelay`/`GuestSocket` (chat-socket.js's interface over this tab and, through a BroadcastChannel, the browser's other tabs) and `GuestMode`, which puts them together. See [Guest mode](#guest-mode). |
| `js/thread-replies.js`, `js/thread-panel.js` | Threads: `ThreadMarker` (the `[[thread:…]]` marker), `ThreadSummary` ("3 replies") and `ThreadPanel`, the thread beside the conversation. See [Threads and the Slack-style extras](#threads-and-the-slack-style-extras). |
| `js/mentions.js` | `Mentions` (reading the @ being typed, marking `@Name` in a message) and `MentionMenu`, the composer's @ menu. |
| `js/emoji-shortcodes.js` | `EmojiShortcodes`: `:tada:` → 🎉 in a message's words when it is sent. |
| `js/local-prefs.js` | What this browser keeps per account: `LocalPrefs`, `Drafts`, `Starred` and `SavedItems`. |
| `js/saved-panel.js`, `js/workspace-tools.js` | The Saved items dialog, and `WorkspaceTools`: Save for later, the star, Copy link, the account card and the unread count in the tab's title. |
| `js/jump-latest.js` | `JumpToLatest`: the button over the foot of the log once you scroll up. |
| `js/record-markers.js` | `RecordMarkers`, static: reads the records a chat keeps (a call's start and end, agenda items, questions and their answers, minutes, and kinds other systems register) and says each as one line of text. See [Call records, agenda and minutes](#call-records-agenda-and-minutes). |
| `js/record-notes.js` | `RecordNotes`: draws those records in the log, keeps Join, Ended, Answered and the Minutes link true, and runs a live line's landing. |
| `js/agenda-notes.js` | `AgendaNotes`, static: writes `/agenda` and `/ask` notes, the minutes Mentor Hour posts and the mark that answers a question. |
| `js/standup-note.js` | `StandupNote`: registers the `standup` kind with `RecordMarkers`, so a capstone student's `[[standup]] Did: …`, `Next: …` and `Blocked: …` lines read under one Standup pill with the field in bold. `dm.md` registers it when the calls block and Capstone's standup panel are built. |
| `js/team-room-link.js` | `TeamRoomLink`: the Team room link with a capstone team's group actions, from `/capstone/teams.json`. |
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
- **Typing indicators:** typing in the composer of a DM or group posts
  `POST /api/dm/conversations/{id}/typing` or `POST /api/groups/chat/{id}/typing` (Spring
  names the sender from the session, and sends at most one every 2 s), and emptying the box,
  sending, five idle seconds or leaving posts `DELETE` on the same route. Others see
  "Grace is typing…", "Grace and Alan are typing…" or "Several people are typing…" in a small
  line floating just above the composer, so nothing moves. A DM's frames come on
  `/topic/dm/{id}/status` (`typing`, `stopped-typing`), a group's on its own topic
  (`typingStartServer`, `typingStopServer`). A name goes away when that person's message
  arrives, or after 6 s with no new frame. Guest mode, read-only panes and a conversation
  that includes a mentor send none (a 403 stops the signal for that chat). The words are the
  UI Builder's `text.chat.typingOne`, `typingTwo` and `typingMany`.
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
- **Call records.** Spring also writes a record into the chat when a call starts and when it
  ends (its `CallRecord`): a body that is only `[[call:started|<room>|<type>|<key>]]` or
  `[[call:ended|<room>|<type>|<key>|<started>|<ended>|<people>|<more>]]`. `CallRecord.parse`
  (`js/call-record.js`) reads one; the log reads it strictly, through `RecordMarkers`, and
  draws it as a line on the chat's timeline with Join while the call is live (`RecordNotes`).
  On `/dm` Join goes to `CallEntry.linkFor(type, key)` (`callLink`). See
  [Call records, agenda and minutes](#call-records-agenda-and-minutes).
- **The bell** counts conversations waiting: each person with unread DMs, plus each
  group with unread messages. Spring counts a group by reading its whole chat file, so
  the bell asks about groups when a page loads, when the tab comes back to the front
  and at most every two minutes, not on its 30-second DM poll. Its `dm:unread`
  summary carries the group counts too (`groups`, by group id), and the sidebar takes
  them from there instead of asking Spring again. `/dm` asks once itself, when the
  groups load.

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

- Each message in a DM or a group has React, first in its action bar. It opens a menu of six
  reactions: 👍 Like, ❤️ Love, 😂 Haha, 😮 Wow, 😢 Sad and 🎉 Celebrate. The message then shows a
  chip for each reaction it has, with the emoji, how many people left it and their names in
  the chip's title. Your own chips are filled; clicking one, or picking that reaction again,
  takes yours back. While a change is saving, that message's chips and React button wait.
- Spring keeps them (spring#302). The page reads a conversation's reactions after its
  history, and again after the socket reconnects. A reactions frame on the conversation's
  topic redraws one message's chips, and a message that a frame or your own change redrew
  since the load began keeps that newer state.
- Spring stores the key (`like`, `love`, `haha`, `wow`, `sad`, `celebrate`), never the emoji.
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
  - `/agenda <item>` and `/ask <question>` (groups only) keep a team's notes for its next
    mentor call. Either one with no words says what to type instead of sending, and puts
    the command back with the caret after it, so the words typed next finish it. See
    [Call records, agenda and minutes](#call-records-agenda-and-minutes).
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

## Call records, agenda and minutes

A chat keeps a record of each call and of what a team wants from its next mentor call. Each
record is an ordinary message whose body starts with its marker, so Spring stores it as it is,
and `RecordMarkers` (`js/record-markers.js`) reads it back. A call's record is read by
`CallRecord.parse(body, { strict: true })` (`js/call-record.js`), so only a record exactly as
Spring writes it is one; `CallRecord.minutes` counts how long the call ran.

| Marker | Written by | The log shows |
| --- | --- | --- |
| `[[call:started\|<room>\|<GROUP, DM or COURSE>\|<key>]]` | Spring (`CallRecords`), as whoever started the call, when its room goes live | A line on the chat's timeline: "Call started" and its time, with Join while the call is live and "Ended" after |
| `[[call:ended\|<room>\|<type>\|<key>\|<started>\|<ended>\|<people>\|<more>]]` | Spring, when the call ends | "Call ended · 23 min · 2 people: Ada Lovelace and Bo" and its time, with a Minutes link when the call has minutes |
| `[[agenda]] <words>` | `/agenda` | The message, its words after an "Agenda" pill |
| `[[ask]] <words>` | `/ask` | The message, its words after a "Question for our mentor" pill, and "Answered" once it is |
| `[[ask:answered\|<message id>]]` | Mentor Hour, when a question is answered | Nothing of its own: it marks its question answered. With words after it, an "Answer" line, and the question links to it |
| `[[minutes]]` then one `Label: text` line per section | Mentor Hour, at "End and post minutes" | The message, a "Minutes" pill over the sections as a timeline |
| `[[standup]] Did: <words>`, `Next: <words>`, `Blocked: <words>` (one message each) | Capstone's Your standup, in a team call's lobby | Its words after a "Standup" pill, the field in bold (`StandupNote`) |
| `[[<kind>]] <words>` (any other kind) | Another system | Its words after a pill naming the kind, or what that system registered |

A call's people are `name:roles` pairs with both parts URL-encoded, and `<more>` counts the
people Spring left out of a long list. A course's call is recorded in its class group's chat (the
group named after the course), never in a course's announcement chat. A record either call
type may end with `|<purpose>` (`board` reads "Mentor hour started" and "Mentor hour ended"),
which Spring doesn't write yet.

- **Text only.** Every word a record holds is drawn as text (`textContent`, text nodes), never
  as HTML: a name, an agenda item, a question, a minutes line or an unknown kind's words. A
  marker that doesn't read as a record (a field missing or extra, a bad id, a capital letter)
  leaves the message an ordinary one, sanitized as usual.
- **Call lines** have no avatar and no buttons, since Spring refuses any edit or delete of a
  call's record and any message from a person that holds `[[call:`; the composer then says
  "That message has text only the call can write." Consecutive call lines share one
  `ocs__tree--timeline`; a message or a new day starts the next. Their figures (the minutes, the
  people) are `ocs__flap` cells, an `i` each.
- **Join** shows only where the host asks for it: `/dm` when calls are on, and an embed made with
  `joinCalls: true` (a team room), never the chat beside a call. The pane asks
  `GET /api/calls/live` which calls the viewer may join once each time a chat that shows a
  call's start loads, again after the socket reconnects and when the tab comes back, and never
  per line or per call frame. A start that arrives on the socket offers Join at once. Only the
  newest start of a room offers it, and an end for that room turns the start into "Ended"
  (deleting the end gives it back). Join is the icon button `ocs__btn ocs__btn--icon small
  accent fill` (`data-action="join-call"`). It opens the host's `callLink(call)` when it passes
  one (`/dm` passes the calls system's `CallEntry.linkFor`; `null` means no Join), or else
  `<baseurl>/calls/?group=<id>`, `?dm=<id>` or `?course=<code>`, with `&purpose=` when the
  record names one, the way the calls page's `CallModel.contextFromQuery` reads it.
- **Notes** are messages: their author can reply, edit (the editor holds the words; the marker
  stays) or delete them, react and pin. Minutes can't be edited, only deleted. A minutes message
  belongs to the latest call that started before it, and that call's end links to it, whichever
  of the two comes first.
- **Landing** (MOTION 5.9). History is still. A call line, or a minutes message's sections, that
  arrives on the socket while the log is at its foot gets `data-fresh="landing"`, and in the same
  frame its figures get `data-changed` with `--ocs-delay: 120ms` on their flap, so the grammar
  holds them hidden and they turn over 120 ms into the wipe. Marking them 120 ms later instead
  would show them in the wipe first, then blank them for the flap. Sections that land together
  take `--ocs-stagger-index` 0, 1, 2… and land 40 ms apart; a single line has none, so it lands at
  once wherever it sits. At 600 ms the attributes and properties go, so the grammar's tint
  settles over 1.2 s; sections that land together settle 40 ms later for each section after the
  first (at most eleven). With reduced motion (`prefers-reduced-motion: reduce`) the line just appears with the
  grammar's fade, and its figures aren't marked. One that arrives while you read further up keeps
  a bare `data-fresh` tint until half of it has been in view for a second. A search or link that
  jumps to a call line tints it for two seconds. The grammar does the moving; the log only sets
  the hooks and clears its timers when the log is cleared or destroyed.
- **Quotes and excerpts.** A reply's quote, a saved item, a pin note, a thread's context and a
  direct message search result read a record as its line ("Agenda · Demo the login page"), and
  Add to calendar takes a note's words without its marker: chat-reply.js's marker list and
  `Conversation.plainText` know the record markers.
- **Other systems' kinds.** `RecordMarkers.register(kind, { label, render })` names a kind's pill
  (`label`, a string or `record => string`) and draws its words (`render(record)` returns nodes).
  A render that throws falls back to the words as text, with a warning. Built-in kinds and the
  chat's own markers can't be registered.
- **Writing notes.** `AgendaNotes.body('agenda' | 'ask', html)`, `AgendaNotes.minutes(lines)`
  (`[{ label, text }]`, plain text, escaped into the body) and `AgendaNotes.answered(messageId)`
  give the body to send with the chat's usual `POST`.

The sidebar's **Calls** entry opens `/calls/` on a site where calls are on (not for a guest), and
a group a capstone team chats in shows a **Team room** link first among the group's actions (on a
phone they take a line of their own, so the group's name keeps its room), from
`/capstone/teams.json` (`[{ group, title, url }]`, made by the capstone system, which also gives a team's `repo`
and `board` when its page lists them): `dm.md` passes the
file's address only when the capstone system is built, the page reads it once, matches the group
by its exact name and offers only links on the site.

## Guest mode

A visitor who isn't signed in (Spring answers 401, 403 or 404 to `GET /api/person/get`), or
who reaches /dm while Spring doesn't answer at all, gets the page as a guest instead of a
"sign in" line. `messages-page.js` swaps three things, `api`, `socket` and `me`, for
`GuestMode`'s, and the rest of the page runs unchanged.

- **Who.** A random name ("Guest Otter 4821") with no roles. The tab remembers which guest it
  is in sessionStorage (falling back to localStorage), so reloading keeps it. **New guest**
  (the banner and the account card) makes another one in this tab; the first stays in the
  directory, so two tabs can message each other.
- **Where.** Everything is one JSON document in localStorage (`ocs-messages-guest:v1`):
  people, groups, conversations, messages, reactions, read marks and shared files. Every
  change reads it fresh and writes it back, so the browser's tabs share it, and
  `GuestRelay` sends each frame to the other tabs through a BroadcastChannel. Nothing is
  sent to Spring or Flask.
- **What a guest has.** The Guest Lounge group and a direct message with the OCS Chat
  Helper, a bot that answers with a tip (in a group, @mentioning it answers in a thread).
  New chat finds the helper and the browser's other guests; Find or make makes and joins
  groups. Threads, reactions, pins, replies, saved items, stars, drafts and images work as
  for an account. In a group a guest can share files up to 512 KB each
  (`GuestApi.MAX_FILE_BYTES`); localStorage holds only a few megabytes, and a full one fails
  the send with `guest_storage_full`, which the composer words.
- **What a guest doesn't have.** Calls, push notifications, Add to calendar, running code,
  gists, the navbar bell's counts and Form groups: they need an account on Spring.

## Threads and the Slack-style extras

- **Threads.** Reply in thread (the speech bubble on a message) opens the thread panel beside
  the conversation (over it on a phone). A reply is an ordinary message whose body starts
  with `[[thread:<message id>]]`, before any reply, files or code marker, so Spring stores it
  unchanged and everyone sees the same threads. `|channel` (the panel's "Also send to …")
  shows it in the conversation too, with a line naming its thread. The log keeps other thread
  replies out of the conversation and draws "N replies · Last reply …" under the message;
  editing a reply keeps its marker. An embed doesn't show threads: a reply there is drawn in
  the log with a note that it is one. `thread` is in `chat-reply.js`'s `ANY_MARKER_PATTERN`.
- **@mentions.** Typing @ offers the conversation's members (`MentionMenu`); the message holds
  plain `@Name`, which the log marks, yours more strongly.
- **Emoji shortcodes.** `:fire:`, `:+1:` and the rest of `EmojiShortcodes.TABLE` become emoji
  when the message is sent; the composer's 🙂 button opens its emoji panel.
- **Kept in this browser, per account** (`local-prefs.js`, keys `ocs-messages:<uid>:…`):
  drafts (put back when you return to a conversation; a pencil in the sidebar), starred
  conversations (listed first, under Starred) and Saved items (Save for later on a message).
- **Message actions.** Copy link copies `/dm?group=12&message=345`, which opens at that
  message (in its thread when it is a reply). ↑ in an empty box edits your last message.
- **The page.** Back-to-back messages from one person within five minutes are grouped
  (`is-continued`), Jump to latest shows once you scroll up, the tab's title counts the
  conversations waiting, and each sidebar section folds away (kept in localStorage).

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
| `mountGroupChat(root, options)` | `groupId` (required), `config`, `richText`, `readOnly = false`, `heading = ''`, `texts = {}`, `formatBody = null`, `commands = false`, `joinCalls = false` |
| `mountConversation(root, options)` | `conversationId` (required), `config`, `richText`, `heading = ''`, `texts = {}`, `commands = false`, `joinCalls = false` |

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
- `commands: true` opens the slash-command menu with the commands that need nothing of
  `/dm`: `/agenda`, `/ask`, `/me` and `/shrug`. Without it, a message that starts with `/` is
  sent as typed.
- `joinCalls: true` lets a call's start line offer Join while the call is live, linked under
  `config.baseurl` (see [Call records, agenda and minutes](#call-records-agenda-and-minutes)).
  A team room turns it on; the chat beside a call itself leaves it off.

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
| `agendaNeedsWords`, `askNeedsWords` | Type what you want on the agenda after /agenda; Type your question after /ask |
| `refusedCallRecord` | That message has text only the call can write. |
| `callStarted`, `callEnded`, `mentorHourStarted`, `mentorHourEnded` | Call started; Call ended; Mentor hour started; Mentor hour ended |
| `callJoin`, `callOver`, `callMinutes` | Join; Ended; Minutes (a call line's link, pill and minutes link) |
| `durationShort`, `durationMinutes`, `durationHours`, `durationWholeHours` | less than a minute; {minutes} min; {hours} h {minutes} min; {hours} h |
| `onePerson`, `manyPeople`, `twoNames`, `someNames`, `moreNames` | 1 person; {count} people; {first} and {second}; {names} and {last}; {names} and {count} more |
| `agendaNote`, `askNote`, `askAnswered`, `answerNote`, `minutesNote`, `seeAnswer` | Agenda; Question for our mentor; Answered; Answer; Minutes; See the answer |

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
- `GET /api/calls/live` (the live calls the viewer may join, `[{id, title, contextType, count,
  oneOnOne}]`), only where a call's start line could offer Join
- Typing: `POST` and `DELETE` `/api/dm/conversations/{id}/typing` and `/api/groups/chat/{id}/typing`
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
