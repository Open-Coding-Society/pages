# Godot Lessons

Short posts that take a student from no Godot to a small working game, then to plugins and a Meta Quest build.

- `docs/` holds the posts, published under `/godot/`. `2026-12-25-godot-start.md` is the main one: install Godot, get OCS VR, run it,
  play it, and the Quest at the end. The others are for students who want to make their own game.
- `2026-12-25-godot-setup.md` only sends the old `/godot/setup` link to the main post.
- `images/` holds real screenshots from Godot 4.7.2.

The script in `docs/2026-12-28-godot-hello-world.md`, the code in `docs/2026-12-25-godot-first-game.md` and the sample plugin in `docs/2026-12-25-godot-plugins.md` were run in Godot 4.7.2. Run them again after changing them.

The main post uses the words in the menus of [vr-game](https://github.com/Open-Coding-Society/vr-game). Follow it again when the game changes.

A code block inside a numbered step is indented by 3 spaces. With 4, every line keeps one space when it's pasted into Godot.

Code blocks that use `@` are marked `python`, because the site's GDScript coloring shows `@export` and `@tool` as errors.

## Build

```bash
make dev lessons/godot
```
