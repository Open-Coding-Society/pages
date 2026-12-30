---
layout: post
title: Grades Architecture
description: How the Grades pages, their sidebar and their section links fit together, and which grading files other systems load.
categories: [Systems]
permalink: /systems/grades/architecture/
show_reading_time: false
---

## View and data source

Grades is an `opencsplus` sidebar hub with OCS cards, tables and
hash-selected dashboard sections. The hub and sidebar links come from
`data/grades_hub.yml` and `data/grades_sidebar.yml`; submission and grading
views load their live data from Spring APIs.

## Where Grades starts

The top nav's **Grades** link (`navigation/projects/grades/index.md` in `_config.yml`'s
`nav_pages`) opens `/grades/`. That hub page loops over `data/grades_hub.yml`
and shows three native `<details>` cards: Grade, Reflect and Submissions. All start
collapsed; opening a card reveals links to existing pages and sections. Their
shared `name` lets supporting browsers keep one card open at a time. No extra
JavaScript is needed for disclosure.

## Sidebar

Grades pages use the `opencsplus` layout, as do Profile and toolkit pages. It
chains to `opencs` and reuses the sidebar include, which reads `page.sidebar`
as the name of a data file, optionally under `page.sidebar_project`:

```liquid
{% raw %}{% assign sidebar_name = page.sidebar %}
{% assign sidebar_data = site.data.projects[page.sidebar_project][sidebar_name] %}
{% for section in sidebar_data %}{% endraw %}
```

Grades pages set `sidebar: grades_sidebar` and `sidebar_project: grades`; other pages keep the Profile
sidebar. The `sidebar:` must be in the page's own front matter, not its layout's,
because Liquid's `page` doesn't see layout front matter. The same goes for
`active_tab`, which is why `pages/retrospective.md` sets it itself.

The Grades include (`_includes/navigation.html` in this project) renders exactly
three expandable sidebar groups from `data/grades_sidebar.yml`. On the hub all
are closed; on another grading page only its current group starts open. Grades
navigation is shared by all account roles; each destination still enforces its
own access checks. The Profile/toolkit role-specific menus are unchanged.

## Sections

Analytics Dashboard, Retrospective and Submissions show one section at a time and
have no tab bar. The sidebar lists an item's `children` inside its expandable group:

```yaml
- id: retrospective
  title: Retrospective
  url: /retrospective
  children:
    - section: growth
      title: Growth Over Time
```

Each child links to `url#section`, and the hub links the same way
(`/analytics-dashboard#grade`). On the page, every section element carries
`data-section="<name>"`, and the shared
`assets/js/pages/viewer/section-navigation.js` does the rest:

1. `followSectionHash(names, show, canOpen)` calls the page's `show(name)` for the
   section `location.hash` names, then again on every `hashchange`. A sidebar click
   on the same page changes only the hash, so the page doesn't reload.
2. An unknown name, or one `canOpen` refuses, opens the first section. Submissions
   passes `!TEACHER_SECTIONS.includes(name) || isAdmin` after its admin check
   (`TEACHER_SECTIONS` is `all-submissions` and `requirements`), so
   `/submissions#all-submissions` leaves a student on My Submissions.
3. The sidebar include puts `data-sidebar-section` only on the current page's
   links, so `markSidebarSection` sets `aria-current` on the shown one.
   Navigation uses the shared OCS tree and card classes.

The old `assets/js/grades/page-sections.js` URL re-exports these functions for
cached pages. Navigation between different pages remains ordinary links; the
shared module handles sections within a page.

Each page still checks the viewer's role itself; the hub and the sidebar only label
teacher links (`audience`). The `created-assignments` section is labelled
"Teacher Dashboard" in the data files, so the label never changes after the page loads.
On `/submissions` with no hash, teachers and admins open it and everyone else opens
My Submissions. Every section starts hidden until the role is known.

## Due soon

My Submissions opens with what the student's courses have due in the next 14 days and what is
overdue and not handed in (`js/submissions/due-soon.js`), from Spring's
`GET /api/assignments/upcoming`. The section stays hidden when there is nothing due or the list
can't be read. Test: `node --test tests/due_soon.test.mjs`.

## Teacher Dashboard

The `created-assignments` section of `/submissions`
(`_includes/submissions/creator-dashboard.html`) has three tabs that share one filter bar:

| Tab | Shows |
| --- | --- |
| Incoming submissions | One compact row per submission (student, lesson, status, grade, submitted time, View); quality is in the View modal. The time is Spring's `submittedAt`, "—" when unknown or when Spring doesn't send it yet |
| Lessons | One row per lesson with its submission counts, graded share and creators |
| Analytics | Totals, grading progress, grade spread, and lists of lessons to grade and of topics and creators |

| Module | Responsibility |
| --- | --- |
| `creator-dashboard.js` | Loads lessons and submissions, owns the filter state, wires the parts |
| `dashboard-filters.js` | Pure filtering, unit tree, URL state, filter chips |
| `dashboard-filter-panel.js` | Draws the filter bar (popovers, unit search) and reports changes |
| `dashboard-creator-picker.js` | The "Created by" search box and its suggestions |
| `dashboard-incoming.js`, `dashboard-lessons.js`, `dashboard-analytics.js` | Tab bodies (HTML strings) |
| `submission-detail.js` | The View modal: content, AI summary, grading, Save & next |
| `submissions-csv.js` | Incoming's Download CSV: every filtered submission, on all pages |
| `similarity.js` | Teachers' Check similarity modal: Spring requests, polling, results and Compare |

Data sources: Spring's `/api/assignments/managed` and `/api/assignment-submission-view/managed`.
`assets/data/assignment-course-manifest.json` adds each lesson's frontmatter `categories`
(topics), `title` and course `weeks`. Topics adds its primary topics, unit names and
`unitOf(title)`, imported in `pages/submissions.md`. Lesson filters (topics, units, lessons,
created by, classes, team-taught, course week) choose lessons; submission filters (search, status,
course, quality, grade source, open/final) choose their submissions. Each tab uses only its own
filters (`filtersForView`): the submission filters apply only on Incoming, so the Lessons tab
always counts every status, searches lesson names and adds the activity filter. Analytics uses
no filters: the bar hides there and the tab always covers every lesson, while the other tabs
keep their filters for when the teacher returns. Controls marked `data-views` show only on
their tabs. The filter state is kept in the URL query; the hash still picks the section.

A lesson's classes are its frontmatter `courses` (the manifest's `courseCodes`), always listed
CSSE, CSP, CSA, CSH, then any other class (`classesInOrder`). Incoming shows them under each
lesson's name. Advanced filters' Classes checkboxes start all checked; the state stores the
unchecked ones (`hiddenClasses`, `?hideclass=CSH`), so the default needs nothing in the URL. A
lesson shows while any of its classes is checked, on Incoming and Lessons alike.

Styles: the dashboard uses OCS elements only (`ocs__links` rows, `ocs__combobox`, `ocs__popover`,
`ocs__bar-list`, `ocs__stats`, `ocs__tabs`, `ocs__modal`, `ocs__table--list`). The
`teacher-dashboard` rules in `sass/submissions.scss` lay out only what is the page's own: its
padding, the growing search box, the Advanced filters' field grid and the Analytics cards.

Nothing in the bar pushes the page down. Units & lessons and Advanced filters are OCS
`ocs__popover` disclosures anchored to their row (`ocs__popover-anchor`), closed by Escape, a click elsewhere or Done; only one is open at
a time. The unit picker has its own search (`searchUnitTree`), which narrows the list without
filtering the dashboard. "Created by" is an `ocs__combobox` (`dashboard-creator-picker.js`) that suggests
creators as the teacher types, each with what picking them would show on the open tab:
submissions on Incoming, lessons on Lessons, counted with the other filters applied.

### Batch AI grading

Both **Re-run AI grading** buttons and their retries send one
`POST /api/submissions/ai-grade/batch/{id}` per eligible item, even for a single result.
Spring tries House, system Gemini and system Groq before the requester's personal Gemini
and Groq. Individual **AI Regrade** still posts to `/api/submissions/ai-grade/{id}` and
tries personal keys first. Deploy Spring's batch route before publishing these clients.

### Similarity

Teachers and admins (the dashboard's `teacherView`, the same `isAdmin` check as the rest of the
page) get a Check similarity button on every Lessons row; creators and graders who aren't
teachers never see it, and Spring answers them 403. A click posts
`/api/assignments/{id}/similarity/scan`: Spring compares every student's latest submission (code
from the runners they selected, and text answers), asks the AI about the closest pairs through the
same school-first order as batch grading, and keeps the pairs it judged similar.
Teachers need no key of their own. `similarity.js` keeps the parts
apart: `SimilarityRequests` turns each answer into a typed result (`started`, `running`,
`forbidden`, `noScan`, …), `SimilarityPoller` reads `GET /similarity` every 3 seconds until
the scan is DONE or FAILED and stops when the modal closes, `SimilarityView` draws the results,
and `SimilarityCheck` runs the `#creator-similarity` modal. Results say when the scan ran and how
much it checked, then list flagged pairs by score (an `ocs__status-pill`, bad from 80, warn from
50) with the AI's reason; Compare (`GET /similarity/pairs/{flagId}`) shows both compared texts side
by side in an `ocs__split`. No flags is an `ocs__callout`, and so is a refusal or a failed scan (`AI_UNAVAILABLE` when no AI
route answered). Every name, reason and text goes through `escapeHtml`.

Analytics lists (needs grading, by topic, by creator) are `ocs__bar-list` rows and show their first five. A longer list
gets its own search box and Show all, which scroll inside the card. Rows are shortcuts that
start from cleared filters: a lesson opens its submissions in Incoming, and a topic or a creator
shows those lessons in Lessons.

## Lesson requirements

The `requirements` section of `/submissions` (`_includes/submissions/requirements.html`) lets a
teacher require "complete any N lessons from unit U" (such as Java Unit 2) for chosen students, then read
who has met it. Only teachers and admins get it: the page mounts it only when `user-info`'s
`isAdmin` (which includes `ROLE_TEACHER`) is true, and Spring refuses everyone else.

| Module (`js/requirements/`) | Responsibility |
| --- | --- |
| `requirements-api.js` | `RequirementsApi`: every request, and `RequirementsApiError` (`status`, Spring's `error` text) |
| `requirements-format.js` | Pure: progress rows ("x of N", met or short, late count), the all / not-met filter, unit names (`createUnitLabel`), titles, dates, the request body and its checks |
| `requirements-render.js` | Pure HTML strings; every value from Spring goes through `escapeHtml`, and lesson links are always joined under `baseUrl` |
| `requirements-view.js` | `mountRequirements`: loads the units once, and wires the form, student picker, list and progress table |

**What counts.** A lesson is an assignment whose `unit` matches the requirement, whatever courses
place it in their weeks. It counts once the student, or a group the student belongs to, has at
least one submission for it; revisions and duplicate rows count once. Work first submitted after
the due date still counts and is marked late; work from before Spring logged submission times has
no time and is never late.

**Where units come from.** A unit is a key `<topic>:<number>`, such as `java:2`, worked out from
the lesson itself: its first `categories` entry that Topics lists as primary (`topics_primary.yml`),
lowercased, and the unit in its title (`2.03 if Statements`, `Unit 2 Quiz`; a year such as
`2016 FRQ 3` is not a unit). It is the same key the Teacher Dashboard's Units & lessons filter uses
(`describeLessons` with Topics' `unitOf(title)`, `?unit=java:2`). `scripts/sync_assignments.py`
(`LessonUnits`) sends it to Spring's auto-create as `unit` on every sync, blank when the title names
no unit, and only the sync bot may set it. Both rules are checked against
`tests/fixtures/lesson_units.json` (`lesson_units.test.mjs`, `scripts/sync_assignments_test.py`).
The section names units from `topics_units.yml`: `java:2` reads "Java Unit 2 · Selection and
Iteration". The AP Java lessons are units 1–4 by their numbering, most of them not placed in CSA's
weeks, so units are not tied to a course.

**Spring endpoints** (`mvc/lessonrequirements`, all teachers and admins; refusals are `{"error": "..."}`):

| Request | Answer |
| --- | --- |
| `GET /api/lesson-requirements` | `[Requirement]`, newest first |
| `POST /api/lesson-requirements` with `{unit, requiredCount, dueDate, studentIds}` | 201 `Requirement` |
| `PUT /api/lesson-requirements/{id}`, same body | `Requirement` (replaces every field) |
| `DELETE /api/lesson-requirements/{id}` | 204 |
| `GET /api/lesson-requirements/{id}/progress` | `[{personId, uid, name, completedCount, requiredCount, met, lessons: [{assignmentId, name, contentUrl, firstSubmittedAt, late}]}]` |
| `GET /api/lesson-requirements/units` | `[{unit, lessonCount}]`, by topic, then numbers by value |

`Requirement` is `{id, unit, requiredCount, dueDate, createdBy, createdAt, updatedAt,
lessonCount, studentCount, students: [{id, uid, name}]}`; `id` is a UUID, `dueDate` is `yyyy-MM-dd`
or null, and `firstSubmittedAt` is a local date-time or null. A create or update is refused with
400 for a missing unit, a unit with no lessons, a count below 1 or above the unit's lessons, a
bad date, or no (or unknown) students. The student picker reuses `GET /api/people/search?query=`
and `GET /api/groups/search?name=` (a group's members, without mentors).

## Phones

`_layouts/opencsplus.html` uses the existing OCS-SASS `ocs__split--aside`
layout. A single native disclosure contains the navigation, starts open, and can
be collapsed. The shared layout stacks it above the content at 768px and below.
The hub uses shared cards, navigation cards, stacks and trees, with native HTML
expansion. There are no custom hub or navigation style rules.

## Spring links

A hub link with `spring_path` (the Assignment Tracker) gets its address from
`config.js`'s `javaURI` when the page loads, and is left out when `_config.yml`
sets `spring: false`.

## Files other systems load

Grades publishes its standard directories under `projects/grades`. Blogs and
Courses load `assets/js/projects/grades/submissions/grading.js`. The old JS
URLs remain re-exports for cached pages, including:

- `assets/js/submissions/grading.js`: the shared submission grading API.
- `assets/js/analytics/forecast-retrospective.js`: the retrospective module.

The analytics modules import `../../../api/config.js` relative to their
published project folder. The manifest maps only the home page and the old
compatibility URLs; the publisher tracks the other files by directory.

## Tests

The tests live in `tests/` here and read the sources, not the published copies,
so they pass before a build. `scripts/test_grades_hub.rb`,
`tests/test_submission_grading.mjs`, `tests/test_creator_dashboard.mjs` and
`tests/test_lesson_requirements.mjs` load them with one line each.
