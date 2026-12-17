# Courses Composition System

This project owns course entry, the course-player adapter, sprint/week
navigation, completion controls, and course chat/calendar interfaces. It composes
the reusable [Blogs system](../blogs/README.md), which owns shared document
layouts, the catalog and reader. See [architecture](docs/ARCHITECTURE.md).
Its sources
live here; the registered project build publishes them to the existing Jekyll
and browser paths. Do not edit those generated copies.

## Source map

| Source here | Responsibility | Published destination |
| --- | --- | --- |
| `navigation/{csse,csp,csa,csh}.md` | Course home entry pages | Dated posts in `_posts/projects/courses/` |
| `pages/course.md`, `pages/blog.md` | Legacy course chooser and global Blogs catalog | `navigation/projects/courses/course.md`, `navigation/blog.md` |
| `_includes/course-document-player.html` | Course branch used by the Blogs-owned post layout | `_includes/course-document-player.html` |
| `layouts/sprint.html`, `layouts/courses.html` | Legacy sprint view and course wrapper | `_layouts/` |
| `_includes/course-*.html` | Course pills and selected course title | `_includes/` |
| `_includes/lesson-{sidebar-nav,topbar,modals}.html` | Desktop/mobile player controls | `_includes/` |
| `_includes/player-pages/` | Home, sprint, week, and Blogs page bodies | `_includes/player-pages/` |
| `_includes/sprint-*.html` | Sprint cards, week cards, and progression modal | `_includes/` |
| `_includes/{announcement_chat,lesson_chat}.html` | Course and document chat | `_includes/` |
| `_includes/{calendar,ocs_calendar_card,ocs_calendar_ticker,announcement_calendar_demo}.html` | Calendar integration and preview interfaces | `_includes/` |
| `plugins/lesson_player_pages.rb` | Generates course player pages from schedule data | `_plugins/lesson_player_pages.rb` |
| `data/{cs,csa,csp,csse,csh}.yml` | Shared sprint definitions and course schedules | `_data/` |
| `js/player/` | Direct course entry and navigation state | Existing `assets/js/` filenames |
| `js/announcement-calendar/` | Calendar cards, ticker, commands, data, feeds, and composer | `assets/js/chat/calendar/` |
| `js/courses.js` | Legacy sprint progression and certificates | `assets/js/projects/courses/courses.js` |
| `sass/main.scss` | Registered project's legacy sprint styling | `_sass/projects/courses/main.scss` |
| `sass/viewing/` | Timeline and announcement-calendar styling | Existing `_sass/open-coding/` filenames |
| `tests/` | Entry, state, completion, rendering, and publication regressions | Not published; root test files delegate here |

The exact file mappings are in [distribution.json](distribution.json). Directory
mappings include all their files recursively. New shared-path resources must be
added there and their generated paths ignored in the root `.gitignore`.

Blogs owns `layouts/post.html`. Document pages and course home/sprint/week/Blogs
overview pages share the reader shell: `plugins/lesson_player_pages.rb`
(`host_in_reader`) gives every `player_page` a `document_reader` membership, and
`reader/overview.html` renders the unchanged `player-pages/<kind>.html` body (or
the home page's announcements/calendar) in the reader's main pane. The overview's
sprint or week is marked current in the navigation; `<` `>` step into the
neighboring lessons, and on home `>` continues the last-read document. The
Courses-owned player (`course-document-player.html`) remains only as the fallback
when the reader is not installed or a lesson is unindexed. Courses'
Blogs page delegates to Blogs' reusable reader with `course=` and `search=true`,
so it lists posts whose `courses` includes that course, including shared lessons,
under a search bar. Both systems preserve the
existing runtime paths and are always-on `:dev` projects.

## Build and development

Both viewer toolbars start with the Home icon and course/context selector above
the two panes. Course titles live in the scrolling navigation pane; course home
pages omit the duplicate body heading. The document reader labels its navigation
with the course title, not the current lesson week. Lesson titles and identities
remain unchanged. Its toolbar shares the viewer link helper in
`assets/js/pages/viewer/toolbar.js` and the viewer toolbar mixin; course ordering
and reader state remain owned by Courses.

In the legacy fallback player, course overview pages switch courses through the
OCS dropdown in the breadcrumb bar. It opens the selected course's home,
preserving `site.baseurl`; the desktop
sidebar and mobile navigation panel retain their close controls, title and
lesson navigation without duplicate course pills. The standalone sprint layout
still uses its existing course menu.

### Canonical document reader

No lesson front matter changes or separate document list are required.
`reader/reader.rb` discovers published `post`/`notebook` documents with categories
or course placements and adds navigation metadata. Categorized `opencs` reference
pages get the same shell through `reader/reference.html`; bespoke application
layouts are not replaced. The original title, permalink, content and assignment
fields remain unchanged.

The original URL accepts `?context=course&course=csp` or `?context=topics`.
Plain links retain the old course-priority default (CSP, CSA, CSSE, CSH); references
without course placement default to Topics. The toolbar offers all configured
OCS courses in the shared `COURSE_ORDER`, plus Topics. Choosing a course declared
in the document changes its navigation in place; choosing another course opens
that course's home without assigning the current document to it. Course
availability comes from the reader index, not the current page's placements.
The sidebar draws existing sprint/week cadence from
course YAML, or category-filtered titles/descriptions using Topics' shared filter
rules. Full-text search remains in `/topics/`. Context changes leave the article,
runner editors, unsaved form fields and submission listeners mounted.

The reader uses the site's live OCS theme tokens: `--panel` for navigation and
toolbar surfaces, the page background for content, and OCS accent buttons/tree
guides for lesson links. Selected links use `fill`; do not reuse the legacy
`lesson-item` class, whose preference-engine override masks selection colors.
Theme changes apply without rebuilding the sidebar or replacing the article.
Reader lesson links override the small control's fixed height so wrapped titles
stay inside their button and do not overlap neighboring rows.
Both course navigation treatments show each week's
completed/total lesson count, and distinguish assignments from references with
their document icons. Lesson titles wrap and a small check marks completion;
the mobile course menu mirrors those indicators. Counts include all lessons,
not only assignments, and follow the existing per-course completion state.

Course home, week and sidebar links carry course context. Topics links
carry Topics/filter context. The reader toolbar's `<` and `>` buttons open the
previous and next document in the selected course or Topics order (the same
targets as the bottom pager) and hide at either end. The bottom pager shows
`< previous title` and `next title >`.

In course context the review circle lives in navigation, not in the document:
with navigation open it sits in front of the current document's row; with
navigation collapsed a `( ) S<n>-W<n>: Title` row appears under the course
heading, identifying the current document's sprint and week. Week transition
pages show the same prefix before their theme, without a review circle; an
untitled week shows only `S<n>-W<n>`. Topics hides the circle because completion
is per course. In course context the
navigation starts with `Course Progress  done/total` (unique lessons, updated
with completion) above a divider; Topics shows its document count there. Course
navigation lists every document placed in the course, the same set as the week
overview, including `search_exclude` or `hide` pages such as CSA MCQ Lessons;
those flags only keep a document out of Topics (`topics: false` in the index).
Sprint and week rows share one treatment, built by one `folder()` helper in
`reader/js/browser.js` and one style rule: an `S<n>` or `W<n>` pill (an OCS
`ocs__btn small pill` holding the arrow) followed by the title, an underlined
link to the overview page. The pill and its arrow open or close the folder; the
title opens the overview. A sprint without a title in its YAML shows
`Sprint <n>`. Sprint pills sit on the left margin with the larger title; weeks
nest one OCS tree level under their sprint, with the done count under the pill
and the title at lesson-row size. Pills grow to the OCS `medium` button height
on mobile. The toolbar `<` `>` and the pager step through the sprint and week
overviews in course order (sprint, its first week, that week's lessons, the next
week...). On desktop the reader
scrolls the current document's row near the top of navigation, so the circle
stays visible. The storage helper's `restore()` keeps the student's saved
sections and only opens (never toggles) the current document's sprint and week.
Navigation sections, scroll and last document use
the existing per-course/per-panel storage helper; switching contexts releases
its old listeners. Completion retains `<course>-lesson-completion` and the
original document URL, with no writes when simply changing views.

`make split-courses` now emits compatibility redirects, not copied lessons.
Old `/topics/view/...` and `/<document>/<course>/` links forward to the original
permalink with context, preserving hashes and filter parameters. Old converted
notebook variants are treated as redirects too; author notebooks are not edited.
Jekyll deduplicates legacy redirect variants before building the catalogs.

The existing Blogs submission forms, runner includes, lesson feedback and grading
helpers execute on the original permalink. Query parameters never enter
`contentUrl` or runner storage keys. **Previously course-split assignments may
have separate historical IDs**: this rollout does not delete or merge their
records; new submissions through redirected URLs resolve the canonical
assignment. Review old assignment rows in the teacher dashboard if needed.

Tests: `bundle exec ruby scripts/test_document_reader.rb`,
`node --test tests/document_reader.test.mjs tests/course_navigation_state.test.mjs`,
and `venv/bin/python -m unittest discover -s tests -p test_convert_notebooks.py`.
The Ruby test renders a real shared Intro to JavaScript lesson at both baseurls
and executes its assignment-resolution script against a mocked backend.

### Optional sprint introductions

Add `direction_include` to a course's sprint in `data/<course>.yml`:

```yaml
Sprint3:
  title: Creating a game for N@tM
  direction_include: projects/courses/sprint-intro/csse-sprint-3.md
  start: 9
  end: 12
```

Author ordinary Markdown in `data/sprint-intro/`, beside the course YAML.
Use Markdown headings, lists, tables, and links; do not add frontmatter.
The distribution manifest publishes an include copy automatically under
`_includes/projects/courses/sprint-intro/`. The existing `_includes/projects/`
ignore rule covers it; no per-sprint ignore rules or Makefile changes are needed.
The publisher tracks these outputs for project cleanup and removes unchanged
outputs from previous destinations when republishing.
The sprint template explicitly uses Jekyll's built-in `markdownify` filter;
Markdown inside an include is not automatically converted just by its extension.
Jekyll renders Liquid links, converts Markdown to HTML, and the template applies the shared
OCS heading, text, table, and scrolling-table classes inside an OCS card.
There is no hand-authored or version-controlled rubric HTML.
The shared
`_includes/player-pages/sprint.html` renders it after the complete Weeks card
(including its statistics). The field is optional and course-specific, including
when a sprint uses a shared description. A configured missing include fails
the Jekyll build instead of silently hiding instructions.

CSSE Sprint 3 provides the first example, with a phase-based assignment rubric
worth 13 regular points plus 1 bonus point. Rubric edits belong in the Markdown.
The former objectives notebook has been removed; its link is no longer included.

Publish with `make -C _projects/systems/courses assets`. Test optional rendering,
placement, shared-sprint behavior, rubric totals, and missing includes with
`bundle exec ruby _projects/systems/courses/tests/test_sprint_direction.rb`.

Like [calendar](../calendar/README.md), this project uses the generated
[shared Makefile](../../_template/Makefile), not a versioned local override.
It is already registered as `systems/courses:dev` in
[_projects/.makeprojects](../../.makeprojects), so the site's `dev` build always
publishes it before Jekyll starts.

```sh
make generate-makefiles
make -C _projects/systems/courses assets
make -C _projects/systems/blogs assets
make -C _projects/systems/courses build
make -C _projects/systems/courses watch
```

Use the root [Makefile](../../../Makefile) for normal site workflows. Registered
builds generate `_sass/projects/_all.scss` after project publication. A standalone
`assets` command publishes this kit but does not build the whole site.

For projects with `distribution.json`, the manifest owns JavaScript and Sass
publication instead of the generic whole-folder copy. The template still emits
the project's CSS entry and publishes navigation/index/notebook content.
Sources are published before the index triggers a Jekyll rebuild.

Publication is content-stable: unchanged files are not rewritten. The watcher
fingerprints manifest sources, including layouts, includes, plugins, YAML,
styles, and entry pages, and requests a rebuild when they change. Removing a
file from a mapped directory or removing a mapping removes its previous output;
missing explicitly mapped sources fail with an actionable error.

The ignored `.project-distribution-cache/` records output ownership and content
checksums. Cleanup removes only previously published manifest files, refuses to
delete modified output, and leaves sources/shared resources alone. It also
works after a manifest is removed. Do not use `clean` while the site's watcher
or server is running. Restart `make dev` after changing the shared template so
the regenerated project Makefile and watcher use the new rules.

Styles retain their existing import locations and order in
`_sass/open-coding/_main.scss`; `sass/main.scss` and
`sass/viewing/timeline.scss` are distinct legacy style layers, not interchangeable
copies. Relative mixin imports resolve at the published paths. Ruby Sass must
remain supported.

## Shared dependencies and integration boundaries

This is a reusable frontend kit, not a standalone backend or complete theme:

- **Site shell:** `_config.yml`, `_layouts/opencs.html`, and
  `_includes/themes/minima/header.html` remain site-owned. The header uses
  `[data-course-entry]` and the published course-entry helper.
- **Authentication/configuration:** [login](../login/README.md) owns the navbar's
  signed-in state (`js/navbar-login.js`), and `assets/js/api/config.js` remains
  shared. The header passes this kit's course-entry helpers to Login's
  `startNavbarLogin`, so Login selects a course through the helper rather than
  maintaining a second routing policy; `tests/course_entry.test.mjs` runs that code.
- **Document services:** reading time, TOC, submenu, Gist export/settings,
  runner I/O, grading/submission helpers, and Utterances remain shared. Lesson
  sources remain in their registered lesson projects, notebooks, and DOCX.
  Subject/activity-specific lesson layouts and games remain separate; their
  existing completion-helper URLs are supplied by Blogs. Legacy study/capture
  viewers still consume shared Fabric.js and `assets/js/solitaire/ai-grader.js`.
- **Chat:** shared `assets/js/chat/rich-text.js`, group-management clients,
  SockJS/STOMP libraries, and Spring `/ws-chat` remain external dependencies.
  The group dashboard and lesson chat contain parallel chat logic; synchronize
  relevant fixes rather than creating another implementation.
- **Calendar:** [calendar](../calendar/README.md) owns its API/UI runtime and
  `assets/js/projects/calendar/` modules. This kit owns the consuming interfaces.
  `_data/school_calendar.yml` stays shared. Calendar sync requires calendar to
  be built; courses being `:dev` does not itself enable calendar's whole dashboard.
  The calendar ticker links events to their linked docs with calendar's
  `CalendarDocLinks.js`, imported only when calendar is built (`site.static_files`);
  without it every item opens `/calendar`. A doc on another site opens the
  calendar too, because any signed-in account can add an event.
- **Curriculum reporting:** college topic maps, report templates, reference
  navigation, and curriculum-specific tests remain with the curriculum system.
- **Backend contracts:** enrollment, calendar, announcements/chat, and assignment
  submission still call the existing services. Moving sources does not change
  API origins, credentials, or authorization.

## Preserved behavior

- The header opens `/navigation/courses/<course>/` (Home/Announcements) directly.
  The topbar no longer has a Blogs shortcut (Topics replaces it); the generated
  Blogs page still shows Home > course > Blogs.
  Course breadcrumbs use the short pill name (CSSE/CSP/CSA/CSH), while the
  navigation panel retains the full course title.
  New guests default to CSSE through
  `_config.yml`'s `default_course`. Returning guests use `ocs-selected-course`;
  signed-in users prefer their saved enrolled course, otherwise their first
  enrolled course in CSSE/CSP/CSA/CSH order.
- Course homes remain `/navigation/courses/<course>/` and render their
  announcements/calendar inside the reader shell (legacy player as fallback). Legacy chooser/catalog routes remain available.
- The announcements have no header box: the chat's calendar button and
  connection pill sit in the week calendar's header row. `mountWeekView({ tools })`
  hands them to `WeekRowTools.place` (`js/announcement-calendar/calendar-feed.js`),
  which puts `start` nodes before `<` `>` and wraps the row in `ocs__card-header`
  with `end` at the far right (the row wraps on a phone). The chat finds them
  once in `[data-hook="calendar-tools"]`; each new week view (live, then preview
  if the connection fails) moves them into its row. Without `tools` the week view
  is unchanged (the calendar card). The week view, and the ticker's check of whether
  it fits, run for a new width on the next animation frame (`WidthWatcher` in
  `js/announcement-calendar/width-watcher.js`): a redraw inside the ResizeObserver
  callback changes the element's own size while the observer is still reporting, and the browser then fires the error "ResizeObserver
  loop completed with undelivered notifications" (Safari shows it in its console).
  Tests: `node --test tests/week_row_tools.test.mjs tests/width_watcher.test.mjs tests/calendar_ticker.test.mjs`,
  `bundle exec ruby scripts/test_course_landing_pages.rb`.
- Above the announcements, a calendar ticker (`ocs_calendar_ticker.html`,
  `CalendarTicker` in `js/announcement-calendar/calendar-ticker.js`) shows the
  course's events from today through the look-ahead in `_config.yml`'s
  `calendar_ticker` (`school_days_ahead` school days, or `days_ahead` days without
  school weeks; 5 and 7 when unset), each linking to its linked doc on this site or
  else the calendar. An event's own Ticker alert (the Calendar system's
  `CalendarAlerts.js`) shows it that many days before its date instead, at most
  `alert_limit_days` ahead (30 when unset). Spring's calendar answers only signed-in
  visitors, so signed out, with nothing coming up, or on `spring: false` there is
  no bar. When the Events system is built, the include names `/events/upcoming.json`
  (`data-events-url`, with `data-baseurl`) and the bar adds the course's event pages:
  those whose `room` is the course or that list it in `categories` (`TickerItems.eventPages`),
  read with no sign-in cookie, so a signed-out visitor sees them too. They keep to the
  look-ahead, come after the day's calendar events, link to their page, and one that a
  calendar event of the same day already links to shows once. Tests:
  `node --test tests/calendar_ticker.test.mjs`, `bundle exec ruby scripts/test_calendar_ticker.rb`.
- The generator creates sprint and Blogs pages, and week pages only for weeks
  with lessons. Sidebar links and generated URLs must stay aligned.
- Desktop and mobile panels put course buttons first, X at upper-right, and the
  selected title below. Hamburger controls open navigation; closing returns focus.
- Previous/Next and reading completion are icon-only with accessible
  labels. Arrows appear on lessons and sprint/week introductions. Completion
  appears only on lessons.
- `ocs-course-navigation:<course>:<panel>` stores expanded sections, scroll,
  and the last document separately for desktop/mobile. Blogs remains in the
  main pane while the last document is highlighted for resuming; no automatic
  redirect or completion occurs.
- Existing lesson completion keys/order, sprint progress, priorities, and
  certificate behavior are preserved.

## Validation

Root entry points preserve existing test commands while the test implementations
live with the kit and read source files rather than stale generated copies:

```sh
node --test tests/course_entry.test.mjs tests/course_navigation_state.test.mjs tests/lesson_completion.test.mjs
bundle exec ruby scripts/test_course_distribution.rb
bundle exec ruby scripts/test_course_landing_pages.rb
bundle exec ruby scripts/test_player_pages.rb
bundle exec ruby scripts/test_blog_catalog.rb
```

Publication tests use isolated temporary destinations, not a live site cleanup.
Also verify a registered-project build, a Jekyll/Ruby-Sass build, and desktop/mobile
course entry, document selection, Previous/Next, completion, and navigation resume.
