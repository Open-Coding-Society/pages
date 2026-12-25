# Calls

Video calls for a group, a direct message or a class, at `/calls/?group=<id>`, `?dm=<id>` or
`?course=<code>`. People get there from the Call link in a group's or DM's header in Messages
(`/dm`), or from the **Join call** button on the "started a call" line Spring writes into the
chat (Messages draws it; `CallEntry.linkFor` gives it this page's link). The page is built from the OCS grammar only (`_sass/open-coding/elements/`), so this
system has no stylesheet.

By default the browsers carry the video themselves, with no media server: each page sends its
camera, microphone and screen straight to every other page in the call over WebRTC (`MeshRoom`,
one `MeshPeer` per other page), and Spring only passes the messages they need to find each other.
That suits calls of up to 8 people (Spring's `calls.mesh.max-people`). For bigger calls Spring can
use a [Galène](https://galene.org) server (MIT) instead (`calls.media=galene`), and the page then
loads Galène's client and uses `CallRoom`. Either way Spring (`mvc/calls`) decides who may join,
hands out a short pass for each join and keeps the safety rules: a mentor waits in the lobby until
a teacher is in the call, and goes back to the lobby when the last teacher leaves. Spring alone
names the people in a call and sends someone out when a teacher pauses or removes them.

See [Calls architecture](docs/ARCHITECTURE.md) for the modules, the page's states and the tests.

## Turning calls on

Calls are on, with two switches, and either one hides them:

- Pages `_config.yml`: `enabled` under `calls:`. With it off, or on a Flask-only site (`spring: false`),
  `/calls/` only says calls aren't turned on, `/dm` has no Call link, and nothing is asked of Spring.
- Spring: `calls.enabled` (`CALLS_ENABLED`, on by default). Off, its routes answer 404 and the page
  says calls aren't available.

Mesh calls need nothing else: Spring's default `calls.media=mesh` uses public STUN servers so
browsers can find each other. A network that blocks direct connections (some school networks) needs
a TURN server added to Spring's `calls.mesh.ice-urls`, with `calls.mesh.turn-username` and
`calls.mesh.turn-credential`. Galène instead is `calls.media=galene` with `GALENE_URL` and
`GALENE_KEY` (Spring's `calls-deployment.md` guide). The Pages switch:

```yaml
calls:
  enabled: true
```

## What's on the page

| Part | Built from |
|---|---|
| The room's name, and its purpose when it isn't a meeting | `h1`, `ocs__card-header`, `ocs__status-pill` |
| Lobby: your camera beside the title, Mic and Camera toggles, Join, and why you wait (for a teacher, or a teacher paused you), so the controls stay on a laptop screen without scrolling; a phone stacks them under the preview | `ocs__card`, `ocs__split`, `ocs__stack`, `ocs__embed ocs__embed--video` on a `<video>`, `ocs__btn` with `aria-pressed` |
| Toolbar: how many are in and for how long, Mic, Camera, Share screen, Raise hand, React (a menu of six emoji), Leave | `ocs__viewer` (sticks to the top), `ocs__links`, `<details>` |
| Someone else's shared screen, across the top, with Full screen (or double-click it) | `ocs__embed ocs__embed--video` and a caption |
| Your own shared screen: only "You're sharing your screen" and Stop sharing, never a playback | `ocs__callout`, `ocs__btn alert-red` |
| A classmate raising their hand: "Ada raised their hand." for a few seconds | `ocs__callout` |
| One cell per person: camera or initials, name, a reaction for a few seconds, Hand raised, role, Speaking, Muted | `ocs__grid ocs__grid--col2` (two big cells a row, up to `large_cells_up_to` people) or `ocs__grid ocs__grid--card` for a bigger call; `ocs__grid-cell`, `ocs__avatar`, `ocs__status-pill` |
| Beside the call: the group's or DM's chat first, mounted with `tall: true` so its messages fill the window's height down to the message box, then the people (and anyone a teacher paused, with a Paused pill) | `ocs__split ocs__split--aside-end`, `ocs__card`, Messages' `mountGroupChat` / `mountConversation` |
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
- Your own screen is never played back on your page. Sharing the whole screen, or the call's own
  window, would show the call inside itself again and again (the "same thing shared many times"
  glitch). The browser's picker also leaves out the call's own tab (`selfBrowserSurface: 'exclude'`),
  asks for 15 to 30 frames a second, and marks the track `contentHint = 'detail'` so text stays
  sharp on a slow network.
- Raise hand and React travel through Spring in a mesh call (`/mesh/state`'s `hand`,
  `/mesh/react`). A Galène call doesn't offer them (`CallRoom.canReact` is false). The people list
  puts raised hands first, in the order they went up.
- Zoom's shortcuts work while the call has focus, but not while typing in the chat: Alt+A mic,
  Alt+V camera, Alt+S share screen, Alt+Y raise hand. Double-click any video for full screen.

## Words and purposes

Every word the page shows is in `data/calls.yml` (published as `site.data.projects.calls.calls`).
The page hands it to `CallPage.start` as JSON. The same file lists the purposes a link can ask for
with `&purpose=standup` (`meeting` by default, matching Spring's `calls.purposes`), the labels for
the roles Spring lists for each person, and how the lobby waits: for a teacher, it looks at the room
every `wait_retry_seconds` and asks for a pass again when someone comes or goes; after a teacher's
pause, it looks every `pause_retry_seconds` and goes back in once the room says you were resumed.

## Try it

1. Start Spring (calls are on, as mesh calls, by default).
2. Check `enabled: true` under `calls:` in `_config.yml`, then run `make`.
3. Sign in, open a group or a DM in `/dm` and press Call. Allow the camera and microphone, then
   Join. Open the same link in a second browser signed in as someone else in the group: each sees
   and hears the other, and Share screen shows your screen above the cells. Two tabs signed in as
   the same person connect too, but each lists only you (a second tab of yours is still you).
4. To see the safety rules, join first as a mentor: the lobby says it's waiting for a teacher.
   Join as a teacher in another browser, and the mentor goes in. When the teacher leaves, the
   mentor goes back to the lobby.
5. To see a pause, as the teacher open Manage beside someone and press Pause: their page goes back
   to the lobby. Resume, in the people list, lets them back in a few seconds later.

## Tests

```bash
node --test _projects/systems/calls/tests/*.test.mjs
```

```bash
bundle exec ruby scripts/test_calls_page.rb
```

The node tests run the real modules on the Messages system's fake DOM, with a fake Galène client and
camera (`tests/fake-galene.mjs`, which follows `protocol.js`'s callbacks and their order), a fake
`RTCPeerConnection`, chat socket and mesh routes for mesh calls (`tests/fake-mesh.mjs`), and a
scripted Spring. The Ruby test renders `/calls/` and `/dm`
through Jekyll for each switch setting, and checks that `/dm` with calls off is byte for byte what
it was before the Call link.
