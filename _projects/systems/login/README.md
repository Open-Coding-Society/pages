# Login

Login is how people get into the site: the sign-in page at `/login`, the sign-up pages
at `/signup` and `/guestlogin`, `/logout`, and the navbar's signed-in name and menu. It
is a system like [Profile](../profile/README.md): the sources live here, and `make`
copies them to the paths the rest of the site loads them from.

See [Login architecture](docs/ARCHITECTURE.md) for how the pages and scripts fit
together, which backend endpoints they call, and how they're tested.

## Flask only or Flask + Spring

The OCS kit runs with Flask only or with Flask and Spring, depending on the features
a site needs. `spring` in `_config.yml` says which:

- `spring: false` is OCS for Business: Flask only, with single login.
- `spring: true` is OCS for Education: Flask and Spring, with dual login. This site
  uses it.

Each backend keeps its own account and sign-in. Single login uses Flask alone; dual
login does each step on Spring too:

| Step | Single login (Flask only) | Dual login (Flask + Spring) |
|---|---|---|
| Sign-up | Flask `POST /api/user` | then Spring `POST /api/person/create` |
| Sign-in | Flask `POST /api/authenticate` | and Spring `POST /authenticate`, at the same time (`loginBoth`) |
| Logout | Flask `DELETE /api/authenticate` | then Spring `POST /api/logout` |

In dual login, Flask's step must work. If only Spring's step fails, sign-up and sign-in
still work in Flask, and the login page warns that DMs, calendar and announcements
won't; at sign-in it also offers Continue anyway.

On `/login`, `/signup`, `/guestlogin`, `/logout` and in the navbar, the setting decides whether sign-up,
sign-in and logout use Spring, and whether the navbar checks the Spring sign-in and
loads the student's theme from Spring. Outside this system it covers Profile,
the navbar's DM bell (its unread count), the Courses calendar card, the UI Builder,
chats embedded with Messages' `conversation-embed.js`, and the site's analytics tracker
(`assets/js/ocs-analytics-tracker.js`), which `_includes/head-custom.html` leaves out
with `spring: false`.

Many pages that use Spring don't read it yet, such as `/dm`, `/calendar` and
the announcement chats, and some links still lead to pages that call Spring: Profile's
Skill Passport (`/analytics-dashboard`), and the toolkit sidebar's Calendar and Bathroom
Pass. The password reset on `/support` needs Spring too, so a Flask-only `/login` doesn't
link to it: Profile changes the password, and an admin can reset a forgotten one in Flask. View Grades moved to the Grades sidebar.

## School email check

`school_verification_enabled` in `_config.yml` says whether a student proves their school
email with Google before signing up on `/login`. It is `true` on this site. Each OCS kit
sets it to `false` in its own `_config.preview.yml`
(`_projects/systems/ocs-in-a-kit/<kit>/`), next to `spring` and `courses_enabled`. Leaving
it out keeps the check.

| | `true` (this site) | `false` (the kits) |
|---|---|---|
| Student sign-up | Google step, then Flask with the Google token | straight to Flask |
| Google's script and buttons | on the page | left out |
| A student's yearly verification has lapsed | Google button after login | asks a Teacher or Admin, with Continue |

With `courses_enabled: false` (Website and Business), `/login` and `/signup` also leave out
the student ID and high school, as Profile does.

Flask has its own rule, in its `model/dataconfigs/account_types.json`: an account type with
`google_verified_domains` stays inactive until Google or a Teacher or Admin verifies it. The
page can't change that, so when Flask answers that the account is inactive, sign-up and login
both say an admin has to approve it.

A kit with its own Flask can let students in right away. In the `student` entry of that file,
set `google_verified_domains` to `[]`, remove `google_signin_domains` and `google_prompt`
(Flask won't start if they stay), add `"active_on_signup": true`, and restart Flask.

What Profile does in each is in the [Profile README](../profile/README.md#flask-only-or-flask--spring).

## Account types on the sign-up form

The "I am a…" list on `/login` is Flask's data. The page asks for it once
(`GET /api/signup-options`), shows each type's `label`, and follows what the type says about
itself:

| Flask's field | What the form does |
|---|---|
| `asks_school` | asks for a student ID and high school (only on a site with courses) |
| `email_required` | makes the email required, or optional |
| `google_step` | sends the person to Google first (only with `school_verification_enabled`) |
| `spring_account` | also creates a Spring account (only with `spring: true`) |
| `note` | shown under the list when the type is chosen |
| `requires_open_window` | offers the type only while the Guest Window is open, and says when it closes |

To add a type or rename one, edit `account_types` in Flask's
`model/dataconfigs/account_types.json` and restart Flask. Nothing in Pages changes. That is how
each kit can have its own names, such as User and Advisor on a Business site.

When the only type is one that needs the Guest Window, the Sign Up card shows only while the
window is open.

`data/account_types.yml` has the same fields for our student, mentor and guest. The form uses it
until Flask answers, and keeps it when Flask can't be reached or sends no usable list.

`/signup`, `/guestlogin` and the microblog's own small sign-up form don't read this list yet.

## Files

Edit the sources in this folder, never the published copies. The published copies are
git-ignored, and `make` (or `make dev`) writes them again from here.

| Source | Published to | What it is |
|---|---|---|
| `pages/login.md` | `navigation/authentication/login.md` | `/login`: sign-in, sign-up and Google re-verification |
| `pages/signup.md` | `navigation/signup.md` | `/signup`, a sign-up page linked from the Java toolkit menu |
| `pages/guestlogin.md` | `navigation/authentication/guestlogin.md` | `/guestlogin`, sign-in and guest sign-up |
| `pages/logout.md` | `navigation/authentication/logout.md` | `/logout` |
| `js/login-page.js` | `assets/js/login/login-page.js` | the `/login` page's script, `startLoginPage` |
| `js/navbar-login.js` | `assets/js/login/navbar-login.js` | the navbar's signed-in state, `startNavbarLogin`, started by the site header |
| `js/session.js` | `assets/js/login/session.js` | `FlaskSession`, `SpringSession` and `createSession` |
| `js/backend.js` | `assets/js/login/backend.js` | `Backend`, `BackendError` and `createBackends` |
| `js/account-types.js` | `assets/js/login/account-types.js` | `AccountTypes`, which reads the account types the sign-up form offers |
| `data/account_types.yml` | `_data/projects/login/account_types.yml` | the account types to offer when Flask can't be asked |
| `js/logout.js` | `assets/js/api/logout.js` | `handleLogout` |
| `js/password-rules.js` | `assets/js/api/passwordRules.js` | the password rule and checklist, also used by `/support` and the microblog |
| `js/password-fields.js` | `assets/js/api/passwordFields.js` | Show/Hide and the Caps Lock hint on password fields |
| `js/reverify.js` | `assets/js/api/reverify.js` | re-verifying a student's school email with Google |

The scripts that existed before keep their old paths in `assets/js/api/`, except the
navbar's. It used to run as soon as it loaded and now waits for the header to start
it, so it moved to `assets/js/login/` with the new modules: a new path means a
browser can't pair the new header with a cached copy of the old `login.js`.

## Sessions

Two classes in `js/session.js` handle sign-up, sign-in, logout and the signed-in user:

- `FlaskSession` is the core every site has. It does each step on Flask.
- `SpringSession extends FlaskSession` for sites that also run Spring. Sign-up and
  logout call the Flask method with `super` and then do Spring's step; sign-in signs in
  to both at the same time. Spring's result is reported, never thrown, so a Spring
  failure never undoes the Flask account or sign-in. `springSignedIn()`, which the
  navbar uses, asks Spring alone.

Both make their requests through a `Backend` from `js/backend.js`, which knows one base URL.
A starter builds them with `createSession(createBackends({ pythonURI, javaURI, fetchOptions,
springEnabled }))`: `createBackends` makes a Spring backend only when `springEnabled` is
true, and `createSession` picks `SpringSession` only when there is one. So only the
starters read `springEnabled`, and `login-page.js` and `navbar-login.js` ask
`session.usesSpring` instead. The navbar's theme sync also uses the Spring backend the
header passes it, which is `null` on a Flask-only site.

## Shared computers

Runners keep a student's work in the browser under their `data-storage-key`. The navbar notes
whose it is (`<key>__owner`, by account number, because a user ID can change). When another
student signs in, it puts the work aside (`<key>@id:<number>`), brings that student's own back
and loads the page again. Runners and Submit Code don't have to know about it.

- Work is moved, never deleted, and stays in this browser. It keeps students' answers apart,
  but it is not a lock.
- A copy is never written over: a second one gets a `+` after its name, and the newest comes
  back first. An older one comes back only once the runner is empty, so in a multiple choice
  runner, which can't be cleared, a question answered while signed out hides older answers.
- When the browser's storage is full, work can't be put aside. The next student still sees it,
  and can write over it, until there is room. What they save then counts as the last student's.
- The same goes for the moment before Flask says who is signed in, and while it can't.
- What somebody starts while signed out is theirs once they sign in. A signed-out visitor
  still sees the last student's work, and what they change in it stays that student's.
- After Flask gives its users new numbers (a restore into a new database), work can look like
  another student's and be put aside.
- Work from before this was added counts as the last student's whose theme the browser held.
- A runner that saves under a new key ending has to be added to `savedWork` in
  `js/navbar-login.js`.
- Game results (`_includes/runners/activity.html`) are read from OCS on every visit, so only the
  choice to submit them is kept.
- Not covered: GameBuilder's workspace and the UI Builder's runner blocks, which have keys of
  their own.

## Imports

A page's starter script imports the shared helpers (`assets/js/api/config.js`,
`login-return.js`, and for the navbar Courses' `course-entry.js` and the dashboard's
`FormatConverter`) with `{{ site.baseurl }}`, builds the session, and passes them in: the
site header to `startNavbarLogin`, `/login` to `startLoginPage`, and `/logout` to
`handleLogout(session)`. The modules never import `config.js` or use `../` paths.
They're published into two folders, `assets/js/api/` and `assets/js/login/`, so a
module may import only a file this system publishes beside it;
`tests/imports.test.mjs` checks that.

## Tests

```bash
node --test _projects/systems/login/tests/*.test.mjs
```

The one-line `tests/login_*.test.mjs` wrappers at the repo root run the same tests with
the rest of `node --test tests/*.test.mjs` (`tests/login_return.test.mjs` isn't one of
them; it tests `assets/js/api/login-return.js`). Two tests outside this folder also run Login code:
Courses' `course_entry.test.mjs` starts the navbar for its course link, and
`tests/microblog_review.test.mjs` checks the review page's guest passwords against
`js/password-rules.js`.
