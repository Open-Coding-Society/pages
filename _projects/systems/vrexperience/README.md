# VR Experience (OCS VR)

`/vrexperience/` is one small page for [OCS VR](https://github.com/Open-Coding-Society/vr-game), the team's game about
computers and networks: play it, build your own in Godot, and the lesson that uses it. It's plain HTML. It has no script, no
Sass and no server, and there is no sign-in, class, assignment, calendar or progress here. Those are the ones OCS already has.

On these pages a job in the game is a **level**, and an OCS page is a **lesson**.

| Source | What it is |
|---|---|
| `pages/hub.md` | the page |
| `pages/adventures.md`, `pages/architecture.md` | send two old addresses to it |
| `posts/` | the guides, one for each group of levels. The category `OCS VR` puts a guide on the page, the newest first |
| `images/` | the guides' pictures, taken in the game |

The guides keep their old addresses, `/vrexperience/adventures/<name>`, because other pages link to them.

It is registered without a tag, so the small default `make dev` leaves it out. Use `make dev systems/vrexperience` or a full
`make`.

## When the lesson is live

`Unit 4: Build a PC` is an ordinary OCS lesson in [lessons/vr](../../lessons/vr/README.md), not part of this project. Once `/csp/unit-4/build-a-pc` works, link to it in
`pages/hub.md`, take out "isn't open yet", and change the test that keeps the link away.

## Test

Run it by hand after a change, because the checks on a pull request don't run Ruby tests:

```bash
bundle exec ruby scripts/test_vrexperience.rb
```
