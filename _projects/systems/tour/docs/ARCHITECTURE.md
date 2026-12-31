---
layout: post
title: Tour Architecture
description: How the site tour works out its stops at build time and walks a new member through the real pages.
categories: [Systems]
permalink: /systems/tour/architecture/
show_reading_time: false
---

```mermaid
flowchart LR
  YML[data/tour.yml] --> RB[plugins/tour_route.rb]
  RB --> MAP["/tour/ map page"]
  RB --> JSON["/assets/data/tour-route.json"]
  SIGNUP[Sign-up] -- invite --> STATE[(browser storage)]
  HEADER[Site header] --> START[tour-start.js]
  STATE --> START
  JSON --> START
  START --> WELCOME[Welcome]
  START --> GUIDE[Guide: card and spotlight]
  START --> MAP
```

## At build time

`plugins/tour_route.rb` turns `data/tour.yml` into the route this site has and leaves it in `site.data.tour_route`. It keeps a
stop when its `page` is published, the backend it needs is on and its feature is turned on, and it works out the sentence
about where to find the page from `minima.nav_pages` and `landing.cards`. The map page, the route file, the header, Login,
Profile and the home page all check `site.data.tour_route`, so a site without a tour mentions it nowhere.

## In the browser

The header includes `_includes/tour-start.html`, about ten lines that read browser storage. Unless a tour is
running in this tab, someone new is waiting for their welcome, or the page is the map, nothing else is loaded.

| Class | Job |
| --- | --- |
| `TourStart` | Decides what this page does: carry the tour on, welcome someone, or run the map |
| `TourRoute` | The stops in order, and which stop a page is |
| `TourState` | What the browser remembers |
| `TourGuide` | Shows the stop, moves to the next page, pauses, ends |
| `Spotlight` | Dims the page around one part and keeps that part in view |
| `CoachCard` | The card and where it goes |
| `TourWelcome`, `TourNote`, `TourMap` | The welcome, the note in the corner, the map page's buttons |
| `TourDom` | Builds elements; text always goes in as text |

What is remembered, and where:

| Key | Storage | Meaning |
| --- | --- | --- |
| `ocs-tour-stop` | this tab | The running stop. Per tab, so a tour never opens in another one |
| `ocs-tour-invited` | this browser | The new account's user ID, until they answer the welcome. Someone else signing in on a shared computer isn't asked |
| `ocs-tour-seen`, `ocs-tour-finished` | this browser | For the map and Profile |

None of it is sent to a backend. Blocked storage means no tour across pages; the map still works.

## Choices worth knowing

- **Each stop is a page load.** The tour shows the real pages with the student's own data, so there is nothing to keep in sync with them.
- **The hole is a `clip-path`.** Clicks pass through the hole and nowhere else, so the lit part can be tried without leaving the tour by accident.
- **Both layers are popovers**, so they sit above the site header and any page's own bars. A 250 ms check keeps the ring on a part that moves while its page loads.
- **A page's own window comes first.** While a modal is open (New chat in Messages, say) the dim and the card step aside, and Escape closes only that window.
- **The first target gets two seconds to appear**, then the others are tried. With none, the card is shown in the middle and nothing is lit.
- **Game Builder's own first-visit prompt waits** while the site tour is running in the tab (`isOnSiteTour` in `tutorial-model.mjs`).

The looks are the grammar's `ocs__route`, `ocs__spotlight` and `ocs__coach` (see `_sass/open-coding/README.md`); there is no Sass here.
