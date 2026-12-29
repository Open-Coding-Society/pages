# OCS Education trial

This site is assembled from Pages projects tagged `education` for a computer
science classroom. It uses Flask and Spring, including Courses, Lessons, Grades,
Lesson Feedback, Help Desk, Classroom Management, Profile, Messages, Calendar,
Events, Topics, GameBuilder and UI Builder. AI grading and the AI chatbot work
only when the backends are configured with an AI key. CS Pathway, Onboarding
and Calls are not included.

Find the Flask lessons under Topics > Flask.
The `/flask` and `/flask/api` maps ship with the project. Building the lessons
imports readings from the Flask repository's `docs/` directory; for an offline
build, set `FLASK_DOCS_DIR` to that directory in a local checkout.

The site updates itself from Pages every six hours with
`.github/workflows/sync-from-pages.yml`. Change shared content in Pages, not here:
the next sync replaces edits to the files listed in `.education-managed-files.json`.

Run `make education` after installing the Ruby and Python dependencies. The site
is a trial; review the shared files, school references, backend settings and
content before release.
