# Calls

Video calls for a group, a direct message or a class, at `/calls/?group=<id>`, `?dm=<id>` or
`?course=<code>`. People get there from the Call link in a group's or DM's header in Messages
(`/dm`). The page is built from the OCS grammar only (`_sass/open-coding/elements/`), so this
system has no stylesheet.

The media goes through a [Galène](https://galene.org) server (MIT). Spring (`mvc/calls`) decides
who may join, hands out a short pass for each join and keeps the safety rules: a mentor waits in
the lobby until a teacher is in the call, and goes back to the lobby when the last teacher leaves.
Spring is also in every call, as its only operator: it names the people in it and sends someone
out when a teacher pauses or removes them. Each call leaves a record in its chat: a line when it
starts and one when it ends, with how long it ran and who was in it.

See [Calls architecture](docs/ARCHITECTURE.md) for the modules, the page's states and the tests.

## Turning calls on

Calls are off by default, with two switches, and either one hides them:

- Pages `_config.yml`: `enabled: false` under `calls:`. With it off, or on a Flask-only site (`spring: false`),
  `/calls/` only says calls aren't turned on, `/dm` has no Call link, and nothing is asked of Spring.
- Spring: `calls.enabled=false` in its settings. Its routes then answer 404, and the page says calls
  aren't available.

To turn them on: run a Galène server, give Spring `GALENE_URL` and `GALENE_KEY` with
`calls.enabled=true` (Spring's `docs/calls-deployment.md`), then set the Pages switch in
`_config.yml`:

```yaml
calls:
  enabled: true
```

## What's on the page

| Part | Built from |
|---|---|
| The room's name, and its purpose when it isn't a meeting | `h1`, `ocs__card-header`, `ocs__status-pill` |
| Lobby: your camera, Mic and Camera toggles, Join, and why you wait (for a teacher, or a teacher paused you) | `ocs__card`, `ocs__embed ocs__embed--video` on a `<video>`, `ocs__btn` with `aria-pressed` |
| Toolbar: how many are in, Mic, Camera, Share screen, Leave | `ocs__viewer` (sticks to the top), `ocs__links` |
| A shared screen, across the top | `ocs__embed ocs__embed--video` and a caption |
| One cell per person: camera or initials, name, role, Speaking, Muted | `ocs__grid ocs__grid--col2` (two big cells a row, up to `large_cells_up_to` people) or `ocs__grid ocs__grid--card` for a bigger call; `ocs__grid-cell`, `ocs__avatar`, `ocs__status-pill` |
| Beside the call: people (then anyone a teacher paused, with a Paused pill), and the chat that keeps the call's record: the group's, the DM's, or a course's class group's | `ocs__split ocs__split--aside-end`, `ocs__card`, Messages' `mountGroupChat` / `mountConversation` |
| A teacher's tools: Pause or Resume and Remove behind each Manage, End call for everyone | `<details>`, `ocs__btn alert-red`, an `ocs__modal` to confirm |
| Notices: sound held back, a device that failed, refused | `ocs__callout` |

One person's cell, as the page builds it:

```html
<div class="ocs__grid ocs__grid--col2">
  <div class="ocs__grid-cell ocs__stack" data-identity="...">
    <div><video class="ocs__embed ocs__embed--video" autoplay playsinline muted aria-label="Ada Lovelace"></video></div>
    <strong>Ada Lovelace</strong>
    <p class="ocs__links"><b class="ocs__status-pill">Teacher</b><b class="ocs__status-pill ocs__status-pill--good">Speaking</b></p>
  </div>
</div>
```

- `playsinline` keeps iPhone Safari from opening a video full screen.
- Videos are muted; everyone's sound plays from separate audio elements in a hidden wrapper.
- With a camera off, the card shows `<abbr class="ocs__avatar" title="Ada Lovelace">AL</abbr>`
  in the video's place.
- Elements that set `display` beat the `hidden` attribute, so the page adds and removes them
  instead of hiding them.
- Share screen only shows where the browser can share a screen. iPhone Safari can't.

## A record in the chat

When a call starts and when it ends, Spring writes a line into its chat: the group's, the DM's, or
for a course, its class group's (the group named after the course, which everyone in the course
call is in). Messages draws each line with `CallNotes` (`js/call-notes.js`), in `/dm` and in the
chat beside the call:

- "Ada Lovelace started a call at 3:05 PM." and Join, while the call is on. Join leaves the line
  once the call's end is in the chat, or a newer start is. The chat beside the call has no Join.
- "The call ended at 3:28 PM, after 23 min. In it: Ada Lovelace (Teacher), Grace Hopper (Mentor),
  Bo." The names come with the role labels in `data/calls.yml`. A big call lists the people who
  fit in one direct message and says how many more there were.

The line is a `[[call:…]]` marker that only Spring writes (`js/call-record.js` reads it). Spring
refuses a message or edit that holds one, and a line can't be edited or deleted. With calls off,
`/dm` has no `CallNotes` and a call's line shows nothing. Spring's `docs/calls-architecture.md`
has the marker's fields.

## Words and purposes

Every word the page shows is in `data/calls.yml` (published as `site.data.projects.calls.calls`).
The page hands it to `CallPage.start` as JSON. The same file lists the purposes a link can ask for
with `&purpose=standup` (`meeting` by default, matching Spring's `calls.purposes`), the labels for
the roles Spring lists for each person, and how the lobby waits: for a teacher, it looks at the room
every `wait_retry_seconds` and asks for a pass again when someone comes or goes; after a teacher's
pause, it looks every `pause_retry_seconds` and goes back in once the room says you were resumed.

## Try it

1. Start Spring with calls on and Galène set up. Locally, Galène runs on `127.0.0.1:8443` with a key
   you make (Spring's `docs/calls-deployment.md`, Local development).
2. In `_config.yml`, set `enabled: true` under `calls:`, then run `make`.
3. Sign in, open a group in `/dm` and press Call, then Join. Open the same link in a second
   browser signed in as someone else in the group.
4. To see the safety rules, join first as a mentor: the lobby says it's waiting for a teacher.
   Join as a teacher in another browser, and the mentor goes in. When the teacher leaves, the
   mentor goes back to the lobby.
5. To see a pause, as the teacher open Manage beside someone and press Pause: their page goes back
   to the lobby. Resume, in the people list, lets them back in a few seconds later.
6. To see the record, look at the group in `/dm`: it says who started the call, with Join. About
   ten seconds after the last person leaves, the line saying how long it ran and who was in it
   comes in, and Join goes away.

## Tests

```bash
node --test _projects/systems/calls/tests/*.test.mjs
```

```bash
bundle exec ruby scripts/test_calls_page.rb
```

The node tests run the real modules on the Messages system's fake DOM, with a fake Galène client and
camera (`tests/fake-galene.mjs`, which follows `protocol.js`'s callbacks and their order) and a
scripted Spring. The Ruby test renders `/calls/` and `/dm`
through Jekyll for each switch setting, and checks that `/dm` with calls off is byte for byte what
it was before the Call link.
