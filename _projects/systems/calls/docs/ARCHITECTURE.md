# Calls architecture

How `/calls/` fits together: which module does what, the states the page goes through, and what
each test covers. The Spring side is `mvc/calls` in the Spring repo (its `docs/calls-architecture.md`).

## Modules

Each module exports one class (two in `calls-api.js`). Helpers are static, used like Java's `Math`
(`CallModel.format(...)`); anything with state or UI is made with `new`. Modules import each other
with `./` only. The page script imports `config.js`, `rich-text.js`, Messages'
`conversation-embed.js` and the motion kit (`assets/js/motion/index.js`) with `{{ site.baseurl }}`
and hands them in, with every system's registry entries as JSON.

| Module | Class | What it does |
|---|---|---|
| `call-page.js` | `CallPage` | Starts the page: reads the link (or opens Calls home), opens the room and reads the settings, runs the lobby, gets a pass, then hands the call to a `CallSession`. Goes back to the lobby when Spring sends you out to wait, says why a call ended, and watches the network and the chat's new lines. |
| `call-view.js` | `CallView` | The page's frame: the header (h2, purpose, status pill, Back to the event, other systems' header panels), the notices (one `ocs__banner` per kind), the main column, and the Chat, People and Tools tabs beside it. |
| `call-session.js` | `CallSession` | One joined call: the stage, toolbar, view switch, People, Tools, the keyboard sheet, hands, reactions, the connection cue, the muted nudge, shortcuts and every system's panels, with the panel context. `destroy()` takes all of it back. |
| `calls-api.js` | `CallsApi`, `CallsApiError` | Spring's `/api/calls` routes, the relay, `me()` and `groupsOf()`, with the sign-in cookie and `X-Origin`. A refusal keeps Spring's `{"reason"}` and `Retry-After`. |
| `call-model.js` | `CallModel` | Pure helpers: the room a link names, the words for each reason, initials, role labels, names, the order people show in. |
| `call-settings.js` | `CallSettings` | `/api/calls/settings`, and all off (`none()`) for any answer it can't use. |
| `call-registry.js` | `CallRegistry` | Every system's registry files, checked: who each entry is for, its media, setting, purposes and contexts, and the reason files. |
| `call-panel-host.js`, `call-person-host.js`, `call-display-host.js` | `CallPanelHost`, `CallPersonHost`, `CallDisplayHost` | Mount other systems' panels in the page's slots, their person actions and badges, and room TV layers, each with a context whose subscriptions the host lets go of. |
| `call-state.js`, `call-relay.js`, `call-consent.js` | `CallState`, `CallRelay`, `CallConsent` | The room's state envelope by section, app messages through Spring or over the call, and a student's Allow. |
| `room-events.js` | `RoomEvents`, `RoomPeople` | The events both room classes emit, and reading Spring's people, relay and fast messages. |
| `mesh-room.js` | `MeshRoom` | One call the browsers carry themselves (Spring's `calls.media=mesh`, the default), with `CallRoom`'s methods and events so the rest of the page doesn't change. It joins with Spring's one-use pass (`POST /api/calls/{id}/mesh/join`), follows its own inbox on Messages' chat socket (`/topic/call-mesh/<inbox>`), and calls everyone already there once Spring answers its hello there, so nobody calls it before it can hear. It sends its signals to Spring one at a time so they arrive in order, tells the others whether it is muted and which stream is the camera and which the screen (`/mesh/state`), says it is still there every `heartbeatSeconds` (Spring forgetting it, or two missed beats in a row, end the call as dropped), and leaves with `keepalive` when the tab closes. Fast frames ride a data channel per peer; with many people it sends lighter video, and it can stop taking video. |
| `mesh-peer.js` | `MeshPeer` | One `RTCPeerConnection` to one other page, with WebRTC's perfect negotiation: either side may add or take away a track at any time, and crossed offers are settled by the polite side (the smaller connection name) giving way. The page that joins sends the first offer, with a receive-only line for each kind it doesn't send, so someone with no camera or microphone still sees and hears the others. A failed connection restarts its network search. |
| `call-room.js` | `CallRoom` | One Galène call: joins with Spring's pass, sends your camera and microphone as one stream and a shared screen as another, plays everyone's sound, lists only the people Spring names, and says how the call ended. Your streams go up once Galène has added you as a user, since `protocol.js` counts streams per user. Fast frames are Galène user messages; captions are its chat lines of kind `caption`. |
| `call-lobby.js` | `CallLobby` | Your preview as your own tile, the Mic and Camera toggles, the device pickers and mic meter, the media states (each with its reason file's one line and one action) and Join. It owns the camera and microphone until a join works. |
| `call-devices.js`, `call-speaker.js` | `CallDevices`, `CallSpeaker` | Device constraints, the remembered picks, why a device failed; the active speaker. |
| `call-stage.js` | `CallStage` | Shared screens, and one pane per person with its cues (hand, speaking, weak connection, reaction), in Gallery or Speaker view. Each person keeps one `<video>` for the whole call. |
| `call-controls.js`, `call-tabs.js`, `call-tools.js`, `call-shortcut-sheet.js` | `CallControls`, `CallTabs`, `CallTools`, `CallShortcutSheet` | The toolbar and reactions row, the grammar's tabs, the Tools tab, the keyboard sheet. |
| `call-people.js` | `CallPeople` | The people list with hands first, badges and each person's Manage menu. |
| `call-hands.js`, `call-reactions.js`, `call-network.js`, `call-stats.js`, `call-nudges.js`, `call-shortcuts.js` | the same names | Raised hands in Spring's order, reactions over the call's own channel, the weak connection cue, the muted nudge, the M, V, H and ? keys. |
| `call-ending.js` | `CallEnding` | The readout after a call and its links (Rejoin, Back to the chat, Team room). |
| `call-link-guard.js` | `CallLinkGuard` | While you are in a call, links out open a new tab and leaving asks first. |
| `calls-home.js`, `sound-and-vibration.js` | `CallsHome`, `SoundAndVibration` | `/calls/` with no room, and the Sounds and vibration card. |
| `call-confirm.js` | `CallConfirm` | The modal that asks before Remove or End. |
| `call-dom.js` | `CallDom` | The element shapes, all from the grammar; text goes in as text. |
| `galene-script.js` | `GaleneScript` | Loads Galène's client once: `protocol.js` from Galène 1.2.2, checked in unchanged at `assets/js/vendor/galene-protocol.js` beside its license. Only `/calls/` loads it, and only for a room whose `media` is `galene`. |
| `call-link.js` | `CallLink` | Every address of a call: a group's, a DM's, a class's, a live call, a room TV, the chat a call belongs to. |
| `call-entry.js` | `CallEntry` | Calls' hook in Messages: the Call link, and the "call is on" line once Spring confirms it. |

## The page's states

`CallPage.start` resolves with the page; `page.state` says where it is.

| State | When | What shows |
|---|---|---|
| `unavailable` | a Flask-only site; Spring's calls off (404 `calls_disabled`), unreachable or 5xx | a callout, and Try again when Spring didn't answer |
| `home` | `/calls/` with nothing after it | Calls home |
| `no-room` | the link names no group, DM, course or call, or two of them, or a malformed one | a callout and a link to Messages |
| `signed-out` | 401 | a callout and Sign in |
| `refused` | 403 `NOT_A_MEMBER`, 404 `UNKNOWN_CONTEXT`, 403 `REMOVED` | a callout |
| `lobby` | the room is open; also after a 503 for the pass, when the video server or chat socket can't be reached or refuses the pass, or when a mesh call is full (403 `ROOM_FULL`, "This call is full") | the lobby |
| `waiting` | the pass is refused with `WAITING_FOR_SUPERVISOR`, `WAITING_FOR_SECOND_ADULT` or `PAUSED`, or Spring sends you out of the call for one of them | the lobby says why and keeps the preview, with your mic and camera as you had them. Every `wait_retry_seconds` it looks at the room (`GET /api/calls/{id}`) and asks for a pass again when someone has come or gone, or after `wait_looks_per_try` looks. While the room says a teacher paused you, it looks every `pause_retry_seconds` and asks only once it stops saying so. A refused pass is a red 403 line in the browser's console, and the room's 200 isn't. |
| `ready` | connected | the stage, the toolbar, and People and Tools beside the chat |
| `ended` | you left, were removed, a teacher ended the call, or it dropped | why, the readout (how long, how many), Back to the chat, Team room for a capstone team; Rejoin after leaving or a drop |

The chat beside the call opens with the lobby and stays when the call ends. A course call has no
chat beside it.

## The safety rules during a call

Spring is the only operator in each Galène group. Everyone else's pass, a teacher's too, only lets
them send and receive. Spring keeps the list of people in the group's data, with each one's name,
roles and whether a teacher paused them, and the page shows only the connections on that list:
Spring's own connection, and anyone Spring is about to send out, stay hidden.

Spring sends someone out of the call with a reason, and the page reads it:

- `PAUSED`: a teacher paused you. The page goes back to the lobby, keeping your mic and camera as
  you had them, and goes back in once a teacher resumes you.
- `WAITING_FOR_SUPERVISOR`: the last teacher left a mentor with students. The mentor's page goes
  back to the lobby and waits for a teacher, the same way.
- `REMOVED`: a teacher removed you, and Spring gives you no new pass. `ENDED`: a teacher ended the
  call for everyone.
- Anything else, and a dropped connection, ends the call with Rejoin.

Only Spring can send someone out: Galène marks those messages as from an operator, and the page
ignores any that aren't. People a teacher paused are listed after the people in the call, with a
Paused pill and, for a teacher, Resume. Resume can be refused with 409 `WAITING_FOR_SUPERVISOR`,
which reads "They stay paused until a teacher is in the call."

Muted is a flag each person sets on themself in Galène, so it only changes the pill others see; the
microphone itself is turned off in the browser.

## Messages' hook

`/dm` loads `call-entry.js` only when calls are on. Opening a group or DM points the Call link at its
call. Spring's `callServer` frame on the open topic goes to `CallEntry.frame`. A frame saying the call
ended clears the line. Any other frame is only a hint: the line shows after `GET /api/calls/{id}`
answers with a live room in that same group or DM, which also means the viewer may join. A frame
someone fakes on a group topic shows nothing.

## Tests

| File | Covers |
|---|---|
| `tests/call_model.test.mjs` | links, purposes, placeholders, reasons, initials, role labels, names, order |
| `tests/calls_api.test.mjs` | routes, cookie and `X-Origin`, reasons, `Retry-After`, no answer, bad ids and identities, `me()` and `groupsOf()` |
| `tests/call_settings.test.mjs`, `call_registry.test.mjs` | all off for each bad answer; who each entry is for, modules of the system's own |
| `tests/call_panel_host.test.mjs`, `call_person_host.test.mjs`, `call_display_host.test.mjs` | mounting in slots, contexts let go of, a panel that fails |
| `tests/call_state.test.mjs`, `call_relay.test.mjs`, `call_consent.test.mjs`, `room_events.test.mjs` | the envelope by section, relay and fast frames, Allow |
| `tests/call_hands.test.mjs`, `call_reactions.test.mjs`, `call_network.test.mjs`, `call_stats.test.mjs`, `call_nudges.test.mjs`, `call_shortcuts.test.mjs`, `call_speaker.test.mjs`, `call_devices.test.mjs`, `call_link_guard.test.mjs` | each cue and helper on its own |
| `tests/mesh_room.test.mjs` | a mesh call: joining after hello, calling those there (receive-only with no devices), answering a newcomer, signals in order, who shows and their camera and screen, mute, camera and screen changes, someone leaving, each reason Spring sends you out, heartbeats, Leave and closing the tab, speakers, crossed offers, fast frames, lighter video |
| `tests/call_page_mesh.test.mjs` | the page on a mesh room: no Galène client, Join through the mesh routes with the real `CallsApi`, Leave, a full call, a held or refused mesh join, leaving the page |
| `tests/call_room.test.mjs` | joining with a pass, devices, who's listed, mute, speakers, camera and screen share, a stream Galène drops or can't take, each reason Spring sends you out, leaving, sound the browser holds back, fast frames and captions |
| `tests/call_page.test.mjs` | the whole page: each state, the lobby and its media states and pickers, the call, being paused and resumed, a mentor waiting for a teacher, a teacher's tools, the chat beside it, destroy (also while a join is on its way) |
| `tests/call_page_moments.test.mjs` | an event's room, being let in, a pause's banner, the network going, the readout, the chat's new lines, hands, reactions, Speaker view, keys, the tab's title |
| `tests/hidden_parts.test.mjs` | the lobby and a call hide nothing with `hidden` that a grammar class would show anyway (see below) |
| `tests/call_view.test.mjs` | the page's frame: no empty notices line, screens row or panel slot, the chat's place in the lobby and the call, the lobby's header row |
| `tests/calls_home.test.mjs`, `sound_and_vibration.test.mjs` | Calls home's bands for each role, empty and failed bands, the poller; the card's choices |
| `tests/call_entry.test.mjs` | the Call link, the confirmed "call is on" line, faked frames |
| `tests/call_link.test.mjs` | the link addresses |
| `tests/module_classes.test.mjs` | every module exports only classes |
| `tests/system.test.mjs` | published paths, `./` imports, every string in `data/calls.yml` used, the vendored Galène client and its license |
| `tests/test_calls_page.rb`, `test_calls_distribution.rb` | `/calls/` and `/dm` rendered by Jekyll for each switch setting (h2, `data-call`, toasts, registries, team and event links); the includes, the screen layout and the sidebar plugin |

`tests/page-harness.mjs` opens the whole page with a fake Galène, a scripted Spring and hand-run timers.
`tests/fake-mesh.mjs` stands in for `RTCPeerConnection` (signalling states, `negotiationneeded` once per batch while stable, as a browser fires it), Messages' chat socket and the mesh routes.

`tests/fake-galene.mjs` stands in for Galène's client, the camera and the microphone. It follows
`protocol.js`: the same callbacks in the same order, a stream that can't be closed twice, a
warning for a stream whose user it doesn't know yet, a join only with a known kind of credentials,
and nothing sent on a closed connection.

## Showing and hiding parts

A grammar class that sets `display` (`ocs__stack`, `ocs__links`, `ocs__btn`, `ocs__field`, a status pill) beats
the browser's rule for `hidden`, and `ocs__stack` on a `<dialog>` would show it closed. So the page hides only
plain wrappers and grammar parts without a display of their own (`ocs__tabs`, `ocs__tabs-panel`, `ocs__text`).
Anything else goes on the page when it is wanted and comes off when it isn't: the status pill, Lower all, the
row of reactions, the device pickers and the mic meter. Empty rows would add a stack's gap, so the notices line
(`CallView.addNotice` and `dropNotice`), the shared screens' row and the stage's and overlay's panel slots
(`CallSession.placeSlots`, once panels have mounted) join the page only while they hold something. The page's
section and the lobby card are plain blocks rather than stacks, so a header's margin and the split's collapse
into one gap and an empty status line takes no room. The chat sits at the top of the lobby's aside, level with
the lobby card, and moves into the Chat tab when the call starts (`CallView.placeChat` calls the kit's
`Motion.move(parent, node, before)`, so Messages keeps its scroll and a half-written line). Parts that join the page
this way rise in through `ocs__enter` or their own entrance. `tests/hidden_parts.test.mjs` walks the lobby and a
call and fails on a hidden part with one of those classes. A room TV's layers are the exception: `CallDisplayHost` hides them with
`hidden`, which the grammar's `.ocs__screen-layer[hidden]` rule honours.
