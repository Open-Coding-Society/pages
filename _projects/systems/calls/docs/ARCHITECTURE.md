# Calls architecture

How `/calls/` fits together: which module does what, the states the page goes through, and what
each test covers. The Spring side is `mvc/calls` in the Spring repo (its `calls-architecture.md` guide).

## Modules

Each module exports one class (two in `calls-api.js`). Helpers are static, used like Java's `Math`
(`CallModel.format(...)`); anything with state or UI is made with `new`. Modules import each other
with `./` only. The page script imports `config.js`, `rich-text.js` and Messages'
`conversation-embed.js` with `{{ site.baseurl }}` and hands them in.

| Module | Class | What it does |
|---|---|---|
| `call-page.js` | `CallPage` | Starts the page: reads the link, opens the room, runs the lobby, gets a pass, then the call, the people and the chat. Goes back to the lobby when Spring sends you out to wait. |
| `calls-api.js` | `CallsApi`, `CallsApiError` | Spring's `/api/calls` routes, with the sign-in cookie and `X-Origin`. A refusal keeps Spring's `{"reason"}` and `Retry-After`. |
| `call-model.js` | `CallModel` | Pure helpers: the room a link names, the words for each reason, initials, role labels, names, the order people show in. |
| `mesh-room.js` | `MeshRoom` | One call the browsers carry themselves (Spring's `calls.media=mesh`, the default), with `CallRoom`'s methods and events so the rest of the page doesn't change. It joins with Spring's one-use pass (`POST /api/calls/{id}/mesh/join`), follows its own inbox on Messages' chat socket (`/topic/call-mesh/<inbox>`), and calls everyone already there once Spring answers its hello there, so nobody calls it before it can hear. It sends its signals to Spring one at a time so they arrive in order, tells the others whether it is muted and which stream is the camera and which the screen (`/mesh/state`), says it is still there every `heartbeatSeconds` (Spring forgetting it, or two missed beats in a row, end the call as dropped), and leaves with `keepalive` when the tab closes. Spring's `people`, `peer-joined`, `peer-left`, `state` and `kicked` frames drive it as Galène's callbacks drive `CallRoom`. It also carries a raised hand (`state`'s `hand`, `setHand`) and reactions (`react`, Spring's `reaction` frame, an `onChange({type: 'reaction'})`), so its `canReact` is true. |
| `mesh-peer.js` | `MeshPeer` | One `RTCPeerConnection` to one other page, with WebRTC's perfect negotiation: either side may add or take away a track at any time, and crossed offers are settled by the polite side (the smaller connection name) giving way. The page that joins sends the first offer, with a receive-only line for each kind it doesn't send, so someone with no camera or microphone still sees and hears the others. A failed connection restarts its network search. |
| `call-room.js` | `CallRoom` | One Galène call: joins with Spring's pass, sends your camera and microphone as one stream and a shared screen as another, plays everyone's sound, lists only the people Spring names, and says how the call ended. Your streams go up once Galène has added you as a user, since `protocol.js` counts streams per user. If Galène drops your camera stream, the Mic or Camera button sends it again. If it can't make a new one, the stream it would have replaced keeps going and shows as it is, and a camera you just turned on goes off again. |
| `call-lobby.js` | `CallLobby` | The preview, the Mic and Camera toggles and Join. It owns the camera and microphone until a join works. |
| `call-stage.js` | `CallStage` | Shared screens, and one cell per person: two big cells a row while the call is small, the card grid once it grows. Each person keeps one `<video>` for the whole call. Your own screen shows only as "You're sharing" with Stop sharing (playing it back would mirror the call into itself); others' have Full screen. `react(identity, reaction)` shows a reaction on a cell for `reaction_seconds`. |
| `call-controls.js` | `CallControls` | The toolbar, with the time in the call; Raise hand and the React menu only when the call's `canReact`. |
| `call-people.js` | `CallPeople` | The people list, raised hands first, and a teacher's Pause, Resume, Remove and End. |
| `call-confirm.js` | `CallConfirm` | The modal that asks before Remove or End. |
| `call-dom.js` | `CallDom` | The element shapes, all from the grammar; text goes in as text. |
| `galene-script.js` | `GaleneScript` | Loads Galène's client once: `protocol.js` from Galène 1.2.2, checked in unchanged at `assets/js/vendor/galene-protocol.js` beside its license. Only `/calls/` loads it, and only for a room whose `media` is `galene`. |
| `call-link.js` | `CallLink` | The address of a group's or DM's call. |
| `call-entry.js` | `CallEntry` | Calls' hook in Messages: the Call link, and the "call is on" line once Spring confirms it. |

## The page's states

`CallPage.start` resolves with the page; `page.state` says where it is.

| State | When | What shows |
|---|---|---|
| `unavailable` | a Flask-only site; Spring's calls off (404 `calls_disabled`), unreachable or 5xx | a callout, and Try again when Spring didn't answer |
| `no-room` | the link names no group, DM or course, or two of them | a callout and a link to Messages |
| `signed-out` | 401 | a callout and Sign in |
| `refused` | 403 `NOT_A_MEMBER`, 404 `UNKNOWN_CONTEXT`, 403 `REMOVED` | a callout |
| `lobby` | the room is open; also after a 503 for the pass, when the video server or chat socket can't be reached or refuses the pass, or when a mesh call is full (403 `ROOM_FULL`, "This call is full") | the lobby |
| `waiting` | the pass is refused with `WAITING_FOR_SUPERVISOR`, `WAITING_FOR_SECOND_ADULT` or `PAUSED`, or Spring sends you out of the call for one of them | the lobby says why and keeps the preview, with your mic and camera as you had them. Every `wait_retry_seconds` it looks at the room (`GET /api/calls/{id}`) and asks for a pass again when someone has come or gone, or after `wait_looks_per_try` looks. While the room says a teacher paused you, it looks every `pause_retry_seconds` and asks only once it stops saying so. A refused pass is a red 403 line in the browser's console, and the room's 200 isn't. |
| `ready` | connected | the toolbar, the stage and the people list |
| `ended` | you left, were removed, a teacher ended the call, or it dropped | a callout; Rejoin after leaving or a drop |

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
| `tests/calls_api.test.mjs` | routes, cookie and `X-Origin`, reasons, `Retry-After`, no answer, bad ids and identities |
| `tests/mesh_room.test.mjs` | a mesh call: joining after hello, calling those there (receive-only with no devices), answering a newcomer, signals in order, who shows and their camera and screen, mute, camera and screen changes, someone leaving, each reason Spring sends you out, heartbeats, Leave and closing the tab, speakers, crossed offers, a raised hand and its order, reactions, what a shared screen is asked for |
| `tests/call_page_mesh.test.mjs` | the page on a mesh room: no Galène client, Join through the mesh routes with the real `CallsApi`, Leave, a full call, a held or refused mesh join, leaving the page, your own screen never played back, Full screen, Raise hand and React, a classmate's raised hand, the Alt shortcuts, the timer |
| `tests/call_room.test.mjs` | joining with a pass, devices, who's listed, mute, speakers, camera and screen share, a stream Galène drops or can't take, each reason Spring sends you out, leaving, sound the browser holds back |
| `tests/call_page.test.mjs` | the whole page: each state, the lobby, the call, being paused and resumed, a mentor waiting for a teacher, a teacher's tools, the chat beside it, destroy (also while a join is on its way) |
| `tests/call_entry.test.mjs` | the Call link, the confirmed "call is on" line, faked frames |
| `tests/call_link.test.mjs` | the link addresses |
| `tests/module_classes.test.mjs` | every module exports only classes |
| `tests/system.test.mjs` | published paths, `./` imports, every string in `data/calls.yml` used, the vendored Galène client and its license |
| `tests/test_calls_page.rb` | `/calls/` and `/dm` rendered by Jekyll for each switch setting |

`tests/fake-mesh.mjs` stands in for `RTCPeerConnection` (signalling states, `negotiationneeded` once per batch while stable, as a browser fires it), Messages' chat socket and the mesh routes.

`tests/fake-galene.mjs` stands in for Galène's client, the camera and the microphone. It follows
`protocol.js`: the same callbacks in the same order, a stream that can't be closed twice, a
warning for a stream whose user it doesn't know yet, a join only with a known kind of credentials,
and nothing sent on a closed connection.
