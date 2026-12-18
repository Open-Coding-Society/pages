# GitHub showcase

Three things a capstone team's GitHub repo shows in OCS. They read the repo the team saved in its
room's Advice section, through Spring's GitHub kit (Spring's `docs/github.md` and
`docs/github-showcase.md` have the routes, the settings and the tables). Spring never fetches a
team's site; everything comes from GitHub's own fields.

| Part | Where it shows | Needs |
| --- | --- | --- |
| Ship moments | the team's call (laptops), the room's TV, the class TV's team lights, the minutes | `githubShip` |
| Ready for Night at the Museum | the team room's Repo tab (or its own Ready tab), the pulse wall's cards | `githubReady` |
| Built in public | a slide on the class TV, under the team room's Ready checklist | `githubTimelapse` |

The three switches come from `GET /api/calls/settings` (`features`). `githubShip` is on only when
the server has a GitHub token (`GITHUB_API_TOKEN`), because it watches GitHub while a call is live;
the other two need only the kit. On a Flask-only site (`spring: false`) none of it loads and nothing
asks Spring anything.

## Ship moments

While a team's call is live, Spring watches its repo (with ETags, every `calls.github.watch-seconds`)
and puts what happened in the room state's `ship` section: a merged pull request, commits pushed to
the default branch, or checks that turned red or green again. Two merges inside 20 seconds arrive as
one moment ("2 pull requests merged"); a call gets at most one moment every 20 seconds.

- Laptops: `data/call_panels/ship.yml` and `js/call-ship.js` (`CallShip`, the stage slot, order 5,
  group calls only). An `ocs__banner` rises at the top of the stage with the event's words
  ("Merged · #42 · Split the login form"), its accent edge grows, the pull request's number flaps
  once, it holds `calls.github.ship-hold-seconds` (pointing at it or focusing it holds it longer)
  and leaves. A single merge has Open on GitHub. Checks that went red are a plain warning banner,
  with no edge. Someone who joins late sees nothing old, and while nothing is showing the panel takes
  no room on the stage.
- The room's TV: `data/display_modules/ship.yml` and `js/display-ship.js` (`DisplayShip`, the overlay
  layer, order 30) play the same banner at room scale when the TV shows that team's call. It never
  takes a layer of its own and has no link and no sound.
- The class TV: the team lights board (`js/display-pulse.js`) flaps that team's row to
  "SHIPPED · #42" for `calls.github.ship-row-seconds`, the board's now edge travels to it, then the
  row flaps back. Only that row changes; it never takes the alert layer. The words are the board's
  `shipped` text in `data/display_modules/pulse.yml`.
- The minutes: the mentor hour's "End and post minutes" (calls' `js/call-minutes.js`) ends with
  "Shipped during this call" lines, oldest first (the agenda's `shipped_*` words).

The TV never names anyone: team names, pull request numbers and titles, and counts only. Every title
is set as text. The motion follows MOTION-DIRECTION 5.10 and stays under 600 ms; with reduced motion
the banner appears and goes without moving and the row changes without a flap. A sound plays only
on a laptop that turned sounds on, and only if the motion kit has a `ship` cue.

## Ready for Night at the Museum

`data/team_room_sections/ready.yml` and `js/team-ready.js` (`TeamReady`, a tab, order 75). In a room
with github-loop's Repo tab it sits at the end of that tab, in the place `TeamRepo.host(groupId)` gives
it, under its own heading, and its own Ready tab steps aside; a room without a Repo tab (or one whose
module doesn't load) keeps the Ready tab. It asks for the Repo tab's module only when the room's
registry lists a Repo tab. It reads `GET /api/github/ready/{groupId}` when it first comes into view,
again when it comes back into view a minute later, and on Check again. It shows "Ready 4 of 6" with
an `ocs__progress` and one row per check with what to do on GitHub:

| Check | Ready when |
| --- | --- |
| README | the repo has one |
| Description | the repo's About has one |
| Website | About links a site, or GitHub Pages is on |
| Checks | the default branch's checks pass (or it has none) |
| Recent push | something was pushed in the last `capstone.ready.stale-days` |
| Pull requests | none has been open longer than `capstone.ready.pr-days` |

The first row to fix carries the board's now edge. No repo saved yet, a private repo, a repo GitHub
can't find and a busy GitHub each have their own line; when GitHub is busy and Spring has a last
check, the rows show it with its time. Staff see one line when live ship moments are off, saying they
need the server's GitHub token; students see nothing missing.

The pulse wall (`js/pulse-wall.js`, words in `data/github_showcase.yml`) shows staff each team's
score on its card ("Ready 4/6"), read one team at a time when the wall opens and every ten minutes
after, never on the lights' 15-second reads.

## Built in public

A signage slide per team on a course room's TV: the team's name, its commits week by week since
`capstone.timelapse.since` (blank means August 1 of the school year), and its totals ("412 commits",
"38 pull requests merged"). `data/display_modules/timelapse.yml`, `js/display-timelapse.js` and
`js/timelapse-model.js` (`DisplayTimelapse`, the scheduled layer, order 15). Its slide lies over
whatever board the layer shows, the pulse board or the event schedule, for its turn.

It is off until a teacher turns it on for a course: the pulse wall's "Built in public on the CSA TV"
switch (`/capstone/pulse/?course=CSA`, `PUT /api/github/timelapse/course/{course}`). Then the TV
shows the board for `board_seconds` and a team's slide for `slide_seconds`, on the server's clock,
so every TV in the room turns together. The slide comes in over the board, then the bars land left
to right in one move under a second, the totals flap once, and the slide holds still: no loop, no
names, no avatars. A team with no commits is skipped. The team room shows the same chart under Ready.

## Tests

```sh
node --test _projects/systems/capstone/tests/ship_model.test.mjs _projects/systems/capstone/tests/call_ship.test.mjs \
  _projects/systems/capstone/tests/display_ship.test.mjs _projects/systems/capstone/tests/display_pulse.test.mjs \
  _projects/systems/capstone/tests/team_ready.test.mjs _projects/systems/capstone/tests/timelapse_model.test.mjs \
  _projects/systems/capstone/tests/display_timelapse.test.mjs _projects/systems/capstone/tests/pulse_wall.test.mjs \
  _projects/systems/calls/tests/call_minutes.test.mjs
```
