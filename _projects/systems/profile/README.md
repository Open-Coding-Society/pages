# Profile

Profile is the student's settings page and sidebar hub at `/profile`: who they are, their account
details, classes, persona, skill check-in, Face ID, GitHub Gist connection and OCS AI key. It
uses the OCS grammar (`_sass/open-coding/elements/`, documented in
`_sass/open-coding/README.md`), with a small Gist card stylesheet.

See [Profile architecture](docs/ARCHITECTURE.md) for how the page fits together,
the backend endpoints each part calls, and how it's tested.

## Flask only or Flask + Spring

The OCS kit runs with Flask only (`spring: false`, Website, single login) or
with Flask and Spring (`spring: true`, Business and Education, dual login). How sign-up,
sign-in and logout work in each is in the
[Login README](../login/README.md#flask-only-or-flask--spring).

What Profile does in each:

| | Flask only | Flask + Spring |
|---|---|---|
| Login | single: Flask | dual: Flask and Spring |
| Account Save | each changed field to Flask (`PUT /api/user`) | to Flask and to Spring (`POST /api/person/update`) |
| Classes | saved in Flask | saved in Flask, then Spring's course groups updated |
| Persona and Skill check-in | saved in Flask | saved in Flask |
| Pathway evidence | reads saved game progress from Flask | reads saved game progress from Flask |
| Face ID and GitHub Gist cards | left out | shown; both save in Spring |
| Optional AI connections (grading and AI themes) | left out | Gemini/Groq keys save independently in Spring |
| Security card (sign-ins to the account) | left out | shown once Spring answers `GET /api/login-activity` |
| Locked accounts card (teachers and admins) | left out | shown when Spring answers `GET /api/login-locks` |
| Password | changed here, on the Password card | Reset password goes to `/support` |
| OCS AI card (API key and chat link) | shown when `ocs_ai_url` is set in `_config.yml` | same |
| Setup list | Classes, Persona, Site tour | Classes, Persona, Face ID, GitHub, Site tour |

The page leaves the Spring cards out, and its starter picks the profile class once: a
`FlaskProfile` on a Flask-only site, or a `SpringProfile`, which extends it, on a site
with Spring. The modules ask the profile, never `springEnabled` (see
[Profile classes](docs/ARCHITECTURE.md#profile-classes)).

When `courses_enabled: false` (Business), Profile omits High school, Student ID,
Classes and the Classes setup step. It neither changes the saved school fields nor
loads classes or synchronizes course groups. Omitting the setting keeps school behavior.

`personas_enabled: false` leaves out Persona, Skill check-in and their setup step.

The Website kit has the smallest profile: `spring: false`, `courses_enabled: false`,
`personas_enabled: false` and `ocs_ai_url: false` leave the name, User ID, email and
password. Its Setup list holds only the site tour, and a site without a tour leaves the list out.

The Password card (Flask only) checks the current password with `POST /api/authenticate`,
saves the new one with `PUT /api/user`, and signs in again, because Flask ends every
sign-in when a password changes. With Spring the password is kept in both backends, so it
is reset on `/support` instead.

Sidebar items marked `optional: true` in `data/profile_sidebar.yml` and
`data/mentor_sidebar.yml` are left out on a site that doesn't have their page.

### Try it

- Flask + Spring: keep `spring: true` and run `make`. Run Flask on `localhost:8587` and
  Spring on `localhost:8585`, sign in, and open `/profile`.
- Flask only: set `spring: false` and run `make`. Run Flask on `localhost:8587`, sign
  in, and open `/profile`. There's no Face ID or Gist card, and Save sends each field to
  Flask only.
- Open `/systems/profile/architecture/` for the architecture document.

## Files

| Source | Published to | What it is |
|---|---|---|
| `index.md` | `navigation/projects/profile/index.md` | the `/profile` page and starter |
| `data/` | `_data/projects/profile/` | default and mentor sidebars, also used by toolkit pages |
| `_includes/` | `_includes/projects/profile/` | Gist and optional AI connection cards |
| `js/` | `assets/js/projects/profile/` | the page's modules |
| `sass/` | `_sass/projects/profile/` | the Gist card's styles |

`distribution.json` opts into standard directory publication and maps the home
page and old `assets/js/profile/` URLs as exceptions. The latter preserve cached
pages; new pages use `assets/js/projects/profile/`. The publisher removes old
cached outputs, while `make clean` and republishing handle project directories
(see `_projects/REGISTRATION.md`). Edit sources, not ignored published copies.

## Imports

The page's starter script imports `assets/js/api/config.js` and Login's
`assets/js/login/backend.js` with `{{ site.baseurl }}`, builds the profile with
`createProfile(createBackends({ pythonURI, javaURI, fetchOptions, springEnabled }))`,
and passes it, the `courses_enabled` and `personas_enabled` settings and, on a Flask-only
site, Login's password rules to `initProfilePage`. The Gist include imports `javaURI` the
same way. The AI connections include passes both `javaURI` and shared `fetchOptions`
from that configuration; requests override only the method, cache (`no-store`) and
save body. The modules import each other only with `./` paths, so moving this folder
can't break them. A site that uses Profile needs the Login system and a `config.js`
that exports `springEnabled`.

## Tests

The `tests/profile_*.test.mjs` files in the repo's root `tests/` folder each import a
test from this system's `tests/` folder.

- `node --test tests/profile_model.test.mjs`: the pure helpers in `js/profile-model.js`.
- `node --test tests/profile_backend.test.mjs`: `FlaskProfile` and `SpringProfile` over
  Login's real `Backend` with a fake network: what each method sends, that a
  `FlaskProfile` never calls Spring, and the failure texts.
- `node --test tests/profile_page.test.mjs`: the whole page on the Messages system's fake
  DOM, with fake Flask and Spring servers. A Flask-only page sends nothing to Spring,
  from loading to every save. With courses disabled, account edits preserve school fields
  and do not request classes or synchronize groups.
- `node --test tests/profile_starter.test.mjs`: each name the page's starter imports is
  exported by the file published at that path, and the modules import only `./` files.
- The optional [Onboarding system](../onboarding/README.md) owns the Pathway evidence
  card. It reads through Profile's backend without changing skill self-ratings.
- `node --test tests/test_gist_connection.mjs`: the Gist card.
- `node --test tests/test_ai_connections.mjs`: independent AI-key saves, replacement, disconnect and failures.
- `bundle exec ruby tests/test_ai_profile_layout.rb`: AI card rendering, shared controls,
  publication paths and Flask-only omission. AI credentials are optional and do not add
  a required step to the setup checklist.
- `bundle exec ruby scripts/test_system_project_distribution.rb`: migration, clean,
  republication, and the Profile and toolkit sidebars in both configurations.
