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

1. Copy `docs/2026-12-31-build-a-pc.md` to `docs/YYYY-MM-DD-name.md`. Change the title, description, permalink, author,
   creators and text. Keep `assignment: true` and `assignment_submission_type: code`, or students can't submit.
2. List the levels under `activities`. An `activity_id` is the game's module and level with a dot between them, such as
   `build_computer.identify_components`. A wrong one gives no error: the level just stays "Not finished".
3. Keep the `projects/runners/activity.html` include where the results should show, and keep the step that tells students to click
   **Add to submission**. Nothing is sent without it.
4. In the game, give each of these levels in `data/modules.json` a `lesson_id`: the permalink, without a `/` at the end. A
   level belongs to one lesson only. Students need a version of the game that has it.
5. Add the lesson to the table above and its levels to `tests/activity_runner.test.mjs`.

**Never change a lesson's permalink.** Flask keeps the results under it, so students would lose theirs.

## Build

It has no tag, so a full `make` builds it and the small default `make dev` doesn't. To add it to `make dev`:

```bash
make dev lessons/vr
```

## Test

```bash
node --test tests/activity_runner.test.mjs
```
