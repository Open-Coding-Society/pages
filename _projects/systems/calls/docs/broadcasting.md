# Broadcasts and the student TV station

A teacher puts an announcement card, their screen, their camera or an encoder (OBS) on the school's paired
room TVs from one console, `/calls/broadcasts/`. Every chosen TV wipes the broadcast in on the same beat,
and wipes it back up to the room's board when it ends. Students can ask for a segment of their own from
their group's call (the student TV station); nothing of theirs goes on until a teacher approves it. Spring's
side is `mvc/calls/broadcast` in the Spring repo, described in its `docs/calls-broadcasts.md`.

## Where it is

| Entry | File | Who sees it |
|---|---|---|
| Calls home card **Broadcasts** | `data/calls_home/broadcasts.yml` | Moderators, when `broadcasts.enabled` is on |
| The console, `/calls/broadcasts/` | `pages/broadcasts.md`, `js/broadcast-console.js` | Teachers and admins (Spring checks again) |
| The calls sidebar's Broadcasts tab | `pages/broadcasts.md` (`active_tab: calls-broadcasts`) | Staff, beside every other Calls tool |
| The station panel in a group's call | `data/call_panels/station.yml`, `js/station-request.js` | Students in a `GROUP` call, when `broadcasts.station-enabled` is on |
| The takeover layer on a room TV | `data/display_modules/takeover.yml`, `js/display-takeover.js` | Every paired TV a broadcast is sent to |

The console links to **Your screens** (`/calls/screens/`) and, with none paired, to **Pair a screen**. The
station's waiting segments are approved or declined in the console's Student TV station card.

## How a broadcast goes

1. **Source.** A card (a title and one line) works on every call setup. A screen or a camera is captured in
   the teacher's browser before Go live, so the 16:9 preview shows exactly what the TVs will. An encoder
   shows its WHIP address and a key the teacher reveals on purpose; the key is never logged or put in a link.
2. **Screens.** The console lists every paired screen by room, each with its state from its last poll
   (online, or offline since a time). **All online** picks every online screen; **Clear** picks none.
3. **Go live.** Spring answers with `startsAt` (6.5 s ahead) and `cancelUntil` (`startsAt` − 2 s). The
   console counts **On air in 6** on a ring that empties to `startsAt` (`ocs__countdown--ring`), with
   **Cancel** until `cancelUntil`, then only **End broadcast**. The count reads Spring's clock through
   `SyncedBeat.offset(serverTime, receivedAt)`, so it lands with the TVs however far this laptop's clock drifts.
4. **The beat.** Each TV polls once more at `pollAgainAt` (`startsAt` − 1 s): a broadcast cancelled before
   then is no longer in its feed, so no TV wipes in. On the beat the takeover layer wipes down
   (MOTION-DIRECTION 5.3). A TV that first hears of a broadcast more than a second late fades it in instead
   (`data-late`). The console flips to **On air**, with the time on air by the page title, and lists each
   screen as starting or showing.
5. **The end.** **End broadcast**, its time running out (`max-minutes`), its source going (the console
   closed or the share stopped, after `source-grace-seconds`), or Spring restarting all end it. The console
   flips the pill to **Off air**, says in a toast how many screens showed it, and is ready again; every TV
   wipes back up to its board.

**Live now** lists everything else on air at the school with whose it is (Teacher broadcast, Student TV or
yours, never a name) and the rooms it is on; any teacher can end any of them from there. **Ended** lists the
last six that ended, when, how many screens showed each and whose it was.

## The student TV station

In a group's call, a student picks a card or their screen, a title (and a card's line), 1, 2, 3, 5 or 10
minutes up to `station-max-minutes`, and all school screens or their classes' screens, and presses **Ask a
teacher**. The
panel then follows the request: waiting, approved, on air, declined, off the TVs. **Take it back** cancels
it at any point.

- Nothing goes on the TVs until a teacher approves it in the console. A screen segment also needs the
  release box ticked when it is approved, the same box as the console's own media sources.
- A student's screen goes only when the student presses **Share my screen** after approval. It is sent over
  the call's own share-only connection (`openShareOnly`) with the segment's pass, and the browser's
  **Stop sharing** takes the segment off the TVs, so no TV keeps a frozen picture.
- While a screen segment is on, the panel keeps asking about it, even in a hidden tab: those questions are
  what keep it on air.
- The band on the TVs says **Student TV**, never the student's name (MASTER-PLAN rule 6).

## Both transports

| Source | Galène | Mesh (Akhil's WebRTC calls) |
|---|---|---|
| Card | Yes: it rides the TVs' feed | Yes, the same way |
| Screen, camera | Yes: sent into the broadcast's own Galène group, `ocs/tv-<id>`, with a present pass only its owner gets; each TV joins it with a watch pass | No. The console's source card says it needs the school's media server, and Spring refuses it |
| Encoder | Only when `calls.broadcasts.ingest-group` names a Galène group for WHIP | No |
| Station card | Yes | Yes |
| Station screen | Yes | No: the choice says it needs the school's media server |

## Settings (Spring, all off or safe by default)

| Setting | Default | What it does |
|---|---|---|
| `calls.broadcasts.enabled` | `false` | The console, the Calls home card and the TVs' takeover |
| `calls.broadcasts.station-enabled` | `false` | The student TV station (needs `enabled` too) |
| `calls.broadcasts.max-live` | `4` | The most broadcasts on air at once at the school |
| `calls.broadcasts.max-minutes` | `60` | A broadcast ends on its own after this long |
| `calls.broadcasts.station-max-minutes` | `10` | The longest station segment a student can ask for |
| `calls.broadcasts.ingest-group` | empty | The Galène group an encoder sends to over WHIP; empty turns encoders off |
| `calls.broadcasts.title-length`, `card-length` | `40`, `90` | The longest title and card line, so they read across a room |
| `calls.broadcasts.source-grace-seconds` | `30` | A screen, camera or encoder broadcast ends this long after its source stops |

The pages read `broadcasts.enabled` and `broadcasts.station-enabled` from `GET /api/calls/settings`, and
members also get the three numbers the station panel counts and offers minutes with. A broadcast goes only to
paired screens, so pairing (`calls.display.pairing-enabled`) must be on too.

On a site without Spring (`site.spring: false`) or with calls off, `/calls/broadcasts/` says so and loads no
script, so it sends no request. It uses the plain `opencs` layout because `opencsplus` asks Spring who is
signed in on every page.

## Modules

| Module | Class | What it does |
|---|---|---|
| `broadcast-model.js` | `BroadcastModel` | No DOM: which sources work on this setup, whether Go live is ready and why not, the countdown, Cancel's window, each screen's state, the Live now line, a station request's state and line |
| `broadcast-sources.js` | `BroadcastSources`, `BroadcastSender`, `EncoderKey` | Capturing and stopping a screen or camera, sending it with the present pass, the encoder's masked key |
| `broadcast-console.js` | `BroadcastConsole` | The console page: source, content and preview, screens, Go live with the countdown and Cancel, On air and End, Live now, the station desk and Ended |
| `broadcast-requests.js` | `BroadcastRequests` | The console's Student TV station card: waiting segments with Approve and Decline |
| `display-takeover.js` | `DisplayTakeover`, `BroadcastReceiver` | The TV's takeover layer: builds the card or connects the picture before the beat, wipes in on it, hands the screen back when it ends, says when the TV can't play sound |
| `station-request.js` | `StationRequest` | The station panel in a group's call |

Words are data, never code: `data/broadcasts.yml` (the console), `data/call_panels/station.yml` (the
station), `data/display_modules/takeover.yml` (the TV band, the same words as the console's preview) and the
reasons `BAD_BROADCAST`, `BROADCASTS_OFF`, `BROADCAST_NOT_FOUND`, `INGEST_OFF`, `NOT_YOURS`, `NO_SCREENS`,
`RELEASES_REQUIRED`, `SCREEN_NOT_FOUND` and `TOO_MANY_BROADCASTS` in `data/reasons/`.

## Grammar

Everything is the `ocs__` grammar: `ocs__hub-grid` and `ocs__hub-card` for sources and screens,
`ocs__split` for the editor beside its preview, `ocs__countdown--ring`, `ocs__status-pill--live`,
`ocs__clock`, `ocs__board` for each screen's state, `ocs__takeover-bar` and `ocs__takeover-card` for the
band and the card, and `Flap` for the band's words. The preview's frame (`ocs__screen-preview` and
`ocs__screen--preview`) and the late fade (`[data-late]`) are asked of the grammar's owner; until they land
the preview shows as a plain screen and a late TV wipes in.

## Tests

- `tests/broadcast_model.test.mjs`, `tests/broadcast_sources.test.mjs`, `tests/broadcast_console.test.mjs`,
  `tests/display_takeover.test.mjs`, `tests/station_request.test.mjs` on the Messages fake DOM, the fake
  Galène and a scripted Spring.
- `tests/broadcast_words.test.mjs`: every word the modules read is in its file, and every word in the files
  is read.
- `tests/test_broadcast_pages.rb`: the page's layout, sidebar tab and Flask-only branch.
