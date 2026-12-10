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
`nav_pages`) opens `/grades/`. On a site with Spring the page starts with the
**overview** (below). Under it, the hub loops over `data/grades_hub.yml`
and shows three native `<details>` cards: Grade, Reflect and Submissions. All start
collapsed; opening a card reveals links to existing pages and sections. Their
shared `name` lets supporting browsers keep one card open at a time. No extra
JavaScript is needed for disclosure.

## Overview and View Grades

The landing page's overview shows four things:

- a stats row: Overall, Graded, Awaiting a grade, and Due in 7 days
- **Coming up**: work due in the next 14 days, grouped as this week, next week and later
- **Recent grades**
- **By course**: points earned over points possible for each course

View Grades (`/student/view-grades`) reuses the stats row and adds a course filter and
one row per assignment, with a **Total** row (points earned over points possible).
The modules in `js/overview/` are split as follows:

| Module | Job |
|---|---|
| `grades-data.js` | Fetches only. Spring: `user-info`, `person/uid`, `assignment-submission-view/list`, and `assignments/debug` (the only list with `contentUrl` and `dueDate`). Flask: `/api/user/class`, the student's courses (null when unavailable, meaning every course). The site: `assets/data/assignment-course-manifest.json`. 401/403 from Spring is a `SignedOutError`. |
| `grade-summary.js` | Pure. The viewer's newest submission per assignment. Points come from the assignment with the same **id**, never a matching name. Totals, by course, recent. |
| `deadlines.js` | Pure. Due dates and the upcoming window. |
| `grades-landing.js`, `view-grades.js`, `stats-view.js`, `problem-view.js`, `dom.js` | Rendering with OCS elements (`ocs__stats`, `ocs__nav-card--compact`, `ocs__bar-list`, `ocs__table`, `ocs__status-pill`). Text is set as text. Source and Final pills come from `grading.js`'s `gradePills`, and History is its `showGradingHistory`. |

**Due dates.** A due date the teacher set in Spring (`dueDate`, `MM/DD/YYYY`) wins.
Otherwise the due date is the Friday of the lesson's course week (`courses.<course>.week`
in the manifest), taken from `_data/school_calendar.yml`, which `index.md` writes as
`#gradesSchoolWeeks`. Weeks off (`skip_week`) give no date. When a lesson is in two of
the student's courses, the earlier Friday wins. Manifest and Spring addresses are
compared by path (`normalizeContentUrl`), with origin, baseurl and trailing slash removed.

**Upcoming only.** Coming up never lists overdue, missing or required work. Required
lessons and completion are a separate feature; keep them out of this page.

Text and settings (`days_ahead`, `soon_days`, `recent_count`) are in
`data/grades_overview.yml`, which both pages write as `#gradesOverviewSettings`.
Without Spring (`spring: false`) the landing page writes no overview and no script.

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
   passes `name !== "all-submissions" || isAdmin` after its admin check, so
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

## Teacher Dashboard

The `created-assignments` section of `/submissions`
(`_includes/submissions/creator-dashboard.html`) has three tabs that share one filter bar:

| Tab | Shows |
| --- | --- |
| Incoming submissions | One compact row per submission (student, lesson, status, grade, quality, View) |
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

Analytics lists (needs grading, by topic, by creator) are `ocs__bar-list` rows and show their first five. A longer list
gets its own search box and Show all, which scroll inside the card. Rows are shortcuts that
start from cleared filters: a lesson opens its submissions in Incoming, and a topic or a creator
shows those lessons in Lessons.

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
`tests/test_submission_grading.mjs` and `tests/test_creator_dashboard.mjs` load
them with one line each. The overview's tests are `deadlines.test.mjs`,
`grade_summary.test.mjs` and `overview_pages.test.mjs`. The last of these runs both
pages on the Messages fake DOM with a fake fetch. Run them with
`node --test _projects/systems/grades/tests/*.test.mjs`.
