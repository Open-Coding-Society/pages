# Platformer3x

The older platformer engine, the game page that runs it, and the lessons that teach it.

- `js/` is the engine. The files are flat and import each other as `./Name.js`, so keep them in one folder.
- `pages/game.md` is the game page, published at `/navigation/game.html`.
- `notebooks/` holds the nine lessons that use this engine:
  - `/platformer/intro` (topics), `/game/fsp` (state machines) and `/game/object` (objects and instance data) keep their permalinks.
  - The other six (platform, enemies, parallax, player animation, local storage, game over) keep their date and title URLs.
- `tests/test_platformer3x.rb` checks the registration, the imports, the game page and the lesson permalinks.

Edit the files here, not the published copies in `assets/js/projects/platformer3x/`, `navigation/projects/platformer3x/` or `_posts/projects/platformer3x/`.

## Where it builds

Registered as `games/platformer3x:education`: it is part of the education kit and of the full build (`make`, `make education`), and it is not in `make dev`, Website or Business. To work on it in a dev build:

```bash
make dev games/platformer3x
```

## What stays outside

The newer engines (`assets/js/GameEnginev1` and `GameEnginev1.1`) and their lessons in `_notebooks/CSSE/GameEngine` are not part of this project. Images (`/images/platformer`), audio (`/assets/audio`) and `_sass/open-coding/platformer-game.scss` are shared with other pages and stay where they are.

`Controller.js`, in the local storage lesson, is a file students create in `js/` next to the engine files. It is not part of the engine.

## Build

```bash
make -C _projects/games/platformer3x build
```

## Test

```bash
bundle exec ruby _projects/games/platformer3x/tests/test_platformer3x.rb
```
