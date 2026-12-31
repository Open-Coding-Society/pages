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
- With calls on (`calls.enabled: true` in `_config.yml`), whoever sees the chat
  also gets a **Call** link to the group's video call (`/calls/?group=<id>`), the
  same call as the Call link in Messages. The include puts it in the card, hidden,
  and `CapstoneTeamChat` shows it. On a page opened from the grid, `js/viewer.js`
  moves it into the viewer bar at the top, before Microblog and Help. Spring lets
  the same people into the call (`CallRoomService.canJoin`).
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

## Validation

```sh
bundle exec ruby scripts/test_capstone.rb
bundle exec ruby scripts/test_capstone_posts.rb
bundle exec ruby scripts/test_system_project_distribution.rb
node --test tests/capstone.test.mjs tests/capstone_title_hover.test.mjs
node --test _projects/systems/capstone/tests/*.test.mjs
```
