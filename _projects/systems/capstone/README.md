# Capstone

Capstone is the student-project directory at `/capstone/`. Its implementation,
card rendering, filtering, styles, and build-time discovery live in this
registered system project, following the source/distribution boundary used by
Topics.

## Project metadata

The project post owns the listing metadata in its front matter:

```yaml
capstone_project:
  course: CSP
  school_year: 2026-2027
  image: /images/capstone/example.png
  team: [Student One, Student Two]
  links:
    frontend: https://github.com/example/frontend
    backend: https://github.com/example/backend
```

`course` is required and must be `CSA`, `CSP`, `CSH`, or `CSSE`.
`school_year`, `image`, `team`, and `links` are optional. `title` and
`description` default to the document's ordinary front matter; `capstone_project`
may override them. The generator validates metadata and produces the catalog
from published posts/pages that explicitly declare `capstone_project`.
Supporting posts are not listed unless they opt in. Link values may use HTTP or
HTTPS; use HTTPS where the project supports it.
Hidden, draft, and search-excluded documents are not listed.

The listing filters by course and school year and searches title, description,
and team text. `?course=CSSE` continues to select the complete CSSE game
catalog. Game-directory posts remain authored by their game project and are
added through the shared `capstone-games.html` include.

Opening a project from the grid shows a lightweight viewer bar without replacing
its layout. Back to Capstone restores the course, year, search, and session scroll
position; previous and next follow the filtered card order, including CSSE games.
The bar stays on same-origin links below the project's URL. Other navigation and
external links are unchanged. The filtered card list is kept in session storage:
when it is unavailable (for example, in a shared link opened in another browser),
the return link retains the filters and explains how to restore previous/next.
Microblog appears in the bar only on pages that already enable it. The generator
opts catalog projects, game-directory pages, and their URL descendants into
the shared page viewer; other pages do not load its toolbar. The generic shell
and toolbar are shared with other applications, while the filtered-project
navigation remains in this project.

Create/Edit buttons were removed because creating a project only stored a
session-scoped draft and editing had no save operation. Published entries are
now edited in the source post and deployed with the site.

## Project page content

Project posts are authored under `posts/<school_year>/` (currently
`2025-2026/` and `2026-2027/`) and published as Jekyll posts under
`_posts/projects/capstone/`.
Use `capstone_project.school_year` for catalog entries; supporting posts use
top-level `school_year` without opting into the catalog. For posts without a
declared year, assign it from the post date with August starting the school
year. Preserve filenames and explicit permalinks when moving posts.
The `Intelligence/`, `OCS-in-a-Kit/`, `Presence/`, and `Jarvis3000/` project
directories remain independent and are not reorganized by year. The shared
authoring README stays at the Capstone root. Year grouping does not change
page style or YAML data ownership.

Keep project-specific HTML and Liquid in the owning Markdown post under
`posts/`, not in a one-page include. Project data lives in `data/` and is
accessed as `site.data.projects.capstone.<name>`. Keep includes for genuinely shared components, such as project
navigation, footers, repeated board cards, and the OCS Kanban board.

Scope Markdown-lint suppression to embedded HTML with
`<!-- markdownlint-capture -->`, `<!-- markdownlint-disable -->`, and
`<!-- markdownlint-restore -->`. Restoring the captured rules preserves any
surrounding lint settings. These comments do not disable Liquid processing or
hide Jekyll errors; do not wrap working Liquid in a `raw` block.

## Resources

| Source | Published destination |
| --- | --- |
| `pages/` | `navigation/projects/capstone/` |
| `posts/` | `_posts/projects/capstone/` |
| `_includes/` | `_includes/projects/capstone/` |
| `plugins/` | `_plugins/projects/capstone/` |
| `data/` | `_data/projects/capstone/` |
| `js/` | `assets/js/projects/capstone/` |
| `legacy/new-capstone.css` | `assets/css/projects/capstone/new-capstone.css` |
| `sass/` | `_sass/projects/capstone/` |
| `images/` | `images/projects/capstone/` |

Generated root copies are not authoring sources. The system is registered as
`systems/capstone`, without `:dev`. Full builds publish it; use
`make dev systems/capstone` to include it in a development build. On a fresh
default dev checkout, Capstone pages are unavailable; old generated copies may
instead be stale. The project watcher still rebuilds a registered project when
its source changes.

The image folders `capstone/`, `jarvis/`, and `presence-system/` retain their
old `/images/<folder>/...` URLs through the Capstone generator. The old
`/assets/capstoneguide.mp4` URL is retained too. Two legacy images, the
Shoreline and UESL logos, remain shared under `images/capstone/` because lesson
notebooks use them even when Capstone is not built.

Every output uses a generic ignored project root; no Capstone-specific ignore
rules are required. The landing page remains a Jekyll page at `/capstone/`,
not a blog post. Publishing removes old root-level outputs using the previous
distribution cache, which must be kept during migration.

## Team chat

A 2026–27 internal project can start with
`projects/capstone/internal-project.html`: it shows section navigation, uses
the project's title and description for the research overview, then shows
calendar, chat, leadership and a live Kanban board before the project's own details. Pass the
existing board as `board_url`, with optional `board_title`, `board_filter` and
`board_columns`. Intelligence and Presence use their existing GitHub issue
trackers as boards. Keep the include outside any `*-infograph` wrapper, and
do not include a second board or team chat in that page.

A project post can show its team's group chat, where the team and its mentors
talk. It is the same group the team has in Messages (`/dm`), so the mentor gets
its alerts there too. Place the include where the chat should go, and name the
group exactly as Messages shows it:

```yaml
capstone_project:
  course: CSP
  team_group: "OCS Communication Systems"
  product_owner: "Student name"
  scrum_master: "Student name"
```

```liquid
{% include projects/capstone/capstone-team-chat.html %}
```

- The 2026–27 client project pages place this include before their existing
  project board with `calendar_first=true`, so calendar, chat and leadership
  appear in that order. Use `show_empty_roles=true` when the leadership names
  are not yet listed; it does not assign roles. MicroPure Genomics and VR Team 1
  do not yet have project boards.
- OCS VR and ODIN Diagnostics use the `OCS VR` Messages group; Qikr AI uses its
  own `Qikr` group. Each page shows calendar events for its group. The Qikr page keeps its
  `/capstone/vr-team-1/` URL. The ODIN page distinguishes the student website
  prototype from ODIN's official site and labels proposed collaboration as
  unfinalized. Switching groups on a page does not move older chats or events.
- Without `team_group`, or on a Flask-only site (`spring: false`), the include
  does not render chat or calendar. Optional `product_owner` and `scrum_master`
  are public project information and render even on Flask-only sites. The generator
  stops the build if `team_group` isn't a name.
- Place the include outside a `*-infograph` wrapper. `sass/infograph.scss`
  styles everything inside one by the end of its class name (every `*-title` is
  2.75rem), so the chat's own parts, such as `chat-empty-title`, would grow.
- `js/team-chat-access.js` (`TeamChatAccess`) holds the rules as static
  methods, with no requests. `js/team-chat.js` (`CapstoneTeamChat`) loads the
  person and their groups once, then mounts Messages' `mountGroupChat`
  (from `assets/js/projects/messages/conversation-embed.js`, loaded only when
  the chat shows) with a link to the group in Messages, or shows a note.
- A member sees the chat. So does a mentor in the group, once the group has at
  least 2 members who aren't mentors: only then does Spring list the group among
  the mentor's own, so a mentor who doesn't see it gets a note naming both steps.
  A teacher or admin sees it whether or not they're a member. Anyone else gets a
  note saying the chat is for the team.
- Ordinary groups can be found and joined through Messages; they are not
  invitation-only. Do not describe the chat as private.
- Everyone looks for the group among their own groups
  (`GET /api/groups/person/{id}`) first; only a teacher or admin who isn't a
  member searches by name. So a mentor's browser never calls a route Spring
  refuses mentors.
- Spring enforces the rules (`MentorRules` in Spring's `mvc/groups`); the page
  only picks what to show. `js/team-group-api.js` (`TeamGroupApi`) makes the
  requests and keeps Spring's refusal `reason`.
- Under the chat, `js/team-mentors.js` (`TeamMentorsPanel`) lists the team's
  mentors (members Spring marks `mentor: true`). A member who isn't a mentor,
  or a teacher, can also search for verified mentors (`/api/people/search`,
  narrowed to `ROLE_MENTOR` accounts not in the group yet) and Add or Remove
  them through the group's members routes. A mentor sees the list only. When
  Spring refuses, the panel shows the words for Spring's `reason`.
- The words are in `data/team_chat.yml` (published to
  `_data/projects/capstone/`); its `embed` keys go to the chat itself.
- The same include shows upcoming central calendar events whose `groupName`
  exactly matches `team_group`. Create and edit events in `/calendar`, choosing
  the team group. Calendar visibility follows the existing calendar rules;
  a group filter does not make an event private. Sign-in is required to load
  events, and a failed request is shown rather than treated as an empty list.
- The tests reuse Messages' fake DOM (`../../messages/tests/fake-dom.mjs`),
  since the chat is Messages' embed.

## Team Room

Above the team chat, a project page shows the team's room: the team's call, plans and records in
one place. `capstone-team-chat.html` mounts it with one line (`projects/capstone/team-room.html`,
given the team's group), and `js/team-room.js` (`TeamRoom`) shows it only when the team chat shows.
Anyone the chat's rules turn away gets no room, and the room asks Spring nothing more for them.

- The team's name is the room's `h2`. Then come its sections, each in an `ocs__band`: Now, Up next,
  Last call, Timeline, and last the team chat's card, which the room moves in. The calendar card
  hides, since Up next lists the same events.
- Below 768px, Now and Up next stay bands, Last call folds into Now while no call is live, and the
  tab sections become `ocs__tabs`: Chat first, then Timeline, Mentors and any other system's tab
  sections.
- On a laptop the Mentors panel stays under the chat in the chat card, where the team chat puts it,
  and its band hides. It gets a tab only on a phone, so the Chat tab is just the conversation.
- On a Flask-only site (`spring: false`) the include renders no room and no script. With calls off
  (`calls.enabled` not `true`) there is no Call, Join or Start a mentor hour, and nothing asks
  Spring about calls; the rest of the room stays.
- Now: while the team's group call is live, an `ocs__banner--live` with who is in it, how long it
  has run and Join the call. Otherwise Call and, when the group has a mentor, Start a mentor hour (a
  board call). Both are `CallLink.forGroup` links, so they work with either call transport. A
  `call:started` or `call:ended` line on the chat's socket changes Now at once. The fallback is
  `GET /api/calls/live`, polled every 30 s by the motion kit's `Poller` (paused while the page is
  hidden). When that read fails, Now says "Couldn't check for a live call." and keeps Call.
- Up next: an `ocs__board` of the next 14 days, from `GET /api/calendar/events/range` kept to the
  group (read like the team calendar; `/events/filter` keeps only a signed-in person's own entries)
  and, when the events system is built, the
  `/events/upcoming.json` events whose `room.group_id` is the group's id. Plan a call opens the
  calendar's Add flow with the group and, when calls are on, the team's call as its link. It says
  "Nothing planned." when empty. When the calendar can't be read it says so with Try again, and the
  rest of the room still works.
- Last call: an `ocs__readout` of the newest `[[call:ended|…]]` record (when, how long, how many)
  with who was in it, and Read the minutes when the record after it is its minutes. With no call
  yet, or when the records can't be read, its band hides and the timeline says which.
- Timeline: every record in the team chat, newest first under a heading per day
  (`ocs__tree--timeline`), fifty at a time with Show older. What's newer than the last visit is
  fresh: the header line says "3 new since Tuesday" with Got it, and the first screenful lands
  (MOTION 5.8; with reduced motion the fresh entries are only tinted). The last visit is kept in
  `localStorage` under `ocs-seen:group:<id>`, written once the timeline has been in view for two
  seconds and when the person presses Got it.
- Stack (`stack.yml`, `js/stack-chips.js`; a band, `order: 5`, right under the team's name): the team repo's top
  three languages, in GitHub's order, as neutral pills, from the GitHub kit's `GET /api/github/repo/{groupId}`. With
  no repo, or one the viewer can't read, the band takes no room ([docs/github-loop.md](docs/github-loop.md)).
- Pulse (`pulse.yml`, `js/team-pulse.js`; a tab, `order: 15`): the team's light for today. A student on the team,
  or a teacher, picks On track, Stuck, can wait or Blocked and sets it; the last two ask why, and only teachers
  read the reason. The status line says "Blocked since 10:17 AM." and, once a teacher presses On my way on the
  pulse wall, "Avery Teacher is on the way." It reads `GET /api/andon?group=` again every
  `capstone.andon.wall-refresh-seconds` (Spring's `refreshSeconds`), paused while the page is hidden. A mentor
  sees the light and no picker. A light lasts the day; there is no clearing it.
- What you missed (`capsule.yml`, `js/team-capsule.js`; `placement: timeline-header`, `order: 45`): the counts
  after the timeline's "5 new since Tuesday" line, from the records the room already read ("1 call (42 min),
  minutes from a call, 2 agenda items, 1 reflection, and the light went yellow"), each linking to its first
  record in Messages. The light comes from one `GET /api/andon?group=` per visit. It hides on a first visit
  and when nothing is new, and the timeline's Got it clears it with the same `ocs-seen:group:<id>` key.
- Repo (`repo.yml`, `js/team-repo.js`; a tab, `order: 65`, for the team, its mentors and staff): the team's
  GitHub repo (`GET /api/github/repo/{groupId}`) with Open the board and Open the site when the team has them, and
  what the team did on GitHub since its last call, or in the last 7 or 30 days (Spring's brief,
  `GET /api/github/brief/{groupId}`). It is the one place to set the repo: with none yet, the team's students and
  staff save one through advice's `PUT /api/advice/repo`, or press "Use github.com/owner/name" when
  `/capstone/teams.json` lists one for the team; a mentor reads that the team hasn't added it. In the timeline,
  each Next steps line of a call's minutes shows its GitHub issue ("#13 · open", then closed) or offers Open as
  issue (`js/minutes-issues.js`). See [docs/github-loop.md](docs/github-loop.md).
- Advice (`advice.yml`, `js/team-advice.js` with `js/advice-api.js`; a tab, `order: 70`, the team only): what
  the team's mentor advised, each with the commits that answer it ("Split the login form → 3 commits"). A mentor
  turns on advice receipts and logs advice; the team's students press Check commits (a commit whose message says
  "advice #12" links itself) or link a github.com commit by hand. The repo the commits come from is set on the
  Repo tab, which Advice links to. GitHub's hourly limit is shared by the whole server, so a refresh can say "Try
  again in 15 min" and keep what's linked. Spring's `docs/advice-receipts.md`.
- Handoff (`handoff.yml`, `js/team-handoff.js`; a tab, `order: 70`): what works, what's next, gotchas and links,
  saved with Save handoff (`PUT /api/capstone/handoff/{id}`); a pill says Not written yet, Not saved yet or
  Saved. A teacher picks the team taking the project on and presses Link; that team's room shows the notes as
  "From the last team: <team>". Saving posts a `[[handoff]]` line in the chat (at most one each half hour).
- Trimester (`trimester.yml`, `js/team-trimester.js`; a tab, `order: 80`): calls per week as bars for the last
  13 weeks at most, the totals (calls, time in calls, mentor hours counted from the calls made for one,
  reflections), the calls, minutes, handoffs and reflections week by week, and a Reflection box for the team's
  students and teachers that posts `[[reflection]]` through `POST /api/capstone/handoff/{id}/reflection`.
- Everything people wrote (reasons, notes, links, reflections) is set as text: links only when they are
  `http(s)` addresses, and never through `innerHTML`.
- The records are the chat's own (`GET /api/groups/chat/{id}/messages`), read once for Last call
  and the timeline, and read again when the chat draws a record the room hasn't read.
- A link to `#team-room` (Messages' Team room link, a team call's ended page) lands on the room once
  it shows.
- There are no new settings. Start a mentor hour shows when the group has a mentor because Spring's
  board calls need one.
- The words are in `data/team_room.yml` and in each section's file.

### Adding a section

A system adds a section with one file, `data/team_room_sections/<id>.yml`, and never edits the
room. The files are published to `_data/projects/<system>/team_room_sections/`,
`team-room-sections.html` hands all of them to the page, and `js/team-room-sections.js`
(`TeamRoomSections`) checks and orders them. A file that breaks a rule is left out with a console
warning, so one system can't break the room.

```yaml
id: pulse            # a letter, then a-z, 0-9 or -, up to 32 characters
order: 50            # the laptop order; keep it below 90, where the chat closes the room
tab_order: 3         # the phone tab order (Chat's is 0); without it, order
placement: tab       # band, tab (a band on a laptop, a tab on a phone) or timeline-header
look: card           # card, tint or outline (the ocs__band looks), or plain for no band
module: assets/js/projects/<system>/team-pulse.js   # in the system's own published folder
class: TeamPulse     # the class that module exports
audience: team       # everyone, team, mentors, staff or students
lazy: true           # optional: mount when the section nears the screen (below the first screen)
text:
  title: "Pulse"     # the band's heading
  tab: "Pulse"       # the tab's label (the title when there is none)
```

A `lazy` section mounts, and so asks Spring for its data, when its slot scrolls near the screen, or by
itself 4 seconds after the page starts, each next one 0.75 seconds later, so no section stays empty
(`js/lazy-section.js`; without IntersectionObserver it mounts at once). A first load asks Spring for
the first screen's routes only. The sections share one read per route (`js/shared-reads.js`: the
same GET within five seconds is one request, and any write forgets it). Test:
`node --test _projects/systems/capstone/tests/team_room_requests.test.mjs`.

A `timeline-header` section sits in the timeline's header line, which shows while it or the
timeline has something to say. The class has `static mount(slot, context)` and gives back
`{ update(state), destroy() }`. The room calls `update` with the same state for every section, each
time it changes:

- `records`: `null` while loading, `false` when the read failed, else the team's records
  (`TeamRecords`).
- `live`: `undefined` until Spring answers, `false` when it couldn't, `null` when no call is live,
  else `{ roomId, startedAt, count, people, purpose }`.
- `seen`: the time of the last visit. `phone`: whether the phone layout shows. `tab`: the open tab.

`context` gives the section its `texts`, the `group`, `viewer` and `groupName`, the Spring client
(`api`), the motion kit (`motion`), `storage`, `timers`, `hide(hidden)` (its band or tab steps
aside), `refresh()` (read the records again) and `markSeen(time)` (what the timeline's Got it
calls). Draw with the `ocs__` grammar and
`textContent`, never HTML from a string. A section with nothing to show calls `hide(true)` rather
than leaving an empty band.

## The GitHub loop

A team's mentor call starts from what the team did on GitHub and ends in it. Everything is read through Spring (the
browser never asks api.github.com) and shown only to the team, its approved mentors and staff, never on a TV
([docs/github-loop.md](docs/github-loop.md); Spring's `docs/github-loop.md` has the routes):

- Previously on (`data/call_panels/previously.yml`, `js/call-previously.js`): a lobby panel in the team's board
  and group calls, with what shipped, what waits for review, last call's action items ("1 of 2 closed") and the
  checks, as four chapters (MOTION 5.11, once per person per call). Mentors and staff on a laptop also see who has
  been on what.
- Your standup (`data/call_panels/standup.yml`, `js/call-standup.js`): a student's standup drafted from their own
  commits and the team's open action items, posted to the team chat as `[[standup]]` lines; mentors and staff get
  the board of them instead.
- Action items: once the minutes are posted, each Next steps line can become a GitHub issue. Open as issue opens
  GitHub's new-issue page filled in (a link back to the minutes and a marker, no names) and the student submits
  it there; the line then reads "#13 · open", later closed, in the agenda, the team room's timeline and the next
  call's Previously on.
- Waiting on you: the mentor lounge's first section (`js/github-radar.js`), the pull requests in the mentor's
  teams that ask the mentor's GitHub login (kept in that browser only) for a review or carry the review label
  (`mentor-review` unless Spring's `calls.github.review-label` says otherwise).
- `/capstone/teams.json` gives each team's `repo` (`owner/name`, from the page's links) and `board` (its
  `Board.url`) when the page has them; the Repo tab offers that repo while the team hasn't set one.

The words are in `data/github_loop.yml` and each panel's or section's file. On a Flask-only site, or with calls
off, none of it renders or asks Spring.

## Team pulse

`/capstone/pulse/` (`pages/pulse.md`, `js/pulse-wall.js`, words in `data/capstone_extras.yml`) is the teachers'
wall: every capstone team's light for today, blocked first, with the reason, who set it and when, Open team room
(the newest capstone post whose `capstone_project.team_group` names the team) and On my way. `?course=CSA` shows
one class's teams. It reads again every `capstone.andon.wall-refresh-seconds`, also in a background tab, where a
new red light puts "● 1 red · " before the title and, with Knock switched on, knocks (the motion kit's
`SoundCues`). A red card rises to the top with the motion kit's `Motion.flip()`. The Calls home card
(`data/calls_home/pulse.yml`, moderators, `tool: true`) puts it in the Calls menu, which the page shows beside the
wall when the Calls system is installed. On a Flask-only site, or with calls off, the page says so and loads nothing.

A course room's TV shows the team lights board (`data/display_modules/pulse.yml`, `js/display-pulse.js`; the
scheduled layer, order 20) once a team in that course set a light today: each team's name over its signal (shape
and word), three across, which a 1080p screen holds for nine teams. A changed light flips only its own tile; a red
light makes no sound and changes no layer. The TV never shows a reason or a person's name.

Spring's `docs/andon.md` and `docs/team-handoff.md` have the routes, the rules and the tables.

## GitHub showcase

Three GitHub parts for the teams, all read through Spring, which never fetches a team's site
([docs/github-showcase.md](docs/github-showcase.md); Spring's `docs/github-showcase.md` has the routes):

- Ship moments (`githubShip`, which needs the server's GitHub token): while a team's call runs, a merge, a push
  or checks that flip show as one banner at the top of the call's stage (`data/call_panels/ship.yml`,
  `js/call-ship.js`) and on the team's own TV (`data/display_modules/ship.yml`, `js/display-ship.js`); the
  team's tile on its class TV's pulse board says SHIPPED · #42 for a minute (`js/display-pulse.js`, the `shipped`
  word in `data/display_modules/pulse.yml`); the mentor hour's minutes end with "Shipped during this call".
- Ready for Night at the Museum (`githubReady`): six checks from GitHub's own fields, each with what to do, at the
  end of the team room's Repo tab, or in a Ready tab of its own when the room has no Repo tab
  (`data/team_room_sections/ready.yml`, `js/team-ready.js`); the pulse wall shows each team's score (Ready 4/6).
- Built in public (`githubTimelapse`): a team's commits week by week, under the Ready checklist and as a slide
  between the class TV's boards (`data/display_modules/timelapse.yml`, `js/display-timelapse.js`), off until a
  teacher turns it on with the pulse wall's switch (`/capstone/pulse/?course=CSA`). Team names and counts only.

The wall's words are in `data/github_showcase.yml`. Without the server's token, live ship moments stay off and the
Repo tab tells staff why; on a Flask-only site, or with calls off, none of it renders or asks Spring.

## Match night

`/capstone/match/?event=<slug>` (`pages/match.md`, `js/match-night.js`, `js/match-ranking.js`, `js/match-api.js`,
words in `data/match_night.yml`): mentors rank the teams they'd mentor and each team's students rank mentors, with
Add, Move up, Move down and Remove buttons, the arrow keys on a row's buttons, or drag with a mouse; every move is
said in the status line ("Team Nova moved to 2nd"), and only a pointer move slides (`Motion.flip()`). Teachers see
Spring's stable match (at most `matching.mentor-capacity` teams a mentor) and confirm it, which approves each mentor
the way a teacher approves a request. Opened from an event page that sets `match_night: true`. Spring's
`docs/match-night.md`.

## Validation

```sh
bundle exec ruby scripts/test_capstone.rb
bundle exec ruby scripts/test_capstone_posts.rb
bundle exec ruby scripts/test_system_project_distribution.rb
node --test tests/capstone.test.mjs tests/capstone_title_hover.test.mjs
node --test _projects/systems/capstone/tests/*.test.mjs
bundle exec ruby _projects/systems/capstone/tests/test_team_room.rb
bundle exec ruby _projects/systems/capstone/tests/test_pulse_page.rb
LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 bundle exec ruby _projects/systems/capstone/tests/test_github_loop.rb
LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 bundle exec ruby _projects/systems/capstone/tests/test_teams_json.rb
```
