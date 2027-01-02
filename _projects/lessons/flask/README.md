# Flask Lessons

This registered lesson project owns the Flask notebooks and authored Markdown
previously scattered through `_notebooks/CSP/flask`, `_posts/CSP/flask`, and
the Foundation tools references. Notebook sources are flat in `notebooks/`;
authored Markdown and historical Markdown-only exports are in `docs/`.
Edit these sources, not the published copies. Authored documents mirror into
`_posts/projects/flask/docs/`; converted notebooks remain under `_posts/projects/flask/`.

The same Flask lessons ship in Pages and OCS-in-a-Kit Education. Browse them
at `/topics/?category=flask` or `/navigation/flask/`. Use `categories: [Flask]`
with secondary tags such as `APIs` or `DevOps` where appropriate. Adding
`Python` would put the lesson in the Python section first in unfiltered Topics.

Keep both YAML maps in [data/](data/) and their SVGs in [images/](images/).
The map pages pass `maps=site.data.projects.flask` to the shared infographic
include. Use site-relative links and image names like `projects/flask/anatomy.svg`:
the renderer adds the site base URL and the `/images/` prefix. The navigation
include is [\_includes/nav.html](_includes/nav.html), published as `projects/flask/nav.html`.

## Top-Level Reference Map

The shared map at `/flask` uses [python_flask.yml](data/python_flask.yml):

- Crash Course: `/flask/crash-course` - server setup and a minimal application.
- Anatomy: `/flask/anatomy` - the repository structure and its responsibilities.
- APIs: `/flask/api` - the separate three-example API learning path.
- Jinja UI: `/flask/jinja_ui` - backend administration views.

Use this map and the anatomy guide to decide which supporting non-API
documents belong here. Do not duplicate the API lessons in those references.
The map is shared by CSP week 9 and CSA week 2. Anatomy is also in CSP week 9,
and the API hub is in CSP week 10. Keep placements in `courses.<course>.week`
front matter, not in lesson prose or map cards.

## API Learning Path

Start with the [JavaScript API Runner](../../systems/runners/README.md#api-runner) in Flask's
`docs/hacks/jokes-api.md`. Compare the four public reads in the browser's Network
tab. Both PUT votes require a permitted, signed-in account and change real data.
For the same manual checks in VS Code, use REST Client with the sibling backend's
`hacks/joke.http`, `api/user_auth.http`, `api/user_crud.http`, and shared environment `baseUrl`.
The source examples are `api/user.py` with `model/user.py`, `hacks/joke_api.py` with
file-backed `hacks/jokes.py`, and `api/microblog_api.py` with `model/microblog.py`.
Read-only requests come first; credential prompts, cookie reuse, authorized test
data, and mutation side effects are discussed in the API lessons.

The API hub at `/flask/api` uses [python_flask_api.yml](data/python_flask_api.yml).
Keep only these dedicated API lessons:

- `/flask/api/easy` - use Jokes as a model for an individual voting survey.
- `/flask/api/users` - authentication, user operations, and model calls.
- `/flask/api/microblog` - filters, validation, permissions, and model calls.

After these examples, students read Flask code for further API learning.
The model scope is identifying calls, inputs, and returned values; detailed
SQLAlchemy models and SQL belong in a separate series. Other API tutorials
are deleted, not published as an archive. See `API_MATERIAL_REVIEW.md` for
useful material retained in the lessons and ideas worth revisiting elsewhere.

Non-API references (structure, setup, deployment, Jinja, ideation, and digital
citizenship) remain available. Existing course placements remain in front
matter. Retention is not certification that every historical
setup command or unrelated example is current.

### Voting assignment

In [Easy API](docs/2026-10-15-easy-api-jokes.md), up to five students share one
repository and one deployed Flask server. Each student implements a different
survey under `hacks/<survey>/` with its own blueprint, JSON file and `vote.http`.
The five routes and JSON schema are shared, not the implementation.

Test the deployment with REST Client first. The lesson opts only the `votes`
runner into team servers with `api_team_runner: votes`. Save the team's
subdomain and the student's survey name in `SurveyConfig`; the next cell
copies it with the update icon beside **Dependencies** and prints `true` or `false` for each
setting. Then use that icon and **Save** for each request. Each student submits their own
`votes.py`, `vote_api.py`, `vote.http`, API Runner and API UI from their own
account. The requests already contain the configuration. Similarity review
belongs to the Teacher Dashboard, not the lesson.

## Backend readings

Two cards in Topics → Flask come from `Open-Coding-Society/flask`, not this
project's `docs/`. They do not add hub entries or scheduled coursework.

- **Hacks** (`docs/hacks/`): maintain the Jokes starter requests, handler
  walkthrough and file-backed data explanation in Flask. The assignment links to the imported
  `/flask/api/easy/jokes-api/` and `/flask/api/easy/jokes-data` readings.
- **Users** (`docs/users/`): the hands-on lesson at `/flask/api/users` links
  to `/flask/users/api/` and `/flask/users/model/`.

Edit backend readings in Flask. The [shared import format](../spring/README.md)
accepts extra front matter such as `- breadcrumb: true` alongside the required
`- permalink: ...` before the first blank line. The `flask` entry in Pages'
`_config.yml` reads `FLASK_DOCS_DIR`, a matching `../flask` checkout, or
`main` from GitHub, in that order. The importer stages posts in `imported-docs/`;
the manifest publishes them to `_posts/projects/flask/imported-docs/`. Neither
copy is authored here. Publish the Flask sources first: Pages and Education
builds read `docs/` on Flask's `main` branch. Later changes appear on the next build.

## Routes and bookmarks

Use `/flask` and `/flask/...` for new links. [legacy_routes.rb](plugins/legacy_routes.rb)
redirects old `/python/flask` bookmarks to the same lessons without adding them to
Topics. `/python/flask/csp/` and `/python/flask/csa/` open the shared map with
the matching course selected. Microblog topics are keyed by permalink: the
Microblog exercise now reads `flask_api_microblog`, not the previous discussion.

The Anatomy notebook uses `/flask/server-anatomy`; the authored file-structure guide
uses `/flask/anatomy`, the route used by the map. The former standalone
`hacks/api-usage/jokes_flask.md` demo was retired so only the Easy API lesson owns
`/flask/api/easy`.

## Build and Check

Use the shared generated Makefile, not a project-specific override:

```sh
source venv/bin/activate
make import-repo-docs IMPORT_PROJECTS=lessons/flask
bundle exec ruby scripts/test_flask_project.rb
make dev lessons/flask
```

`lessons/flask:education` includes the lessons in full builds and `make education`,
but not in default `make dev`, Website or Business. The build publishes notebooks,
Markdown, maps and assets before Jekyll renders the Topics index.
`distribution.json` maps the entire `docs/` directory to `_posts/projects/flask/docs/`
recursively. New, renamed, and moved documents need no manifest edits. Keep
dated post filenames and stable frontmatter permalinks; filenames determine
generated paths, while permalinks determine public URLs. Publication removes
unchanged outputs for deleted or renamed sources and refuses to remove outputs
that have been edited independently.

The shared `docs` target delegates to this directory mapping instead of writing
a second date-prefixed copy. Both targets use the same publisher and ownership
cache. Tests locate the key documents by permalink, not by their filenames.

Both outputs now live under the template's `_posts/projects/flask/` cleanup
root and are ignored as generated files. `make clean` removes the published
copies, not the sources; the next Flask build republishes them. An existing
publication cache also removes unchanged copies from the old `_posts/flask/docs/`
destination when the new mapping is first published.
