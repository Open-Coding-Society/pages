# The stage: a call's run of show

A teacher in a call lines up who presents (teams or people, minutes each), presses Start and runs
the show from the call page, a phone or a presentation clicker. Everyone in the call sees the run of
show; the student on now gets a cue with their time; every room TV paired to the call shows who is
on, the time left and who is next, a feedback QR between slots and "That's the show" at the end.

Spring keeps the stage (`com.open.spring.mvc.calls.stage`, its `docs/calls-stage.md`): the lineup,
which slot is on, when it started and ends, Blank, the feedback gap and the finished numbers. These
pages only show it and send the teacher's changes.

## The parts

| Part | Where | Module | Who sees it |
|---|---|---|---|
| Lineup panel | the call page's Tools tab (`data/call_panels/lineup.yml`, order 60) | `call-lineup.js` (`CallLineup`) | Moderators build and run it; everyone else sees the board once there is one |
| Presenter cue | the call page's overlay (`data/call_panels/presenter-cue.yml`) | `call-presenter-cue.js` (`CallPresenterCue`) | Students: the one on now and the one up next |
| Stage band | the room TV's stage layer (`data/display_modules/stage-band.yml`, order 150) | `display-stage-band.js` (`DisplayStageBand`) | Everyone in the room |
| Feedback QR | the room TV's stage layer (`data/display_modules/feedback-qr.yml`, order 160) | `display-feedback-qr.js` (`DisplayFeedbackQr`) | Everyone in the room, for the 30 seconds after a slot with a feedback page |
| Clicker | `/calls/clicker/` (`pages/clicker.md`, words in `data/stage.yml`) | `call-clicker.js` (`CallClicker`) | Moderators; anyone else gets "Only a teacher can run the show from here." |

They share two helpers:

- `stage-model.js` (`StageModel`): the arithmetic with no page and no network. The slot clock against
  Spring's time (it counts down to 0:00, warns from 0:59 and counts over from +0:01), who is on and
  who is next, the name for a slot, moving a slot, the lineup Spring takes (labels trimmed to 60
  characters, control characters dropped, minutes 1-60) and the finished readout.
- `stage-client.js` (`StageClient`): the three routes over the page's `CallsApi`. A lineup edit is
  saved a second after the last edit, one save at a time, so Move up, Move up, a minute more is one
  save. A plain 429 waits five seconds (or Spring's `Retry-After`) and sends the newest lineup again.

`stage-qr.js` (`StageQr`) draws the two QR codes (the feedback page on the TV, the clicker's address
on the Lineup panel) with the vendored `assets/js/vendor/qrcode.js`, as one SVG path built from
elements, never from markup.

## Running a show

1. Open the call's Tools tab. Add a slot: a team or title (the capstone teams' names are offered when
   the page was handed that list), whose screen goes on the TV (the people in the call, or nobody)
   and its minutes (`calls.stage.slot-seconds`, five by default). When the call page links an event
   and is handed `/events/upcoming.json`, and that event lists `teams`, "Add 6 teams from Demo Day"
   adds them all.
2. Edit a slot with its pen button: one editor under the board moves it up or down, gives it a minute
   less or more, or removes it. The keys at an end stay focused and say why they do nothing
   (`aria-disabled`). The other rows slide into their new places; a removed slot's neighbours close
   the gap.
3. Press Start. The toolbar becomes Previous, Next, Blank the TV and +1 min. Once the show is over
   it is Previous (puts the last slot back on) and Start (runs it again). Clear sits last in the
   panel, under the clicker, away from the keys pressed all show long, and asks first.

The now row's time is the slot's clock (its edge and tint already say it is on). On the media
server its end cell says whether the presenter is being asked, is showing or said Not now. A polite
status line says who is on, then "1 minute left" and "Time's up" once each, so a screen reader never
hears the ticks.

### Keys

A presentation clicker sends PageDown and PageUp, so the Lineup panel and the clicker page both take:

| Key | Does |
|---|---|
| PageDown, → | Next; the first press starts the show |
| PageUp, ← | Previous |
| B, . | Blank the TV, or back from blank |

Keys do nothing while typing in a field, with Ctrl, Cmd or Alt held, when held down (repeat), or with
an empty lineup; the arrows only count when nothing on the page has focus, since they move inside
controls. A key pressed while another is on its way waits for that answer (one deep), so two quick
presses of Next skip a slot instead of losing the second one. Nothing animates on the device that
pressed (MOTION-DIRECTION rule 7): the TVs and the other pages turn over, not the clicker.

## The phone clicker

The Lineup panel's "Use a phone as the clicker" opens a popover with a QR code to
`/calls/clicker/?group=<id>` (`?course=<code>` for a course room, `?call=<id>` for anything else) and
a link that opens it in a new tab. Escape or a click elsewhere closes it.

The page opens the room from that address, reads the stage every two seconds (and at once when the
tab comes back), and shows who is on, who is next and the slot's time as a ring (with nobody in the
lineup, or once the show is over, just the words that say so). A phone isn't in the
call, so it has no room envelope to set its clock by: every stage answer carries Spring's
`serverTime`, and the page times the slot from that and the request's round trip, so a phone with a
wrong clock still agrees with the TV. While Spring can't be reached it says so and keeps trying, waiting
longer each time (the motion kit's `Poller`).

Three big keys (`ocs__pad`) run it: Previous, Next (Start before the show) and Blank TV. A key that
does nothing right now (Previous on the first slot, Next once the show is over) stays in place with
`aria-disabled` and sends nothing. The screen stays
on while it is open, where the browser has a wake lock. A slot added from a person with no team name is
"Presenter 2" here, as on the TV: Spring gives the clicker no names.

The page sends nothing on a Flask-only site (`site.spring: false`) or with calls off; an address
that names no call shows a link back to Calls; someone who can't run the show gets one stage read and
the teacher-only line, no keys.

## The room TV

The TV's copy of the stage (the feed's `stage` section) has team labels and places only, never a
person's name, whether or not a supervisor is in the call.

- **On Galène**, a slot with a person asks them through the room's one ask path (room-tv's consent
  panel): their screen reaches the TV only after they tap Show it, and Next, Blank, Clear or the call
  ending takes it off again. While it shows, the band is a readout under the screen: Now, Time left
  and Next, with the slot's bar.
- **Under the mesh**, nobody is asked. The TV shows the team's card, the timer and Up next, and the
  Lineup panel says so once (`mesh_note`). No Galène words reach a TV.
- A presenter change waits for the synced beat (`startsAt`), so every TV in the room turns over at
  once. The countdown turns over like a departure board in its last ten seconds: only the digits
  that change, so the tens digit turns only when it changes.
- After a slot with a feedback page (`topic`), the TVs show "Tell Team Comet what you think" with a
  QR for 30 seconds (it rises in at the beat); Next during the gap starts the waiting slot at once. With
  `calls.stage.feedback-audience=GUESTS` the QR opens `/review` on that page, which takes a guest's
  name and comment while a teacher has the Guest Window open.
- After the last slot (and its QR), "That's the show": slots run, minutes planned and taken, over or
  under, on the same panel as the slot cards, so the last card turns over into it. Spring drops it
  after 60 seconds and the TV goes back to its board.

## When Spring restarts

The stage lives in Spring's memory. If Spring restarts mid-show, the Lineup panel notices its stage
went without anyone pressing Clear and offers "Put it back", which saves the lineup it had.

## Settings

Spring's, read by these pages from `GET /api/calls/settings`:

| Setting | Default | Pages read it as | What it does |
|---|---|---|---|
| `calls.stage.slot-seconds` | `300` | `stage.slot-seconds` | A slot's length when none is given; the add form's starting minutes |
| `calls.stage.max-lineup` | `40` | `stage.max-lineup` | The longest lineup; longer is `LINEUP_TOO_LONG` |
| `calls.stage.feedback-audience` | `SIGNED_IN` | `stage.feedback-guests` (true for `GUESTS`) | Who the feedback QR is for: signed-in students on the presenter's page, or guests through `/review` |

## Safety

- Only moderators change the stage. Spring checks it on every route (403 `NOT_A_MODERATOR`), and the
  pages show no controls to anyone else.
- Every label, typed team name and name is set as text (`textContent`), never parsed as markup. The
  tests put a script tag in each one.
- A presenter's screen goes on the TV only after their own Allow, and never under the mesh.
- Nothing records or transcribes, and the cue makes no sound.

## Tests

```
node --test _projects/systems/calls/tests/stage_model.test.mjs \
  _projects/systems/calls/tests/stage_client.test.mjs \
  _projects/systems/calls/tests/call_lineup.test.mjs \
  _projects/systems/calls/tests/call_presenter_cue.test.mjs \
  _projects/systems/calls/tests/call_clicker.test.mjs \
  _projects/systems/calls/tests/display_stage_band.test.mjs \
  _projects/systems/calls/tests/display_feedback_qr.test.mjs
```

`call_lineup` and `call_clicker` run the real modules on the Messages fake DOM against a fake Spring
that answers like `CallStageService` (no-op Next once finished, Previous from the end puts the last
slot back). `stage-helpers.mjs` holds the shared fakes.
