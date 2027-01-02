---
layout: post
title: Login Architecture
description: How the sign-in, sign-up and logout pages and the navbar's signed-in state are built, what each part calls, and how it's tested.
categories: [Systems]
permalink: /systems/login/architecture/
show_reading_time: false
---

## View and data source

Login presents sign-in, sign-up and logout pages and a site-wide navbar
account menu. Session and account data come from Flask; when enabled, Spring
also supplies its session and person data. The pages select backends using
the shared site configuration.

## The system

Login's sources live in `_projects/systems/login/`. It is registered as
`systems/login:dev` in `_projects/.makeprojects`, so `make` and `make dev` both build
it. `distribution.json` maps each source to the path the site loads it from, and
`scripts/publish_project.rb` copies them there. The copies are git-ignored.

| Source | Published to |
|---|---|
| `pages/login.md` | `navigation/authentication/login.md` (`/login`) |
| `pages/signup.md` | `navigation/signup.md` (`/signup`) |
| `pages/guestlogin.md` | `navigation/authentication/guestlogin.md` (`/guestlogin`) |
| `pages/logout.md` | `navigation/authentication/logout.md` (`/logout`) |
| `js/login-page.js` | `assets/js/login/login-page.js` |
| `js/navbar-login.js` | `assets/js/login/navbar-login.js` |
| `js/session.js` | `assets/js/login/session.js` |
| `js/account-types.js` | `assets/js/login/account-types.js` |
| `data/account_types.yml` | `_data/projects/login/account_types.yml` |
| `js/backend.js` | `assets/js/login/backend.js` |
| `js/logout.js` | `assets/js/api/logout.js` |
| `js/password-rules.js` | `assets/js/api/passwordRules.js` |
| `js/password-fields.js` | `assets/js/api/passwordFields.js` |
| `js/reverify.js` | `assets/js/api/reverify.js` |

## Starters

Published scripts aren't rendered by Liquid, so every page that uses a module has a
short starter script. The starter imports the shared helpers with the `site.baseurl` path
and passes them to the module's start function.

| Where | Starter imports | Calls |
|---|---|---|
| `/login` (`pages/login.md`) | `config.js`, `login-return.js`, `reverify.js`, `passwordRules.js`, `account-types.js`, `backend.js`, `session.js`, `login-page.js` | `startLoginPage({ session, ..., baseurl })` |
| every page, from the site header (`_includes/themes/minima/header.html`) | `config.js`, `login-return.js`, `course-entry.js`, the dashboard's `preferences.js`, the runners' `StorageManager.js`, `backend.js`, `session.js`, `navbar-login.js` | `startNavbarLogin({ session, spring, ..., courseEntry })` |
| `/logout` (`pages/logout.md`) | `config.js`, `backend.js`, `session.js`, `logout.js`, `push-notifications.js`, the runners' `StorageManager.js` | `handleLogout(session)` |

Each starter builds the session with `createSession(createBackends({ pythonURI, javaURI,
fetchOptions, springEnabled }))`. That gives a `FlaskSession` on a Flask-only site and a
`SpringSession` on a site with Spring. Profile's page (`_projects/systems/profile/index.md`)
also uses `createBackends`, to build its `FlaskProfile` or `SpringProfile`, so a change to
`Backend` reaches `/profile` too.

`/login` keeps its markup, which calls four functions by name (`loginBoth`,
`showSignupForm`, `handleSignupSubmit`, and Google's `handleGoogleSignIn` callback), so
`startLoginPage` still puts them on `window`.

The `/login` starter also passes `profileEnabled`, `coursesEnabled` and `schoolVerification`,
from `profile_enabled`, `courses_enabled` and `school_verification_enabled` in `_config.yml`
(each on unless it is `false`). The markup leaves out the same fields and Google buttons, so
the module must not look for them when they are off.

`onSignedUp(uid)` is called once Flask has created an account that isn't a guest. On a site with the
site tour (`_projects/systems/tour/`) the starter passes it, so the tour can welcome that person when they sign in.

## Sessions

`FlaskSession` is the core; `SpringSession extends FlaskSession`. Its sign-up and logout
run Spring's step after `super`, and its sign-in signs in to both backends at the same
time. Every request goes through a `Backend`, which resolves to JSON, `null` or text and
rejects with a `BackendError` that has the HTTP status (0 when no answer arrived: the
server couldn't be reached, or the connection dropped while the answer was read) and the
parsed answer.

| Method | `FlaskSession` | `SpringSession` adds |
|---|---|---|
| `signUp(account, type)` | `POST /api/user`; `needsApproval` in the result is `true` when Flask made the account inactive; rejects with Flask's message, or "Flask signup failed (status)" | then `POST /api/person/create`, unless the type has no Spring account (a guest). `spring` in the result is a promise of `{ created, error }` that never rejects, so the page shows Flask's result first |
| `signIn(uid, password)` | `POST /api/authenticate`; resolves Flask's answer, which says whether the student must re-verify | `POST /authenticate`, then `GET /api/person/get`, at the same time as Flask; `spring` is `false` when only Spring refused, and `springLock` is `{ seconds }` when Spring refused with 429 because of too many wrong passwords (`seconds` is `null` from a Spring that sends no `retryAfterSeconds`); `springTries` is `{ left, lockMinutes }` when Spring refused with 401 and said how many wrong passwords are left before the lock (`null` from an older Spring that answers only text); a Flask refusal carries the same `springLock` and `springTries`. The page shows the tries left before the lock, then shows the lock and counts it down on the Login button. When both accept and Flask's answer has a `role_attestation`, `POST /api/person/mentor/confirm` hands it to Spring (a refusal is only logged) |
| `signOut()` | `DELETE /api/authenticate` | then `POST /api/logout` |
| `currentUser()` | `GET /api/id`; `null` when nobody is signed in | |
| `springSignedIn()` | | `GET /api/person/get`; `false` when Spring refuses, rejects when it can't be reached |
| `createsSpringAccount(type)` | always `false` | what the type says: `true` except for a guest |

## Account types

`AccountTypes` (`js/account-types.js`) turns Flask's list into the types the form uses, and leaves
out an entry without an `id` or a `label`. It has static helpers only: `read` checks a list,
`offered` leaves out the types that need a closed Guest Window, `choose` picks the one to
select, and `takesEmail` and `emailEndings` check and name the email domains of the Google step. `login-page.js` never asks which type is chosen, only what the type says about itself, and
passes the type to the session so `SpringSession` knows whether to make a Spring account.

The starter passes `data/account_types.yml` as `builtInTypes`, and the page offers those until Flask
answers. A type someone has already picked stays picked if Flask still offers it. A sign-up that is
under way keeps the type it was sent with.

## What each part calls

`springEnabled` comes from `config.js`, which reads `spring` in `_config.yml`. With
`spring: false` none of the Spring calls in this table are made.

| Part | Flask | Spring (only with `spring: true`) |
|---|---|---|
| Sign-in (`/login`) | `POST /api/authenticate` | `POST /authenticate`, then `GET /api/person/get`, at the same time as Flask |
| Sign-up (`/login`) | `POST /api/user` | then `POST /api/person/create`, best effort |
| School email re-verification (`/login`, only with `school_verification_enabled`) | `POST /api/user/reverify` | |
| Account types, and high schools with courses (`/login`) | `GET /api/signup-options` | |
| Whether guests can sign up now (`/login`) | `GET /api/guest/window` | |
| Navbar | `GET /api/id`, then `GET /api/user/class` | `GET /api/person/get` (the sign-in warning), `GET /api/login-activity` (a ⚠️ linking to Profile → Security when there are failed sign-ins the student hasn't seen; skipped without Profile) and `GET /api/user/preferences` (the student's theme) |
| Logout | `DELETE /api/authenticate` | then `POST /api/logout` |

`/signup` and `/guestlogin` keep their scripts inline and read `springEnabled`.
`/signup` creates the Flask account and, only when enabled, the Spring account.
`/guestlogin` creates a Flask guest and signs in to Spring only when enabled.

## Changing `spring`

Each starter reads `springEnabled` from `config.js` when the page runs, never through
Liquid, and passes it to `createBackends`. `login-page.js` sees only the session, and
`navbar-login.js` also gets `spring`, the Spring backend or `null`, for the theme sync. `config.js` has `regenerate: true` in its front matter, so an incremental build
picks up a change to `spring` in `_config.yml`.

## Old checkouts

A checkout that built before Login became a system had these files tracked. Pulling
deletes them, and the next `make` publishes them again from this system before Jekyll
runs. Switching back to an older commit restores the tracked files over the ignored
copies.

## Tests

- `tests/distribution.test.mjs`: every file is published where the site loads it, every
  source exists, every published copy is git-ignored, and every page imports each Login
  export from the path the system publishes it to.
- `tests/login_page.test.mjs`: `/login` has one starter that calls `startLoginPage` and
  takes `baseurl` from `config.js`, and `login-page.js` has no Liquid, never reads
  `springEnabled`, and signs up, in and out only through the session.
- `tests/signin_signup.test.mjs`: `/login` on a fake page with the real session classes:
  where each sign-in goes, what the page says when only Spring refuses, the error texts,
  re-verification, the staff notice, every sign-up outcome, and the account types: Flask's names,
  what each type asks for, the Guest Window, a type the page has never heard of, and no usable answer.
- `tests/account_types.test.mjs`: `AccountTypes` with the page's own list, bad entries, the Guest
  Window and choosing.
- `tests/navbar.test.mjs`: the navbar on a fake page: the account menu, the Spring sign-in
  warning (never on a Flask-only site, for a guest, or when Spring can't be reached), the
  student's theme from Spring (with the dashboard's `PreferencesStore`), the return path on
  login links, and the Login link.
- `tests/imports.test.mjs`: every import (named, bare or dynamic) is a `./` path to a file
  published beside the importer, importing the navbar script starts nothing, logout waits
  for the session to sign out, and the navbar never reads `springEnabled`.
- `tests/backend.test.mjs`: requests, answers and `BackendError`, including an answer cut
  off while it is read.
- `tests/session.test.mjs`: `FlaskSession` never calls Spring; `SpringSession` sends both
  backends the same account and credentials, keeps the Flask account and sign-in when
  Spring fails, still signs out of Spring when Flask refuses, and gives a guest no Spring
  account.
- Outside this folder, Courses' `course_entry.test.mjs` starts the navbar for its course
  link, and `tests/microblog_review.test.mjs` checks the review page's guest passwords
  against `js/password-rules.js` (`signin_signup.test.mjs` runs the same rules through
  sign-up).
