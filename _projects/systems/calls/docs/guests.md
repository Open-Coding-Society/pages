# Guests: guest speakers and Silent Demo Night

Two ways an adult from outside the school takes part in a call, both off until a deployment turns
them on:

- **The outside line.** A teacher invites a guest speaker by name for one talk. The guest opens a
  link, checks their camera and microphone, and joins only while a teacher is in the call. Until
  then they wait in a lobby, and when the last teacher leaves they go back to it.
- **Silent Demo Night.** A teacher makes a door code for an event's booths. A visitor types it on a
  phone, sees the booths and watches one booth's shared screens, with no sound, while a teacher is
  connected to that booth.

Spring keeps both (`com.open.spring.mvc.calls.guests`, its `docs/calls-guests.md`): invites, door
codes, who may join and when. These pages only show them and send what a teacher or guest does.

## The parts

| Part | Where | Module | Who sees it |
|---|---|---|---|
| Guest speakers panel | the call page's Tools (`data/call_panels/guest-invites.yml`, order 62) | `guest-invites.js` (`GuestInvitesPanel`) | Moderators, when `guests.speakers-enabled` is on |
| Guest page | `/calls/guest/#invite=<token>` (`pages/guest.md`, words in `data/guests.yml` guest) | `guest-page.js` (`GuestPage`), `guest-call-view.js` (`GuestCallView`) | The invited guest |
| Guest badge | People, beside the guest's name (`data/person_badges/guest.yml`) | `person-badge-guest.js` (`GuestBadge`) | Everyone in the call |
| Booth guests panel | the call page's Tools (`data/call_panels/guest-codes.yml`) | `guest-codes.js` (`GuestCodesPanel`) | Moderators, when `guests.watch-enabled` is on |
| Guests watching line | the call page's header (`data/call_panels/booth-watchers.yml`, Galène only) | `guest-codes.js` (`BoothWatchersBanner`) | Everyone in a booth's call |
| Watch page | `/calls/watch/?event=<slug>#code=<code>` (`pages/watch.md`, words in `data/guests.yml` watch) | `watch-page.js` (`WatchPage`) | A visitor with a door code |

`guest-model.js` (`GuestModel`) holds what both guest pages read with no page or network: the secret
in the address's fragment, how a guest is named ("Dr. Rao (UCSD)") and times in the visitor's clock.

## Settings

| Setting | Default | What it does |
|---|---|---|
| `calls.guests.speakers-enabled` | `false` | The Guest speakers panel and the guest page. Off: the panel isn't shown and the page says guest speakers are off. |
| `calls.guests.max-invite-minutes` | `90` | The longest talk an invite may be for. The panel's minutes field stops there. |
| `calls.guests.watch-enabled` | `false` | The Booth guests panel and the watch page. Off: the panel isn't shown and the page says so. |
| `calls.guests.max-per-room` | `50` | Visitors watching one booth at a time. |
| `calls.guests.code-hours` | `4` | The longest a door code lasts. The panel's hours field stops there. |

A guest has no account, so the guest and watch pages read the two switches from
`GET /api/calls/settings/public`. The panels read the numbers from `GET /api/calls/settings`.

## Inviting a guest speaker

1. In the call's Tools, open Guest speakers. Type the guest's name, their organization (optional), when
   they start and their minutes, and tick that media releases are on file for everyone on camera.
   Spring refuses an invite without the tick (`RELEASES_REQUIRED`).
2. The link shows once, with Copy. Spring keeps only a hash of it, so it can't be shown again: send it
   to the guest right away. The list below shows each invite still to come or under way, with Revoke.
3. The guest opens the link. Their page reads the invite (`POST /api/calls/guests/invite-info`), says
   which call it is and when, and checks their camera and microphone. Early, it says when the call
   opens and goes in by itself then. If the school's server is busy (429) as the page opens, the page
   says so and tries again by itself after the wait Spring sent (`Retry-After`); Try again goes at
   once. The Demo Night page does the same.
4. They press Join (`POST /api/calls/guests/join`). With no teacher connected Spring answers
   `WAITING_FOR_SUPERVISOR`: the page says it is waiting for a teacher and asks again through the
   motion kit's `Poller`, backing off while Spring is busy. With a teacher there, they are in.
5. In the call they have Mic, Camera, Share screen (where the browser can) and Leave, and the stage,
   Gallery and Speaker views. They have no hands, reactions, people list or tools.
6. Everyone else sees them named by their invite, "Dr. Rao (UCSD)", with the Guest badge beside their
   name in People. A guest has no account, so Spring names them in the room's people list from the
   invite (`CallGuestNames`).
7. When the last teacher leaves, Spring sends the guest back to the lobby to wait. When their time is
   up, or a teacher revokes the invite, they are sent out for good.

Both transports work. Under Galène the guest gets a present pass for the room's group; under Akhil's
mesh the guest's browser connects through the guest mesh routes with the key Spring hands out.

## Silent Demo Night

1. In a booth's call, open Booth guests. Type the event's name (already filled in when the call came
   from the event's page), tick the other running booths' calls (only ones you can moderate), set the
   hours, and tick that media releases are on file. The code shows once, large, with its watch link,
   Copy and a QR code for the door.
2. A visitor scans the QR or types the code on `/calls/watch/`. The page lists the event's booths:
   live or not, whether a teacher is there, whether a screen is showing, and how many guests watch.
3. Watch opens that booth's shown screens: only screens a student chose to show on the room TV, never
   a camera, a microphone or anyone's name. The video plays with no sound.
4. Each booth's call says "3 guests are watching this call's shared screens" (counted, never named).
5. When the last teacher leaves a booth, its visitors stop watching and the page says why.

Watching needs Galène (the screen subgroup is Galène's). Under mesh the booths still list, with one
line saying watching booths needs the school's media server.

## What keeps guests safe

- The invite's token and the door code sit in the address's fragment (`#invite=`, `#code=`), which
  the browser never sends to a server. The page sends the token in a request's body and the code and
  key in an `Authorization` header, never in an address, and logs none of them.
- The guest page sends no sign-in cookie (`credentials: 'omit'`), so a teacher testing a link on their
  own laptop joins as the guest, not as themselves.
- Every name, organization and booth title a guest page shows is set as text, never as markup.
- Spring decides who joins and when: these pages only show what it answers.

Tests: `tests/guest_invites.test.mjs`, `tests/guest_page.test.mjs`, `tests/guest_codes.test.mjs`,
`tests/watch_page.test.mjs`, `tests/test_guest_pages.rb`, and Spring's `CallInvitesHttpTest`,
`CallGuestJoinTest`, `CallGuestMeshTest` and `CallGuestCodesTest`.
