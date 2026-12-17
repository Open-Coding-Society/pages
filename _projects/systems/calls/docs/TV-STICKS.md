# Room TVs on a TV stick

A room TV is a browser left on `/calls/display/` all day. Any screen with a current browser can be one:
a smart TV's own browser, a Chromebox, a cheap TV stick or an old laptop on the projector. This page is
what the page needs from that browser and how to set one up so it runs for a school year without anyone
touching it. How the room TV works is in [room-display.md](room-display.md).

## What the page needs

| | Why | Without it |
|---|---|---|
| A current browser with ES modules (Chrome, Edge, Safari or Firefox from the last two years) | the page is a module script | the page shows the site's name and Connecting… and goes no further |
| `localStorage` that lasts | the TV keeps its pairing key there, never in the address | the TV shows a new code after every restart |
| WebRTC (Galène only) | the shown screens come from the room's screen subgroup | the TV shows its board; shown screens need a browser with WebRTC |
| The Screen Wake Lock API (optional) | the page asks for it so a screen saver never hides the room, and asks again when the tab comes back | turn the device's own screen saver and sleep off |
| Full screen | Enter (a remote's OK) puts the page full screen | start the browser in kiosk mode |

The page plays shown screens muted, so most browsers start them without a tap. A browser that blocks
even muted video reports it: `/calls/screens/` then says **Sound blocked** for that TV, and the kiosk flag
below fixes it.

## What the TV does on its own

- **Reload at 03:45.** Every feed poll carries the next 03:45 in the school's time zone
  (`calls.school-timezone`, Spring's `tv` feed section), and the page reloads itself then, so every TV
  starts the day with the newest page. Pairings end before that, at the night's clean-up.
- **Reports how it is.** Each feed poll sends the TV's status (`showing`, `starting` or `idle`), whether
  a picture couldn't play and the page's version (`room-tv.1`). `/calls/screens/` shows it to the
  teacher, with **Offline since 9:40 AM** when a TV hasn't polled for 30 s.
- **Lite motion on a slow stick.** The motion kit's probe (`Motion.probe()`, MOTION 9.4) times a run
  of frames 2 s after load, and again when the stick is idle if the first run was slow, and keeps the
  answer for the day. A stick that can't keep up gets the lite motion without anyone setting it.
  Opening the page once with `?motion=lite` keeps that browser on lite for good.
- **Waits out problems.** A lost feed shows Reconnecting… and keeps trying; Spring being away while it
  needs a code shows when it will try again; a busy code service tries again in a minute.

## Setting up a stick

1. Plug it in, connect it to the school's network, and turn its screen saver, sleep and automatic
   updates during school hours off in the device's own settings.
2. Open the browser on `https://<your site>/calls/display/` and set it as the start page.
3. Start the browser in kiosk mode, so it opens full screen with no address bar and comes back after a
   power cut. For Chrome or Edge on a mini PC or an old laptop:

   ```bash
   chrome --kiosk --autoplay-policy=no-user-gesture-required --noerrdialogs \
     --disable-session-crashed-bubble https://<your site>/calls/display/
   ```

   - `--kiosk`: full screen, no browser controls.
   - `--autoplay-policy=no-user-gesture-required`: the kiosk autoplay flag. The shown screens play
     without anyone tapping the TV, even on a browser that blocks muted video.
     A video a teacher plays on the TV has its sound only with this flag (or the `AutoplayAllowed` policy); without
     it the TV plays muted and says "Sound is off. Press OK on the remote to turn it on."
   - `--noerrdialogs --disable-session-crashed-bubble`: no "Chrome didn't shut down correctly" bar after
     a power cut, which would sit over the room's board.

   On managed Chromebooks and Chromeboxes the school's admin sets the same things as policies: the site
   as a kiosk app, `AutoplayAllowed` (or the site in `AutoplayAllowlist`) and `AllowScreenWakeLocks`.
4. The TV shows a six-character code and a QR code. A teacher scans it, or goes to
   `/calls/display/claim/` and types it, picks the room and names the TV ("Room 210 TV"). The TV shows
   the room's name and then its board.
5. Each morning the pairing has ended, and the TV shows a new code. A teacher pairs it again, or opens
   `/calls/screens/`, taps the TV's name and taps **Renew** before the end of the day.

## Before a school relies on it

Check on the stick itself, in the room, before the first class:

- [ ] The code is readable from the back of the room, and the board's clock shows the school's time.
- [ ] After pairing, the board shows the room and Coming up (with the Events system built).
- [ ] With a call on and a student's screen shown (Galène), the screen fills the TV within a few
      seconds and leaves at once when taken off.
- [ ] Unplug the stick and plug it back in: it comes back full screen, on the same pairing if the day
      hasn't ended.
- [ ] `/calls/screens/` shows the TV as On, and Offline within a minute of unplugging it.

Pairing must be on in Spring (`calls.display.pairing-enabled=true`); while it is off the TV shows the
clock and "This screen isn't paired yet" and asks for no code. A teacher can still show the room TV from
their own laptop on the projector with `/calls/display/?group=<id>` or `?course=<code>`.
