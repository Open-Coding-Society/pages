---
layout: post
title: Events Architecture
description: Event pages and the Upcoming Events catalog, built from front matter, with each event's discussion in its Microblog topic.
categories: [Systems]
permalink: /systems/events/architecture/
show_reading_time: false
---

## View and data source

Events has two views, both static pages that Jekyll builds from front matter:

- An event page (`layout: event`): the photo and its credit, the
  stage pill, the title, the date line, the description, the place, the Event Sections cards and
  Questions and Discussion.
- `/events/`, the Upcoming Events catalog: a tinted band with Join Us, a category filter, the cards
  three across with Earlier and Later six at a time, and Past Events.

Each event is a post in `_posts/events/` with the event front matter and an explicit
`permalink: /events/<slug>/`. The words and choices come from the registry,
`data/event_registry.yml`, and the site defaults from the `events:` block in `_config.yml`.

```mermaid
flowchart TD
  posts["_posts/events/*.md front matter"] --> generator["plugins/events.rb, priority high"]
  registry["data/event_registry.yml"] --> generator
  config["_config.yml events block"] --> generator
  generator --> entry["page.event_entry on each event"]
  generator --> catalog["site.data events_catalog, events_categories, events_settings"]
  generator --> flags["hide, full_width, microblog, authors, page_viewer"]
  entry --> layout["layout: event and event-body.html"]
  catalog --> index["/events/ and events-catalog.html"]
  flags --> viewer["shared page viewer bar"]
  flags --> panel["Microblog panel"]
  layout --> page["EventPage: stage pill by the clock"]
  layout --> discussion["EventDiscussion: the topic's latest posts"]
  index --> browser["EventCatalog: past events, category, pages"]
  discussion --> flask["Flask GET /api/microblog/page/key"]
```

## The generator

`plugins/events.rb` (`Events::Generator`) runs at priority `:high`, before the course reader
(`:normal`) and the Topics and Capstone generators (`:lowest`). For every document with
`layout: event` it:

- checks the front matter against the registry and stops the build naming the file and the field;
- drops `status: draft` unless the build uses `--unpublished`, since a draft belongs in the Event
  Builder, never in the public repo;
- sets `hide: true`, which Blogs, Topics, Capstone, the course reader and the category blocks read
  as "leave out of this list", so `/events/` and its category filter are how people find events;
- sets `full_width`, `microblog` from the event's `features.microblog` (a key the event leaves out
  takes `events.features`), `authors` from `organizer.uids` while the Microblog is on, and the
  shared `page_viewer` on listed events;
- builds `page.event_entry`: the checked values, the date line and card date in the registry's
  formats, the place, the presenters with the organizer first, the section cards that have content,
  the page's words with the event's own `labels` over the registry's, schema.org Event data for
  events that aren't samples, and the words JSON for the page's scripts.

It writes `site.data["events_catalog"]` (listed events by day, start time, then title),
`["events_categories"]` (one lowercase key per category), `["events_settings"]` and
`["events_texts_json"]` (the catalog's words JSON). Both JSON-LD and the words JSON go through one
escape, `Events.script_json`, so no text can close the script element that holds it. The pages that
read it (the catalog, the passport and `/events/upcoming.json`) set `regenerate: true`: the site
builds incrementally, and Jekyll doesn't know they read this data, so without it a page kept its
first build's events (`upcoming.json` has no layout, so nothing else ever renders it again).

## The browser

The site rebuilds only on a push, so the static page never claims a live state. The scripts are
classes, imported from `/assets/js/projects/events/`:

- `EventTime` reads wall-clock times in the event's time zone and shows the later of the built
  stage and the clock's on the pill. `registration` is built as Published until the Event Service
  can take RSVPs.
- `EventCatalog` moves the events that have ended under Past Events, filters both grids by
  `?category=`, and shows a page of each (`?page=` and `?past=`, with `EventPager`). Cards move in
  and out of the grids, because an `ocs__grid-cell`'s display beats `[hidden]`. It saves the
  filtered order in sessionStorage for the viewer.
- `EventPage` updates the pill, shows Ask a question when the Microblog panel is on the page, and
  starts `EventDiscussion`, which lists the topic's latest posts by first name, as text.
- `EventViewer` (through `viewer.js`'s `startViewer`, which Mort's `page-viewer.html` calls) points
  Back at the category and page that were showing and sets previous and next across pages.
- `EventTexts` reads the registry's words, which `event-texts-json.html` writes into each page.

## The event room, booths and the passport

`Events.room` and `Events.booths` read an event's `room:` and `booths:`. Neither stops the build: a
bad value warns (`Events:` with the file and the reason) and is dropped, so a typo leaves the page
without a room rather than without a page. The entry carries `room`, `booths` (numbered from 1 in
their front matter order, so a dropped booth doesn't renumber the rest) and `teams`, the booths'
team names.

```mermaid
flowchart TD
  front["room: and booths: front matter"] --> checks["Events.room, Events.booths: warn and drop"]
  checks --> entry["event_entry room, booths, teams"]
  entry --> body["event-body.html"]
  body --> gate{"site.spring != false and site.calls.enabled"}
  gate -->|yes| room["EventRoom banner: before, open, ended"]
  room --> link["CallLink: the group's or class's call, ?event=slug"]
  room --> windows["EventWindows: PUT /api/calls/id/windows (teachers)"]
  windows --> rule["Spring CallEventWindowRule: OUTSIDE_WINDOW when enforced"]
  body --> booths["EventBooths: team page, Watch this booth, QR cards"]
  booths --> passport["/events/passport/: Passport, stamps in localStorage"]
  entry --> upcoming["/events/upcoming.json"]
  upcoming --> tv["DisplayEventSchedule on the room TV"]
  upcoming --> ticker["the course home's Coming up bar"]
```

- `EventRoom` (`js/event-room.js`) works out the room's window with `EventTime`, in the event's
  time zone, so the times hold across daylight saving changes. It redraws only at the window's
  edges (a timer to the next edge, at most an hour away), and an old banner leaves through the
  motion kit's `Motion.leave()` while the new one rises in. It never draws the banner in the page's
  first HTML, so the grammar's rise plays when the data arrives.
- `EventWindows` (`js/event-windows.js`) opens the room (`POST /api/calls`) and saves the window.
  Spring checks the moderator again; a student's visit saves nothing.
- `EventBooths` (`js/event-booths.js`) loads the QR library only when the print sheet opens.
- `Passport` (`js/passport.js`) reads the booths from the page's JSON, written at build time by
  `Events.passport_json`, and keeps stamps under `ocs-passport:<slug>`. It draws a row per booth in
  an `ocs__entity-list` (an `ocs__keypoint`: the avatar stamp, the team, the time), marked
  `data-stamped` once stamped. The full-card moment is
  marked done under `ocs-passport:<slug>:done`, so it plays once.
- `DisplayEventSchedule` (`js/display-event-schedule.js`) is a display module the Calls system's
  TV host mounts in its scheduled layer. It polls `/events/upcoming.json` every 10 minutes and
  wants the TV only on the day of an event whose room is the TV's, until that event ends. The host
  hands every module of a layer the same section (pairing, the capstone pulse and the help line
  share this one), so the schedule draws only inside its own `section.ocs__screen-layer.ocs__screen`,
  hidden while it has nothing to show, and `destroy()` takes away only that. The now edge is one
  `ocs__board-edge`; moving it from one row to another goes through
  `Motion.transition(update, { types: ['ocs-edge'] })`, and its update reads the row the edge belongs
  on when it runs (a frame later), so redraws in between start nothing.

## What it covers of the Event

Of the six parts Mort's Event connects:

| Part | Here |
|---|---|
| Documents | the page body, and a link to its presentation; files come from the Event Service |
| Media | the photo and its credit; galleries come from the Event Service |
| Microblog | the discussion: the panel, and the latest questions on the page |
| Participants | not yet: RSVPs and check-in are the Event Service's |
| Scheduling | the date, times, time zone, place and schedule, and the room's window |
| Presentation | the event page itself, the shared viewer, and a link to a UI Builder page |

## Boundaries

- Flask's Event Service owns RSVPs, attendance and files. These pages show no seats, check-in or
  gallery until it can.
- The Microblog owns discussion, in its own storage. The page reads a topic through the
  Microblog's `MicroblogTopic` (`js/microblog-topic.js`), the one copy of Flask's page key.
- Calendar owns calendar items. Events adds none here.
- Calls owns the call, its TV and its lobby. An event names its room by group id or course; the
  Calls system's `CallLink` builds every call address, and Spring keeps the windows and enforces
  them.
- Every visible word is in the registry; the page uses the `ocs__` grammar only, with no page
  styles.
