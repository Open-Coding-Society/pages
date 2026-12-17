# The motion kit

`assets/js/motion/` is the one script every system's motion and feedback goes through. It sets the
attributes and classes the Sass grammar styles (`_sass/open-coding/elements/motion/`, documented in
`_sass/open-coding/README.md` under Motion and Toasts); it never writes a colour or a style other
than a `--ocs-*` custom property. It holds no visible words: callers pass theirs from their
system's YAML.

## Getting it

A page's starter script imports the kit with the site's base URL and passes it into the system's
start function, the same way it passes `config.js` values. System modules never import it with
`../`:

```js
import * as motion from '{{ site.baseurl }}/assets/js/motion/index.js';
CallPage.start({ root, strings, config, motion });
// inside the system: const { Motion, Toasts } = this.motion;
```

Every file exports classes with static methods (one, `Poller`, is made with `new`). Tests:
`node --test tests/ocs_motion_kit.test.mjs`. That test also scans the calls, capstone, events,
calendar, help-desk and messages JavaScript and fails on a member or argument shape that isn't
below.

## The classes

### Motion

What the device allows, the curves, and the helpers for moments.

- `Motion.reduced`, `Motion.tier`: properties, not methods. `tier` is `'lite'` on a TV the probe
  marked (`html[data-motion="lite"]`), else `'full'`.
- `Motion.token(name)`: a `--ocs-*` value, such as `Motion.token('duration-flap')`.
- `Motion.easing(name)`: `'out'`, `'in-out'`, `'drawer'`, `'settle'` or `'snap'` as a string Web
  Animations accepts. The two springs fall back to the cubic where `linear()` isn't supported.
- `Motion.transition(update, { types })`: runs `update` as one view transition of those types
  (4.5 in MOTION-DIRECTION: `ocs-admit`, `ocs-pane`, `ocs-swap` and the rest). It just runs
  `update` when the browser has no typed view transitions, there are no types, motion is reduced,
  the TV is lite or the tab is hidden. A newer call skips an older transition. The promise never
  rejects because a transition was skipped; it rejects only if `update` fails. Nothing inside
  `update` may wait on the network.
- `Motion.move(parent, node, before)`: puts `node` in `parent` before `before` (or last). A node
  already on the page moves with `moveBefore` where the browser has it, so its video keeps playing
  and its entrance doesn't run again; a new node, or a browser without `moveBefore`, uses
  `insertBefore`.
- `Motion.flip(container, mutate, { duration, easing, delay })`: measures the children, calls
  `mutate(move)`, then slides the ones that moved from where they were, with translate only.
  `move(node, before)` is `Motion.move` into the container. Nothing animates under reduced motion,
  on a lite TV, for the focused child or when nothing moved.
- `Motion.leave(element, { instant })`: sets `data-leaving` and `inert`, then removes the element
  when its 150ms fade ends. `{ instant: true }` removes it at once; use it for a person's picture,
  so it is gone before anything else happens. Reduced motion removes at once too.
- `Motion.firstFrame(video)`: resolves when the video has painted a frame (never later than a
  second), so a tile shows the picture instead of a black flash.
- `Motion.probe()`: TV pages only. `?motion=lite|full` (saved), then a saved choice, then the probe
  (30 frames, 2 s after load, when idle; two slow probes in a row make the TV lite, kept for the
  day).

```js
const { Motion } = motion;
await Motion.transition(() => {
  lobby.destroy();
  stage.render(snapshot);
}, { types: ['ocs-admit'] });

Motion.flip(grid, (move) => order.forEach((cell) => move(cell, null)), { delay: 80 });
Motion.move(spotlight, speakerTile);
Motion.leave(cell, { instant: true });
video.addEventListener('playing', () => Motion.firstFrame(video).then(() => pane.removeAttribute('data-waiting')));
```

### Flap

`Flap.set(element, text, { label, unit, shuffle, alphabet, stagger })` turns a value over like a
departure board. The element's `aria-label` takes the whole value before anything moves, and each
character (or word, with `unit: 'word'`) becomes an `<i class="ocs__flap-cell" aria-hidden="true">`.
A cell that changed is a new element with `data-changed`, which plays the grammar's flip once (a
rise on pages, a flap on room screens, a fade under reduced motion). `shuffle` passes that many
glyphs from `alphabet` first, for codes and clocks only; a lite TV flips once with no shuffle.
Flap owns the element's contents.

```js
const { Flap } = motion;
Flap.set(codeValue, 'K7Q4', { shuffle: 3, alphabet: 'ACDEFHJKMNPQRTUVWXY3479' });
Flap.set(pill, words.teacher_in_call, { unit: 'word' });
```

### SyncedBeat

Moments that happen on every screen at once carry a server time.

- `SyncedBeat.offset(serverTimeIso, receivedAt, roundTripMs)`: milliseconds to add to this clock to
  read the server's.
- `SyncedBeat.at(startsAtIso, offset, fn, { lateMs, timers })`: runs `fn('on-time')` at that server
  time, or `fn('late')` at once when more than `lateMs` already passed (skip the entrance, show the
  state). Returns a cancel function.

```js
const { SyncedBeat } = motion;
const offset = SyncedBeat.offset(answer.serverTime, Date.now(), roundTrip);
const cancel = SyncedBeat.at(broadcast.startsAt, offset, (when) => screen.goLive({ entrance: when === 'on-time' }));
```

### Feedback

- `Feedback.pending(button, label)`: `data-state="pending"`, `aria-busy`, `disabled`, the width
  held (`--ocs-lock-width`), the label swapped and a spinner where the icon was (the grammar shows
  it only after 150ms). Returns `restore()`.
- `Feedback.done(button, label, { holdMs })`: one flap of the word that says what happened, for
  1.2 s, then the button's own label. A pending state is put back first.
- `Feedback.failed(fieldWrapper, { message, field })`: `data-state="failed"` on the `ocs__field`,
  the reason in a `<small>` under it tied with `aria-describedby`, `aria-invalid` on the input (the
  grammar shakes it once) and focus back in it. Returns `clear()`.
- `Feedback.nudge(element)`: one shake, for a wrong input only; none under reduced motion.

The label is the button's own text node or a `b`, never a `span`: the theme presets recolour
spans, which would hide the words on a filled button.

```js
const { Feedback } = motion;
const restore = Feedback.pending(pair, words.pairing);
try {
  await api.pair(code);
  Feedback.done(pair, words.paired);
} catch (error) {
  restore();
  Feedback.failed(codeField, { message: words.bad_code, field: codeInput });
}
```

### Toasts

`Toasts.show(text, { action, tone, timeoutMs })` shows the result of an action whose control is
gone or far away. `tone: 'bad'` goes in the region's `role="alert"` list and stays until it is
dismissed; everything else goes in `role="status"` and leaves after 4 s (6 s with an
`action: { label, run }`). Three at once; a fourth sends the oldest away. Timers stop while a
pointer or focus is in the region or the tab is hidden; Escape in the region dismisses the newest;
a touch flick dismisses. Toasts shown while a modal `<dialog>` is open wait until it closes. Room
screens never show toasts. `Toasts.clear()` takes them all down.

Put the region in the page's HTML so both lists exist from load and are announced, with the page's
words for its name and for the close button:

```html
<section class="ocs__toasts" popover="manual" aria-label="{{ t.toasts }}" data-dismiss-label="{{ t.dismiss }}">
  <ol role="status"></ol>
  <ol role="alert"></ol>
</section>
```

```js
const { Toasts } = motion;
Toasts.show(words.back_in_call);
Toasts.show(words.unpaired, { action: { label: words.undo, run: () => api.pair(lastCode) } });
Toasts.show(words.move_failed, { tone: 'bad' });
```

### Haptics

`Haptics.tap()`, `Haptics.success()`, `Haptics.error()`: a short buzz on Android phones, for game
pads, the quiz pad and pairing only. Nothing happens where the phone can't vibrate, when it isn't
right after a tap, or when this device turned it off (`localStorage` `ocs-haptics` = `off`).

```js
const { Haptics } = motion;
key.addEventListener('click', () => {
  Haptics.tap();
  pad.send(key.value);
});
```

### SoundCues

Opt-in cues made with Web Audio, 300ms or less: `'knock'`, `'admit'`, `'on-air'`, `'off-air'`.
Off until this device turns them on (`localStorage` `ocs-sound-cues` = `on`).

- `SoundCues.enabled`: a property.
- `SoundCues.enable()`: inside a click, since browsers only start audio there: the toggle that
  turns cues on, or a page's Join click when cues are already on.
- `SoundCues.disable()`: room screens call it.
- `SoundCues.play(name)`: returns false when cues are off or the page hasn't called `enable()`.

```js
const { SoundCues } = motion;
join.addEventListener('click', () => {
  if (SoundCues.enabled) SoundCues.enable();
  page.join();
});
call.on('admitted', () => SoundCues.play('admit'));
```

### Poller

`new Poller(fetchOnce, { intervalMs, jitterMs, maxMs, timers, document })` is the one polling loop
for live surfaces. It polls at once, then every `intervalMs` plus up to `jitterMs`. It stops while
the tab is hidden and polls once when it comes back. A 429, a 5xx or no network doubles the wait up
to `maxMs` (a `Retry-After` is honoured); a success goes back to `intervalMs`. `at(iso, offset)`
asks for one extra poll at a server time, once per time: the feeds before it all name it, and a TV
feed lets one extra poll through. `fetchOnce` throws an error with a `status` (and
`retryAfter` in seconds) when the server refuses, as `CallsApi` does.

```js
const { Poller } = motion;
const poller = new Poller(() => api.feed(room), { intervalMs: 5000, jitterMs: 1000 });
poller.start();
feed.on('pollAgainAt', (iso) => poller.at(iso, offset));
window.addEventListener('pagehide', () => poller.stop());
```
