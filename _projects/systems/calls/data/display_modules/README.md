# Room TV modules

One file per module, `<id>.yml`, in your own system's `data/display_modules/`: `id`, `layer`
(`takeover | stage | scheduled | signage | overlay`; `alert` is for emergencies and no module in this
build may use it), `order`, `module`, `class`, `media`, `setting`, `text`. The class has
`static mount(layer, context) -> { wants(feed), update(feed), destroy() }`. CallDisplayHost shows the
highest layer that wants to show (alert > takeover > stage > scheduled > signage); overlay always shows.

Several modules can share a layer: the scheduled layer has pairing, the capstone pulse, the event schedule and
the help line, mounted in `order`. So a module draws inside its own root appended to the layer, hides that root
while it has nothing to show, and removes only that root in `destroy()`; it never replaces the layer's children.
