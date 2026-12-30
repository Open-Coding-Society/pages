# Tour

The site tour: a new member signs up, signs in, and is offered a walk through the real pages, from their profile
to the Help Desk. It ends on `/tour/`, a map of how the pages fit together (Learn, Build, Belong), which anyone can open.

## What it does

- The welcome opens once, for the account that was just created, on the first page after they sign in. "Not now" says where the tour is.
- Each stop is a real page. One part of it is lit and still works; the card says what it is for, something to try, where to find it later, and why the next stop comes next.
- Back, Next, End tour, Escape, and the arrow keys while the card has focus. Learn, Build and Belong on the card skip to that part. On a phone the card is docked at the bottom.
- If the lit part opens a window of its own, the tour steps aside until it closes.
- Opening a page that isn't a stop pauses the tour with a way back. Opening a later stop's page yourself moves the tour there.
- `/tour/` shows which stops you've seen, picks up where you left off, and after the last stop gives you three first steps. Smaller things, such as keyboard shortcuts, are listed under it. It reads as plain links without JavaScript.
- You can start it from `/tour/`, the home page's **Take the tour** button and Profile's setup list.

## Change it

Every word and every stop is in [`data/tour.yml`](data/tour.yml). To add a stop, add it to a part with its `page` (the published
source path), an `icon`, `targets` (what to light up, best first), `why` and `text`. Nothing else needs to change: the
count, the map, the order and the dots come from the file, and a stop shows only on a site that publishes its page. A
stop that is missing its words stops the build with its name. A stop, first step or tip can also depend on `_config.yml`;
the top of the file lists how (`setting`, `unless_off`, `when_set`).

## Kits

The tour is in every kit. A kit's tour visits only what the kit has: a Website kit gets a short one, a Flask-only site
skips the pages that need Spring (`spring: true`), and a site with none of the stops has no tour, map or buttons.

## Test

```bash
node --test tests/tour.test.mjs
```

```bash
bundle exec ruby scripts/test_tour.rb
```

See [how it works](docs/ARCHITECTURE.md).
