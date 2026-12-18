# The room TV

The room TV is a classroom screen that shows a call's shared screens to the room, like a Ditto
receiver. A teacher pairs it once a day from their phone with the code on the TV, so nobody signs in
on the TV. Between calls it shows the room's board: the time, the call's state and what's coming up.
A student's screen goes on it only after they tap **Show it**, every time. Spring's side is in its
`docs/calls-screens.md` (pairing and the feed), `docs/calls-lap-screen.md` and
`docs/calls-room-device.md`.

## Pages

| Address | Layout | What it is |
|---|---|---|
| `/calls/display/` | `projects/calls/screen` | The TV itself: a paired TV, or a teacher's laptop on the projector with `?group=<id>` or `?course=<code>` |
| `/calls/display/claim/` | `projects/calls/screen` | Pair a room TV: type the TV's code (or open the link its QR code gives), pick the room, name it |
| `/calls/screens/` | the site's layout, Calls sidebar | Screens you paired: each TV's room, when it stops and how it is; its name opens Renew, Change and Unpair |
| `/calls/lap/` | `projects/calls/screen` | Every laptop is the screen: the room TV's shown screens on a student's own laptop |

Every page works on a Flask-only site (`spring: false`) and with calls off (`calls.enabled: false`):
it says calls are off, loads no script and asks nothing of Spring (`tests/test_display_pages.rb`). The
page titles are `h2`. The words are all in `data/display.yml` (`site.data.projects.calls.display`);
each TV layer's own words are in its `data/display_modules/<id>.yml`, each call panel's in its
`data/call_panels/<id>.yml`.

## The TV page

`DisplayPage.start` picks where the TV's facts come from:

- **A paired TV** (`PairedSource` in `display-source.js`): no login. It asks Spring for a code, keeps
  its key in its own storage (never in a URL), polls `POST /api/calls/displays/pass` until a teacher
  types the code, then polls the feed every `calls.feed.min-poll-seconds` with up to half a second of
  jitter (the kit's `Poller`). Each poll reports the TV's status (`showing`, `starting`, `idle`),
  whether a picture couldn't play (`soundBlocked`) and the page's version, so `/calls/screens/` can
  say how each TV is.
- **A teacher's laptop** (`SessionSource`): `?group=` or `?course=` on a signed-in teacher's page
  opens the room's display through the teacher's own session, with no pairing.

The page then mounts the room's layers through the kit's `CallDisplayHost`, one module per
`data/display_modules/*.yml`, and mounts them again only when the media or a watched setting changes
(the new layers mount before the old ones go, so the TV never flashes empty).

What the room should know whatever it is looking at comes from `DisplayHealth` (`display-health.js`)
and is drawn inside the layer that has the screen, because a layer is a whole screen and a room screen
never shows a toast: Reconnecting… is a warning pill in the corner (beside the call's pill on the board,
beside the room's name over the shared screens) while the feed is lost, and "This room's camera and mic
are in the call" is the live banner across the top while the room device sends. The banner stays the
same element while it lasts, so it drops in once, and leaves with the motion kit's leave.

| Layer | Module | What it shows |
|---|---|---|
| `scheduled` | `DisplayPairing` (`display-pairing.js`) | While unpaired: the code as flap cells, a QR code to `/calls/display/claim/#code=…` (the code stays out of the server's logs), and when the code changes. When the claim lands the code flaps out and the room's name flaps in for 2 s. No view transition on a TV |
| `signage` | `DisplaySignage` (`display-signage.js`) | The idle board: the clock in the school's time zone, the call's state (on, with how many are in it; ended, with its length), and Coming up: the room's events from `/events/upcoming.json`, matched by the room's group id or course, never by name, and only team names. Without that file, "Nothing scheduled" |
| `stage` | `DisplayShown` (`display-shown.js`, Galène only) | The shown screens, up to four, each with its person's name only while a teacher is in the call. It joins the room's screen subgroup with a watch-only pass and asks only for screens. A screen taken off loses its picture in the same frame, then its frame fades |
| `overlay` | `RoomDeviceJoin` (`room-device-join.js`, Galène only, when `room-device.enabled`) | Nothing drawn: while the room is live it asks for the room device's pass (`roomPass` in the TV's `/displays/pass?join=1` answer; Spring gives it only while a teacher turned the room device on for this TV and a supervisor is in the call), joins as the room with the TV's camera and microphone, plays the call's sound, and leaves when the call stops or Spring sends it out. Asks again every 15 seconds while it has no pass. Under mesh the TV has no route to join by yet. |

### The TV's states

| State | What the TV shows |
|---|---|
| Connecting | the site's name, the clock and Connecting… |
| OCS out of reach while it needs a code | "Can't reach OCS. Trying again in 15 seconds." Until Spring says which media it runs, the TV mounts its layers as mesh (no stage), the way `CallSettings.none()` reads an unknown site |
| Pairing off (`calls.display.pairing-enabled=false`) | the clock and "This screen isn't paired yet". It asks for no code |
| Waiting to be paired | the pairing code, its QR code and when it changes |
| Pairing ended (the end of the school day, or unpaired) | "Pairing ended at 4:00 PM" for 60 s, then a new code |
| Paired, no call | the room's board |
| Paired, call on, nobody shown | the board, with the call on and how many are in it |
| Screens shown (Galène) | the shown screens over the board |
| Under mesh | only the board. A mesh call has no screen subgroup; the teacher's panel says why, never the TV |
| Room device sending | the live banner across the top of the board or the shared screens: "This room's camera and mic are in the call" |
| Feed lost | the last board or screens, with Reconnecting… beside the call's pill (and when the board was last updated), never a blank TV |
| A teacher's laptop not allowed | "Only a teacher can show this room's TV.", or Sign in |

A TV left on all day: the page reloads itself at 03:45 in the school's time zone (Spring sends the
instant in the feed's `tv` section), keeps the screen awake with a wake lock (asked again when the tab
comes back), and the remote's OK button (Enter) puts it full screen. The motion kit's probe
(`Motion.probe()`, MOTION 9.4) runs once a day 2 s after load, so a slow TV stick gets the lite motion.

## Claim a Screen

`/calls/display/claim/` (`CallClaim` in `call-claim.js`): a teacher types the six-character code (or
opens the TV's QR link, which fills it in and takes it out of the address bar), picks the room (Classes
first, then Teams; one room is picked for them), names the TV and pairs it. Keep paired is **Today**
(`calls.display.keep-paired-options=TODAY`): a pairing never passes 12 hours and ends at the night's
clean-up. On success the button says Paired, the phone buzzes once, and the form becomes the line
"The TV in front of you now shows {room} until {time}." with Screens you paired and Go to the call. A
bad code, a name that can't be used, too many tries and Spring being away each get one plain line on
the field, which takes the focus.

## Screens you paired

`/calls/screens/` (`CallScreens` in `call-screens.js`) lists the teacher's paired TVs (every TV for
an admin) as an `ocs__board`: "Expires 4:00 PM", the TV's name, its room, and how it is (Showing,
Starting, On, Offline since…, Not seen yet, Sound blocked). A row keeps to the board's four cells at
every width, so the TV's name is a link (`a.ocs__board-what`, the board's form for a row that opens
something) to its dialog, the grammar's `ocs__modal`: **Renew** gives it a new day, **Change** renames
it or moves it to another room, **Unpair** asks first and sends the TV back to its code, and **Close**
or Escape puts it away. When Spring's `calls.room-device.enabled` is on, the dialog also has **Room
joins the call** (`RoomDeviceToggle` in `room-device.js`). Buttons in the row's end cell would take the
name's width away (the board sizes its end column to fit what is in it), and a menu can't open over the
rows under it (each row is its own layer).

## In the call

| Registry file | Module | Who sees it | What it does |
|---|---|---|---|
| `call_panels/room-screen.yml` (aside) | `RoomScreenPanel` | moderators, group and course rooms | Room TV: the TVs paired with this room and how each is, who is on the TV or being asked (with Take off), Pair a TV; under mesh, "Showing screens on the room TV needs the school's media server" |
| `call_panels/consent.yml` (overlay) | `ConsentPanel` | students | The ask: "The teacher wants to show your screen on the room TV" (and "and classmates' laptops" while the lap screen is open) with Not now and Show it. While shown: "You're on the room TV · Take my screen off". Not now and taking it off both say "Your screen stays private". The ask never takes the focus; a hidden tab's title says the teacher is asking |
| `call_panels/lap.yml` (aside, Galène) | `LapPanel` (`lap-screen.js`) | moderators | Lap screen: open or close it on the class's laptops, how many watch, and the link to share |
| `call_panels/room-device.yml` (header) | `RoomDeviceBanner` | everyone, when `room-device.enabled` | "This room's camera and mic are in the call" while the room device sends |
| `person_actions/show-on-tv.yml` (Galène) | `ShowOnTvAction` | moderators | In a person's Manage menu: Show on the room TV, Stop asking, Take off the room TV |
| `person_badges/room-device.yml` | `RoomDeviceBadge` | everyone | Room device, beside the room's own tile |
| `calls_home/screens.yml` | | moderators | The Screens card in Calls home and the staff sidebar |

## Every laptop is the screen

`/calls/lap/?group=<id>` or `?course=<code>` (`LapScreen`): the same stage layer as the TV, on a
laptop, with a watch pass from `POST /api/calls/{id}/watch`. Staff may always watch; students only when
Spring's `calls.watch.students-allowed` is on and the teacher opened it from the call's Lap screen
panel. It says plainly when the call hasn't started, the lap screen is closed, nothing is shown, the
room isn't theirs, or the school has no media server (mesh). The page's `<main>` is the screen
(`ocs__screen ocs__screen--compact`), so the panes are as big as the window: `DisplayShown` draws its
header (the room's name, or "Lap screen" until the feed names it) and panes on it, and that line sits
between them. A screen inside the page's 900px column would make each pane tall and narrow.

## Tests

```bash
node --test _projects/systems/calls/tests/display_*.test.mjs _projects/systems/calls/tests/call_claim.test.mjs \
  _projects/systems/calls/tests/call_screens.test.mjs _projects/systems/calls/tests/panel_room_screen.test.mjs \
  _projects/systems/calls/tests/panel_consent.test.mjs _projects/systems/calls/tests/lap_screen.test.mjs \
  _projects/systems/calls/tests/room_device.test.mjs _projects/systems/calls/tests/person_action_show_on_tv.test.mjs \
  _projects/systems/calls/tests/person_badge_room_device.test.mjs
LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 bundle exec ruby _projects/systems/calls/tests/test_display_pages.rb
```

The module tests run the real modules on Messages' fake DOM (`tests/room-tv-harness.mjs` gives them a
clock, storage, a fake Spring and a fake feed). Room names, TV names, event titles and team names are
checked to render as text.

### A TV that reloads

A TV reloaded within a feed interval of its last poll waits out the rest of the interval before its first feed poll (the page remembers when the last one went out in `localStorage`, `ocs-display-last-poll:feed`). If Spring still answers 429, the TV waits out `Retry-After` quietly: the last board stays and no "Reconnecting…" shows.
