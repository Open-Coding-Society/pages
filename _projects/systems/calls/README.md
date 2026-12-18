# Calls

Video calls for a group, a direct message or a class, at `/calls/?group=<id>`, `?dm=<id>` or
`?course=<code>`, and a call that is live now at `?call=<id>`. `/calls/` alone is Calls home.
People get to a call from the Call link in a group's or DM's header in Messages (`/dm`), from the
**Join** button on a live call's start line in that chat (Spring writes the line and Messages draws
it; `CallEntry.linkFor` gives Join this page's link), from Calls home, from an event's room and from
a capstone team's page. The page is built from the OCS grammar only (`_sass/open-coding/`), so this
system has no stylesheet.

By default the browsers carry the video themselves, with no media server: each page sends its
camera, microphone and screen straight to every other page in the call over WebRTC (`MeshRoom`,
one `MeshPeer` per other page), and Spring only passes the messages they need to find each other.
That suits calls of up to 8 people (Spring's `calls.mesh.max-people`). For bigger calls Spring can
use a [Galène](https://galene.org) server (MIT) instead (`calls.media=galene`), and the page then
loads Galène's client and uses `CallRoom`. Either way Spring (`mvc/calls`) decides who may join,
hands out a short pass for each join and keeps the safety rules: a mentor waits in the lobby until
a teacher is in the call, and goes back to the lobby when the last teacher leaves. Spring alone
names the people in a call and sends someone out when a teacher pauses or removes them.

Both room classes give the page and every tool the same things: `onChange` for people, audio and
devices, `on('state' | 'people' | 'relay' | 'fast' | 'caption')`, `snapshot()`, `sendFast()`,
`openShareOnly()` and `connections()`. Every feature here works on both, or says it needs Galène.

See [Calls architecture](docs/ARCHITECTURE.md) for the modules, the page's states and the tests.

## Turning calls on

Calls are on, with two switches, and either one hides them:

- Pages `_config.yml`: `enabled` under `calls:`. With it off, or on a Flask-only site (`spring: false`),
  `/calls/` only says calls aren't turned on, `/dm` has no Call link, and nothing is asked of Spring.
- Spring: `calls.enabled` (`CALLS_ENABLED`, on by default). Off, its routes answer 404 and the page
  says calls aren't available.

Mesh calls need nothing else: Spring's default `calls.media=mesh` uses public STUN servers so
browsers can find each other. A network that blocks direct connections (some school networks) needs
a TURN server added to Spring's `calls.mesh.ice-urls`, with `calls.mesh.turn-username` and
`calls.mesh.turn-credential`. Galène instead is `calls.media=galene` with `GALENE_URL` and
`GALENE_KEY` (Spring's `docs/calls-deployment.md`). The Pages switch:

```yaml
calls:
  enabled: true
```

### Settings from Spring, all off until Spring answers

The page reads `GET /api/calls/settings` once (`CallSettings.load`; signed out,
`GET /api/calls/settings/public`, Booleans only): the media (`mesh` or `galene`), whether Galène is
set up, the feed's polling floor and a `features` map of each tool's setting. A 401, 404, 5xx, a
network error or JSON it can't read all give `CallSettings.none()`: mesh, and every feature off. So
a site whose Spring doesn't have the settings route yet runs plain calls and no setting-gated tool,
and a tool shows only when its own setting is on. That is the safe default for anything Mort hasn't
decided; each tool's setting is named in its registry file (`setting:`) and listed in Spring's
`docs/calls-deployment.md`.

## The call page

| Part | Built from |
|---|---|
| The room's name, its purpose when it isn't a meeting, the status pill (Live, Waiting for a teacher, Teacher in the call; beside a header panel marked `data-call-supervision`, which names the teacher itself, a teacher in the call reads Live), Back to the event | `h2.ocs__section-title` in `ocs__card-header`, `ocs__status-pill`, `ocs__btn small` |
| Lobby: your camera as your own tile, Mic and Camera toggles, camera, microphone and speaker pickers with a mic meter, Join, and one line with one action for each media state | `ocs__card`, `ocs__pane ocs__pane--tile` with `ocs__pane-media`, `ocs__field` and `select.ocs__input`, `meter.ocs__meter`, `ocs__btn medium accent fill` |
| Lobby, an event's room: "This room is for Capstone Demo Day, 1:00 – 3:00 PM" (with the date on another day), from the window the event page saved on the room, and nothing when no window is on now or ahead. With `calls.events.enforce-windows` on, a student's Join outside the event's time comes back as "This room opens for its event. Come back when the event starts." | `data/call_panels/event-window.yml` (`js/panel-event-window.js`, a `p.ocs__text` with the title in `strong`), `data/reasons/OUTSIDE_WINDOW.yml` |
| Notices above the call: Reconnecting…, You're muted, paused | `ocs__banner` with `--warn` or `--bad`, its action and close |
| The stage: a shared screen across the top, then one tile per person (camera or initials, name, roles, hand, speaking or Mic off, weak connection, a reaction) | `figure.ocs__pane ocs__pane--tile` (`--speaking` for the active speaker, `--waiting` with an `ocs__avatar`), `figcaption.ocs__pane-label`, `ocs__status-pill`; Gallery is `ocs__grid ocs__grid--col2` (two a row, up to `large_cells_up_to`), then `ocs__grid--standard` (three a row, up to `three_a_row_up_to`), then `ocs__grid--standard cols-4`; Speaker is one large pane (`ocs__pane--spotlight`: no taller than the screen leaves room for, with the camera shown whole) and `ocs__grid--strip` |
| Toolbar: how many are in, Mic, Camera, Share screen, Raise hand, React, other systems' buttons, Leave; on a phone it sits at the bottom in thumb reach | `ocs__viewer ocs__viewer--dock` with `role="toolbar"`, `ocs__links` |
| Beside the call: Chat (first), People and Tools tabs; the Chat tab counts new lines while another is open | `ocs__split ocs__split--aside-end`, `ocs__tabs`, Messages' `mountGroupChat` / `mountConversation` |
| In that chat, the call's own lines: when it started and ended, how long it ran and who was in it | Spring's call records (`[[call:started\|…]]`, `[[call:ended\|…]]`); Messages' `CallRecord` reads them and `RecordNotes` draws them, so the calls system parses none |
| People: hands up first in order, roles and badges, Lower all, and each person's Manage menu | `ocs__links`, `<details>`, `ocs__btn alert-red` |
| Tools: other systems' panels, Turn off incoming video (mesh), Keyboard shortcuts, End call for everyone | `ocs__btn`, a `<dialog class="ocs__modal-card">` with `kbd` keys, an `ocs__modal` to confirm |
| Lineup (Tools): the run of show, done, on now and next, with the slot's clock; moderators add slots (a team or title, whose screen, minutes), edit, Start, Previous, Next, Blank the TV, +1 min and Clear, and get the phone clicker's QR | `ol.ocs__board`, `ocs__countdown`, `ocs__links`, `ocs__popover`, `ocs__qr`, `ocs__banner` |
| The presenter cue (overlay, students): "You're on." with the slot's time left and who is next, "You're up next." for the next one | `ocs__banner`, `ocs__countdown` with `--warn` and `--over` |
| News whose control is gone (Back in the call, sharing started or stopped, a teacher let you in) | the motion kit's `Toasts` in the page's `ocs__toasts` region; errors go in its `role="alert"` list |
| After the call: why it ended, how long and how many, Rejoin, Back to the chat, Team room | `ocs__callout`, `dl.ocs__readout`, `ocs__links` |

- Keys: M mic, V camera, H hand, ? this list. Keys typed in a text box stay typing.
- `playsinline` keeps iPhone Safari from opening a video full screen; videos are muted and
  everyone's sound plays from audio elements in a hidden wrapper, sent to the picked speaker where
  the browser can (`setSinkId`).
- While you are in a call the tab's title says so, links out of the call open a new tab, and leaving
  the page asks first (`CallLinkGuard`).
- Under mesh, a page sends lighter video when a call has many people, and Tools can turn off
  everyone's video to you (`MeshRoom.setIncomingVideo`).
- Being let in after waiting for a teacher is one moment: the lobby says so, a toast and the "let
  in" sound cue, then the `ocs-admit` view transition turns your preview into your tile.

## Calls home

`/calls/` with no room (`CallsHome`): Live now (the calls you may join, how many are in each, read
every 30 s by the kit's `Poller`), Start a call (your class's and your groups' rooms, not the
chat-only groups), Upcoming rooms (`/events/upcoming.json`'s events whose room is one of yours, when
the Events system is built), Tools (every system's `data/calls_home` cards your role and settings
allow; one that needs Galène shows off under mesh with "Needs the school's media server") and the
Sounds and vibration card. Each empty band says what to do next. Teachers get the tools marked
`tool: true` in the Calls sidebar too (`plugins/calls_sidebar.rb`). When the Events system is built, Tools has its
Events card (`_projects/systems/events/data/calls_home/events.yml`).

Pages on the plain `opencs` layout (Room TVs, Broadcasts, the wall, notes, quiz sets, answer cards) show the same list as
text links through `_includes/calls-menu.html`: the site sidebar's icons are sized only by the `opencsplus` layout.

The Sounds and vibration card (`SoundAndVibration`) is this browser's own choice for the kit's
sound cues and, on a phone, vibration. Another page shows it with
`{% include projects/calls/sound-and-vibration.html %}` inside `{%- if site.data.projects.calls %}`, as
Profile does, so that page still builds on a site without the Calls system.

## The room TV

A classroom TV paired once a day from a teacher's phone shows the room's board and, on Galène, the screens
students allowed onto it (`/calls/display/`, `/calls/display/claim/`, `/calls/screens/`), and the class's own
laptops can watch the same screens (`/calls/lap/`). See [the room TV](docs/room-display.md) and
[room TVs on a TV stick](docs/TV-STICKS.md). Spring's switches, all off by default: `calls.display.pairing-enabled`,
`calls.watch.students-allowed` (students on the lap screen; staff always) and `calls.room-device.enabled` (a TV's
camera and mic in the call).

On the day of an event whose room is this TV's room, the TV shows the event's run of show (the Events system's
`event-schedule` module in the scheduled layer; see "The event room" in `_projects/systems/events/README.md`),
matched by the room's group id or a class's course and showing team names only.

## The stage

A teacher lines up who presents (teams or people, minutes each) in the Lineup panel and runs the show from the
call page, a presentation clicker (PageDown, PageUp, B) or a phone (`/calls/clicker/`). The student on now gets a
cue with their time, and a paired room TV shows who is on, the time left and who is next, a feedback QR between
slots and "That's the show" at the end, with team labels and places only. See [the stage](docs/stage.md).
Spring's settings: `calls.stage.slot-seconds` (300), `calls.stage.max-lineup` (40) and
`calls.stage.feedback-audience` (`SIGNED_IN`).

## Broadcasts

`/calls/broadcasts/` (staff; the Broadcasts card in Calls home and the Calls sidebar tab) puts a card, the teacher's
screen or camera, or an encoder on the school's paired TVs, all on one shared beat, with Cancel until two seconds
before it starts. Students ask for a segment from their group's call (the Station panel in Tools), and nothing of
theirs goes on until a teacher approves it. Spring keeps both off (`calls.broadcasts.enabled`,
`calls.broadcasts.station-enabled`). Cards work under mesh; a screen, camera or encoder needs Galène. See
[docs/broadcasting.md](docs/broadcasting.md).

## In-call tools

Eight tools for a call in progress: captions (Galène), a pointer and ink that fades on its own, code shared as
text, room notes a moderator takes for the room (a presenter's screen only after their OK; the record opens from
its line in the call's chat), Share this box beside a lesson's runner, a supervision wall for teachers
(`/calls/wall/`) and a YouTube video on the room TV with a remote and Watch along. Each stays off or quiet until
its Spring setting is on, and a Flask-only site asks Spring for nothing. See [the in-call tools](docs/in-call-tools.md).
Spring's switches, all off by default: `calls.captions.enabled`, `calls.notes.enabled`, `calls.video.enabled` and
`calls.video.students`; `calls.wall.counts-as-supervision` stays `false`.

## Code together

A team's call works on its code together: share a file by its GitHub link (pinned to its commit, with a
source chip), walk through a pull request with review notes on its lines (Copy as GitHub review; OCS never
posts to GitHub), put the team's site (`*.github.io` or this site) and the team's board on the room TV, and
take turns at the keyboard in pair mode with Driver and Navigator badges. Nothing runs anyone's code, and the
TV shows roles, never names. Panels `walkthrough`, `site`, `board` and `pair`, TV modules of the same names, the
`pair-role` badge and the `review` chat line; each panel shows only when its Spring setting is on
(`walkthrough`, `sites`, `pair`), and a Flask-only site asks Spring for nothing. See
[code together](docs/code-together.md). Spring's settings: `calls.github.person-per-minute` (20),
`calls.walk.min-interval-ms` (300), `calls.sites.enabled` (true), `calls.sites.students` (false, so only
moderators and the presenter put a site on the TV), `calls.sites.extra-hosts` (blank),
`calls.sites.load-seconds` (8), `calls.board.tv-cards` (6) and `calls.pair.minutes` (7).

## Guests

Two ways an adult from outside the school takes part, each off until Spring turns it on. A teacher invites a guest
speaker from the Guest speakers panel in a call's Tools (`calls.guests.speakers-enabled`); the guest opens the link
once (`/calls/guest/#invite=…`), checks their camera and microphone, and waits in the lobby until a teacher is
connected, on either transport, with a Guest badge beside their name. For Demo Night a teacher makes a door code in
the Booth guests panel (`calls.guests.watch-enabled`, Galène only); a guest types it at `/calls/watch/` (or opens
the door card's link) and watches one booth's shown screens with no sound, while a teacher is at that booth, and
the booth's call says how many guests watch, never who. See [guests](docs/guests.md).

## The class quiz

A teacher runs a quiz set from the Quiz panel in a class's call; the room TV shows each question, a ring of time,
how many answered, the reveal and, at the end, team totals for a minute (never a person's name or rank). Students
answer on a phone at `/calls/play/?course=<class>`, or hold up a printed answer card that the teacher's phone reads
(`/calls/cards/?course=<class>`, the BarcodeDetector camera where the browser has it, or a grid to tap). Teachers
make and approve sets at `/calls/quiz-sets/` (the Quiz sets card in Calls home); students propose them there. Spring's
settings: `calls.quiz.poll-ms` (1500), `calls.quiz.max-questions` (30), `calls.quiz.max-seconds` (120). See
[the class quiz](docs/quiz.md).

## Mentor hour

A capstone team's call with its mentor, opened as `/calls/?group=<id>&purpose=board` (the team room's Start a
mentor hour). The lobby briefs everyone with the team's last call, its last minutes and the questions waiting in
its chat; a header badge says whether a teacher is in the call, and which one, while the classroom TV's corner
says only "Teacher here" or "Waiting for a teacher"; the team runs one shared agenda timer that every page and
the TV read; and "End and post minutes" posts the notes to the team chat. A mentor waits in the lobby until a
teacher is in, even alone. It is all registered modules (`call_panels/briefing`, `agenda` and `teacher-badge`,
`display_modules/teacher-badge` and four reasons), so the call page itself doesn't change. Once the minutes are
posted, the agenda lists their Next steps lines with Open as issue (a filled-in GitHub new-issue page the student
submits) or the issue each became; and whoever moves the agenda to a section whose notes or questions hold a GitHub
file or pull request link is offered one button to open it for everyone. Nothing opens by itself. See
[Mentor hour](docs/mentor-hour.md), Capstone's `docs/github-loop.md` and Spring's `docs/calls-mentor-hour.md`.

## Mentor hours

A mentor's hours count the minutes they were in a call while a teacher was connected too: Spring writes a pending
row when the call ends (at least `mentor-hours.min-minutes`), and a teacher approves it, with the minutes and a
note, or rejects it with a note. `/calls/mentor-hours/` (`js/mentor-hours.js`, words in `data/mentor_tools.yml`)
shows a mentor their own ledger (totals, each row's status, a link to the call's chat) and a printable log
(`?log=<uid>`, `ocs__print`); teachers get the queue, filtered by status, as a Calls home tool, where each row
names the mentor (a link to their log) and links its room to the call's chat, so a teacher can check the call
before deciding. The page is full width (`full_width: true`, as Calls home is), so the queue has room for its four columns. Two Calls home
cards: `mentor-hours.yml` (moderators, in the Calls sidebar) and `mentor-hours-mine.yml` (mentors). The help line,
the mentor lounge and the TV help line are Help Desk's (`_projects/systems/help-desk/README.md`). See Spring's
`docs/mentor-hours.md`.

## Privacy

`/calls/privacy/` (`js/privacy-page.js`, words in `data/privacy.yml`) is the data sheet a school can hand its
district: what calls, room TVs, events and the capstone tools keep, where, why, who can see it, how long it stays
and how it is deleted. The sheet is Spring's (`GET /api/calls/privacy`, free, from its `docs/data-inventory.yml`,
which `DataInventoryTest` holds against the code), so a feature that stores something adds its entry there, not
here. The page reads the sheet and the public settings once and shows, all as text: what is never kept, the
switches that keep nothing until the school turns them on (with this school's On or Off when the public settings
answer), where a shown screen goes, every entry grouped by where it is kept, the outside services and how to ask
for a deletion. Print this sheet prints it; the whole page is `ocs__print`, so a dark theme prints dark ink on
paper. Without Spring, with calls off, or when Spring can't give the whole sheet, the page says only "This sheet
comes from the calls server." The Calls home card `calls_home/privacy.yml` is for everyone (and in the Calls
sidebar); the claim page and the guest pages link it in their footers as "What we keep". See Spring's
`docs/calls-privacy.md`.

## GitHub

Calls features never ask api.github.com from the browser: Spring reads GitHub for them, only public repos,
within one hourly budget (Spring's `docs/github.md`). `js/call-github.js` is how a calls module asks.
`CallGitHub.get(path, params, context)` asks Spring's `/api/github<path>` with the page's `CallsApi` (`context.api`)
and gives back the answer, or throws a `CallGitHubError` whose `text` is the reason's line from
`data/reasons/GITHUB_*.yml`, with `{time}` (from `Retry-After`) and `{asOf}` (the copy Spring kept) filled in, and
`copy` and `asOf` when Spring sent its last copy. With the settings' `github` switch off it asks nothing
(`GITHUB_OFF`); `CallGitHub.on(settings)` and `CallGitHub.live(settings)` read the `github` and `githubLive`
switches. A feature that opens a kind of GitHub link registers an opener: `CallGitHub.register(kind, opener)` for
`blob`, `pull`, `repo`, `issue` or `pages` gives back its unregister, and the newest opener of a kind is the one
used. `CallGitHub.open(url, context)` reads the link with `context.records.GitHubLinks` and calls the kind's
opener; a link OCS doesn't open, a kind nobody opens here or an opener that fails shows one toast, with Open on
GitHub where there is a link.

## Registries

Every system adds to calls by dropping files in its own `data/<kind>/`; nothing in this system
changes. Each kind's folder here has a README with the file's fields:

| Kind | What one file adds | Read by |
|---|---|---|
| `call_panels` | a panel in a slot: `header`, `lobby`, `stage`, `aside` (Tools), `toolbar` or `overlay` | `CallPanelHost` |
| `person_actions` | an action in a person's Manage menu (Show on the room TV) | `CallPersonHost` |
| `person_badges` | a pill beside a person's name (Guest, pair mode's Driver and Navigator) | `CallPersonHost` |
| `display_modules` | a layer on a room TV (`pairing`, `signage`, `shown`, `stage-band`, `feedback-qr`, `takeover`, `quiz`, `teacher-badge`, `event-schedule`) | `CallDisplayHost`, `layouts/screen.html` |
| `calls_home` | a card in Calls home's Tools (and the staff sidebar with `tool: true`) | `CallsHome` |
| `reasons` | the words, tone and one action for a reason code Spring or the browser gives | `CallRegistry.reason` |

`{% include projects/calls/registry.html kind="call_panels" %}` writes one
kind as JSON for a page; `CallRegistry.from` checks it. An entry is used only by the people its
`audience` names (`everyone`, `moderators`, `members`, `mentors`, `students`), under its `media`
(`any` or `galene`), when its `setting` is on, and for its `purposes` and `contexts`. A module must
be a `.js` file in the system's own `js/` (published to `assets/js/projects/<system>/`), or the
entry is left out with a console warning (`tests/registered_module_paths.test.mjs` checks every
system's files).

### Call panels

A panel's class has `static mount(slot, context)` and gives back `{ update(state), destroy() }`,
and `beforeLeave()` when leaving could lose something: it returns `{ title, text, confirm }` and
Leave asks that first (Cancel keeps the call), or `null`. After every redraw (each new envelope
brings one, on Galène and mesh alike) `update` is handed the room's newest envelope (what
`context.state.get()` gives); `CallState.sectionOf(state, name)` reads a
section from that envelope or from the `CallState` alike. On mesh the first envelope is the join
answer's (`CallState.follow` starts from the room's `lastState`), so whoever joins last reads every
section before anything changes. Panels mount once the room lists the person
who joined: their roles pick the panels for students, mentors and members, and on Galène they come a
moment after the join. A room that hasn't listed them within five seconds gets its panels with what is
known. The context:

| Key | What it is |
|---|---|
| `baseurl`, `strings`, `settings`, `motion`, `api` | the page's base URL, its words, the settings, the motion kit, `CallsApi` |
| `room` | `{ id, canModerate, media, purpose, contextType, contextKey, title }` |
| `self` | `{ identity, roles }`, read when asked |
| `state` | `CallState`: `get()`, `section(name)`, `subscribe(section, fn)`, `hands`, `destinations`, `serverOffset` |
| `relay` | `CallRelay`: `send(channel, payload, {to})` through Spring, `fast(channel, payload)` over the call, `on(channel, fn)` |
| `consent` | `CallConsent` for a student's Allow (a screen on the room TV) |
| `stage` | `paneFor(identity)` and `onPane(fn)`: a person's tile, and when tiles come and go |
| `people` | `snapshot()`: the people, paused, screens |
| `links` | `toChat()`, `event`, `upcoming` (`/events/upcoming.json`, when the Events system is built), `teams` (`/capstone/teams.json`, when the Capstone system is built) |
| `siteFetch` | the page's fetch, for the site's own JSON |
| `reason(code)` | a reason's file in `data/reasons/` (its text, tone and action), or `null` |
| `origin` | the site's origin, for an address a phone scans (a QR) |
| `records` | Messages' `{ RecordMarkers, AgendaNotes, GitHubLinks }`, which the page script imports and passes to `CallPage.start` (a calls module never imports another system); `null` without them |
| `reasonWords(code)` | the words for a reason code: its file in `data/reasons/` (any system's), else the glossary's line |
| `openShareOnly(stream, pass)` | a second connection that only sends a screen |

The host lets go of a panel's subscriptions when the call ends, and a panel that fails to load shows
one line while the call goes on. `CallPersonHost` and `CallDisplayHost` work the same way for
actions, badges and room TV layers.

## In this browser

The page keeps a few choices in `localStorage`, never on a server: `ocs-call-devices` (the picked
camera, microphone and speaker), `ocs-sound-cues` (`on` when sounds are turned on), `ocs-haptics`
(`off` when vibration is turned off) and `ocs-motion` (the motion kit's tier).

## Site JSON

Two small Liquid pages give Calls what other systems know, and the page gets their addresses only
when that system is built:

- `/events/upcoming.json` (Events' `pages/upcoming.json`): the listed events from the build's day on,
  `[{slug, title, url, date, start_time, end_time, timezone, room, teams, schedule, categories}]`, with a `room`
  only when the event names a valid one and team names only; `schedule` is the run of show as `[{time, title}]`
  (no detail), and `categories` the event's own.
- `/capstone/teams.json` (Capstone's `pages/teams.json`): `[{group, title, url, repo, board}]` for each capstone
  project with a `team_group`, so a team's call ends with a link to its page; `repo` (`owner/name`) and `board` (a
  github.com page) only when the project's page lists them (Capstone's `docs/github-loop.md`).

## Words and purposes

Every word the page shows is in `data/calls.yml` (published as `site.data.projects.calls.calls`),
the one glossary; a reason's words are its file in `data/reasons/`. The page hands both to
`CallPage.start` as JSON. `calls.yml` also lists the purposes a link can ask for with
`&purpose=standup` or `&purpose=board` (a capstone team's mentor hour; `meeting` by default, matching
Spring's `calls.purposes`), the labels for the
roles Spring lists for each person, and how the lobby waits: for a teacher, it looks at the room
every `wait_retry_seconds` and asks for a pass again when someone comes or goes; after a teacher's
pause, it looks every `pause_retry_seconds` and goes back in once the room says you were resumed.

## Try it

1. Start Spring (calls are on, as mesh calls, by default).
2. Check `enabled: true` under `calls:` in `_config.yml`, then run `make`.
3. Open `/calls/`: Calls home lists the calls on now and your rooms. Open a room, allow the camera
   and microphone, pick a camera, then Join. Open the same room in a second browser signed in as
   someone else in the group: each sees and hears the other, and Share screen shows your screen
   above the tiles. Raise a hand and send a reaction from one; the other sees both.
4. To see the safety rules, join first as a mentor: the lobby says it's waiting for a teacher.
   Join as a teacher in another browser, and the mentor is let in. When the teacher leaves, the
   mentor goes back to the lobby.
5. To see a pause, as the teacher open Manage beside someone and press Pause: their page goes back
   to the lobby with a banner and Join off. Resume lets them back in a few seconds later.

## Tests

```bash
node --test tests/calls.test.mjs tests/ocs_motion_kit.test.mjs tests/no_html_sinks.test.mjs tests/registered_module_paths.test.mjs
LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 bundle exec ruby _projects/systems/calls/tests/test_calls_page.rb
LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 bundle exec ruby _projects/systems/calls/tests/test_calls_distribution.rb
LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 bundle exec ruby _projects/systems/calls/tests/test_broadcast_pages.rb
LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 bundle exec ruby _projects/systems/calls/tests/test_guest_pages.rb
LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 bundle exec ruby _projects/systems/calls/tests/test_display_pages.rb
LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 bundle exec ruby _projects/systems/calls/tests/test_notes_page.rb
LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 bundle exec ruby _projects/systems/calls/tests/test_wall_page.rb
LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 bundle exec ruby _projects/systems/calls/tests/test_call_share_fragment.rb
LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 bundle exec ruby _projects/systems/calls/tests/test_privacy_page.rb
LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 bundle exec ruby _projects/systems/events/tests/test_upcoming_json.rb
LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 bundle exec ruby _projects/systems/capstone/tests/test_teams_json.rb
```

`tests/calls.test.mjs` runs every test file in this system's `tests/` (found by listing the folder).
They run the real modules on the Messages system's fake DOM, with a fake Galène client and camera
(`tests/fake-galene.mjs`, which follows `protocol.js`'s callbacks and their order), a fake
`RTCPeerConnection`, chat socket and mesh routes for mesh calls (`tests/fake-mesh.mjs`), and a
scripted Spring (`tests/page-harness.mjs` for the whole page). The Ruby tests render `/calls/`,
`/dm`, the includes and the two JSON pages through Jekyll.
