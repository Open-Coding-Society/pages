---
layout: post
title: VR Experience Architecture
description: How the OCS VR hub shows students and teachers their missions, due dates and progress, where its data comes from, and how it is tested.
date: 2026-12-25 05:00:00 -0800
categories: [Systems]
permalink: /systems/vrexperience/architecture/
show_reading_time: false
---

## View and data source

The hub is one page, `/vrexperience/`, that shows a student or a teacher their VR missions, due
dates and progress, and lets anybody read the adventures. Jekyll draws the adventures from posts.
Everything about a person comes from [vr-backend](https://github.com/Open-Coding-Society/vr-backend),
the server the game reports to. The hub stores no scores and no names.

```mermaid
flowchart LR
  Posts["posts/"] -->|"a card each"| Page["/vrexperience/"]
  Words["data/hub.yml, progress_map.yml"] -->|"hub_data.html"| Page
  Page -->|"starts"| Hub["hub-page.js"]
  Hub -->|"asks"| Data["HubData"]
  Data --> Source{"source"}
  Source -->|"normal"| Backend["vr-backend"]
  Source -->|"?sample="| Sample["made up people"]
  Hub -->|"draws"| Views["Today, Students, Calendar, Adventures"]
  Game["The VR game"] -->|"scores"| Backend
```

## Who sees what

| Visitor | Tabs |
|---|---|
| Teacher or Admin | Today, Students, Calendar, Adventures, with the class menu and the details beside the work, and the buttons that assign missions and edit classes |
| Student | Today, Calendar, Adventures, in one column |
| Guest account | Adventures, and a sentence that says guests have no missions |
| Not signed in (401) | Adventures without a row of tabs, and over them a banner with **Log in**, which leads to `/login`, and a sample of a class |
| Refused (403) | Adventures, and the server's reason |
| Can't be checked (503, or no answer) | Adventures, and Try again |

The role in `/api/id` picks the view and nothing else. vr-backend checks every request itself, so a
student who forces the teacher view gets refusals, not data.

## Signing in

The hub has no sign-in of its own. Whoever is signed in to OCS in this browser is signed in here.

```mermaid
sequenceDiagram
  participant P as Hub
  participant V as vr-backend
  participant O as OCS Flask
  P->>V: GET /api/id, with X-OCS-Account and the OCS cookie
  V->>O: who is this?
  O-->>V: name, role
  V-->>P: 200, 401, 403 or 503
```

- **`X-OCS-Account: 1`** is on every request `vr-source.js` sends. It asks vr-backend to go by the OCS cookie and by no other
  sign-in. The cookie is sent by the browser, and the page never reads it.
- **401** means that nobody is signed in. The link leads to `/login`, and the site's header adds `returnTo` to it when it is
  pressed, so they come back to the address they were on.
- **403** means that they are signed in and refused. They aren't sent to `/login`, because they would come straight back.
- **503** or no answer means that nobody knows. The hub never says "signed out" then.
- **The user ID** in the answer is the one vr-backend uses, and can be another one than their OCS user ID. The hub shows the
  name. When somebody on the VR server had it already, the answer says `uid_taken`, and one line on Today says how to get older
  scores or classes joined. A teacher has it over Students too.
- **`X-VR-Person`** says on every other request whom the page is for. When the cookie belongs to somebody else by then,
  vr-backend does nothing and answers 409 with `changed_person`. The hub empties the page and asks again who is here.

## Addresses

| Address | Shows |
|---|---|
| `#today` | Today |
| `#students` | the chosen class |
| `#classes/<id>` | that class |
| `#classes/<id>/<uid>` | that student, in the details |
| `#calendar`, `#adventures` | those tabs |

An unknown address is Today, or Adventures when signed out. Signed out, every address shows the adventures and stays as it
is, without a student's id, so the way back from `/login` leads to it. A student who opens a teacher's address
gets Today. A student id that isn't in the class sends no request.

## Modules

| Module | Job |
|---|---|
| `hub-page.js` | `startHub`: who is signed in, which view shows, moving, and emptying the page when they leave |
| `page-data.js` | reads the JSON that Jekyll wrote on the page |
| `hub-session.js` | `SignInWatch`, which notices when somebody signs in or out elsewhere, the mark that somebody was signed in, and `FreshAnswers`, which asks again for what is on screen |
| `hub-cover.js` | `HubCover`: covers names while nobody can say for long who is signed in |
| `hub-address.js` | the address, the browser's history, and the way from a sample's Login to the real page |
| `hub-router.js` | addresses to params and back, which tabs a visitor has, and which class they start on. Pure functions |
| `hub-shell.js` | the bar, the sample banner, the class menu, the panes and where focus goes |
| `hub-data.js` | `HubData`: keeps each answer, asks again when told to, keeps the chosen class, and empties itself on sign-out |
| `vr-source.js` | the only module that knows vr-backend's routes |
| `source-error.js` | the one error every source rejects with |
| `sample-source.js`, `sample-data.js` | the same methods with made up people |
| `student-view.js`, `teacher-today.js`, `students-view.js` | Today for each role, and Students |
| `learner-summary.js`, `star-map.js` | the one summary of a student, used for both roles |
| `calendar-view.js`, `due-weeks.js` | the month, the dated list and the school breaks |
| `assignment-details.js` | one assignment up close, the same from Today and from the calendar, with a teacher's Edit and Delete |
| `adventures-view.js` | the counts and the Assign button on the adventure cards |
| `hub-actions.js` | `HubActions`: what every change shares. Only a teacher's page has one |
| `assignment-editor.js`, `assignments-table.js` | assigning, editing and deleting an assignment, and the table of them in Students |
| `class-editor.js` | the tools under the class menu |
| `admin-dialog.js`, `admin-people.js`, `admin-toasts.js` | the dialogs, choosing students in one, and the messages |
| `classes-model.js` | the rules of the forms. Pure functions |
| `sample-changes.js` | the same changes on the sample's own rows, in memory |
| `class-results.js`, `progress-parts.js`, `assignment-words.js`, `admin-table.js`, `dom.js` | shared pieces |

A **view** is a class with an `element`, an async `show(params)` and a `clear()` that removes every
name, score and date. It gets its data from `HubData` and can call `go(address)` and
`showDetails(element, title)`. A teacher's views also get `actions`, the `HubActions` that makes their
buttons. Everyone else's get none, so a student's page has no such button to hide.

## Changing something

```mermaid
sequenceDiagram
  participant D as Dialog
  participant A as HubActions
  participant H as HubData
  participant P as hub-page.js
  D->>A: change(request)
  A->>H: change(request)
  H-->>H: forgets the classes and their results
  H-->>D: saved, or why not
  D->>A: run(nothing more to do, "Saved.")
  A->>P: reload()
  P->>H: classes(), results()
  P-->>P: draws the menu and the same view again
  A-->>A: shows the message
```

- **`HubData` has the only copy.** A change makes it forget the class list and every class's results,
  also when it was refused, so the menu, Today, Students, the calendar and the adventures all ask
  again. The chosen class, the tab, the search in Students and what is open in the details stay.
- **A dialog keeps its class.** It saves to the class it was opened in. Going anywhere else, such as
  with the browser's Back button, closes it. Cancel and Escape ask first when something was filled in.
- **A refused save keeps the dialog open** with the server's reason beside its buttons. Leaving it then
  loads the page behind it again, which may be out of date.
- **Nothing is made twice.** vr-backend can't tell a second try from a second assignment. So when the answer to
  a new class or assignment is lost, `HubActions.maker()` looks in the list for a new row with the values
  that were sent, right away and again before it sends anything once more.
- **Many students go in parts:** a hundred in a request when adding, one when removing. Closing the
  dialog stops it before the next request, and the message says how many were changed. After a part
  failed, trying again sends the rest.
- **An edit sends only what changed,** so what somebody else saved meanwhile stays.
- **What waits behind a dialog** (`FreshAnswers`) is drawn when it closes.
- **Focus** goes back to the button that was pressed, or to the new one of the same name.
- A change that is still on its way when somebody signs out draws nothing and says nothing after it.

## Another game can use it

A **source** is an object with `me()`, `catalog()`, `mine()`, `classes()`, `classResults(id)` and
`progress(uid)`. For a teacher's changes it also has `addClass`, `renameClass`, `deleteClass`,
`addLearners`, `removeLearner`, `addAssignment`, `editAssignment`, `deleteAssignment`, `accounts` and
`sections`. The views only know those, so a game with its own server needs its own source and
its own `progress_map.yml`, not its own pages. The sample source is the second one today.

## Safety

- **Shared computers.** When somebody signs out of OCS or is refused, `HubData` is emptied, and so is every view, the class
  menu, an open dialog and the messages. A student's id leaves the address, and the adventures show.
- **History.** Of one visit to the hub, at most one student's address is in this tab's history, and none after
  signing out. Older ones can be left when another page was opened in between, and in the browser's own History list,
  which a page can't clean. Signed out they show the adventures, and they hold an id, never a name or a score. The site's tracker gets
  the page's address without the part after the `#`.
- **Still the same person?** They sign in and out on other pages, and `HubData` keeps its answers. So the hub
  asks `/api/id` again on every move to another tab, class or student, when the page or its window is used again, when another
  tab of the site stores that somebody else is here, once a minute while it is in sight, and before each change. Somebody who
  comes back while a question is on its way gets another one after it. The page stays as it is meanwhile, and nothing
  else is asked for or sent until the answer is here. A 401 or 403 empties the page, another
  person or role gets their own hub, and somebody who signed in elsewhere gets theirs. The same person keeps an open dialog and
  what is typed in it.
- **The site's header follows.** It asks who is signed in only when the page loads. So when the hub learns that it is
  somebody else now, or nobody, it empties itself and loads the page again (`HeaderReload`). It does the same once when the
  server couldn't say who is here as the page opened, and then can. The tab keeps for whom until the first answer on the new
  page. When that names somebody else, this page isn't loaded for the first one again for half a minute, so a server that
  changes its mind can't make a loop. A server that can't say who is here, a request that fails, a new role and the sample never
  load the page again.
- **A change can't go out for the wrong person.** The question before it stops nearly all of them, and `X-VR-Person` the
  rest. A batch of students stops at the request where that happens.
- **A server that can't say who it is** changes nothing on the page for five minutes, and no change is sent. Then `HubCover`
  covers the page, with Try again. With a dialog open that is in the dialog, which lies over the page. Nothing is erased, so typed work is there again after the next answer.
- **The Back button** can bring the whole page back as it was before `/logout`. It is emptied at once and starts again. The same
  person gets the same address.
- **Still the same work?** When the page becomes visible again, and on a move after a minute, the hub asks again for
  what it shows. It is drawn again only when an answer is really different, and what was open, searched and scrolled
  to stays. An open dialog is never drawn over.
- **Text is text.** Names and notes go in as text, never as HTML. The JSON on the page writes `<` as
  `\u003c`.
- **The list of accounts** is asked for only when a teacher adds students. `HubData` passes on a
  person's name, user ID, role, course sections and whether the account is active, drops the rest,
  and keeps none of it.
- **Sample mode never mixes with the real page.** The starter script picks the source once, and
  leaving the sample is a full page load. The sample sends nothing and stores nothing, so what somebody
  tries there is gone after a reload. The banner says so, and every dialog too, because a dialog lies over the banner.
- **Late comes from the server.** `overdue` and `late` are vr-backend's words. The hub never compares
  a due date with this computer's clock.
- **One thing is stored in the browser:** `vr-hub-signed-in`, value `1`, says that somebody was signed in here last time.
  It holds no name and no token, and goes when nobody is. The page waits for Today with it, where it would otherwise
  show the adventures for a moment. While the page is loaded again for somebody else, this tab also keeps their user ID
  (`vr-hub-loaded-for`), and drops it with the first answer on the new page.

### Known limits

None of them saves anything wrong.

- **Two windows side by side.** After somebody signs out in one, their name can stay in the other for up to a minute, until
  that window is used or asks by itself. `/logout` stores nothing that would tell it sooner.
- **Two refused people in a row.** A 403 doesn't say whom it is about. When the first one signed out and the second one signed
  in without the page noticing, the header keeps the first name until the page is loaded again.
- **No answer after a sign-out in another tab.** The page keeps what it shows until vr-backend answers, for about five
  minutes at most while it is in sight.

## Layout

From 1200px a teacher has the class menu, the work and the details side by side, like the UI
Builder's three panes. From 768px the details take the work's place, and on a phone one pane shows at
a time. Back returns focus to what was pressed. Only `sass/_panes.scss` knows these widths.
A table's columns that only one of them has room for are left out with `display: none`, so nothing is read aloud twice.

The calendar shows a month when its own pane is at least 38rem wide, and a dated list otherwise. At a
1366px window the work pane is about 44rem.

The school breaks come from the site's own `_data/school_calendar.yml`, which `hub_data.html` reads when the site is
built. A week between the first and the last that isn't listed there is a break.

## Styling

The page is built from the shared [`ocs__` grammar](https://github.com/Open-Coding-Society/pages/blob/main/_sass/open-coding/README.md):
stacks, bands, buttons, tables, folds, grids and dialogs. `sass/` holds only what the grammar can't do, about 300 lines, and each file
is named for the element it changes.

| File | What it adds |
|---|---|
| `_containers.scss` | the page's full width, and what stays out of sight: the adventures while the hub starts, and everything under the cover |
| `_panes.scss` | three panes, two, or one at a time, and what only some widths have room for |
| `_tables.scss` | the calendar's month, and a long name in the narrow details |
| `_tabs.scss` | four tabs in one row of a phone |
| `_typography.scss` | no text under 13px in any theme, and the ring round a title that has the focus |
| `_buttons.scss` | a red that reads on the default theme's panels, and Edit and Delete side by side |
| `_banners.scss` | a solid message: the shared one lets the tables under it show through |
| `_modals.scss` | fields that rest while a question waits, and a list of students as wide as its dialog |

To change how something looks, change its `ocs__` classes in `js/` or `pages/hub.md` first. A rule that another page could use belongs in the
grammar. Four classes have no rule: `vr-hub__account`, `vr-hub__status` and `vr-hub__view` are names for the tests, and
`vr-hub__result-score` is one that `learner-summary.js` looks for.

Long or typed words, such as a mission's title, go in an `ocs__btn--link`, because a plain `ocs__btn` has a fixed height. A pill
beside a long title goes in a box of its own, or it stretches.

The small text, the red and the message are faults of the shared elements. They are mended here because a change there reaches
every page. When the grammar mends them, these rules go.

## Tests

Never give a page element to `assert.equal()`. Use `same()` from `tests/helpers.mjs`: when the check fails, Node would
print the element with the whole page around it.

`tests/*.test.mjs` run with Node and a small stand-in for the page. They cover the addresses, who sees
what, focus, each answer about who is signed in, signing out elsewhere, sample mode without a request, and each view. `classes-page.test.mjs` and
`assign.test.mjs` press a teacher's buttons on the real page with a stand-in for the server. `tests/test_hub.rb` builds the
page with Jekyll and checks its data, its imports, that every adventure is a card, the newest first,
and that its missions are in the progress map. `tests/test_styles.rb` checks the rules, here and in the shared grammar, that
fix something somebody once found wrong in a browser.
