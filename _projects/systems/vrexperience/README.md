# VR Experience (the OCS VR hub)

`/vrexperience/` is one page for OCS VR, the team's VR game for AP CSP Unit 4. A student sees
which mission to play next, their due dates and their stars. A teacher sees what is due, who
needs a look and any student's progress. Everyone can read the adventures, signed in or not.
The VR account decides which view shows.

See [the architecture](docs/ARCHITECTURE.md) for how it fits together, the safety rules and the
tests.

## Try it

| Address | What it shows |
|---|---|
| `/vrexperience/?sample=teacher` | the teacher view with made up people. Nothing is sent |
| `/vrexperience/?sample=student` | the student view with made up people. Nothing is sent |
| `/vrexperience/` | the real page, with the VR sign-in |

It is tagged `dev` in `_projects/.makeprojects`, so a plain `make dev` builds it. It has to: `make dev`
publishes every system's `docs/`, and the adventure posts need the hub's pictures and page. To build
only this kit again after a change, run `make -C _projects/systems/vrexperience build docs`.

On `localhost` the page asks `http://localhost:8587`. That is the port OCS Flask uses too, so run
[vr-backend](https://github.com/Open-Coding-Society/vr-backend) there **instead of** Flask, and open
the site on `localhost`, not `127.0.0.1`: the sign-in cookie belongs to the host name.

## Add an adventure

Add one Markdown file to `docs/`. No code changes. Its card shows up on the hub by itself.

```yaml
---
layout: post
title: Build a network
description: One or two sentences for the card.
date: 2026-12-25 05:40:00 -0800
permalink: /vrexperience/adventures/build-a-network
vr_adventure: true
mission_ids: [build_network.connect_two, build_network.switch]
unit4_topic: "4.1 The Internet"
image: /images/projects/vrexperience/build-a-network.jpg
categories: [OCS VR]
---
```

- `date` is needed: without it the card says Apr 15, 2026, the date the project Makefile puts in
  front of the file's name. The newest adventure is first.
- `mission_ids` are the game's own ids, the ones in `data/progress_map.yml`. The hub counts them for
  whoever is signed in. `tests/test_hub.rb` checks that each exists and is in one adventure.
- Pictures go in `images/` and come from the game.

## Files

| Source | What it is |
|---|---|
| `pages/hub.md` | the page: the adventures, and the script that picks the source and starts the hub |
| `pages/adventures.md` | leads `/vrexperience/adventures/` to the hub's Adventures tab |
| `_includes/hub_data.html` | the words, the progress map and the list of adventures, as JSON |
| `data/hub.yml` | every word the hub shows |
| `data/progress_map.yml` | which mission fits which Unit 4 topic, and what a star needs |
| `js/` | the modules, listed in the architecture |
| `sass/` | the three panes and the calendar's two shapes. Everything else is the `ocs__` grammar |
| `docs/` | the architecture and the adventures |

`distribution.json` uses the standard folders, so sources are published under
`projects/vrexperience/`. Edit the sources here, never the published copies.

`js/admin-table.js`, `js/assignment-words.js` and `js/dom.js` started as copies from
[vr-game-frontend](https://github.com/Open-Coding-Society/vr-game-frontend) at `2d8aa76`.

## Tests

```bash
node --test _projects/systems/vrexperience/tests/*.test.mjs   # or tests/vrexperience.test.mjs
bundle exec ruby scripts/test_vrexperience.rb
```

A new `tests/*.test.mjs` file also needs a line in `tests/vrexperience.test.mjs` at the root of the
repository; the Ruby test fails without it.
