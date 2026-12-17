---
layout: post
title: Capstone Architecture
description: Frontmatter-driven student project discovery and browsing.
categories: [Systems]
permalink: /systems/capstone/architecture/
show_reading_time: false
---

## View and data source

The Capstone page uses a searchable, course- and year-filtered card grid.
Its catalog comes from published project posts and pages with
`capstone_project` frontmatter, plus existing CSSE game-directory metadata.
The Jekyll generator prepares the catalog; the browser filters it locally.

## Capstone project discovery

Capstone is a catalog view of authored project posts, not a second store of
project descriptions. Each project post opts into the catalog with a
`capstone_project` frontmatter mapping. The Topics-inspired generator validates
that mapping and creates a small catalog consumed by the browser include.

```text
Capstone project post/page
    └── capstone_project frontmatter
          └── Jekyll generator validates and collects
                └── catalog in site.data
                      └── shared card include
                            └── course/year filters and search
```

Project title and description use ordinary document frontmatter unless the
`capstone_project` mapping overrides them. Course, school year, image, team and
repository/demo links stay beside the project content they describe. Auxiliary
posts remain out of the directory unless explicitly marked. CSSE game-directory
posts remain sourced from their existing project metadata and shared include.

The browser preserves the course and year selectors, text search, project-page
links, repository links, and the `/capstone/?course=CSSE` entry route. The
Create/Edit UI was removed: its create path stored only in `sessionStorage` and
the edit form had no persistence path, so neither was a source of published
project data.

The project owns its posts, data, landing page, generator, includes, JavaScript,
SCSS and project images. Distribution publishes generated copies; edit the
sources under `_projects/systems/capstone/`. Posts remain Jekyll posts and keep
their permalinks. The generator also publishes the prior image URLs. Two logos
used by independent lessons remain shared site assets. The system is not in the
default dev set; opt in with `make dev systems/capstone`.

## Team chat

A shared internal-project include places section navigation, the project research
overview, team calendar, chat, leadership and an existing GitHub Kanban board
before the authored project details. Its board URL and optional filter and
columns come from the page's existing board data; GitHub issue trackers can
also supply boards. It reuses the same collaboration include as other projects.
The selected client project pages place that include before their existing
boards, with calendar first. They keep their own board implementations.

A project page can hold its team's group chat. The page names an existing
Messages group (`capstone_project.team_group`); the Capstone system adds no
store of its own, and Spring's groups stay the one record of who is on a team.

```text
capstone-team-chat.html (only with team_group, only with spring)
    └── CapstoneTeamChat.start()
          ├── TeamGroupApi.me(), then groupsOf(me.id); findByName only for teachers
          ├── TeamChatAccess.viewFor(me, group): chat, note, or sign in
          ├── Messages' mountGroupChat(groupId) + "Open in Messages" (/dm?group=id)
          └── TeamMentorsPanel: the team's mentors; Add and Remove for the team and teachers
```

Optional `product_owner` and `scrum_master` are public front-matter text shown
with the collaboration section, even when Spring is disabled. The team calendar
reads `/api/calendar/events`, showing upcoming events whose `groupName` exactly
matches the Messages group. Events are created and edited in `/calendar`, and
returning to the project refreshes the list. Neither the calendar filter nor
ordinary Messages groups provide an invitation-only privacy boundary.

Spring decides who may read and post (`MentorRules`): a mentor uses only a
group they were added to, with at least 2 members who aren't mentors, and never
a direct message. `TeamChatAccess` chooses a view from what Spring answers: a
mentor's own group list already leaves out a group Spring would refuse them, so
the browser asks only for what Spring would allow.

## Team Room

The Team Room puts a team's call, plans and records above its chat. It adds no store either: the
records are the team chat's own messages (the `[[call:…]]`, `[[minutes]]`, agenda and question
lines Messages draws as records), and the call state is Spring's.

```text
capstone-team-chat.html (only with team_group, only with spring)
    └── team-room.html (one mount line; it loads CallLink only with calls on)
          └── TeamRoom.start(), once CapstoneTeamChat.shown says the chat showed
                ├── TeamRoomSections: every system's team_room_sections, for this person
                ├── records: GET /api/groups/chat/{id}/messages, once, and again when the chat
                │     draws a record the room hasn't read
                ├── live: GET /api/calls/live every 30 s, only with calls on; a call line on the
                │     chat's socket asks at once
                └── each section's mount(slot, context), then update(state) on every change:
                      Now, Up next, Last call, Timeline, the chat card, the mentors panel
```

The room owns the layout and the shared state; each section owns what it draws. A section is a
class in its system's own published folder, named by that system's
`data/team_room_sections/<id>.yml`, so another system adds a section without touching the room.
A file that breaks a rule, or a section whose `mount` throws, is left out with a warning, and the
rest of the room still shows.

Records are read once and handed to every section, so Last call and the timeline never disagree.
A burst of record lines (a call's end, then its minutes) is one read. Now changes on the chat's own
socket lines; the poll is only the fallback, and it pauses while the page is hidden.

The phone layout comes from `(max-width: 767px)`. Crossing it moves the same mounted sections
between bands and tab panels with `Motion.move()`, so nothing reloads and a section keeps its
state. The tabs are ARIA tabs made the first time a phone shows them. On a laptop the mentors panel
stays in the chat card, where the team chat put it, so the card stays whole.

The last visit is kept per browser (`localStorage`, `ocs-seen:group:<id>`) and only decides what
the timeline marks as new. On Flask-only sites the include renders nothing. With calls off it passes
no CallLink, so the room draws no call parts and never asks for live calls.
