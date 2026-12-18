# Help Desk

Peer mentoring for lessons. A student who is stuck asks about **a part of the lesson they
are reading**: one of its sections ("Popcorn Hack 1"), the assignment or homework
submission, or "something else in this lesson". They describe the problem and can say how
urgent it is. Classmates browse open requests and press **I can help**. Spring then matches
them and opens a private conversation in Messages with the helper's first message already in
it. Each request moves through **Open → Matched → Resolved**, and a match can go back on the
board. A **helper profile** lists the lessons, assignments and courses a student is strong
in, and requests that match are marked for them.

Spring does the work (`mvc/helpdesk`; see `docs/help-desk-architecture.md` in spring). This
project draws it.

## Where it shows

- **On a lesson:** a **Help** button next to Microblog opens an `ocs__modal` with four tabs:
  Ask for help, Open requests (this lesson, this course or all), My requests, and Helper
  profile. `navigation/help-desk-button.html` draws it in one of two places:
  - the Course Viewer's toolbar (`_projects/systems/courses/reader/start.html`), on every
    lesson the Course Viewer shows;
  - beside the floating Microblog button (`_includes/themes/minima/base.html`), on every
    other lesson: a page with Microblog, an assignment or a course placement. A lesson
    without Microblog gets Help alone in that corner.

  A page viewer (Topics, Events, Capstone, Onboarding) hides the toolbar and moves
  Microblog into its own bar; its script moves Help there too, right after Microblog. The
  lesson's parts come from its `h2` and `h3` headings (not its title), plus the assignment
  when the page has `assignment:`. The button appears only when this project is built
  (`site.static_files` has `help-desk-start.js`, as the calendar ticker checks) and the
  site runs Spring. The dialog sits at z-index 1200, above the Course Viewer (900), a
  viewer's bar (1000) and the floating buttons (1050), like Microblog's modal.
- **`/help-desk/`:** the same panel without the Ask tab, for browsing every lesson's
  requests by course and status.

## The help line (teams)

On sites with calls on (`site.calls.enabled`), a student on a capstone team gets one more
field in Ask for help: **Put it on your team's help line too?** The ordinary request is filed
first; then the panel links it to the team with
`POST /api/calls/help-line/requests/{id}/team` (Spring's `calls/helpline`, its own
`help_request_teams` table; Help Desk's tables don't change). If the link fails, the request
stays the student's own and the panel says so with **Retry**. The teams come from
`/capstone/teams.json`, matched against the student's groups.

- **Mentor lounge `/help-desk/lounge/`** (mentors): their teams with whether each team's call
  is on, the tickets those teams have on the help line with **Visit**, and their hours this
  month. Visit lets the mentor into the team's call for `calls.mentors.visit-minutes`; they
  still wait in its lobby until a teacher is in, even before any student is (Spring's
  `HelpLineVisitWait`, see `docs/help-line.md` in spring). The visited ticket leaves the line,
  and focus moves to the notice's **Open team room**, read with the sentence about waiting for
  a teacher. The lounge is a card on Calls home for mentors. With the Capstone system built, the lounge
  opens with Waiting on you, the pull requests in their teams' repos that ask the mentor's GitHub login for a
  review or carry the review label, each with Walk through it in a call; and each team card shows its repo's top
  three languages. Both come from Capstone (`github-radar.js`, `stack-chips.js`, `data/github_loop.yml`), which
  the page hands to `MentorLounge.start` as `github`, so the lounge imports nothing outside Help Desk
  (Capstone's `docs/github-loop.md`).
- **On a classroom TV:** the `help-line` display module (scheduled layer, a course room's TV)
  shows how many teams are in line, the team up next, the longest wait and the first five
  tickets: numbers and team names only, never a student's name or question. It takes the
  screen only while a team is waiting, then says "No one's waiting." for a minute.
- **Flask-only sites** (`spring: false`) and sites with calls off: no team field, and the
  lounge says it needs Spring. Neither sends Spring a request.

## Notifications

- A match sends a direct message, so the requester gets Messages' unread count, the navbar
  bell and a web push.
- `/topic/help-desk` (over Messages' `chat-socket.js`) tells open pages that something
  changed, and they reload their lists.
- The Help button counts your requests whose status changed since you last opened My
  requests, kept per account in localStorage.

## Files

| File | What it does |
|---|---|
| `js/help-desk-model.js` | `HelpDeskModel`: Spring's limits, a lesson's parts, checks, matching a profile, times and links. No DOM. |
| `js/help-desk-api.js` | `HelpDeskApi`: every Spring call, with `javaURI` and `fetchOptions` passed in. `HelpDeskApiError` carries the status and the mentor-refusal reason. |
| `js/help-desk-notices.js` | `HelpDeskNotices`: what changed in your requests since you last looked. |
| `js/help-desk-cards.js` | `RequestCard`: one request, with only the actions you may take. Student text is set as text. |
| `js/help-desk-panel.js` | `HelpDeskPanel`: the tabs, forms and lists. |
| `js/help-desk-dialog.js` | `HelpDeskDialog`: the lesson's modal; builds the panel on first open. |
| `js/help-desk-live.js` | `HelpDeskLive`: follows `/topic/help-desk`, one reload per burst. |
| `js/help-desk-start.js` | `HelpDeskStart`: the two entry points, `lessonButton` and `page`. |
| `js/help-desk-dom.js` | `HelpDeskDom`: small element helpers (text, buttons, links, pills, readouts) that set text as text. |
| `js/help-line.js` | `HelpLine`: roles, a student's capstone teams, the queue summary and refusal words. No DOM. |
| `js/help-line-visit.js` | `HelpLineVisit`: the Visit button, Spring's visit and the notice of what happens next. |
| `js/help-line-wall.js` | `HelpLineWall`: the TV's help line (display module `data/display_modules/help-line.yml`). |
| `js/mentor-lounge.js` | `MentorLounge`: the lounge page, refreshed every 30 seconds; it mounts Capstone's Waiting on you and stack chips when the page hands them in (`github`). |
| `pages/mentor-lounge.md` | `/help-desk/lounge/`, words in `data/lounge.yml`. |
| `data/calls_home/lounge.yml` | The lounge's card on Calls home (mentors). |
| `navigation/help-desk-button.html` | The Help button and the script that starts it, published to `_includes/projects/help-desk/`. |
| `pages/help-desk.md` | `/help-desk/`. |
| `sass/main.scss` | Spacing only; the pieces are the grammar's, so it follows every theme. |

The modules import only `./` files: config.js and chat-socket.js are imported by the page
with `{{ site.baseurl }}` and passed in.

## Build and test

Registered in `_projects/.makeprojects` as `systems/help-desk:dev`. `distribution.json` uses the
standard folders, so `data/` is published to `_data/projects/help-desk/` (the lounge's words,
the display module and the Calls home card) while the scripts and the Help button keep their
paths. Tests (Node, using Messages' fake DOM):

```bash
node --test _projects/systems/help-desk/tests/*.test.mjs
```

The distribution case: `bundle exec ruby scripts/test_system_project_distribution.rb`.
