# OCS Education trial

This site is assembled from Pages projects tagged `education` for a computer
science classroom. It uses Flask and Spring, including Courses, Lessons, Grades,
Lesson Feedback, Help Desk, Classroom Management, Profile, Messages, Calls,
Calendar, Events, Topics, GameBuilder, UI Builder and the Platformer3x lessons.
AI grading and the AI chatbot work only when the backends are configured with
an AI key. CS Pathway and Onboarding are not included.

Video calls start from a group's or direct message's Call link in Messages, or
from a matched Help Desk request. A call holds up to 8 people. The browsers send
the video to each other, so there is no video server to set up, and Spring
decides who may join. To turn calls off, set `calls.enabled` to `false` in
Pages' `education/_config.preview.yml`, because a transfer replaces this
repository's `_config.yml`. In your own copy, change `_config.yml`.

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
