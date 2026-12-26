# VR Experience (the OCS VR hub)

`/vrexperience/` is one page for OCS VR, the team's VR game for AP CSP Unit 4. A student sees
which mission to play next, their due dates and their stars. A teacher sees what is due, who
needs a look, who finished each mission and any student's progress, assigns missions and edits classes without leaving the
page. Everyone can read the adventures, signed in or not.
The hub goes by the OCS account the visitor is already signed in with, and whether they are a teacher decides which view
shows. There is no sign-in form here: the site's own `/login` and `/logout` do that.

See [the architecture](docs/ARCHITECTURE.md) for how it fits together, the safety rules and the
tests.

## Try it

| Address | What it shows |
|---|---|
| `/vrexperience/?sample=teacher` | the teacher view with made up people. Assigning and editing work, nothing is sent, and a reload undoes it |
| `/vrexperience/?sample=student` | the student view with made up people. Nothing is sent |
| `/vrexperience/` | the real page: your own hub when you are signed in to OCS, else the adventures and a link to `/login` |

It is registered without a tag, so the small default `make dev` leaves it out, posts included. Use
`make dev systems/vrexperience` or a full `make`.

On `localhost` the page needs two servers side by side: OCS Flask at `http://localhost:8587`, where you sign in, and
[vr-backend](https://github.com/Open-Coding-Society/vr-backend) at `http://localhost:8650`, the port its
`docker-compose.yml` gives it. Start vr-backend with `OCS_AUTH_URL` set to the address where it can reach that Flask, or it
asks the real OCS site and answers that nobody is signed in. Open the site on `localhost`, not `127.0.0.1`: the sign-in
cookie belongs to the host name.

## Add an adventure

Add one Markdown file to `posts/`, named `<date>-vr-<name>.md`. No code changes. Its card shows up on the hub by itself.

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

- The newest adventure is first, so the time in `date` decides the order within a day. The card doesn't show it.
- `mission_ids` are the game's own ids, the ones in `data/progress_map.yml`. The hub counts them for
  whoever is signed in. `tests/test_hub.rb` checks that each exists and is in one adventure.
- Pictures go in `images/`, are 16 by 9 and come from the game.
- `hide: true` keeps an adventure off the hub.

## Assign missions and edit classes

Only a teacher sees these buttons.

| To | Go to |
|---|---|
| assign a mission | **Assign** on an adventure's card, or **Assign a mission** in Today or Students |
| change or delete an assignment | its buttons under the table in Students, or in its details: press the mission in Today or in the calendar |
| make a class | **New class** under the class menu |
| add or remove students, rename or delete the class | **Edit class** under the class menu |

A new assignment starts with the first mission the class doesn't have yet, for the whole class, any
score, due at the end of the day in a week. From an adventure, that is always one of its own missions.
All of it can be changed in the dialog.

Deleting an assignment is for good. The scores stay in each student's own progress, but the server counts
only what is played after an assignment was made, so assigning it again starts everyone from Not started.

Course sections and personas are managed on the VR team's own site, not here.

## Files

| Source | What it is |
|---|---|
| `pages/hub.md` | the page: the adventures, and the script that picks the source and starts the hub |
| `pages/adventures.md` | leads `/vrexperience/adventures/` to the hub's Adventures tab |
| `_includes/hub_data.html` | the words, the progress map, the list of adventures and the school weeks, as JSON |
| `data/hub.yml` | every word the hub shows |
| `data/progress_map.yml` | which mission fits which Unit 4 topic, and what a star needs |
| `js/` | the modules, listed in the architecture |
| `sass/` | what the shared `ocs__` grammar has no class for, one small file for each element. See the architecture before you add to it |
| `posts/` | the adventures, one post each |
| `docs/` | the architecture |

`distribution.json` uses the standard folders, so sources are published under
`projects/vrexperience/`. Edit the sources here, never the published copies.

`js/dom.js`, `js/assignment-words.js`, `js/classes-model.js` and the `js/admin-*.js` files started as
copies from [vr-game-frontend](https://github.com/Open-Coding-Society/vr-game-frontend) at `2d8aa76`.
Its `admin-classes.js` became `class-editor.js`, `assignment-editor.js` and `assignments-table.js`,
and the part of `admin-page.js` that runs a change became `hub-actions.js`.

## Tests

```bash
node --test _projects/systems/vrexperience/tests/*.test.mjs   # or tests/vrexperience.test.mjs
bundle exec ruby scripts/test_vrexperience.rb
```

A new `tests/*.test.mjs` file also needs a line in `tests/vrexperience.test.mjs` at the root of the
repository; the Ruby test fails without it.
