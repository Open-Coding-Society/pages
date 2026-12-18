# Code together

A team's call can work on its code without fighting screen share: share a file by its GitHub link,
walk through a pull request with review notes, put the team's site and board on the room TV, and
take turns at the keyboard in pair mode. Spring's side is `mvc/calls/code` (its
`docs/code-together.md` lists the routes, room state and settings). Nothing here runs anyone's
code, and the TV shows roles, never names.

## Code by link

The Share code box (`js/call-code.js`, in-call-tools) takes a GitHub file link beside pasted code.
`js/call-code-link.js` reads it through `GET /api/github/file?call=<id>&url=<link>`: Spring pins the
branch to its commit, so everyone reads the same version, and answers a window of at most
`calls.github.file-window-lines` lines around the linked ones. The code goes out on the code
channel as before, with two more fields: `first` (the window's first line number, so the listing
and the TV keep the file's real numbers) and `source` (`repo`, `path`, `sha`, `startLine`,
`endLine`). Spring checks the source and rebuilds its permalink; a source that doesn't check out is
dropped and the code still shares as text.

Laptops show the source chip, `comm-and-cap · src/Login.java · L10–40 · 4f1c2d3`, and Open on
GitHub at that commit. The TV shows the same chip under the title. The chip names the repo without
its owner, since an owner can be a person's login. A file that's too big or isn't text says so
(`GITHUB_FILE_TOO_BIG`, `GITHUB_FILE_BINARY`) with Open on GitHub, and shares nothing.
`CallGitHub.register('blob')` makes a file link opened anywhere in the call (`CallGitHub.open`)
share the same way.

## Pull request walkthrough

Panel `walkthrough` (stage slot; team and course calls), `js/call-walkthrough.js`. Idle, it is one
button over the stage, Walk through a pull request, which opens the link field (no heading until a
walkthrough runs). A pull request link starts it with `PUT /api/calls/<id>/walk`, from that field or
from a pull request link opened anywhere in the call; whoever starts it presents, and a moderator can
take over. The room's `walk` section is the presenter's place (`url`, `file`, `hunk`, `line`,
`seq`, the presenter's role), so a late joiner lands on the same hunk.

- J/K or ←/→ step files, N/P step hunks (`WalkthroughModel.keyAction`). Keys never act in a text
  box, a select or an editable area, or with Ctrl, Alt or Command held.
- The presenter's place goes to Spring at most once per `calls.walk.min-interval-ms`, the latest one
  only.
- Everyone else follows. A follower's highlight Settles from the line it was on to the presenter's
  next one (300ms): the line's highlight layer (its `::before`) travels and stretches while no code
  moves, and nothing moves under reduced motion, on the motion kit's lite tier, or in a browser that
  can't animate a pseudo-element. Nothing animates on the page whose keys moved it. Follow is a toggle; looking around shows Back to the presenter; picking a line
  keeps the view there, so a note being written never moves away. Redraws keep the focused control
  and the caret.
- Spring reads the pull request once per walkthrough and the room's `walk` carries its `headSha`.
  A page that read newer commits than that says "New commits since you opened this. Reload?" to
  the presenter and moderators (Reload sends `reload: true`, which reads it again) and tells
  everyone else the presenter can reload it. When the room's `headSha` changes, every page reads
  the pull request again; a move never does.
- The parts sit in `ocs__walk` (a size container) inside `ocs__walk-layout`, so the grammar lays
  them out by the walkthrough's own width, not the window's. Wide: the files, the diff, and a right
  column with the summary (number, title, state, checks with "Failing: test", who presents) and the
  notes. Medium: the summary over the files and the diff, the notes below. Narrow (a phone): a file
  picker, the diff, and each note under its line (`ocs__diff-line--note`). Files show their status
  and `+a −d`; the diff (`ocs__diff`) has the hunk header, both line numbers in one button that
  picks the line, and a sign column so meaning never rests on colour.

A note on a line goes to the relay's `review` channel (`{path, line, text}`, a line in the pull
request's version, `R<n>`). Spring keeps the latest 20 notes in room state `review`, writes the chat
line `[[review|<the line on GitHub at the head commit>]] <text>` as the note's author, and returns
the note to every laptop. Removed lines take no note: there's no line at the head commit to link
to. `js/call-review-line.js` draws the chat line in Messages as "Note on src/Login.java line 42",
linking to that line, on the call page and on `/dm`.

Copy as GitHub review (`WalkthroughReview.markdown`) puts one Markdown review on the clipboard:
the pull request as a link, then a heading per file in the pull request's order and one bullet per
note linking to its line. It says "Copied 5 notes" in an `aria-live` line; when the page can't use
the clipboard, the Markdown shows in a box to select. Open the PR on GitHub opens `/pull/<n>/files`.
OCS never posts to GitHub. `CallGitHub.register('pull')` makes a pull request link opened anywhere
in the call start a walkthrough.

The TV (`js/display-walkthrough.js`, stage layer) shows the current hunk at room size: about twelve
lines around the selected one, the path and `+a −d`, the number and title, and "Presented by the
mentor". A new hunk Lands.

## Our site on the TV

Panel `site` (aside), `js/call-site.js`. Moderators, the presenter on stage, and students when
`calls.sites.students` is on put a site on the TV with `PUT /api/calls/<id>/site {url}`; Spring
checks the host (`SiteRules`, the same fixture as `js/site-rules.js`: https on a `*.github.io`
site or this site, or a host in `calls.sites.extra-hosts`). The page refuses a link of the wrong
shape at once and leaves the host to Spring. Its starter and moderators work the remote: Reload,
Back to the start, a page on the same site, Stop. Anyone may Watch along in a frame of their own,
off until they ask.

The TV (`js/display-site.js`, stage layer) frames the site full-bleed with
`sandbox="allow-scripts allow-same-origin allow-forms"`, `referrerpolicy="no-referrer"` and an
empty `allow` list (no camera, microphone or other features), under the top line "Live site ·
nova.github.io · shown by the teacher". A page on the TV's own origin (this site) is framed with
`allow-scripts allow-forms` only: with its origin, its scripts could read the TV's display key from storage
and reach into the TV page. A frame that hasn't loaded after `calls.sites.load-seconds` says
SITE_CANT_FRAME's words on the TV for ten seconds and gives the room screen back until Reload.

## Board in the room

Panel `board` (aside; team calls), `js/call-board.js`. The team's board comes from Capstone's
`/capstone/teams.json` (an entry's `board`, when the call is that team's), or from a pasted link.
Kanban's own module draws it (`createKanbanSection`, `mountKanbanBoard`; unmounted when the call
ends), loaded from the site at run time because a calls module never imports another folder; the
call page needs Kanban's template include. Kanban reads GitHub from the browser, and a school's
network gets 60 requests an hour without a token, so the team's board waits for someone to press
Open the team's board, like the UI Builder's board block: joining a call asks GitHub nothing, and
each laptop that opens the board keeps Kanban's own 10-minute copy. A personal board says why it
can't show. The presenter on stage or a moderator puts it on the TV: the relay's `board` channel
carries column names, counts and card titles only. The TV (`js/display-board.js`) shows the titles
that fit in each column, up to `calls.board.tv-cards`, and counts the rest in "and 4 more", with no
assignees or avatars.

## Pair mode

Panel `pair` (toolbar; team calls), `js/call-pair.js`, model `js/pair-model.js`. Start takes turns
among the team members in the call (`PUT /api/calls/<id>/pair {action: start, mentorCanDrive}`);
mentors and teachers navigate unless "Mentor can drive": a moderator's Start first asks "Who
drives?" (Students, or Students and the mentor). Each turn is `calls.pair.minutes` on an
`ocs__countdown`, by the server's clock. Pause, Resume, Next driver and End (`DELETE`); fewer than
two drivers says `PAIR_NEEDS_TWO`. Idle, pair mode is one button in the toolbar's row; running (or
while a moderator chooses) it takes a line of its own under the row (`ocs__viewer__line`), so a
phone's toolbar keeps its buttons whole.

When the turn comes to you: "Your turn to drive" with Show my screen (the page's own Share button,
with its own browser prompt) and Pull first (`git pull`, with Copy), a haptic tap, and the knock
cue only when sound cues are on. When the turn passes on, your screen keeps showing until you stop
it. People show a Driver or Navigator badge (`js/person-badge-pair-role.js`). The TV
(`js/display-pair.js`, overlay) says "Driver · 4:12 left" by role; in the last ten seconds only the
seconds flap over (the line is still read as one sentence), then "Time to switch drivers".

## Settings

Spring's settings decide the rest (`calls.github.*`, `calls.walk.min-interval-ms`,
`calls.sites.*`, `calls.board.tv-cards`, `calls.pair.minutes`). Pages reads the feature switches
`walkthrough`, `sites`, `sitesStudents` and `pair`, and the values `walk.min-interval-ms` and
`board.tv-cards`, from `GET /api/calls/settings`.

## Tests

`node --test tests/calls.test.mjs` runs them all. This feature's own files:
`site_rules`, `walkthrough_diff`, `walkthrough_model`, `walkthrough_review`, `call_walkthrough`,
`call_code_link`, `call_review_line`, `call_site`, `call_board`, `call_pair`, `pair_model` and
`display_code_together`. `tests/fixtures/site-urls.json` is byte for byte Spring's
`src/test/resources/calls/site-urls.json`, and `tests/fixtures/pull-7.json` is a pull request as
Spring's `GET /api/github/pull` answers it (the live check reads the test setup's own pull request #7
and checks Copy against `WalkthroughReview.markdown` of that answer).
