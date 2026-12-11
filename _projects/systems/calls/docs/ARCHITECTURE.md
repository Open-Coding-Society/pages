# Calls architecture

How `/calls/` and the room display (`/calls/display/`) fit together: which module does what, the
states each page goes through, and what each test covers. The Spring side is `mvc/calls` in the Spring repo (its `docs/calls-architecture.md`).

## Modules

Each module exports one class (two in `calls-api.js`). Helpers are static, used like Java's `Math`
(`CallModel.format(...)`); anything with state or UI is made with `new`. Modules import each other
with `./` only. The page script imports `config.js`, `rich-text.js` and Messages'
`conversation-embed.js` with `{{ site.baseurl }}` and hands them in.

| Module | Class | What it does |
|---|---|---|
| `call-page.js` | `CallPage` | Starts the page: reads the link, opens the room, runs the lobby, gets a pass, then the call, the people and the chat that keeps the call's record (the room's `chat`). Goes back to the lobby when Spring sends you out to wait. |
| `calls-api.js` | `CallsApi`, `CallsApiError` | Spring's `/api/calls` routes, with the sign-in cookie and `X-Origin`: a room, a pass, a room display's pass (`display`), and a teacher's Pause, Resume, Remove, End, and Show and Hide on the room display. A refusal keeps Spring's `{"reason"}` and `Retry-After`. |
| `call-model.js` | `CallModel` | Pure helpers: the room a link names, the words for each reason, initials, role labels, names, the order people show in. |
| `call-room.js` | `CallRoom` | One Galène call: joins with Spring's pass, sends your camera and microphone as one stream and a shared screen as another, plays everyone's sound, lists only the people Spring names, and says how the call ended. Your streams go up once Galène has added you as a user, since `protocol.js` counts streams per user. If Galène drops your camera stream, the Mic or Camera button sends it again. If it can't make a new one, the stream it would have replaced keeps going and shows as it is, and a camera you just turned on goes off again. |
| `call-lobby.js` | `CallLobby` | The preview, the Mic and Camera toggles and Join. It owns the camera and microphone until a join works. |
| `call-stage.js` | `CallStage` | Shared screens, and one cell per person: two big cells a row while the call is small, the card grid once it grows. Each person keeps one `<video>` for the whole call. A share on the room display says so, and a teacher gets Show on room display on each share. |
| `call-controls.js` | `CallControls` | The toolbar. |
| `call-people.js` | `CallPeople` | The people list, and a teacher's Pause, Resume, Remove, End and Open room display. |
| `call-confirm.js` | `CallConfirm` | The modal that asks before Remove or End. |
| `call-dom.js` | `CallDom` | The element shapes, all from the grammar; text goes in as text. |
| `galene-script.js` | `GaleneScript` | Loads Galène's client once: `protocol.js` from Galène 1.2.2, checked in unchanged at `assets/js/vendor/galene-protocol.js` beside its license. Only `/calls/` loads it. |
| `call-link.js` | `CallLink` | The address of a group's, DM's or course's call, and of a group's or course's room display. |
| `call-display.js` | `CallDisplay` | The room display: opens the room, gets the display's pass, shows the share a teacher picked or the room's name and Coming up, Full screen, and asks again after the call ends or drops. |
| `call-watch.js` | `CallWatch` | The display's Galène connection: joins with the watch-only pass, asks only for shared screens, sends nothing, and says whose share Spring marks `onDisplay`. |
| `call-entry.js` | `CallEntry` | Calls' hook in Messages: the Call link, the "call is on" line once Spring confirms it, and `notes` for the call's lines in the chat. |
| `call-record.js` | `CallRecord` | Reads a call's start or end as Spring writes it into the chat (`[[call:…]]`); anything malformed is no record. |
| `call-notes.js` | `CallNotes` | Draws those lines for Messages' log: who started the call and when, with Join while it's on; when it ended, how long it ran and who was in it, with role labels. |

## The page's states

`CallPage.start` resolves with the page; `page.state` says where it is.

| State | When | What shows |
|---|---|---|
| `unavailable` | a Flask-only site; Spring's calls off (404 `calls_disabled`), unreachable or 5xx | a callout, and Try again when Spring didn't answer |
| `no-room` | the link names no group, DM or course, or two of them | a callout and a link to Messages |
| `signed-out` | 401 | a callout and Sign in |
| `refused` | 403 `NOT_A_MEMBER`, 404 `UNKNOWN_CONTEXT`, 403 `REMOVED` | a callout |
| `lobby` | the room is open; also after a 503 for the pass, or when Galène can't be reached or refuses the pass | the lobby |
| `waiting` | the pass is refused with `WAITING_FOR_SUPERVISOR`, `WAITING_FOR_SECOND_ADULT` or `PAUSED`, or Spring sends you out of the call for one of them | the lobby says why and keeps the preview, with your mic and camera as you had them. Every `wait_retry_seconds` it looks at the room (`GET /api/calls/{id}`) and asks for a pass again when someone has come or gone, or after `wait_looks_per_try` looks. While the room says a teacher paused you, it looks every `pause_retry_seconds` and asks only once it stops saying so. A refused pass is a red 403 line in the browser's console, and the room's 200 isn't. |
| `ready` | connected | the toolbar, the stage and the people list |
| `ended` | you left, were removed, a teacher ended the call, or it dropped | a callout; Rejoin after leaving or a drop |

The chat beside the call opens with the lobby and stays when the call ends. It is the chat Spring
keeps the call's record in, which the room names (`chat`): the group's, the DM's, or a course's
class group's. A Spring that doesn't name one gets a group's or DM's own chat, and a course with
no class group has none. Its call lines offer no Join, since you are on that call.

## The room display

`CallDisplay.start` resolves with the display; `display.state` says where it is. A display that
stops asks again by itself only when waiting can change the answer.

| State | When | What shows |
|---|---|---|
| `unavailable` | a Flask-only site | a callout |
| `no-room` | the link names no group or course, two places, or a DM | a callout |
| `signed-out` | 401 | a callout and Sign in |
| `refused` | 403 `NOT_A_MODERATOR` (only a teacher gets a display's pass), 403 `NOT_A_MEMBER`, 404 | a callout |
| `waiting` | Spring or Galène didn't answer, Galène refused the pass, the call ended (`ENDED`), Spring asked the display to come again (`REJOIN`, after Spring restarts) or the connection dropped | the room's name, why, and Coming up; it asks again after `display_retry_seconds` |
| `watching` | connected | the share a teacher picked, full height in `ocs__screen-fill` with a pill saying whose it is; with none, the room's name, "Nothing is on the display" and Coming up |

Spring makes the display's pass with no permissions, Galène's lowest level: it can join and
receive, but an offer needs "present" and a chat message "message". `CallWatch` asks Galène for
the `screenshare` label only, so cameras never reach it, and it shows a share only while Spring's
room people mark that person `onDisplay`. Spring sets that when a teacher presses Show on room
display (`POST /api/calls/{id}/participants/{identity}/show`, `hide` to take it off); there is
one pick per call, kept while that person reloads, and it ends with the call. The display's
`<video>` starts muted, since a page may only autoplay that way; Full screen's click unmutes it.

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

CallEntry's `notes` is a `CallNotes`, which `messages-page.js` hands to the log (`createThread`'s
`notes`). For each message the log asks `notes.draw(message, { name, log })`; a call's start or end
comes back as the parts of one line, which the log shows like a pin's, with no buttons. A start's
Join carries `data-call-join` with the room's id, and a later line for the same room takes it off,
in that log only. Without notes, the log shows nothing for a call's line
(`Conversation.isCallRecord`), so its marker never shows as text.

## Tests

| File | Covers |
|---|---|
| `tests/call_model.test.mjs` | links, purposes, placeholders, reasons, initials, role labels, names, order |
| `tests/calls_api.test.mjs` | routes, cookie and `X-Origin`, reasons, `Retry-After`, no answer, bad ids and identities |
| `tests/call_room.test.mjs` | joining with a pass, devices, who's listed, mute, speakers, camera and screen share, a stream Galène drops or can't take, each reason Spring sends you out, leaving, sound the browser holds back |
| `tests/call_page.test.mjs` | the whole page: each state, the lobby, the call, being paused and resumed, a mentor waiting for a teacher, a teacher's tools (the room display's pick and link too), the chat beside it, destroy (also while a join is on its way) |
| `tests/call_watch.test.mjs` | the display's connection: its pass, asking only for shared screens and sending nothing else, nothing shown before a pick, the pick moving and ending, a camera never shown, why it was sent out |
| `tests/call_display.test.mjs` | the room display: each state, who may open it, the picked share and Coming up, Full screen and sound, asking again after the call ends or drops, destroy |
| `tests/call_entry.test.mjs` | the Call link, the confirmed "call is on" line, faked frames, the notes it hands Messages |
| `tests/call_record.test.mjs` | Spring's markers read back, names with every character the marker uses, malformed records |
| `tests/call_notes.test.mjs` | the start and end lines, durations, role labels, people left out, Join only on a call still on, names as text |
| `tests/call_link.test.mjs` | the link addresses, the room display's too |
| `tests/module_classes.test.mjs` | every module exports only classes |
| `tests/system.test.mjs` | published paths, `./` imports, every string in `data/calls.yml` used, the vendored Galène client and its license |
| `tests/test_calls_page.rb` | `/calls/`, `/calls/display/` (with Courses' Coming up bar) and `/dm` rendered by Jekyll for each switch setting |

`tests/fake-galene.mjs` stands in for Galène's client, the camera and the microphone. It follows
`protocol.js`: the same callbacks in the same order, a stream that can't be closed twice, a
warning for a stream whose user it doesn't know yet, a join only with a known kind of credentials,
and nothing sent on a closed connection.
