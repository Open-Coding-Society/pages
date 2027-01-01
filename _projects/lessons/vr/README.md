# VR Lessons

OCS lessons that use levels of [OCS VR](https://github.com/Open-Coding-Society/vr-game), the team's game about computers and
networks. In the game a job is a **level**, and the OCS page is a **lesson**.

| Lesson | Source |
| --- | --- |
| [Unit 4: Build a PC](https://pages.opencodingsociety.com/csp/unit-4/build-a-pc) | `docs/2026-12-31-build-a-pc.md` |

Edit the files in `docs/`, not the copies the build makes in `_posts/projects/vr/docs/`.

Setting up and playing the game is in [lessons/godot](../godot/README.md), and the game's own page is
[systems/vrexperience](../../systems/vrexperience/README.md).

## Add a lesson

1. Put the post in `docs/` with its own `permalink`. **Never change a permalink later:** it's the lesson's id in Flask and in
   the game, so the students' results would no longer be found.
2. List the levels in the front matter under `activities`, each with the `activity_id` the game uses and a `title`.
3. Show them with `{% include runners/activity.html runner_id="game-levels" title="Your game levels" %}`. It reads the
   student's own results from Flask, and the normal Submit Code sends them.
4. Ask for the lesson's permalink to be added beside the same levels in the game's `data/modules.json`.

## Build

It has no tag, so a full `make` builds it and the small default `make dev` doesn't. For this project alone:

```bash
make dev lessons/vr
```

## Test

```bash
node --test tests/activity_runner.test.mjs
```
