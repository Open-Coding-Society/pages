# In-call tools

Eight tools for a call in progress, each built from the Calls kit's registries (call panels, room TV
modules, Calls home cards, reasons) and the grammar's own parts. Spring keeps the state and the
rules for each one (`com.open.spring.mvc.calls.captions`, `.pointer`, `.code`, `.roomnotes`, `.wall`,
`.video`, its `docs/calls-*.md`); these pages show it and send what people do. Every tool is off or
quiet until its setting is on, and every page still works on a Flask-only site (`spring: false`)
with no Spring request at all.

| Tool | On the call page | On the room TV | Elsewhere | Transports |
|---|---|---|---|---|
| Captions | Captions panel for moderators (`captions.yml`), the banner and the last two lines under the call for everyone (`captions-lines.yml`), a line in the lobby (`captions-lobby.yml`) | the last two lines along the foot (`display_modules/captions.yml`) | | Galène only |
| Pointer and ink | Pointer panel (`pointer.yml`): Point, Draw, Undo, and Clear and Mute for moderators | dots and strokes on the shown screen (`display_modules/pointer.yml`) | | call page: both; TV: Galène |
| Code | Code panel (`code.yml`): share a runner's code as text | twelve lines around the sharer's line (`display_modules/code.yml`) | | both |
| Room notes | Notes panel for moderators (`notes.yml`), the notes banner for everyone (`notes-banner.yml`) | nothing: the TV never takes notes itself | the record page `/calls/notes/`, opened from its line in the call's chat | both |
| Share this box | | | a button beside a lesson runner's challenge (`_includes/runners/fragments/call-share.html`) | both |
| Supervision wall | a pill in the header: "Ms. Lee is watching from the wall" (`wall-watchers.yml`) | | `/calls/wall/` for teachers | tiles: Galène; mesh: a list with Join |
| Video on the TV | Video panel (`video.yml`): the remote, or Watch along | the video, full screen (`display_modules/video.yml`) | | both |

## Settings

Each is a Spring setting (`calls.*`); pages read the Booleans and numbers through `CallSettings`.

| Setting | Default | What it does |
|---|---|---|
| `calls.captions.enabled` | `false` | Captions at all. Test-only this round: no school has a caption service yet. |
| `calls.captions.bot-key` | blank | The caption bot's own key; blank turns its routes off. |
| `calls.captions.languages` | `en` | The languages a moderator may pick. A list, which Spring's feature settings don't pass on (Booleans and numbers only), so the panel's language picker stays hidden until they do. |
| `calls.pointer.per-second` | `20` | Pointer frames a page sends on the call's own fast channel. |
| `calls.pointer.ink-seconds` | `4` | How long a stroke stays after the pen lifts. |
| `calls.pointer.ink-max-strokes` | `24` | Strokes kept on one screen; the oldest goes first. |
| `calls.relay.pointer-per-second` | `4` | Copies of the pointer and ink sent through Spring to the room TV. |
| `calls.code.max-bytes` | `16384` | The largest code a page may share. |
| `calls.relay.code-per-second` | `1` | How often shared code may change; the panel waits a second after the last edit. |
| `calls.notes.enabled` | `false` | Whether moderators may take notes. |
| `calls.notes.retention-days` | `14` | How long a saved record is kept. |
| `calls.notes.max-stills` | `40` | The most stills one record holds. |
| `calls.notes.still-seconds` | `20` | How often the note-taker's page looks for a changed screen. |
| `calls.wall.max-rooms` | `6` | The most calls one wall shows. |
| `calls.wall.counts-as-supervision` | `false` | Whether a teacher on the wall counts as a supervisor in the calls it shows. Off: only a teacher in the call itself does, so the wall never lets a mentor into a students' call. |
| `calls.video.enabled` | `false` | Video on the TV at all. |
| `calls.video.students` | `false` | Whether the student on stage may start a video (moderators always may). |
| `calls.relay.video-per-second` | `2` | How often the remote may send its state. |

## Captions

A moderator turns captions on for the whole call (`POST /api/calls/{id}/captions {on, language,
tv}`). Everyone in the call sees "Captions are on." and nothing more: Galène keeps the caption lines
in the group's chat history, so the banner doesn't promise that nothing is kept. The caption service
joins the call's Galène group with a pass that may only send captions (Spring's `call_captions`
routes, its own key) and writes chat lines of kind `caption`; pages never send them. The call page
shows the last two as text under the call. Lines Galène replays from its history when someone joins
are left out (the kit marks them `history`).

"Show captions on the TV" makes the ticking moderator's page forward each line to the room TV on
relay channel `captions`, four a second at most; the TV shows the last two at caption size and clears
the words after eight quiet seconds. The band is a row of its own along the foot of the TV, never over
the picture: it is there from the moment captions go on the TV until they come off, so a pause never
moves the board above it. On the mesh there is no caption service, so the panel isn't mounted.

## Pointer and ink

Point puts a dot with your name where you point on a shared screen; Draw leaves strokes that fade on
their own `ink-seconds` after the pen lifts. Each person keeps one tone on every screen, for their
strokes, their pointer and the dot at their pen tip, and only their newest stroke carries their
name. Points are stored on a 4095 grid of the picture itself
(letterboxing left out), so every screen size lands them in the same place. Each page sends its own
frames on the call's fast channel (`ocs-fast` under Galène, the data channel on the mesh), at most
`pointer.per-second`, 64 bytes each; strokes are simplified before they go. The TV gets coalesced
copies through Spring's relay, four a second, each marked `tv: 1` (pages ignore those copies).
Ctrl or Cmd+Z undoes your last stroke (not while typing); Esc leaves Draw. Clear is for moderators,
and a moderator can mute everyone else's pointer. Strokes on the TV need its screen-group connection,
so they show only under Galène.

## Code

Instead of a screen of tiny pixels, a student pastes their code, or picks one of their runners on
this site, and it goes to the call as text (relay channel `code`, a second after the last keystroke,
never past `code.max-bytes`): everyone reads it with line numbers at their own size, and nothing ever
runs it. The newest share is kept for late joiners (`GET /api/calls/{id}/code`); the sharer or a
moderator stops it. The TV shows twelve lines around the sharer's line; when long lines wrap past
the TV's height, the lines farthest from the sharer's give way first, and "and N more lines" counts
every line not shown.

## Room notes

A moderator presses Take notes. Everyone sees "The room TV is taking notes." Headings the moderator
types go in with their time. A presenter's screen goes in only after that presenter presses OK in
their own banner, and only while they share; Withdraw takes their stills out at once (the page drops
them, and Spring refuses any still of theirs after that). Only the page that started the notes takes
stills: every `still-seconds` it looks at each OK'd screen and keeps a still (JPEG, at most 1280
wide and 600 KB) only when the picture changed. Save writes a record (`POST /api/calls/{id}/notes/save`,
JSON with the stills inline) and Spring writes its line `[[notes|<id>]] <title>` into the call's chat
as the teacher who saved it. A page that shows a chat registers that kind with Messages' `RecordMarkers`
before the chat mounts (`CallNotesLine.register(RecordMarkers, {baseurl, label})`, `js/call-notes-line.js`,
the pill's words in `data/in_call.yml` `notes_line`), and the title becomes a link to the record; a page
that doesn't shows the words after a "notes" pill. The record page (`/calls/notes/?record=<id>`)
shows the headings and stills, says how many days the school keeps notes, and offers Delete to the
teacher who saved it. Leaving with unsaved notes asks first. Stills live in that page's memory until
Save, so a reload before Save loses them.

## Share this box

A button beside each lesson runner's challenge ("Share this box in my call"). Nothing loads until the
press: then it lists the calls the student is in (`GET /api/calls/live/mine`), asks which when there
are several, captures this tab restricted to the runner's box (`RestrictionTarget`, or `CropTarget`
where that is missing) and joins that call as the student's share-only connection, with no camera or
microphone: under the mesh with a pass of its own, under Galène with the Allow pass into the room's
screen group, so the teacher's Show and the student's Allow still come first (`NOT_ASKED` until
then). A browser that can't capture just one box says to share the screen from the call instead and
asks Spring nothing. While it is shared the box carries the grammar's `ocs__capture`, which makes it
its own stacking context: Element Capture sends an element alone only then, and sends no frames
otherwise. The sharing line has Stop; the share also stops when the box leaves the page or the
browser stops it. The fragment renders nothing on a Flask-only site or with calls off.

## Supervision wall

`/calls/wall/` (staff; Spring refuses anyone else). A teacher picks up to `wall.max-rooms` live calls;
each becomes a muted tile in the call page's gallery grid, on a watch pass of that call's own group
that sends nothing (`POST /api/calls/wall/passes`). Listen plays one room at a time and rings that
tile, as a call rings whoever is talking (`POST /api/calls/wall/listen`); Join opens the call. A tile
asks Galène only for what it plays: video while the wall's tab is in view, sound only from the room
being heard. Tile states: No camera, Paused (the tab is hidden), Weak connection, Listening and
Ended. Leaving the page tells Spring to forget the wall (`DELETE /api/calls/wall`), so its passes get
nobody in again. Each room shows "Ms. Lee is watching from the wall" (adults by name) in its header.
On the mesh there is no server to watch through: the wall lists the live calls with their people
counts and Join.

## Video on the TV

A moderator (or, with `video.students`, the student on stage) pastes a YouTube link; Spring reads the
id from the link itself (`PUT /api/calls/{id}/video`) and the TV plays it full screen with
youtube-nocookie. The panel is the remote: play, pause, seek and Stop, sent as state with a time so
every screen agrees (`POST /api/calls/{id}/video/state`). Everyone else gets Watch along: the same
video, in step, starting muted so a room never echoes. Nothing loads YouTube until someone watches.
YouTube's frame fills the player's 16:9 box (it is told 100%, not its own 640 by 390), and on the TV
the room's name stays above the video, as over code or a shared screen. When the TV's browser blocks
sound it says so; a video whose owner forbids embedding shows that reason instead of a black frame.

## What the kit adds

These tools use three parts of the kit: `context.captions.on(fn)` on the call page (caption lines,
with `history` for Galène's replays), `context.relay` on the room TV (`on(channel, fn)`, fed by the
shown screens' watch-only connection, which forwards Spring's privileged `ocs-relay` copies), and
`relay.wanted`: a TV module's `wantsRelay(feed)` (captions on the TV, shared code, a playing video)
brings the TV into the screen group with no screen shown, so those copies arrive at once instead of
with the next feed. Without the screen group (the mesh) the TV follows code and video from its feed.

## Tests

`node --test tests/*.test.mjs` in this folder runs them all; the in-call tools' own are
`call_captions`, `panel_captions`, `display_captions`, `call_pointer`, `call_ink`, `display_pointer`,
`call_code`, `display_code`, `call_room_notes`, `call_notes_line`, `room_notes_page`, `safe_share`, `wall_page`,
`call_wall_watchers`, `call_video`, `display_video` and `display_wants_relay`. The pages:
`bundle exec ruby tests/test_notes_page.rb`, `tests/test_wall_page.rb` and
`tests/test_call_share_fragment.rb` (the button renders nothing on a Flask-only site).
