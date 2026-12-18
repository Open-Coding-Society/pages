# Help Desk

Peer mentoring for lessons. A student who is stuck asks about **a part of the lesson they
are reading**: one of its sections ("Popcorn Hack 1"), the assignment or homework
submission, or "something else in this lesson". They describe the problem and can say how
urgent it is. Classmates browse open requests and press **I can help**. Spring then matches
them and opens a private conversation in Messages with the helper's first message already in
it. Each request moves through **Open → Matched → Resolved**, and a match can go back on the
board. A **helper profile** lists the lessons, assignments and courses a student is strong
in, and requests that match are marked for them.

Spring does the work (`mvc/helpdesk`; see `docs/help-desk-architecture.md` in spring). This
project draws it.

## Where it shows

- **On a lesson:** a **Help** button next to Microblog opens an `ocs__modal` with five tabs:
  Ask for help, Open requests (this lesson, this course or all), My requests, Helper
  profile, and Report a problem.
  - **Ask for help** starts on the part of the lesson on screen (the last `h2`/`h3` that has
    reached the top; opening Help again further down moves it, unless a request is half
    written), and says which classmates are available to help with the course.
  - A matched request has **Open chat** and, where calls are on (`site.calls.enabled`),
    **Start a call**, which opens the match's private chat as a video call (`/calls/?dm=`).
  - **Report a problem** is for a bug or an idea, sent to the site's maintainers rather than
    classmates. It replaced the gray floating "Issue ⁇" button (`feedback: true`, removed).
    It sends what that button sent to Flask's `POST /api/feedback/` (which opens a
    `[User Feedback]` GitHub issue), adds the page's address, and keeps Send off until Flask
    answers so one click opens one issue. A visitor who isn't signed in gets it under the
    sign-in notice, as "Anonymous". `navigation/help-desk-button.html` draws it in one of two places:
  - the Course Viewer's toolbar (`_projects/systems/courses/reader/start.html`), on every
    lesson the Course Viewer shows;
  - beside the floating Microblog button (`_includes/themes/minima/base.html`), on every
    other lesson: a page with Microblog, an assignment or a course placement. A lesson
    without Microblog gets Help alone in that corner.

  A page viewer (Topics, Events, Capstone, Onboarding) hides the toolbar and moves
  Microblog into its own bar; its script moves Help there too, right after Microblog. The
  lesson's parts come from its `h2` and `h3` headings (not its title), plus the assignment
  when the page has `assignment:`. The button appears only when this project is built
  (`site.static_files` has `help-desk-start.js`, as the calendar ticker checks) and the
  site runs Spring. The dialog sits at z-index 1200, above the Course Viewer (900), a
  viewer's bar (1000) and the floating buttons (1050), like Microblog's modal.
- **`/help-desk/`:** the same panel without the Ask tab, for browsing every lesson's
  requests by course and status.

## Notifications

- A match sends a direct message, so the requester gets Messages' unread count, the navbar
  bell and a web push.
- `/topic/help-desk` (over Messages' `chat-socket.js`) tells open pages that something
  changed, and they reload their lists.
- The Help button counts your requests whose status changed since you last opened My
  requests, kept per account in localStorage.

## Files

| File | What it does |
|---|---|
| `js/help-desk-model.js` | `HelpDeskModel`: Spring's limits, a lesson's parts, checks, matching a profile, times and links. No DOM. |
| `js/help-desk-api.js` | `HelpDeskApi`: every Spring call, with `javaURI` and `fetchOptions` passed in. `HelpDeskApiError` carries the status and the mentor-refusal reason. |
| `js/help-desk-notices.js` | `HelpDeskNotices`: what changed in your requests since you last looked. |
| `js/help-desk-cards.js` | `RequestCard`: one request, with only the actions you may take. Student text is set as text. |
| `js/help-desk-panel.js` | `HelpDeskPanel`: the tabs, forms and lists. |
| `js/help-desk-report.js` | `HelpDeskReport`: Report a problem, to Flask's `/api/feedback/`. |
| `js/help-desk-dialog.js` | `HelpDeskDialog`: the lesson's modal; builds the panel on first open. |
| `js/help-desk-live.js` | `HelpDeskLive`: follows `/topic/help-desk`, one reload per burst. |
| `js/help-desk-start.js` | `HelpDeskStart`: the two entry points, `lessonButton` and `page`. |
| `navigation/help-desk-button.html` | The Help button and the script that starts it, published to `_includes/projects/help-desk/`. |
| `pages/help-desk.md` | `/help-desk/`. |
| `sass/main.scss` | Spacing only; the pieces are the grammar's, so it follows every theme. |

The modules import only `./` files: config.js and chat-socket.js are imported by the page
with `{{ site.baseurl }}` and passed in.

## Build and test

Registered in `_projects/.makeprojects` as `systems/help-desk:dev`. Tests (Node, using
Messages' fake DOM):

```bash
node --test _projects/systems/help-desk/tests/*.test.mjs
```
