# The GitHub loop

A capstone team's mentor call starts from what the team did on GitHub and ends in it:

1. Everyone on the team sees what the team did on GitHub since its last call.
2. Students arrive with a standup drafted from their own commits.
3. The call's Next steps become GitHub issues in one press each.
4. The next call opens by checking them off.

This page is the Pages side. Spring's side is `mvc/github/brief/` and its `docs/github-loop.md`: the brief
(`GET /api/github/brief/{groupId}`) and the review radar (`GET /api/github/radar`). Both read GitHub only through
the GitHub kit's reader, so its rules hold here: read only, public repos only, one hourly budget for the server,
nothing stored. The browser never asks api.github.com.

## Rules

- GitHub logins (commit authors, requested reviewers) show only on the laptops and phones of people in the team's
  space: its students, its approved mentors and staff. Never on a room TV, never in a feed.
- OCS never writes to GitHub. Open as issue opens GitHub's own new-issue page, filled in, and the student submits
  it there.
- No names go in the text OCS fills in for GitHub. An issue's body is a link back to the minutes and a marker.
- The Repo tab is the one place to set a team's repo. Advice and every "no repo yet" message link to it.
- Every word is in a registry file, and everything GitHub or a person wrote is set as text. Only
  `https://github.com/` links are made.

## Files

| File | Class | What it does |
| --- | --- | --- |
| `js/github-brief.js` | `GitHubBrief` | The reads from Spring: a team's brief, the kit's repo route and the radar. A refusal is a `GitHubBriefError` with Spring's reason, its `Retry-After` and, when GitHub was busy or out of reach, Spring's last copy. |
| `js/brief-model.js` | `BriefModel` | What a brief says, as four chapters (Shipped, In review, From last time, Checks), the state a read ended in, and who has been on what. Pure. |
| `js/brief-view.js` | `BriefView` | The brief drawn one way for the lobby and the Repo tab, and MOTION 5.11. |
| `js/team-repo.js` | `TeamRepo` | The team room's Repo tab (`data/team_room_sections/repo.yml`). |
| `js/stack-chips.js` | `StackChips` | A repo's top three languages as pills (`data/team_room_sections/stack.yml`, and the lounge's team cards). |
| `js/lobby-team.js` | `LobbyTeam` | Whether a call's lobby is a capstone team's. |
| `js/call-previously.js` | `CallPreviously` | Previously on, a lobby panel (`data/call_panels/previously.yml`). |
| `js/call-standup.js` with `js/standup-model.js` | `CallStandup`, `StandupModel` | Your standup and the mentor's board of them, a lobby panel (`data/call_panels/standup.yml`). |
| `js/action-issues.js` | `ActionIssues` | A Next steps line's key, issue title, body and new-issue link. |
| `js/minutes-issues.js` | `MinutesIssues` | The team room timeline's minutes with each Next steps line's issue. |
| `js/github-radar.js` | `GitHubRadar` | Waiting on you, the mentor lounge's first section. |
| `js/loop-dom.js` | `LoopDom` | The loop's elements, made one way. |
| `data/github_loop.yml` | | Words for the lounge's Waiting on you and stack chips, and the GitHub reasons they say. |

Outside this system: calls' `js/call-agenda-issues.js` (the agenda's Next steps on GitHub) and
`js/call-agenda-tour.js` (the agenda as a code tour), both in calls' `docs/mentor-hour.md`; help desk's
`js/mentor-lounge.js`, which mounts Waiting on you and the stack chips when its page hands them in; and Messages'
`js/standup-note.js`, which draws a `[[standup]]` line under its pill.

## teams.json: repo and board

`/capstone/teams.json` lists each capstone team with its group, title and page. The capstone plugin
(`plugins/capstone.rb`, `Capstone.github`) adds two optional fields:

- `repo` (`owner/name`): the first of the page's `capstone_project.links` (`repository`, then `frontend`, then
  `backend`) and the capstone data the page reads (`Repo`, `Repository.url`) that is exactly
  `https://github.com/<owner>/<name>` (a trailing slash or `.git` allowed). A deeper address, a branch or a file,
  is not offered, so the team picks the repository itself.
- `board`: the page data's `Board.url` when it is a github.com page (a project, an issue list) with no query.

The Repo tab offers `repo` as a one-press choice while Spring has no repo for the team, and links `board` as Open the
board.

## The Repo tab

A tab of the team room (`order: 65`), for the team, its mentors and staff. Someone the kit's repo route turns away
never sees it.

- The repo, from the kit's repo route (`GET /api/github/repo/{groupId}`): its link, default branch and last push,
  with Open the board and Open the site when the team has them.
- No repo yet: the team's students and staff get a field (`owner/name`) that saves through advice's
  `PUT /api/advice/repo`, and, when teams.json lists one, "Use github.com/owner/name". A mentor reads that the team
  hasn't added it. Change repo opens the same field.
- What happened on GitHub: the brief, since the last call, 7 days or 30 days. Since the last call sends no `since`,
  so Spring starts at the end of the team's last call. 7 and 30 days are cut to the hour, so the reads stay the
  same for an hour and Spring's cache answers them.
- Saving a repo sends `team-room:repo` (`{groupId, repo}`) on `window`, so other sections read it again.
- `TeamRepo.host(groupId)` is the element at the end of the tab where github-showcase's demo-ready checklist goes.
- A busy or unreachable GitHub shows Spring's last copy under its reason. A private repo, a repo GitHub doesn't
  have, or GitHub turned off for calls each say so in one line, from the `reasons` in `repo.yml`.

## Previously on

A lobby panel (`slot: lobby`, `order: 12`) under mentor hour's briefing, for members, never a guest. It mounts in
a board call in a group and in a group call `/capstone/teams.json` lists by its exact Messages name (`LobbyTeam`).
Any other lobby gets nothing and Spring is asked nothing.

- The brief's four chapters as an `ocs__readout--chapters`: Shipped (merged pull requests and commits), In review
  (pull requests waiting, with their age), From last time (the action items, "1 of 2 closed", each with its issue)
  and Checks (passing, failing with the failing checks, running or none).
- Mentors and staff on a laptop also get who has been on what: each GitHub login with its commit count and newest
  commit lines. A phone and a student don't.
- Nothing new since the last call reads as one line, with a nudge for students. No repo links to the Repo tab.
- MOTION 5.11: the chapters land in order a scene step apart, each figure turns over once to its value (never a
  count-up), the first chapter with something new grows its edge, and the tint settles. It plays once per person
  per call: `sessionStorage` key `ocs-previously:<room id>:<uid>:<since>`. With reduced motion nothing moves and the
  brief is simply there. A room TV runs display modules, not call panels, so it never shows the panel at all.

## Your standup

A lobby panel (`order: 14`) in the same lobbies as Previously on.

- A student on the team gets a standup drafted from the brief. Did: their own commits since the last call. Their
  GitHub login is their uid when the brief has that author; otherwise they pick theirs from the brief's authors,
  and it is kept in this browser only (`localStorage` `ocs-github-login`, shared with the lounge). Next: the
  team's open action items. Blocked: optional, with one press to set the team light to yellow (capstone's andon,
  `PUT /api/andon/{groupId}`, the reason only staff read).
- Every field can be changed. Did and Next are needed; Blocked is sent only when it says something. Post standup
  sends each as a record line to the team chat, one message each: `[[standup]] Did: …`, `[[standup]] Next: …` and
  `[[standup]] Blocked: …`. The chat's author is the person, so no name goes in the words.
- Mentors and staff get the board instead: the standups posted since the last call, one row per person, blocked
  first, read again every 20 seconds.

## Action items

When the call's minutes are posted, each Next steps line can become a GitHub issue.

- The line's key is the first 10 hex characters of SHA-256 of `<minutes record id>:<line index>:<text>`, made in
  the browser. The index counts every line of the minutes; the text is the line without its `Next steps:` label.
- Open as issue opens `https://github.com/<repo>/issues/new?title=<the line>&body=<body>`. The body is
  "From the mentor call on {date}: {link to the minutes}", a blank line, and the marker
  `<!-- ocs-action:<groupId>:<key> -->`.
- Spring's brief finds the marker in the issues it reads and answers `actions: [{key, issue}]`, so the line comes
  back as `#13 · open`, then `#13 · closed`, linking to the issue.
- The brief reads issues from `actionsSince`, three hours before its start. A line says "Not on GitHub yet · Open
  as issue" only when the brief is fresh and the minutes are newer than `actionsSince`. For older minutes the brief
  can't say, so the line just offers Open as issue.
- Where it shows: the team room timeline's minutes entries (`MinutesIssues`), the agenda right after End and post
  minutes (calls' `CallAgendaIssues`, which links back to Messages for a team without a team room), and the next
  lobby's From last time. Calls' module builds the same key, title, body and link without importing this system;
  calls' `tests/fixtures/action_issues.json` holds both to one answer.

## Waiting on you

The mentor lounge's first section, for mentors and staff.

- Spring answers every open, non-draft pull request in the mentor's teams' repos that asks anyone for a review or
  carries the review label (`calls.github.review-label`). The page keeps the ones that ask this mentor's login, or
  carry the label, oldest first. The login is the uid when it looks like one, or one the mentor saves on the
  lounge (`ocs-github-login`, this browser only). It is never sent to Spring.
- Each row: age, the pull request (on GitHub), the team, why it's here, its checks, and Walk through it in a call,
  which opens the team's board call with `?walk=<pull request>`. The rows are an `ocs__board ocs__board--actions`,
  so on a phone or in a narrow box the checks and Walk take a line of their own and the title keeps the width.
- It reads once when the lounge opens, then in the background every `calls.github.radar-minutes` while Spring's
  answer says background reads may run. With GitHub off for calls, or for someone Spring doesn't count as a mentor,
  the section isn't there.

## The agenda as a code tour

When the person who moved the agenda lands on a section whose notes or open questions hold a GitHub file or pull
request link, they get one button: "Open src/Login.java for everyone" or "Walk through #7". It opens through calls'
`CallGitHub.open`. Nothing opens by itself, only file and pull request links are offered, and Not now puts it away
for that section. A lounge link's `?walk=` is offered the same way, once, when the agenda is on the stage. This is
the safest default while there is no decision on opening code for everyone automatically.

## Stack chips

A team repo's top three languages, in GitHub's order, as neutral pills: right under the team room's title (a band
section, `order: 5`) and on the mentor lounge's team cards, so a mentor sees which teams use their stack. A repo the viewer
can't read, or no repo, shows nothing. Match night's team cards don't have them yet: a candidate there has no group
id, and the kit's repo route doesn't let in mentors a team hasn't approved.

## Grammar

Everything is drawn with the `ocs__` grammar (`_sass/open-coding/`); nothing here has a stylesheet of its own. Three pieces are new in
the grammar for this work (`_sass/open-coding/elements/readouts/` and `boards/`, with their README rows and tests):
`ocs__readout--chapters` (a readout of a story's chapters, each with its edge, folding by the room it has, and
MOTION 5.11), `ocs__readout-note` (the words under a chapter's figure) and `ocs__board--actions` (a board whose rows
end in actions).

## Settings

| Setting | Default | Where |
| --- | --- | --- |
| `calls.github.brief-max-days` | `30` | Spring: the longest a brief reaches back. |
| `calls.github.review-days` | `3` | Spring: days before an open pull request counts as waiting. |
| `calls.github.review-label` | `mentor-review` | Spring: the label that puts a pull request on the radar. |
| `calls.github.radar-minutes` | `10` | Spring: minutes between the lounge's background reads. |
| `githubBrief` | on when the reader may ask GitHub | `GET /api/calls/settings` features: Previously on and Your standup mount. |
| `githubRadar` | on when background reads may run | `GET /api/calls/settings` features: Waiting on you reads again by itself. |

## Flask-only sites

On a site with `spring: false` none of this exists. The team room isn't rendered, so there is no Repo tab, stack
chip or issue line; the calls page and its lobby panels need Spring; and the mentor lounge mounts Waiting on you only
inside its Spring and calls block. Nothing sends a request.

## Words

The panels' and sections' words are in their registry files, the lounge's in `data/github_loop.yml`, and the
agenda's in calls' `data/call_panels/agenda.yml`. The same words appear in several of them, and
`tests/test_github_loop.rb` holds them to one wording: the brief's words in `previously.yml` and `repo.yml`, the
Next steps label and the Open as issue words in `repo.yml` and `agenda.yml`, and the GitHub reasons against calls'
`data/reasons/`.

## Tests

```bash
node --test _projects/systems/capstone/tests/*.test.mjs
node --test _projects/systems/help-desk/tests/*.test.mjs
node --test _projects/systems/messages/tests/standup_note.test.mjs
node --test _projects/systems/calls/tests/call_agenda_issues.test.mjs _projects/systems/calls/tests/call_agenda_tour.test.mjs _projects/systems/calls/tests/call_agenda_github.test.mjs
bundle exec ruby _projects/systems/capstone/tests/test_github_loop.rb
bundle exec ruby _projects/systems/capstone/tests/test_teams_json.rb
```
