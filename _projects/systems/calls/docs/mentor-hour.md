# Mentor Hour

A mentor hour is a capstone team's call with its mentor: a board call (purpose `board`) in the
team's own group room. The page briefs the team before it joins, says honestly whether a teacher is
in the call, runs a timed agenda every page agrees on, and posts the minutes to the team chat. It is
built from the calls kit's registries, so the call page itself has no mentor-hour code. The Spring
side is `mvc/calls/agenda` (its `docs/calls-mentor-hour.md`).

## Opening one

`CallLink.forGroup(id, { purpose: 'board' })`, which is `/calls/?group=<id>&purpose=board`. The team
room's "Start a mentor hour" opens it. Spring's `BoardCallRule` refuses a board call outside a
capstone team's group with `NOT_A_BOARD_CALL`, and holds a mentor (or a guest) in the lobby until a
teacher is connected, even before any student joins.

## What each part does

| Registry entry | Module | Class | What it shows |
|---|---|---|---|
| `data/call_panels/briefing.yml` (lobby, board calls in a group) | `call-briefing.js` | `CallBriefing` | The team's last call (date, length, people), its newest minutes as lines, and the questions still open with who asked them. Then, from the room and your roles, why the mentor isn't in yet. |
| `data/call_panels/teacher-badge.yml` (header, every call) | `panel-teacher-badge.js` | `TeacherBadge` | A status pill: "Teacher here: Ms. Lee" or "Waiting for a teacher". It shows in every board call and in any other call while a mentor is in it, and is nothing otherwise. |
| `data/display_modules/teacher-badge.yml` (TV overlay) | `display-teacher-badge.js` | `DisplayTeacherBadge` | The classroom TV's corner badge, "Teacher here" or "Waiting for a teacher", from the feed's `mentorHour` section. A TV is read by the whole room, so it never names anyone. |
| `data/call_panels/agenda.yml` (stage, board calls in a group) | `call-agenda.js` with `call-agenda-plan.js`, `call-agenda-board.js`, `call-agenda-asks.js` | `CallAgenda`, `CallAgendaPlan`, `CallAgendaBoard`, `CallAgendaAsks` | Before Start, each section's minutes to change. Then a board of the sections (done, now with its countdown, up next) and a time bar, Next, Stop and Start over, the open questions with Answered during the asks section, and the notes. |
| (the agenda's) | `call-minutes.js` | `CallMinutes` | A notes box that follows the section, kept in this tab's storage during the call, and "End and post minutes". |
| (all of them) | `call-chat-reader.js` | `CallChatReader` | Reads the team chat once (`GET /api/groups/chat/{id}/messages`) for the newest minutes, the open questions and the last call. |
| (the agenda's, once the minutes are posted) | `call-agenda-issues.js` | `CallAgendaIssues` | Next steps on GitHub: each Next steps line of the posted minutes with Open as issue (GitHub's new-issue page filled in with a link back to the minutes and a marker, no names; the student submits it) or the issue it became, from Spring's brief (`GET /api/github/brief/{groupId}`). The key, title, body and link are built the same way as Capstone's `ActionIssues`, held to one answer by `tests/fixtures/action_issues.json`. |
| (the agenda's, for whoever moves it) | `call-agenda-tour.js` | `CallAgendaTour` | The agenda as a code tour: landing on a section whose notes or open questions hold a GitHub file or pull request link offers one button ("Open src/Login.java for everyone", "Walk through #7") that opens it through `CallGitHub.open`, and Not now puts it away for that section. A lounge link's `?walk=` is offered the same way, once. Nothing opens by itself. |

The sections and their default minutes (Wins 5, Blockers 10, Asks 10, Next steps 5) and every word
are in `agenda.yml`; the other entries keep their own words. Reasons Spring gives have files in
`data/reasons/`: `NOT_A_BOARD_CALL`, `AGENDA_NOT_RUNNING`, `NOT_ON_THE_TEAM`, `BAD_AGENDA`.

## What the page hands in

The briefing, the agenda's questions and the minutes read and write the team chat with Messages'
`RecordMarkers` and `AgendaNotes`. A calls module never imports another system, so the page script
imports both with `{{ site.baseurl }}` and passes them to `CallPage.start` as
`records: { RecordMarkers, AgendaNotes }`; the kit puts them in every panel's context as
`context.records`. Without them the briefing says it couldn't load the chat history, and the agenda
runs its timer with no notes or questions.

## The agenda's timer

Spring keeps one agenda per room in memory, in the room's state as section `agenda`:
`{sections: [{key, minutes}], index, endsAt, running}`. Both room classes carry that state (Galène's
group data, the mesh's room frames), so every page reads the same section and the same `endsAt`,
and counts down with the page's server offset, so a laptop with a slow clock still agrees.

- The team (the group's members) and the call's moderators steer it with
  `POST /api/calls/{id}/agenda/start|next|stop`; anyone in the call reads it. A guest sees the plan
  and the board, and no controls.
- The countdown is the board's end cell: "4:12 left", the warn tint under a minute (the team hears
  "1 minute left for Blockers." once), then "0:42 over" with the over tint. Its digits change
  without moving; a section that starts rises in on pages that watched it change; the time bar
  moves every second, or every ten seconds under reduced motion.
- Spring forgets the agenda when the call ends, and when it restarts. A page that saw an agenda go
  away mid-call says it was reset and offers the plan again.

## The minutes

Each section's notes are text. "End and post minutes" stops a running agenda (if this page may),
then posts one message as the person who pressed it:

```
[[minutes]]
Wins: Demo order set
Next steps: Write the pitch
```

Messages draws it as a Minutes record; the next briefing and the team room's timeline read it back
as the same lines. Markup in a note is escaped on the way in and read back as the characters typed.
A failed post keeps every note and offers Try again. Once posted, the notes leave the tab's storage,
every section's box starts over (so pressing again can't post the same minutes twice), the card
stops asking for the minutes, and a line says when they went until someone writes again. Leaving
the call with notes that were never posted asks first, through the panel's `beforeLeave()`.

## Being honest about who is there

- The lobby tells a mentor (or a guest) "You'll be let in when a teacher joins." and tells the team
  "Your mentor joins as soon as a teacher is here." Neither claims the mentor is waiting right now,
  which the page can't know. A teacher hears nothing; once a teacher is in, nobody waits.
- The header badge names the teacher Spring lists as present (`supervisor` in the room's people),
  never a service such as the caption bot, and counts any others ("and 1 more").
- The TV corner badge names the role only.

## Tests

`node --test _projects/systems/calls/tests/call_chat_reader.test.mjs
_projects/systems/calls/tests/call_briefing.test.mjs
_projects/systems/calls/tests/panel_teacher_badge.test.mjs
_projects/systems/calls/tests/display_teacher_badge.test.mjs
_projects/systems/calls/tests/call_agenda.test.mjs
_projects/systems/calls/tests/call_minutes.test.mjs
_projects/systems/calls/tests/call_agenda_issues.test.mjs
_projects/systems/calls/tests/call_agenda_tour.test.mjs
_projects/systems/calls/tests/call_agenda_github.test.mjs`. The badge and the agenda run on both fake room
classes (`mentor_hour_fixtures.mjs`, `joinedRoom`); the chat fixture is a sequence of saved
messages with every record kind, a kind Messages doesn't know, another group's call and markup that
must stay text.
