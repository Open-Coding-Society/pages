# Events

Events is the Jekyll part of the Event Management System Mort described on
[pages#2089](https://github.com/Open-Coding-Society/pages/pull/2089): a page for each event
(`layout: event`) and the `/events/` catalog of upcoming events. Every event comes from front
matter, and each event's discussion is its Microblog topic.
The sources live here, and `make` copies them to the paths the rest of the site loads them from.

See [Events architecture](docs/ARCHITECTURE.md) for how the pages, the generator and the scripts
fit together.

## An event is a post

An event is a post in `_posts/events/<YYYY-MM-DD>-<slug>.md` with the event front matter below
and an explicit `permalink: /events/<slug>/`. The permalink keeps the address stable, and the
Microblog topic is the permalink.

**Never commit a `status: draft` file.** The repo is public on GitHub, so drafts stay in the
Event Builder (Flask) until they are published. The generator drops a draft that slips in, unless
the build uses `--unpublished`.

People find events on `/events/` and its category filter, not in site search: `/search/` only
redirects to `/topics/`, and Topics leaves out documents with `hide: true`, which every event
gets. Search engines find each event through its page, its title and description tags and its
schema.org Event data. That data's addresses must be absolute, so it names the page and a
site-path photo only when `_config.yml` sets the site's `url` (this site doesn't); an https photo
is always named.

| Field | Needed | What it is |
|---|---|---|
| `layout` | yes | `event` |
| `title` | yes | text that isn't blank |
| `date` | yes | the day, `YYYY-MM-DD` |
| `status` | yes | one of the lifecycle keys below |
| `permalink` | yes | `/events/<slug>/`, a lowercase slug with hyphens |
| `description` | | one line, under the title and on the card |
| `start_time`, `end_time` | | quoted 24-hour `"HH:MM"` (an unquoted `10:00` reads as a number); an end needs a start and must come after it |
| `categories` | | a list of text; the catalog's filter buttons, one per category whatever its case |
| `event_type` | | a key of `event_types` in the registry |
| `location` | | `name`, `address`, and `url`: an https link to a map or directions |
| `organizer` | | `name`, and `uids`: login uids who become the Microblog page's authors |
| `registration` | | `enabled` (true or false) and `capacity` (a whole number of 1 or more), for the Event Service |
| `attachments` | | a list of `{type, id}`: a type from `attachment_types`, and a lowercase slug used once |
| `features` | | `microblog`, `registration`, `attendance`, `gallery`, each true or false; a key left out takes `events.features` |
| `timezone` | | an Area/City name or `UTC`, over `events.timezone` |
| `image`, `image_alt` | | the photo at the top: a site path or an http(s) link, and its alt text, which is needed with it |
| `image_credit` | | `name`, and `url` (https or a site path): the chip under the photo |
| `presenters` | | a list of `{name, role}`; the organizer is listed first |
| `schedule` | | a list of `{time: "HH:MM", title, detail}` |
| `presentation` | | a site path or https link to the event's UI Builder page |
| `labels` | | this event's own words for a section or a page text, like `labels: {presenters: Speakers}` |
| `room` | | the event's call: `group_id` (a Messages group, a whole number above 0, with `group`, its name, for people reading the file) or `course` (a class group: CSSE, CSP, CSA or CSH), and `open_minutes` (0 to 120, 10 when left out) |
| `booths` | | a list of `{team, project, table, group_id}`; `team` is needed, `group_id` is the team's Messages group |
| `match_night` | | `true` links the Capstone system's match night for this event (`/capstone/match/?event=<slug>`, a slug of at most 64 characters) where calls are on; any other value warns and the page builds without it |
| `sample` | | `true` on a sample: a Sample pill and note, and no schema.org data |

A wrong value stops the build with the file and the field, for example
`_posts/events/2027-03-15-workshop.md: image_alt is needed with image`.

## The lifecycle

Mort's six stages, in his order, live in `data/event_registry.yml`, each one word plus a short
description. The pill shows the word, with the description as its title. An organization renames
a label there; no template or script spells one.

| Stage | Word | Description | In the catalog |
|---|---|---|---|
| `draft` | Draft | Being written | no, and never built |
| `published` | Published | Details are out | yes |
| `registration` | Registration Open | Taking RSVPs | yes |
| `active` | Active | Happening now | yes |
| `completed` | Completed | Over; files and photos stay | yes |
| `archived` | Archived | Kept but not listed | no, but the page is still built |

The site rebuilds only on a push, so the browser keeps the pill current: it shows the later of the
built stage and the clock's (Published before the start, Active during the event, Completed after
it). Draft and Archived don't move. Until the Event Service can take RSVPs, `registration` shows
as Published, so a page never says Registration Open without a way to register.

## Settings

The `events:` block in `_config.yml` holds the site defaults:

- `timezone`: the zone `start_time` and `end_time` are in. Keep it the same as Flask's Event
  Service default time zone.
- `join_url`: where the catalog's Join Us button goes (`/signup` here). Leave it out for no button.
- `page_size`: how many cards `/events/` shows at a time, a whole number from 1 to 48.
- `features`: what an event turns on when its own `features` block leaves a key out. Here only
  the Microblog is on, since registration, check-in and the gallery need a Flask record and an
  organizer. With no `features` setting, a key an event leaves out is off.

`timezone` and `page_size` are needed once there are events. The build checks `timezone`, and an
event's own `timezone`, against the tz database (tzinfo, or the system's zone files), so a
misspelling like `America/Los_Angles` stops the build instead of leaving the event Upcoming
forever. The build also needs `future: true`, or Jekyll would skip every event dated after today
without saying so.

## The event room

An event with `room:` is a call: its page shows when the room opens, Join while it's open, and
after it ends the team chat for the team's members. The room is the group's or the class's own call
(`CallLink`, with `?event=<slug>` so the call page can link back), so it works on both call
transports. A bad `room` doesn't stop the build: the build warns with the file and the reason, for
example `_posts/events/2026-12-18-demo-day.md: room group_id must be a whole number above 0`, and
the page goes on without a room. A booth without a team is dropped the same way.

The room needs Spring and the Calls system: the page draws it only where `site.spring` isn't false
and `site.calls.enabled` is true. Anywhere else the page shows the times and asks Spring nothing.

- `js/event-room.js` (`EventRoom`): the banner (`ocs__banner`) for before, open and ended, which
  rises in when it changes. Signed out, Join is Sign in to join. It asks Spring only who you are
  (`/api/person/get`) and, after the event, whether you're in the team's group.
- `js/event-windows.js` (`EventWindows`): when a teacher or admin opens the page before the event
  ends, it saves the event's times on the room (`PUT /api/calls/{id}/windows`). With
  `calls.events.enforce-windows` on, Spring then lets students in only from
  `calls.events.window-lead-minutes` before a window to its end (`OUTSIDE_WINDOW`); teachers are
  always let in. Keep `open_minutes` and the lead the same (both 10 by default), so the banner and
  Spring agree.
- The call's lobby says which event the room is for (the Calls system's `panel-event-window.js`).
- The room's TV shows the event's run of show on the day (`js/display-event-schedule.js`, the
  scheduled layer in `data/display_modules/event-schedule.yml`): the title, the clock and the
  schedule as a board, and while the stage runs the team on stage and the next one. Rows that are
  over are done and the one after now is next, as on a call's agenda board; when now moves on, the
  rows keep their words and only their look changes, so the tints cross and the edge travels (the
  kit's `Motion.transition(update, { types: ['ocs-edge'] })`; a plain move under reduced motion), and only a
  row with new words flaps. The TV matches the event by group id (or a class's course), never
  by a name, and shows team names only.
- Calls home lists Events as a tool (`data/calls_home/events.yml`).
- A course home's Coming up bar lists the course's event pages (the Courses ticker).

## Booths and the passport

`booths:` puts a Booths card on the page, a card grid like the catalog's (a `div` with `role="list"`:
the theme gives a `<ul>` bullets and an indent): each team, its project and its table, the team page
when the Capstone system is built (`/capstone/teams.json`, by exact name), and Watch this booth when
guest watching is on (`calls.guests.watch-enabled`). Booth cards to print opens a sheet of cards,
each with a QR code (drawn by `assets/js/vendor/qrcode.js` when the sheet opens) for
`/events/passport/?event=<slug>#booth=<n>`.

The passport (`pages/passport.md`, `js/passport.js`) is a visitor's stamp card for an event's
booths. A booth's code stamps it, also when it opens in a tab that already shows the passport (only
the hash changes, so the page listens for `hashchange`), or the visitor types the booth's number. A
code that isn't a booth shows a banner; a typed number that isn't one is the field's own error.
Stamps stay only in the visitor's browser (`localStorage`, `ocs-passport:<slug>`): no account and no
request. The card is one `ocs__stack`, and its stamps are one row per booth in an
`ocs__entity-list`: the stamp (the team's initials, or an empty seat) beside the team's name and the
time it was stamped, so a phone shows the whole card (the grammar's gallery tiles are at least 160px
wide: one to a row on a phone). Each stamp rises in with a haptic; the last one plays the full card
once: a Land (`data-fresh="landing"`), a haptic and You visited every booth. After the event the
card is read only. Without `?event=` the page lists the events with booths. The booths, the passport
and its page work the same on a Flask-only site.

## Discussion

When an event's `features.microblog` is on, the page gets the site's Microblog panel and a
Questions and Discussion part that lists the topic's latest posts, read from Flask's public
`GET /api/microblog/page/<key>`, so signed-out visitors see them too. Ask a question opens the
panel, where posting needs a sign-in. The page key comes from the Microblog's
`js/microblog-topic.js` (`MicroblogTopic`), the one copy of Flask's key, which the UI Builder's
feedback block uses too. With the Microblog off there is no discussion part and no panel.

## Flask only or Flask + Spring

Events works the same on both, apart from the event room. The pages call Flask's public Microblog
read; only the room's banner, its window and Watch this booth call Spring, and only where calls are
on (`site.spring` isn't false and `site.calls.enabled` is true).

## Files

| Source | Published to | What it is |
|---|---|---|
| `index.md` | `navigation/projects/events/index.md` | `/events/` |
| `layouts/event.html` | `_layouts/event.html` | `layout: event`: only the include below |
| `_includes/event-body.html` | `_includes/projects/events/` | the event page: photo, pills, title, date, place, section cards and discussion |
| `_includes/events-catalog.html`, `event-card.html` | `_includes/projects/events/` | the catalog and one card |
| `_includes/event-texts-json.html` | `_includes/projects/events/` | the registry's words for the scripts |
| `data/event_registry.yml` | `_data/projects/events/` | every visible word and choice |
| `plugins/events.rb` | `_plugins/projects/events/` | the generator (`Events`) |
| `pages/passport.md` | `navigation/projects/events/passport.md` | `/events/passport/` |
| `js/` | `assets/js/projects/events/` | `EventTime`, `EventPager`, `EventCatalog`, `EventPage`, `EventDiscussion`, `EventViewer`, `EventTexts`, `EventRoom`, `EventWindows`, `EventBooths`, `Passport`, `DisplayEventSchedule`, and `viewer.js`'s `startViewer` |
| `data/display_modules/`, `data/calls_home/` | `_data/projects/events/` | the room TV's schedule layer and Calls home's Events card, read by the Calls system |
| `docs/ARCHITECTURE.md` | `/systems/events/architecture/` | how it fits together |
| `tests/` | not published | the tests and their fixture |

`distribution.json` opts into the standard folders and maps the page, the root layout and the
plugin as exceptions. Git ignores the published copies: edit the sources here.

## How to try it

1. Run `make` (or `make dev`; Events is `systems/events:dev`).
2. Open `/events/`. The labelled sample, Mort's own example, has the Sample and Published pills.
3. Open it. The page has the title, date line, place, three section cards and Questions and
   Discussion. Ask a question opens the Microblog panel.
4. Opened from the card, the viewer bar has Events (back to the same category and page), previous
   and next, and the Microblog button.
5. To try your own, copy the sample to `_posts/events/` with a new date, slug and permalink, and
   leave out `sample: true`.

## Tests

- `bundle exec ruby scripts/test_events.rb`: the generator's checks and settings, and the pages
  built in a temporary Jekyll site from the published files.
- `node --test tests/events.test.mjs`: the browser classes on Messages' fake DOM.
- `node --test tests/microblog_topic.test.mjs`: the Microblog page key and the public read.
- `node --test _projects/systems/events/tests/event_room.test.mjs event_windows.test.mjs
  event_booths.test.mjs passport.test.mjs display_event_schedule.test.mjs` (paths under the same
  folder): the room banner and its window math across time zones, saving the window, the booths,
  the passport and the TV schedule.

## Removing Events from a kit

Delete `_posts/events/`, the `events:` block in `_config.yml` and the `systems/events:dev` line in
`_projects/.makeprojects`. That is all on a fresh checkout. A checkout that built Events before
keeps its published copies until `_projects/systems/events/` is deleted too, because `make` cleans
up only projects whose sources are gone (`scripts/clean_removed_projects.rb`).
