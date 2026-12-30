# Godot Lessons

Short posts that take a student from no Godot to a small working game, then to plugins and a Meta Quest build.

- `docs/` holds the posts, published under `/godot/`. The five `Step N of 5` pages are a set, in order: install, open, run and
  explore the real game, then Hello World.
- `images/` holds real screenshots from Godot 4.7.2.

The script in `docs/2026-12-28-godot-hello-world.md`, the code in `docs/2026-12-25-godot-first-game.md` and the sample plugin in `docs/2026-12-25-godot-plugins.md` were run in Godot 4.7.2. Run them again after changing them.

Steps 2 to 4 are about [vr-game](https://github.com/Open-Coding-Society/vr-game): its folders, its main scene, the words in its menus
and `data/modules.json`. Follow them again when the game changes.

A code block inside a numbered step is indented by 3 spaces. With 4, every line keeps one space when it's pasted into Godot.

Code blocks that use `@` are marked `python`, because the site's GDScript coloring shows `@export` and `@tool` as errors.

## Build

```bash
make dev lessons/godot
```
