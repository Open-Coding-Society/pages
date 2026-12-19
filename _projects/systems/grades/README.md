# Grades

Grades holds every page where students see, predict and reflect on their grades
and where work is submitted and graded. It has its own top-nav link (**Grades**,
beside Topics) and its own sidebar, so it is separate from Profile.

See [Grades architecture](docs/ARCHITECTURE.md) for how the pages, section links and
sidebar fit together and which shared files other systems load.

The [overnight grading proposal](OVERNIGHT_GRADING_PLAN.md) reviews the current
flow and priorities for moving to local AI with durable background grading.

## Pages

| Page | Address | Sidebar item |
|---|---|---|
| Grades hub: expandable Grade, Reflect and Submissions groups | `/grades/` | Grading hub |
| View Grades | `/student/view-grades` | View Grades |
| Analytics Dashboard: OCS Analytics, GitHub Analytics, Grade Predictor, Skill Passport | `/analytics-dashboard` | Analytics Dashboard |
| Retrospective: Sprint Reflection, Growth Over Time, Forecast Retrospective | `/retrospective` | Retrospective |
| Submissions: My Submissions, Teacher Dashboard, All Submissions, Requirements | `/submissions` | Submissions |

## Sidebars

Every page above sets `sidebar: grades_sidebar` and `sidebar_project: grades`, so it shows the Grades sidebar
(`data/grades_sidebar.yml`). Profile, Dashboard/Preferences and the toolkit pages
keep the Profile sidebar (`_data/projects/profile/profile_sidebar.yml`), which no longer lists
grading pages. The shared include `_includes/aesthetihawk/sidebar.html` picks the
file named by the page's `sidebar:` and falls back to the Profile sidebar. Each
item's `id` matches the `active_tab` of the page it highlights. The sidebar starts
with only Grade, Reflect and Submissions; native disclosures reveal the pages and
sections below them. Only the current page's group starts open.

Analytics Dashboard, Retrospective and Submissions have no tab bar. The sidebar
lists each one's sections inside its expandable group (`children` in
`data/grades_sidebar.yml`), and each links to `page#section`. The page shows the
section the hash names and marks its link using the shared
`assets/js/pages/viewer/section-navigation.js`. All Submissions and Requirements
are marked for teachers; anyone else who opens them stays on My Submissions.

## GitHub repositories

The Analytics Dashboard's GitHub section lists every Open-Coding-Society repository, forks,
archived and empty ones included (each with a badge), with the student's commits and lines in
each (`js/analytics/org-repos.js`). The list comes from GitHub's public API in the browser
(`/orgs/Open-Coding-Society/repos`, 100 a page, following the Link header), so new repositories
appear without a code change. Signed-out GitHub requests are limited to 60 an hour per network,
so the list is kept an hour in localStorage (`ocs-grades:org-repos:`) and the limit is shared
with Messages' GitHub cards (`ocs-github:limited-until`). While the limit is used up the card
shows an older copy, or else Flask's proxy (`/api/analytics/github/org/<org>/repos`), and says
so; with neither it says why instead of staying blank. Commit counts come from Flask's
`/api/analytics/github/user/commits`, which reads only the repositories GitHub lists as ones
the student contributed to (the first 50, forks not included), so a commit made only in an
organization fork is not counted until Flask reads every organization repository.

## Lesson requirements

The Requirements section of `/submissions` lets a teacher require "any N lessons of a unit"
(such as Java Unit 2 · Selection and Iteration) for chosen students (searched by name, or
added a whole class period or group at a time) and shows who has met it: "x of N", a Met /
Not met pill, late lessons, and the lessons that counted. A lesson counts once the student,
or a group they belong to, has submitted it. A lesson's unit comes from its title and primary
topic ("2.03 if Statements" in Java is `java:2`), the same units as the Teacher Dashboard's
filter; `scripts/sync_assignments.py` sends it to Spring. Data comes from Spring's
`/api/lesson-requirements` (teachers and admins only). See
[the architecture](docs/ARCHITECTURE.md#lesson-requirements).

## Phones

At 768px and below the side column is hidden, and the same links fold into a
**Grades navigation** at the top of the page (`_layouts/opencsplus.html`), so the Profile pages
get it too.

## Files

| Source | Published to | What it is |
|---|---|---|
| `index.md` | `navigation/projects/grades/index.md` | the `/grades/` hub |
| `data/` | `_data/projects/grades/` | hub links and sidebar, accessed as `site.data.projects.grades` |
| `pages/` | `navigation/projects/grades/` | all Grades pages, with unchanged permalinks |
| `_includes/` | `_includes/projects/grades/` | the Teacher Dashboard and Requirements sections |
| `js/` | `assets/js/projects/grades/` | analytics, grading, requirements and shared-section modules |
| `sass/` | `_sass/projects/grades/` | page styles, imported in `_sass/open-coding/_main.scss` |
| `compatibility/` | `assets/js/` | re-exports for cached pages using old module URLs |

`distribution.json` opts into standard directory publication and maps only the
hub and compatibility URLs as exceptions (see `_projects/REGISTRATION.md`).
The publisher removes obsolete cached outputs and handles new or deleted files.
Git ignores the published copies: edit the sources here.

## Similarity

Teachers and admins check an assignment for copied work from the Teacher Dashboard's Lessons
tab (Check similarity, `js/submissions/similarity.js`). Spring asks the AI through the same path as
grading (the house model, such as OCS Intelligence, then personal and school keys), so teachers
need no key of their own; see
[the architecture](docs/ARCHITECTURE.md#similarity).

## Styles

The pages reuse OCS cards, tables, controls, status and loading elements.
Submissions uses the shared stack, modal and spinner; its dialog and spinner
rules keep the page-specific dimensions, backdrop and loading adjustments. Grades styles also
use the shared `surface` and `kicker` mixins for page-specific panels and labels.
Analytics retains its responsive chart layout and modal sizing.

## Tests

- `bundle exec ruby scripts/test_grades_hub.rb`: every hub link and every section
  the sidebar lists opens a page that exists and a `data-section` that page has, and
  the top nav lists the hub.
- `node --test _projects/systems/grades/tests/page_sections.test.mjs`: which section
  a hash opens, and which sidebar link is marked.
- `node --test _projects/systems/grades/tests/page_scripts.test.mjs`: every page's inline
  module script parses. One syntax error (such as a function declared twice) stops the
  whole script, so the page's loading spinners never clear.
- `node --test _projects/systems/grades/tests/org_repos.test.mjs`: the GitHub section's
  repository list (paging, the hour's copy, the shared rate limit, the fallbacks and their
  messages) and the commits counted in each repository.
- `node --test tests/test_submission_grading.mjs tests/test_creator_dashboard.mjs`:
  the grading calls and the creator dashboard, including the similarity check
  (`tests/similarity.test.mjs`).
- `node --test tests/test_lesson_requirements.mjs`: the requirements request class,
  progress formatting and the escaping of names, titles and links.
- `node --test tests/v2_pages.test.mjs`: the main pages, remaining `/v2` redirects,
  and that the Grades and remaining `-v2` stylesheets are imported.
- `bundle exec ruby scripts/test_system_project_distribution.rb`: publication and
  migration of the Grades pages, including their original routes and removal of old posts.

The Grades hub, submission grading and creator dashboard root tests load the tests
in `tests/` here, so they run before a build.
