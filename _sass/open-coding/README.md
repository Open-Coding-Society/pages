# Open Coding Sass Guide

This directory contains reusable Sass grammar for the Open Coding Society site.
Use these elements for new reusable UI before creating a project-specific style.

## Start with OCS grammar

OCS grammar is intended to help you build interesting pages with zero custom
CSS. Start with the existing classes and composition patterns. Add project CSS
only for an exceptional visual or interaction that the shared grammar cannot
express yet.

For a native `<dialog>`, use `ocs__modal-card` (optionally
`ocs__modal-card--wide`) without the `ocs__modal` overlay class. The grammar
centers the dialog and themes its native backdrop; `showModal()` supplies focus
containment and makes the rest of the page inert.

Use `ocs__frame` to give a grid or a `<pre>` data preview a visible dashed
boundary. Combine it with `ocs__grid ocs__grid--card` for a framed card grid.

The examples are demonstrated in [`buttons.md`](../../_projects/lessons/sass/navigation/buttons.md) for buttons,
[`grids.md`](../../_projects/lessons/sass/navigation/grids.md) for grids, and
[`containers.md`](../../_projects/lessons/sass/navigation/containers.md) for container composition.

## Composition relationship

Think of the grammar as a page composition hierarchy:

```text
ocs__container
├── ocs__capstone-nav or ocs__links
├── ocs__badge
├── h1 page heading
├── ocs__description
├── ocs__card
│   ├── ocs__description, ocs__callout, or ocs__entity-list
│   ├── ocs__grid
│   │   └── ocs__grid-cell
│   │       ├── ocs__image-frame or image content
│   │       ├── text and status pills
│   │       └── ocs__btn actions
│   └── ocs__table-wrap
│       └── ocs__table
└── ocs__pager or footer content
```

A table is usually a content sibling of a grid inside a card, not a child of
the grid. Images belong inside the card or grid cell that explains them. Buttons
belong beside the content they act on, while navigation buttons belong in an
`ocs__links` group or a capstone navigation wrapper.

Example composition, also demonstrated live in [`containers.md`](../../_projects/lessons/sass/navigation/containers.md).
This is the sensible default for a project or nonprofit hub; use a different
composition only when the content requires it:

```html
<div class="ocs__container">
  <h2 class="ocs__section-title">Project Hardware</h2>
  <div class="ocs__card">
    <div class="ocs__grid ocs__grid--card">
      <div class="ocs__grid-cell">
        <img class="ocs__image-frame" src="/images/example.png" alt="Example hardware">
        <h3>Camera</h3>
        <a class="ocs__btn accent fill" href="/details">Details</a>
      </div>
    </div>
    <div class="ocs__table-wrap">
      <table class="ocs__table">
        <thead><tr><th>Item</th><th>Status</th></tr></thead>
        <tbody><tr><td>Camera</td><td>Current</td></tr></tbody>
      </table>
    </div>
  </div>
</div>
```

## Color and preferences

The user-preference system controls the page background, text, font, and accent.
New reusable OCS elements should use the preference tokens and derived UI
variables instead of choosing a fixed color palette:

- `--pref-bg-color`: page and primary surface background
- `--pref-text-color`: readable foreground text
- `--pref-font-family`, `--pref-font-size`: typography preferences
- `--pref-accent-color`: links, active states, borders, and emphasis
- `--panel`, `--ui-bg`, `--ui-border`, `--text-muted`: derived surfaces and secondary UI

Do not add literal values such as `#2563eb`, `rgb(...)`, `rgba(...)`, `white`,
or `black` to new reusable OCS or capstone styles. We do not design to one
fixed color theme; the same page must remain readable when preferences change.

Every preset in `assets/js/user-preferences.js` keeps its text and its accent at
4.5:1 (the WCAG AA minimum) on the page and on `--panel`, and keeps page-colored
text on an accent fill at 4.5:1. The engine derives `--text-muted` at 4.5:1 on
every surface and field outlines (`--field-border`) at 3:1, and
`tests/theme_contrast.test.mjs` checks every preset. So a reusable style reads
in every theme when its text is `--pref-text-color`, `--text-muted`, or the
accent on the page or a panel. Text on an accent tint stays in the text color:
the accent on its own tint falls under 4.5:1 in most themes, so the accent goes
on the ring and the tint.

### Color composition

Compose color in layers instead of assigning unrelated colors to every element:

```text
page background:       --pref-bg-color
└── container surface:  --panel
    ├── card surface:   --panel or color-mix(..., --panel)
    ├── border:         --ui-border
    ├── muted content:   --text-muted
    └── active layer:   color-mix(--pref-accent-color, --panel)
```

Example:

```scss
.example-card {
  background: var(--panel);
  border: 1px solid var(--ui-border);
  color: var(--pref-text-color);
}

.example-card--active {
  background: color-mix(in srgb, var(--pref-accent-color) 12%, var(--panel));
  border-color: var(--pref-accent-color);
  color: var(--pref-text-color);
}
```

RFID uses scoped aliases that map back to preferences in
[`presence.scss`](../capstone/presence.scss).
Jarvis uses the same pattern in [`jarvis.scss`](../capstone/jarvis.scss):

```scss
.ocs__container {
  --jv-bg: var(--pref-bg-color);
  --jv-text: var(--pref-text-color);
  --jv-accent: var(--pref-accent-color);
  --jv-surface: color-mix(in srgb, var(--pref-text-color) 6%, var(--pref-bg-color));
}
```

### A color of its own

Everybody picks their own theme, but a part of a page can still bring a color. `ocs__accent--<name>`
changes only `--pref-accent-color` inside it, so every link, button, tint and frame in there follows:

```html
<section class="ocs__stack ocs__accent--gold">
  <a class="ocs__btn accent fill" href="...">Try it</a>
</section>
```

The names are `sky`, `teal`, `leaf`, `gold`, `coral`, `rose`, `violet` and `slate`, plus `theme` for the
visitor's own accent inside one of the others. There is no hex in the Sass: `user-preferences.js`
(`PageColors`) works out each color's tone for the theme the visitor has, so it keeps 4.5:1 on the page,
on a panel and on its own tint in every preset (`tests/theme_contrast.test.mjs`). To add a color, add it
to `PAGE_COLORS` there and to `$page-colors` in [`elements/accents`](elements/accents). Words on a tint
stay in `--pref-text-color`. The UI Builder's Color uses this.

Literal color is acceptable only when it is content itself, required by a
third-party diagram syntax, or isolated to a custom visualization. Document
that exception instead of making it the default styling pattern.

## Grammar reference

### Shared pieces

Elements are built from a few shared pieces, so each one adds only what is its own:

- `surface` (`mixins/_panel.scss`): the 1px ring, rounded corners, panel and text color
  that cards, rows, menus and previews are drawn on
- `overlay-panel`: a stronger theme-aware ring and shadow for a panel above page content;
  its positioning, visibility and any backdrop remain the caller's responsibility
- `viewer-toolbar`: the shared layout and themed surface for viewer controls
- `accent-tint`: the accent ring and tint of a hovered, active or chosen item
- `kicker`: small capitals over a title or a group
- `.ocs__truncate`, which other parts `@extend` for one line that ends in "…"
- `$radius-pill` (`mixins/_variables.scss`): fully round ends
- `$status-tones` (`mixins/_variables.scss`): the live, warn, bad and go tones that banners,
  signals, countdowns and the answer pad share with the status pills
- `status-mark` (`mixins/_panel.scss`): a small shape in a status tone, edged in the text color
  so the shape alone meets 3:1 in every theme
- `screen-type`, `screen-type-preview` and `screen-focus` (`mixins/_screen.scss`): the room scale's
  six type roles, the same roles measured on a preview's width, and a focus ring a room can see
- the motion mixins (`mixins/_motion.scss`): `motion-press`, `motion-enter`, `motion-leave`,
  `motion-change`, `motion-land` and the rest, from the motion tokens

| Element | Reuses |
| --- | --- |
| `ocs__card`, `ocs__pager-link` | `surface` |
| `ocs__btn--link` | `ocs__btn` for its tone, focus ring and disabled look, without the box |
| `ocs__hub-card` | `surface`; `accent-tint` when hovered or chosen; with `aria-disabled="true"` a dashed edge, a quiet title and no lift |
| `ocs__nav-card` | `surface`; `accent-tint` when hovered or `is-active`; `kicker` for its kicker and call to action |
| `ocs__nav-card--compact` | the whole nav card, tighter, with an accent edge |
| `ocs__grid-cell` in a card, calculator or gallery grid | `surface`, through `grid-card-cell`, `grid-key-cell` and `gallery-cell` |
| `ocs__section-title`, `ocs__stat-label` | `kicker`; `ocs__section-title--page` is a page's own title instead: sentence case at `$text-xxl` |
| `ocs__file`, `ocs__file-preview` | `surface`; `accent-tint` on a row that opens something; `.ocs__truncate` for the name and details |
| `ocs__menu` | `surface` with a stronger ring; `kicker` for headings; `accent-tint` without a ring on the highlighted item; `.ocs__truncate` for names and hints |
| `ocs__badge`, `ocs__status`, `ocs__progress` | `$radius-pill` |
| `ocs__popover-panel` | `overlay-panel` |
| `ocs__modal-card--pinned`, `ocs__modal-foot` | the modal card, its header and its actions, held at the two ends of a long form |
| `ocs__fold` | `$radius-xxs` for its focus ring; its surface is the card or `ocs__band--card` around it |
| `ocs__bar-row`, `ocs__bar-name` | `accent-tint` on a row that opens something; `.ocs__truncate` for the name |
| `ocs__screen`, `ocs__screen-layer` | `screen-type` for its type and its parts' sizes; `screen-focus`; the motion keyframes for a takeover's wipe and `ocs__sweep` |
| `ocs__takeover` | `screen-type`; its band is the live banner's look (`$status-tones` live over the page, with the now edge) |
| `ocs__screen-preview`, `ocs__screen--preview` | `ocs__screen` and the takeover's parts with `screen-type-preview`; `$status-tones` live for the now edge; `motion-reduce` |
| `ocs__board` | the now row's accent tint and edge like `accent-tint`; `.ocs__truncate` for a what on a screen; `motion-change`, `motion-land` and `motion-leave`; its data is the ticker's (`TickerItems`) |
| `ocs__readout` | `screen-type`; `motion-change`; `--chapters`: `motion-land`, `$status-tones` for the edge, `ocs-edge-grow` and `ocs-flap-in` |
| `ocs__columns` | `$radius-sm`; the accent for a bar and a text tint for its track; `motion-full` with the `ocs-land` keyframes; `screen-type` |
| `ocs__countdown`, `ocs__clock` | `$radius-pill`; `$status-tones` with `status-mark` for warn and over; `screen-type` |
| `ocs__code`, `ocs__qr` | `screen-type`; `$radius-md` for the QR code's tile |
| `ocs__banner` | the callout's surface (text 5% over the panel) and `$status-tones`; `motion-leave`; for `--edge`, `motion-full` with the `ocs-edge-grow` and `ocs-flap-in` keyframes and `motion-flap-cell` |
| `ocs__toasts`, `ocs__banner--toast` | `ocs__banner` on `--panel-mid`; the one shadow (`$shadow-sm`), since a toast floats |
| `ocs__panes`, `ocs__pane` | the panel; `screen-type` for labels; `ocs__avatar` for a waiting pane; `motion-leave` |
| `ocs__signal` | `$status-tones` with `status-mark`; `screen-type` |
| `ocs__captions` | the panel; `screen-type` |
| `ocs__pad`, `ocs__pad-key` | `$status-tones`; the accent fill of `accent fill` buttons; `ocs__btn--press` |
| `ocs__ink`, `ocs__ink-dot` | `$radius-pill` for the name; `screen-type` |
| `ocs__listing`, `ocs__listing-more` | the panel, `$radius-md`, `$text-sm`; `screen-type` |
| `ocs__print`, `ocs__print-card` | the theme variables, turned into paper and ink in print |
| `ocs__flap`, `ocs__sweep`, `ocs__enter`, `ocs__skeleton` | `motion-flap-cell`, `motion-change` and `motion-enter`; the panel for a skeleton (see Motion) |
| `ocs__rating`, `ocs__rating-step` | `surface` ringed in `--field-border` for each square; `accent-tint` when hovered; the steps mix the accent into the panel, and a step's count is a `$radius-pill` chip |

Start a new element from these. See [`mixins/README.md`](mixins/README.md).

### Buttons and links

```html
<div class="ocs__links ocs__links--wide">
  <a class="ocs__btn" href="/example">Default</a>
  <a class="ocs__btn pill accent fill" href="/example">Selected</a>
  <a class="ocs__btn alert-green fill" href="/example">Semantic state</a>
</div>
```

Common button classes:

- `ocs__btn`: base button/link treatment
- `ocs__links`, `ocs__links--wide`: button groups; `ocs__links--tight` is a 0.25rem gap for pills
  or small buttons that read as one thing
- `ocs__btn--link`: a button that reads as a link, for an action inside a sentence or a table's cell
- `pill`: rounded pill shape
- `accent`: preference accent color
- `fill`: filled state; `accent fill` is a solid accent with page-colored text
- `alert-green`, `alert-yellow`, `alert-red`: semantic tones
- `small`, `medium`, `large`: button-scoped sizes
- `ocs__btn--icon`, `ocs__btn-icon`: icon buttons

```html
<p>Two answers are missing. <button type="button" class="ocs__btn ocs__btn--link">Show them</button></p>
```

`ocs__btn--link` takes the size and weight of the words around it, wraps with them and keeps
the button's tone (`alert-red` for a delete). `aria-current="true"` underlines the open one
heavily. Don't add a size class (`small`): it would draw the box again.

Keyboard focus shows a 2px accent ring on every `ocs__btn`; a mouse click
doesn't. Inside a call (`[data-call]`), a room display (`[data-screen]`) or an
`ocs__screen`, a pressed `ocs__btn` gives a little (scale 0.97 over 120ms) instead
of growing under the pointer; anywhere else a button opts in with `ocs__btn--press`.
Every other button keeps the look it has (`elements/buttons/press.scss`).
A `disabled` `ocs__btn` steps back to half strength and never gives;
`aria-disabled="true"` (a button that keeps focus but does nothing right now)
looks the same as `disabled`.
A student's button-shape preference reaches `ocs__btn` only when they
pick square or pill; the default keeps the grammar's own shapes.

See [`elements/buttons`](elements/buttons) and [`buttons.md`](../../_projects/lessons/sass/navigation/buttons.md).

### Layout and containers

```html
<div class="ocs__container">
  <div class="ocs__card">Reusable document panel</div>
</div>

<div class="ocs__grid ocs__grid--standard cols-2">
  <div class="ocs__grid-cell">Content</div>
  <div class="ocs__grid-cell ocs__grid-cell--accent">Accent content</div>
</div>
```

```html
<div class="ocs__grid ocs__grid--fit">
  <div class="ocs__band ocs__band--card">Unit 1</div>
  <div class="ocs__band ocs__band--card">Unit 2</div>
</div>
```

Common layout classes:

- `ocs__container`: reusable page-width container; `ocs__container--fill` drops
  its 900px cap and padding for a page inside a layout that already pads its
  content, like the sidebar layout's Profile page.
- `ocs__card`: framed content panel
- `ocs__grid`: grid root
- `ocs__grid--standard`, `ocs__grid--card`, `ocs__grid--gallery`: grid variants
- `ocs__grid--strip`: one row of tiles that scrolls sideways, as under a speaker's large tile. It lays out its
  children alone (use it instead of `--card` or `--col2`) and doesn't snap, so tiles joining in front never scroll
  the row.
- `ocs__grid--fit`: two columns, or one where the grid itself has no room for two of 18rem. Use it in a
  pane, a split or a dialog: `ocs__grid--col2` goes by the window, so in a narrow pane of a wide
  window it squeezes two in, and `ocs__grid--card` keeps adding 200px columns. While a `<details>`
  in it is open, the child beside it keeps its own height.
- `cols-2`, `cols-3`, `cols-4`: standard-grid column counts
- `ocs__grid-cell--header`, `--accent`, `--muted`, `--wide`, `--edge`: cell modifiers (`--edge`
  holds a board's now edge along the cell's start; see Board)
- `ocs__stack`: a vertical stack with a 1rem gap between its children, so they
  need no margins; `ocs__stack--wide` uses the 1.5rem gap between cards and `ocs__stack--tight`
  0.75rem, for a narrow column. Add `ocs__stack--flush` when the children bring margins of their
  own: `ocs__card` and `ocs__section-title` do, for pages that have no stack, and so do plain headings and
  paragraphs. In a plain stack that margin adds to the gap; a flush one drops it, so the page
  needs no rule to undo it. A call's panel slot (a stack with `data-call-slot`) whose panels are all `hidden` takes no room, so an idle panel adds no
  gap above the call.
  Children stretch to the full width, so put buttons in an `ocs__links` row.
- `ocs__split`: two equal columns; `ocs__split ocs__split--aside` makes the first
  a narrow list (14 to 18rem) beside a wide pane, and `ocs__split ocs__split--aside-end`
  makes the second one narrow instead, a sidebar on the right. Each becomes one
  column at 768px and below, in markup order, so a right-hand sidebar moves under
  the main content. Write that sidebar as a `div`, not an `<aside>`: a saved
  preference theme paints every `aside` with the page background. Messages (`/dm`)
  puts its conversation list beside the open chat with `--aside`; the UI Builder's
  "Narrow column on the right" layout uses `--aside-end`.

See [`elements/containers`](elements/containers), [`elements/grids`](elements/grids),
and [`grids.md`](../../_projects/lessons/sass/navigation/grids.md).

### Embeds

```html
<iframe class="ocs__embed ocs__embed--tall" src="https://example.github.io/app/"
        title="Flood Watch app" loading="lazy"></iframe>
<iframe class="ocs__embed ocs__embed--video" src="https://www.youtube-nocookie.com/embed/VIDEO_ID"
        title="Flood Watch demo video" allow="fullscreen; picture-in-picture; encrypted-media"></iframe>
```

- `ocs__embed`: a frame for another page, on the `<iframe>` itself. It fills its
  container's width at a fixed height, 480px unless a size says otherwise, with
  the theme border and a soft panel background that shows while the page loads.
- `ocs__embed--short`, `--medium`, `--tall`: 320, 480 or 720px tall, so the page
  around the frame keeps its place while it loads and the embedded app knows how
  much room it has.
- `ocs__embed--video`: a 16:9 player that scales with the width, for YouTube or a
  Google Drive video. It wins over a size class set beside it.

Give each iframe a `title` that says what it shows: screen readers announce it.
See [`elements/embeds`](elements/embeds). The UI Builder's Embed your app and
Video blocks load their pages in this frame. The call page (`/calls/`) puts each camera
and shared screen in `ocs__embed ocs__embed--video` on a `<video playsinline>`, with an
`aria-label` in place of the title.

### Form fields

```html
<div class="ocs__grid--col2">
  <div class="ocs__field">
    <label class="ocs__label" for="email">Email</label>
    <input class="ocs__input" id="email" type="email" aria-describedby="email-help">
    <small id="email-help">We send grades here.</small>
  </div>
  <div class="ocs__field">
    <label class="ocs__label" for="effort">Effort: <output for="effort">3</output> of 5</label>
    <input id="effort" type="range" min="1" max="5" value="3">
  </div>
</div>
```

- `ocs__field`: a label, its control at the full width of the field, and
  optional help text in a plain `<small>`, evenly spaced.
- A range slider in a field fills it and takes the accent color.

See [`elements/forms/fields`](elements/forms/fields). The Profile page
(`/profile`) lays out its account form and skill check-in this way.

### Avatars

```html
<abbr class="ocs__avatar" title="Ada Lovelace">AL</abbr>
```

`ocs__avatar`: a round avatar with a person's initials in the accent color.
Write it as an `<abbr>` with the full name in `title`, not a `<span>` or
`<div>`: preset themes recolor every span and div to the text color. See
[`elements/avatars`](elements/avatars). The call page shows one in place of the
video of someone whose camera is off.

`ocs__avatar--empty`: an empty seat, such as a team member who hasn't joined yet: a
quiet `--field-border` ring with no tint and muted letters.

`ocs__avatar--small`: a 2rem avatar for a row of faces inside a line, such as who is in a team's live
call on the Team Room's banner.

### Tables

```html
<div class="ocs__table-wrap">
  <table class="ocs__table">
    <thead><tr><th>Decision</th><th>Detail</th></tr></thead>
    <tbody><tr><td>Example</td><td>Preference-aware row treatment.</td></tr></tbody>
  </table>
</div>
```

Use `ocs__table-wrap` for horizontal scrolling and `ocs__table` for theme-aware
headers, borders, alternating rows, and hover states. Add `ocs__table--list` for
a compact, unstriped list with separators and quiet uppercase headers.

```html
<th scope="col" aria-sort="ascending"><button type="button" class="ocs__table-sort">Due</button></th>
```

`ocs__table-sort`: a heading that sorts its column, as a `<button>` drawn like the heading so
a keyboard reaches it. The arrow follows `aria-sort` (`ascending` or `descending`) on the
`<th>`; sorting the rows and setting `aria-sort` is the page's job.

See [`elements/tables`](elements/tables).

### Trees

```html
<div class="ocs__tree-item">Week 1</div>
<div class="ocs__tree">
  <div class="ocs__tree-item"><a href="/example/lesson-1">Lesson 1</a></div>
  <div class="ocs__tree-item"><a href="/example/lesson-2">Lesson 2</a></div>
  <div class="ocs__tree">
    <div class="ocs__tree-item"><a href="/example/lesson-2/part-a">Part A</a></div>
  </div>
</div>
```

Common tree classes:

- `ocs__tree`: indents its children one level and draws an accent guide line
  down the left, under the row above. Put one inside another for each deeper level.
- `ocs__tree-item`: spaces a plain child (text, a link, or an `ocs__links`
  group) off the guide line. Rows that already have padding, like the course
  sidebar's `lesson-item` rows, go straight inside `ocs__tree`.

See [`elements/trees`](elements/trees). The course sidebar
(`_projects/systems/courses/_includes/lesson-sidebar-nav.html`) nests each
week's lessons and chat this way, and the sidebar layout's sidebar
(`_includes/opencsplus/sidebar.html`) lists a page's sections under it.

```html
<ol class="ocs__tree ocs__tree--timeline">
  <li class="ocs__tree-day">Tuesday</li>
  <li class="ocs__tree-item"><time>9:41</time> Ada shared her screen</li>
  <li class="ocs__tree-item" data-fresh>9:44 Grace joined</li>
</ol>
```

- `ocs__tree--timeline`: entries in time order, such as a call's record. An entry the kit
  marks `data-fresh="landing"` wipes in from its start edge (320ms) as its accent edge grows down
  the guide line (200ms), and keeps the edge and an accent tint while `data-fresh` is set; both
  settle back over 1.2s when the kit removes it. Entries that land together come 40ms apart in
  the order the kit numbers them with `--ocs-stagger-index` (0, 1, 2...), so an entry that
  arrives live lands at once wherever it sits. To reveal what's new since a visit, the kit also
  sets `data-fresh="landing"` on the timeline itself and the guide line draws down (600ms); it
  clears it when the reveal ends. A timeline with nothing new is calm. Under reduced motion the
  line and the edge are simply there and entries fade in.
- `ocs__tree-day`: a day's heading in a timeline; it turns over when it changes
  (`data-changed`).

### One-line text

```html
<a class="ocs__keypoint" href="/example/lesson" title="Agile Methodologies Practitioner">
  <i class="fas fa-code"></i>
  <span class="ocs__truncate ocs__truncate--hover">Agile Methodologies Practitioner</span>
</a>
```

- `ocs__truncate`: keeps text on one line and ends it with "…" when it doesn't
  fit. Put the full text in a `title` attribute on it or on its link, so
  hovering shows it. Use it on a block element or a flex item, like the text
  beside an icon.
- `ocs__truncate--hover`: cuts the text only on devices that can hover (a
  mouse or trackpad). A phone or tablet can't show the title, so there the
  text wraps instead and stays readable.

See [`elements/typography`](elements/typography). The course sidebar's lesson
rows and the phone menu use both classes. The sidebar's week titles use
`ocs__truncate` alone: their space is too narrow to wrap without breaking words.

### Screen reader text

```html
<button class="ocs__btn" type="button">Edit <span class="ocs__sr-only">Week 4 quiz</span></button>
<p class="ocs__sr-only" role="status">3 results</p>
```

`ocs__sr-only`: words only a screen reader gets, such as what a short button acts on, or
news in a `role="status"` line. Use `hidden` instead for what nobody should get. See
[`elements/typography`](elements/typography). The UI Builder's note about real data and the
Preferences page's theme name label use it.

### Tabs

```html
<div class="ocs__tabs">
  <ul class="ocs__tabs-list">
    <li><a class="ocs__tabs-btn active" href="#">Overview</a></li>
    <li><a class="ocs__tabs-btn" href="#">Details</a></li>
  </ul>
</div>
<div class="ocs__tabs-panels">
  <div class="ocs__tabs-panel">Overview content</div>
</div>
```

- `ocs__tabs`, `ocs__tabs-list`: the tab bar and its bottom border
- `ocs__tabs-btn`: an individual tab; add `active` for the selected one. Tabs that are links to a
  page or an address, in a `<nav>`, mark the open one with `aria-current="page"` instead
- `ocs__tabs-underline`: optional sliding indicator under the active tab
- `ocs__tabs-panels`, `ocs__tabs-panel`: the swapped content area
- Inside a call (`[data-call]`), and anywhere a tab is a `<button>`, the tabs keep their underline under a theme
  preset, whose rule for plain buttons would otherwise box them and hide which one is selected; a page's own tab
  rules (card tabs, a selected tab's tint) still win

See [`elements/tabs`](elements/tabs). The Dashboard uses this for its tab bar.

### Modals

```html
<div class="ocs__modal">
  <div class="ocs__modal-card">
    <div class="ocs__modal-header">
      <h3 class="ocs__modal-title">Title</h3>
      <button class="ocs__btn ocs__btn--icon small ocs__modal-close">&times;</button>
    </div>
    <p>Modal content.</p>
    <div class="ocs__modal-actions">
      <button class="ocs__btn accent fill medium">Confirm</button>
    </div>
  </div>
</div>
```

- `ocs__modal`: the fixed, centered backdrop
- `ocs__modal-card`: the content card
- `ocs__modal-close`: positions a close control in the card's corner; pair
  it with `ocs__btn ocs__btn--icon` for the icon button treatment, or put
  it inside `ocs__modal-header` instead for a modal with a title bar
- `ocs__modal-header`, `ocs__modal-title`, `ocs__modal-actions`: optional
  header row and action-button row for a fuller modal

How a page shows/hides the modal (a `hidden`/`open` class, an
`aria-hidden` attribute) is up to the page — this only styles the chrome.
- `ocs__modal-card--wide`: a 48rem card for a modal that holds a list or a
  browser rather than a short form, like the Files dialog in Messages (`/dm`)
- `ocs__modal-card--pinned`: for a long form in a native `<dialog>`: the header and the
  `ocs__modal-foot` stay in reach while the fields scroll between them
- `ocs__modal-foot`: the end of that form: a `role="alert"` line that says why it wasn't saved,
  then `ocs__modal-actions`

```html
<dialog class="ocs__modal-card ocs__modal-card--pinned" aria-labelledby="edit-title">
  <div class="ocs__modal-header">
    <h2 class="ocs__modal-title" id="edit-title">Edit submission</h2>
    <button type="button" class="ocs__btn">Close</button>
  </div>
  <form class="ocs__stack">
    <div class="ocs__field">…</div>
    <div class="ocs__modal-foot">
      <p role="alert" hidden></p>
      <div class="ocs__modal-actions">
        <button class="ocs__btn accent fill">Save</button>
      </div>
    </div>
  </form>
</dialog>
```

See [`elements/modals`](elements/modals).
Dashboard and Analytics Dashboard use the plain card+close shape; Calendar
and Profile's face scanner use the full header/actions shape.

### Files

```html
<ul class="ocs__file-list">
  <li class="ocs__file">
    <i class="fas fa-file-pdf ocs__file-icon" aria-hidden="true"></i>
    <div class="ocs__file-text">
      <b class="ocs__file-name" title="Design review.pdf">Design review.pdf</b>
      <em class="ocs__file-meta">2.4 MB · Ada Lovelace</em>
    </div>
    <div class="ocs__file-actions">
      <button class="ocs__btn small" type="button">Download</button>
    </div>
  </li>
  <li><button class="ocs__file" type="button">
    <i class="fas fa-folder ocs__file-icon" aria-hidden="true"></i>
    <div class="ocs__file-text">
      <b class="ocs__file-name">project</b>
      <em class="ocs__file-meta">42 files · 3.1 MB</em>
    </div>
  </button></li>
</ul>
```

- `ocs__file-list`: rows of files with a small gap
- `ocs__file`: one file or folder: icon, name and details, actions. Make it a
  `<button>` or `<a>` when the whole row opens something, like a folder
- `ocs__file-icon`: the type icon, in the accent
- `ocs__file-text`, `ocs__file-name`, `ocs__file-meta`: the name on one line (cut
  with "…") over muted details. Write the name as `<b>` and the details as `<em>`:
  preset themes recolor span, small and div
- `ocs__file-actions`: buttons at the end of the row
- `ocs__file-preview`: an image, video, PDF frame or `<pre>` of text shown with a file

See [`elements/files`](elements/files). Messages (`/dm`) shows shared files, the upload
tray and the files under a message this way.

### Progress

```html
<progress class="ocs__progress" max="100" value="40">40%</progress>
```

`ocs__progress`: a thin bar on a native `<progress>`, the accent on a track mixed
from the text color, in every theme. Leave `value` off while the amount is unknown.
See [`elements/progress`](elements/progress).

`ocs__progress--clock`: a bar that runs with a clock, such as time left in a talk or a quiz
question. The kit sets its value once a second and the bar moves linearly between ticks, so
it never jumps; lite devices and reduced motion step instead.

`meter.ocs__meter`: a level that moves on its own, like a microphone's loudness, on a native `<meter>` with
`min`, `max`, `low`, `high` and `optimum`: the same slim track with the level in the accent, faded back when it's
outside the low..high band (too quiet, too loud).

```html
<ul class="ocs__bar-list">
  <li><button type="button" class="ocs__bar-row">
    <strong class="ocs__bar-name">2.07 while Loops</strong>
    <b class="ocs__bar-value">12 waiting</b>
    <em class="ocs__bar-meta">Java · Unit 2</em>
    <progress class="ocs__progress" max="30" value="18" aria-label="18 of 30 graded"></progress>
  </button></li>
</ul>
```

- `ocs__bar-list`: rows that each end in a bar, such as lessons by how much is graded;
  `ocs__bar-list--scroll` keeps a long list inside its card
- `ocs__bar-row`: a name (cut with "…"), a value at the end, a muted line and an
  `ocs__progress` across the row. A `<button>` row takes the accent tint when hovered; a
  `<div>` row is only read
- `ocs__bar-name`, `ocs__bar-value`, `ocs__bar-meta`: write them as `<strong>`, `<b>` and
  `<em>`, since preset themes recolor span and div. An empty meta line takes no room

The Teacher Dashboard's Analytics tab (`/submissions`) lists lessons, topics, creators and
grade bands this way.

### Menus

```html
<div class="ocs__menu" role="listbox" aria-label="Commands">
  <div class="ocs__menu-group" role="group" aria-labelledby="share-heading">
    <b class="ocs__menu-heading" id="share-heading">Share</b>
    <button class="ocs__menu-item" type="button" role="option" aria-selected="true">
      <i class="fas fa-paperclip ocs__menu-icon" aria-hidden="true"></i>
      <strong class="ocs__menu-name">/file</strong>
      <em class="ocs__menu-hint">Attach files from your computer</em>
      <kbd>Enter</kbd>
    </button>
  </div>
  <em class="ocs__menu-foot">↑ ↓ to move · Enter to pick · Esc to close</em>
</div>
```

- `ocs__menu`: the panel; where it opens is the page's job
- `ocs__menu-group`, `ocs__menu-heading`: groups, divided by a line
- `ocs__menu-item`: a `<button>`, `<a>` or a `<label>` for a hidden file input.
  `aria-selected="true"` (or hover) gives it the accent tint with the text color on it
- `ocs__menu-icon`, `ocs__menu-name`, `ocs__menu-hint`, `kbd` or `ocs__menu-key`:
  the item's icon, name, muted hint and key
- `ocs__menu-foot`: a muted line of keyboard help

Write headings, names and hints as `<b>`, `<strong>` and `<em>`, not spans. See
[`elements/menus`](elements/menus). Messages uses it for the Attach menu; it fits a
slash-command picker or a message's More actions too.

```html
<div class="ocs__combobox">
  <input class="ocs__input" type="search" role="combobox" aria-expanded="false"
         aria-controls="creator-list" aria-label="Created by">
  <ul id="creator-list" class="ocs__menu" role="listbox" aria-label="Lesson creators" hidden></ul>
</div>
```

`ocs__combobox`: a search box whose suggestions (an `ocs__menu`) float under it at its
width, over the page instead of pushing it down. In an `ocs__links` row it grows like a
field. Filling the list, the arrow keys and `aria-expanded` are the page's job. The
Teacher Dashboard's "Created by" search uses it.

### Popovers

```html
<div class="ocs__links ocs__popover-anchor">
  <details class="ocs__popover">
    <summary class="ocs__btn medium">
      <i class="fa-solid fa-sliders" aria-hidden="true"></i> Advanced filters
      <i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
    </summary>
    <div class="ocs__popover-panel" role="group" aria-label="Advanced filters">
      <input class="ocs__input" type="search" aria-label="Find a filter">
      <div class="ocs__stack ocs__popover-body">…</div>
      <div class="ocs__popover-foot">
        <button type="button" class="ocs__btn small">Clear</button>
        <button type="button" class="ocs__btn small accent fill">Done</button>
      </div>
    </div>
  </details>
</div>
```

- `ocs__popover`: a native `<details>` whose `<summary>` is an `ocs__btn`, so it opens
  without a script. A `fa-chevron-down` in the button turns over while it is open; on
  phones the button takes the full width
- `ocs__popover-anchor`: the row the panels line up with. Each panel starts at the row's
  left edge, up to 44rem wide, so it never runs off a narrow screen
- `ocs__popover-panel`: the panel over the page (`overlay-panel`), at most 32rem or 70% of
  the window tall
- `ocs__popover-body`: the part that scrolls; a search box above it and the foot stay put
- `ocs__popover-foot`: actions split to the two ends, such as Clear and Done

Closing on Escape or a click elsewhere, and keeping one open at a time, is the page's job.
See [`elements/popovers`](elements/popovers). The Teacher Dashboard's Units & lessons and
Advanced filters are popovers.

### Fold

```html
<details class="ocs__fold ocs__band ocs__band--card">
  <summary>Finished work (12)</summary>
  <ul>…</ul>
</details>
```

`ocs__fold`: a part that starts closed, such as a game's rules, finished work or a long list,
on a native `<details>`, so it opens without a script. It draws no surface: put it inside a
card, or add `ocs__band ocs__band--card` as here, which then keeps a closed fold one line tall. Add `open` for one that starts open. For a
panel that floats over the page, use a popover. See [`elements/folds`](elements/folds).

### Nav cards

```html
<div class="ocs__stack">
  <a class="ocs__nav-card" href="/csh/week-4/">
    <span class="ocs__nav-card-kicker">Week 4</span>
    <span class="ocs__nav-card-title">Retrospective and Assessment</span>
    <span class="ocs__text">Reflect on the sprint and set goals</span>
  </a>
  <a class="ocs__nav-card ocs__nav-card--compact" href="https://github.com/Open-Coding-Society/pages/pull/2031">
    <span class="ocs__nav-card-kicker"><i class="fas fa-code-pull-request" aria-hidden="true"></i> Open-Coding-Society/pages #2031 <b class="ocs__status-pill ocs__status-pill--good">Open</b></span>
    <span class="ocs__nav-card-title">Messages page redesign</span>
    <span class="ocs__text">syowns opened 2 days ago · 9 files +1,200 −300</span>
  </a>
</div>
```

- `ocs__nav-card`: a card that is a link: a kicker, a title and an optional line of
  text. Add `is-active` for the current one; `ocs__nav-card-cta` goes at the end
- `ocs__nav-card--compact`: a link previewed inside a stream, tighter and with an accent
  edge. Its kicker says where the link points and can hold status pills

See [`elements/capstone`](elements/capstone). The UI Builder's Link cards block and the
course sprint and week pages use nav cards. The compact one is for a link previewed
in a chat, like a GitHub issue or pull request.

### Card headers

```html
<div class="ocs__card">
  <div class="ocs__card-header">
    <h2 class="ocs__section-title">Title</h2>
    <button class="ocs__btn accent fill medium">Action</button>
  </div>
</div>
```

`ocs__card-header`: a title/action row inside a card (flex,
space-between, aligned). An `ocs__section-title` in the row drops its bottom
margin, so it sits level with the action. The row wraps when the title and the
action don't fit, so on a phone the action drops under the title. See
[`elements/capstone`](elements/capstone).

### Picker cards

```html
<div class="ocs__hub-grid" role="group" aria-label="Student archetype">
  <button type="button" class="ocs__hub-card ocs__hub-card--selected" aria-pressed="true">
    <strong class="ocs__hub-card-title">Technologist</strong>
  </button>
  <button type="button" class="ocs__hub-card" aria-pressed="false">
    <strong class="ocs__hub-card-title">Scrummer</strong>
  </button>
</div>
```

An `ocs__hub-card` can also be one choice in a picker: a `<button>` fills its
grid cell with its content at the top. Mark the current choice with
`ocs__hub-card--selected` and `aria-pressed="true"`. Profile's persona groups
use this.

When the choice is a color, `ocs__hub-card--color` fills the card with its `ocs__accent`. Under a mouse,
with the keyboard on it or picked, it lifts and its `<p>` says what the color is good for; a phone always
shows the words:

```html
<button type="button" class="ocs__hub-card ocs__hub-card--color ocs__accent--gold" aria-pressed="false">
  <i class="fa-solid fa-circle-check"></i>
  <strong class="ocs__hub-card-title">Gold</strong>
  <p>Lights on a stage.</p>
</button>
```

### Loading spinner

```html
<div class="ocs__loading">
  <div class="ocs__spinner"></div>
</div>
```

`ocs__loading`/`ocs__spinner`: an inline, theme-aware loading state for a
tab panel or card. See [`elements/loaders`](elements/loaders). (`.spinner`/
`.loading-container` in the same directory are an older, non-`ocs__`
full-page overlay variant with hardcoded colors — use the `ocs__` pair for
anything new.)

### Capstone document elements

These shared classes are used by the RFID and Jarvis capstone documents:

- `ocs__section-title`, `ocs__badge`, `ocs__description`; a page's own title is
  `<h1 class="ocs__section-title ocs__section-title--page">`, which also shows an `<h1>`
  that the site's bare `h1` rules would hide
- `ocs__callout`, `ocs__status`, `ocs__team`, `ocs__team-label`, `ocs__team-name`
- `ocs__diagram`, `ocs__entity-list`
- `ocs__hub-grid`, `ocs__hub-card`, `ocs__hub-card-title`; `ocs__hub-grid--three` puts three cards
  across (one column on a phone)
- `ocs__pager`, `ocs__pager-link`
- `ocs__checklist`, `ocs__checklist-box`
- `ocs__status-pill`, `ocs__status-pill--good`, `--warn`, `--bad`, `--neutral`

`ocs__badge`, `ocs__status` and the status pills keep their words in the text
color; the ring and the tint show the state: the accent for `--good`, the
theme's yellow (`--priority-p2`) for `--warn` and its red (`--priority-p0`) for
`--bad`.

```html
<b class="ocs__status-pill ocs__status-pill--good ocs__status-pill--live">Live</b>
<b class="ocs__status-pill ocs__status-pill--warn ocs__status-pill--waiting">Waiting for Ada</b>
```

- `ocs__status-pill--live`: leads with a dot in the accent that fills in as the pill goes
  live (240ms; a fade under reduced motion). Pair it with `--good`.
- `ocs__status-pill--wrap`: for a phrase, such as `Needs a second reviewer before Friday`. A pill keeps
  its words on one line; this one wraps when they don't fit.
- `ocs__status-pill--waiting`: leads with an empty ring in the warn tone. Pair it with `--warn`.
  A pill that changes from one state to another in place crosses its tint and ring over 200ms,
  with reduced motion too (it moves nothing).

Both marks are edged in the text color, so the mark alone meets 3:1 in every theme, and the
dot and the ring tell the states apart without color.

See [`elements/capstone`](elements/capstone).

### Kanban board

A smart card that shows a team's GitHub project board, live, on any page. Give
it the board's link and it builds itself from that board:

```liquid
{% include ocs_kanban_board.html url="https://github.com/orgs/UGRC-CSA/projects/1" filter="Team" %}
```

- `url` (required): a public board owned by an organization
  (`github.com/orgs/...`). The page reads it from GitHub's REST API without
  signing in; GitHub keeps a personal board's cards for signed-in users. A team
  without an organization can give its repository's issues instead
  (`github.com/<owner>/<repo>/issues`): an issue with a label named for a stage
  goes to that column, and the rest go by the `issues` settings (closed issues
  Done, assigned ones In progress, the others To do).
- `filter` (optional): a single-select field, such as `Team`. Each option that
  has cards becomes a filter button. An option named Everyone or All is for
  shared cards, which show under every button. For a repository's issues,
  `filter="Assignee"` filters by person.
- `title` (optional): a heading to use instead of the board's own name.
- `columns` (optional): the capstone's own changes to its board's columns, a
  list from its page data (below).

Everything else comes from the board, so any board works as it is. Columns
follow the board's own order: a column whose name has a stage's words shares
that stage's column ("Todo", "To Do" and "Ready" are all To do, "Blocked" is In
progress), any other column keeps its own name, and cards with no status get a
"No status" column, as on GitHub. The backlog keeps the board's own name (the
OCS issue lifecycle calls it "Parking Lot") and starts collapsed behind a
toggle, and No status goes along with it. Cards show their number, a `People`
field or the assignees, a `Priority` and `Topic` when the board has them, and
once done, a `Shipped` date or the day they closed. Under that is the evidence
for the column's exit gate: how many boxes of the card's checklist are ticked
(`☑ 3/4`), and the pull requests linked to its issue (`PR #123`, marked
merged, draft or closed). Both are in the accent once complete. The board keeps
a copy for 10 minutes, because visitors without a token share 60 GitHub
requests an hour per network, and keeps showing that copy, with a note, when
GitHub doesn't answer.

Nothing about columns or wording is in the code. The stages (their words,
names, and which start collapsed), the field names and everything the board
says are in [`_data/kanban.yml`](../../_data/kanban.yml) for the whole site. A
capstone changes its own board with a `columns` list beside the board's link,
matched to the board's statuses by name (case and emoji don't matter). Each
entry can:

- `label`: give the status a column of its own, by this name.
- `stage`: put the status in a stage's column (`backlog`, `todo`, `doing`,
  `review` or `done`).
- `collapsed`: start its column collapsed behind the toggle (`true`) or open
  (`false`).
- `hidden: true`: leave it off the board.

```yaml
Board:
  url: "https://github.com/orgs/UGRC-CSA/projects/1"
  filter: "Team"
  columns:
    - status: "Team Map"
      hidden: true
    - status: "Reflections"
      hidden: true
```

```liquid
{% include ocs_kanban_board.html url=data.Board.url filter=data.Board.filter columns=data.Board.columns %}
```

Kanban classes (`assets/js/kanban-board.js` builds them):

- `ocs__kanban-board`: the stage columns, side by side. A column is at least
  11.5rem wide (or the whole board on a phone); past that the board scrolls sideways.
- `ocs__kanban-column`: one column. Its `data-stage` colors the line across its
  top, with more accent the closer the stage is to done; a column with no stage
  (one of the board's own, or No status) gets backlog's quiet line.
- `ocs__kanban-item`: a card, with `ocs__kanban-kicker`, `ocs__kanban-name` and
  `ocs__kanban-note` for its three lines, and `ocs__kanban-evidence` for its row
  of evidence pills.

The names avoid the suffixes `_projects/systems/capstone/sass/infograph.scss` restyles (`-card`,
`-title` and others), so the board looks the same inside a capstone's
`*-infograph` include. The filter buttons, the toggle for collapsed columns and
the counts are `ocs__btn`, `ocs__toggle` and `ocs__status-pill`.

In a screen (`ocs__screen`, a room TV) the columns sit side by side across the screen without scrolling,
each column's name and count at `row` size and its cards' names at `meta` size; a column with no cards
says so in the muted tone at `meta` size ([`elements/kanban/screen.scss`](elements/kanban/screen.scss)).

See [`elements/kanban`](elements/kanban) and
[`ocs_kanban_board.html`](../../_includes/ocs_kanban_board.html). The
Communication Systems capstone shows the UGRC-CSA board this way.

### Section bands

A band is a padded, rounded surface behind a whole section, the way a site builder gives each
section its own look. Add it to an element that already lays out its children (`ocs__stack`,
`ocs__split`, `ocs__facts`); it only paints and pads.

```html
<section class="ocs__stack ocs__band ocs__band--tint">
  <h2 class="ocs__section-title">Roadmap</h2>
  ...
</section>
```

- `ocs__band`: the padding, radius and text color.
- `ocs__band--card`: a framed panel.
- `ocs__band--tint`: a light wash of the accent (12% over the page background, not the panel,
  so links keep their contrast).
- `ocs__band--outline`: the panel framed in the accent.
- `ocs__band--fade`: the accent's tint at the top, gone at the bottom.
- `ocs__band--bold`: filled with the accent, the words in the page color. The theme variables are
  turned around inside it, so links and buttons still read. Keep boards, forms and code out of it.

The colors are `color-mix()` over the theme variables, so a saved preset still recolors them.
In every preset, text on every look stays above 6:1 and links above 4.5:1 (lowest: a link on
Light's card, 4.6:1, the same as on any panel). The UI Builder's Section style writes these
classes. See [`elements/bands`](elements/bands).

### Backdrops

`ocs__backdrop` on a page's outer element puts a soft pattern in the accent behind it, strongest at the
top and gone further down: `ocs__backdrop--glow`, `ocs__backdrop--dots` or `ocs__backdrop--grid`. It
doesn't print. See [`elements/backdrops`](elements/backdrops).

### Ticker

One bar of short announcements, each a link to its details. It is still unless it has
`ocs__ticker--moving`, and then it slides sideways in a loop. It never moves on a touch screen, in
a window 768px wide or narrower, or when the visitor's system asks for reduced motion; the links
wrap instead. Anyone can stop it (WCAG 2.2.2): the Pause switch holds it still, a mouse hover
pauses it, and keyboard focus on a link shows the whole list still and wrapped.

```html
<section class="ocs__ticker ocs__ticker--moving" aria-labelledby="news-title">
  <p class="ocs__ticker-label" id="news-title">Announcements</p>
  <label class="ocs__toggle ocs__ticker-switch">
    <input class="ocs__toggle-input" type="checkbox">
    <span class="ocs__toggle-track"></span>
    <span class="ocs__toggle-label">Pause</span>
  </label>
  <div class="ocs__ticker-viewport">
    <div class="ocs__ticker-track">
      <ul class="ocs__ticker-items">
        <li><a href="/events/night-at-the-museum/">Night at the Museum: Thursday at 6 PM</a></li>
        <li><a href="/events/hour-of-code/">Hour of Code sign-ups close Friday</a></li>
      </ul>
      <ul class="ocs__ticker-items" aria-hidden="true">
        <li><a href="/events/night-at-the-museum/" tabindex="-1">Night at the Museum: Thursday at 6 PM</a></li>
        <li><a href="/events/hour-of-code/" tabindex="-1">Hour of Code sign-ups close Friday</a></li>
      </ul>
    </div>
  </div>
</section>
```

- `ocs__ticker`: the bar, a `<section>` named by its label. Its surface and edge are the band's
  tint look, so text and links keep their contrast in every preset.
- `ocs__ticker-label`: the bar's visible name. Use a `<p>`, not a heading, so a page layout's
  heading styles don't restyle it.
- `ocs__ticker-switch`: the Pause switch, an `ocs__toggle`. A CSS rule pauses the bar while it is
  on, so it needs no JavaScript. It comes before the moving text, so it is the first thing the
  keyboard reaches. A still bar, a touch screen, a narrow window and reduced motion hide it.
- `ocs__ticker-viewport`, `ocs__ticker-track`, `ocs__ticker-items`: the window, what slides, and
  the list of links.
- `ocs__ticker--moving`: slide the list. The track holds it twice, the second copy
  `aria-hidden="true"` with its links at `tabindex="-1"`, so a screen reader reads each
  announcement once. Each copy is at least as wide as the bar and the track slides by half its
  width, so even a short list loops with no gap. A still bar needs only the first list.
- `--ocs-ticker-duration`: how long one loop takes (40s unless the page sets it).

Don't give the bar `role="alert"` or `aria-live`: an alert is for news that appears while
someone is reading, and this bar is there when the page loads. Mark an urgent announcement with
an `ocs__status-pill ocs__status-pill--bad` pill at the start of its link instead. See
[`elements/ticker`](elements/ticker).

Course homes fill one from the calendar with `{% include ocs_calendar_ticker.html %}`: Courses'
`calendar-ticker.js` builds both lists and moves the bar only when its links don't fit on one row.

### Screen

A page that fills the window, or the whole screen once it asks for full screen, for something a
room watches from across the room, such as the calls room display (`/calls/display/`) on a
classroom TV. It is a column: a header row, then one part that takes the rest of the height.

```html
<main class="ocs__screen ocs__screen--cover" data-screen aria-labelledby="room-title">
  <div class="ocs__card-header">
    <h2 class="ocs__section-title" id="room-title">Room 104 · Period 3</h2>
    <time class="ocs__clock" datetime="09:41">9:41</time>
  </div>
  <video class="ocs__screen-fill" autoplay playsinline muted aria-label="Ada’s screen"></video>
  <section class="ocs__screen-layer ocs__screen-layer--takeover" data-state="closed" aria-label="Broadcast">
    <div class="ocs__takeover ocs__takeover--live">
      <p class="ocs__takeover-bar">On air · Teacher broadcast</p>
      <video class="ocs__takeover-media" autoplay playsinline muted></video>
    </div>
    <i class="ocs__sweep" aria-hidden="true"></i>
  </section>
</main>
```

- `ocs__screen`: the surface, at least the window's height, in the theme's page background, text
  color and font (a browser paints a full-screen element black unless it has a background). From
  tablet width up it keeps 5% in from every edge, the strip a TV may crop. Everything inside reads
  at the room scale's `row` size.
- `ocs__screen--cover`: a screen laid over the site's own page (`position: fixed`, just under
  native dialogs), so a display page keeps the site's header and footer out of sight.
- `ocs__screen--compact`: the header row, its clock included, at `row` size, giving a shared
  picture the height.
- A heading inside a screen (`<h3>`), such as "Pair this screen", reads at `lead` size.
- `ocs__screen-fill`: the part that takes the height left over, such as a `<video>`. It keeps a
  picture whole (`object-fit: contain`), letterboxed rather than cropped.
- `ocs__screen-corner`: the bottom end of a screen (or a layer), for a small notice that stays,
  such as Teacher here. Its pills take room sizes.
- The header row's `ocs__section-title` is the room's name as typed, at `title` size (88px on a
  1080p TV), balanced and broken anywhere however long; a `ocs__clock` beside it matches it.

The room scale (`screen-type` in `mixins/_screen.scss`) has six roles, each a size on a 1080p TV
and a floor on a phone, growing with whichever of the window's height or width is smaller, and
following the text size picked in preferences:

| Role | 1080p TV | Phone | For |
| --- | --- | --- | --- |
| `figure` | 192px | 66px | a join code, a big number |
| `title` | 88px | 33px | the room's name, a takeover card's title, a countdown ring |
| `lead` | 64px | 22px | the now row's what, a readout's number, an answer key |
| `caption` | 56px | 18px | captions |
| `row` | 48px | 16px | board rows, banners, signals: the screen's own size |
| `meta` | 32px | 14px | labels, pills, buttons, the smallest text the back row reads |

Inside a screen, status pills, buttons, avatars, callouts, progress bars and the ticker take room
sizes, an `ocs__split` keeps a room-sized gap (its `--aside-end` column as wide as what it holds,
such as a QR), and focus shows a ring as thick as the text is large (`screen-focus`).

Layers stack over the screen in the order the call kit's `CallDisplayHost` builds them (alert over
takeover over stage over scheduled over signage):

- `ocs__screen-layer`: one layer, a whole screen of its own over the ones below.
- `ocs__screen-layer[hidden]`: a layer the kit isn't showing. It stays hidden over the layer's own
  `display: flex`, as a hidden `ocs__viewer` does.
- `ocs__screen-layer[data-layer="overlay"]`: the layer the call kit always shows over the others:
  no background of its own, and the pointer goes through it except on what it holds.
- `ocs__screen-layer--takeover`: a layer that wipes down over everything, the accent
  `ocs__sweep` riding its edge (560ms) and fading at the bottom, and wipes back up to leave
  (420ms). The kit sets `data-state`: `closed` (rendered but clipped shut, so its video can start
  before the wipe), `opening`, `open` and `closing`, and moves from `opening` to `open` once the
  layer's animations have finished (`getAnimations({ subtree: true })`, about 710ms). On lite
  devices it slides in whole; under reduced motion it fades in over 300ms and out over 200ms,
  with no sweep.
- `ocs__takeover`: a takeover's content: its band, then the picture or a card.
- `ocs__takeover-bar`: the band across the top, naming what is on air and who.
- `ocs__takeover--live`: the band in the live tone over the page, with the now edge and an
  on-air dot edged in the text color that fills as the wipe reveals it.
- `ocs__takeover-media`: a broadcast picture, kept whole.
- `ocs__takeover--card`, `ocs__takeover-card`: an announcement at room scale on the panel: an
  `<h2>` at `title` size and a `<p>` at `lead` size.
- `ocs__screen-layer--takeover[data-late]`: a TV that reached a takeover late (a slow poll, a wake
  from sleep) fades it in over 200ms instead of wiping, with no sweep and no dot fill.
- `ocs__screen-preview`: a `<figure>` holding what a TV will show, drawn inside a page (the
  broadcast console's preview), with a `<figcaption>` under it. It is the container the preview's
  type is measured on.
- `ocs__screen--preview`, with `ocs__screen`: that screen at 16:9, clipped to its frame, with the
  TV's overscan inset and each role at the TV's proportions of the preview's width
  (`screen-type-preview`). Its `data-state`: `counting` and `live` edge it in the accent, and `live`
  grows the now edge down its leading side, which shrinks away on `ended`; under reduced motion the
  edge fades instead.
- `ocs__screen-layer--site`: a live site on the screen, edge to edge (the layer's overscan padding is the
  site's to use), over the stage it was put in.
- `ocs__screen-line`: the site's slim top line at `meta` size, kept 5vw in from the TV's edges, saying whose
  site it is ("Live site · nova.github.io · shown by the teacher"). It Rises in.
- `ocs__screen-frame`: the site's `<iframe>`, filling what is left, on the browser's `Canvas` colour so a site
  with no background of its own reads as it does in a browser. `data-fresh="landing"` lands it once; under
  reduced motion it fades. In a page's `ocs__stack` it is a 16:9 box of the panel's width (Watch along).

Ask for full screen from a click (`element.requestFullscreen()`): browsers allow it, and sound,
only after one. In a call (`[data-call]`), on a room display (`[data-screen]`) and in a screen,
a card header's title breaks anywhere, since names are typed. See
[`elements/screens`](elements/screens).

### Board

```html
<ol class="ocs__board" aria-label="Today in Room 104">
  <li class="ocs__board-row ocs__board-row--done">
    <time class="ocs__board-time" datetime="08:30">8:30</time>
    <b class="ocs__board-what">Warm-up: arrays</b>
    <em class="ocs__board-where">Room 104</em>
  </li>
  <li class="ocs__board-row ocs__board-row--now" aria-current="true">
    <time class="ocs__board-time" datetime="09:15">9:15</time>
    <a class="ocs__board-what" href="/calls/">Team standups</a>
    <em class="ocs__board-where">Call</em>
    <b class="ocs__status-pill ocs__status-pill--good ocs__status-pill--live ocs__board-end">Live</b>
  </li>
  <li class="ocs__board-row ocs__board-row--next">
    <time class="ocs__board-time" datetime="10:00">10:00</time>
    <b class="ocs__board-what">Demo day practice</b>
    <em class="ocs__board-where">Library</em>
    <time class="ocs__countdown ocs__board-end">in 19 min</time>
  </li>
</ol>
<p class="ocs__board-more">3 more today</p>
```

A departure board: one row per thing in fixed columns (time, what, where, then an end cell), read
at a glance from across a room. Keep it to 6 rows and put the rest in `ocs__board-more`.

- `ocs__board`: an `<ol>` with no surface of its own; its rows share its columns.
- `ocs__board-row`: one row. Every row keeps the now edge's room, so the columns never jump.
  On a phone a row folds into two lines: what and its end cell, then time and where.
  A board in a narrow box folds the same way: the board is a size container (`ocs-board`), so
  in an aside or a card under 26rem each row is what and its end cell, then time and where. Give
  the board its width from the box around it; in a box that takes its width from its content (an
  inline-block, a `max-content` track) it would have none.
- `ocs__board-time`: a `<time>` in tabular figures. `ocs__board-what`: a `<b>`, or an `<a>` when
  it opens something (underlined in the accent; the text keeps the row's color, which reads on
  every tint); it wraps on pages and keeps to one line on a screen. `ocs__board-where`: an `<em>`
  in the muted color. `ocs__board-end`: the end cell, a status pill or a countdown.
- `ocs__board-row--now`: the row happening now: the now edge (a 0.25em accent edge) and a 12%
  accent tint. Mark it `aria-current="true"`. `ocs__board-row--next`: the next row, a step up
  (`--panel-mid`). `ocs__board-row--done`: a row that is over, its parts muted.
- `ocs__board--actions`: a board whose rows end in actions (a status pill and a button, such as a
  mentor's pull requests waiting for review). When it folds, on a phone or in a narrow box, the end
  cell takes a line of its own under time and where, so what keeps the width.
- `ocs__board--edge`, `ocs__board-edge`: on a TV the now edge is an `<i>` of its own, which the
  kit moves into the next row inside an `ocs-edge` view transition, so the edge travels down.
- `ocs__grid-cell--edge`: a grid cell that holds that `<i>` along its start, over its border, so the
  same edge can mark a tile instead of a row, such as the team on a class TV that just shipped.

In a screen rows read at `row` size, the now row's what at `lead`. A cell the kit marks
`data-changed` rises in on a page and flaps on a TV (`motion-change`), cells 30ms apart; a new
row lands (`data-fresh="landing"`) and keeps a 12% accent tint while `data-fresh` is set, which
settles over 1.2s when the kit removes it; nothing moves on the first render. When the now row
changes, a page changes at once and a screen crosses the tints over 200ms while the edge travels.

A board isn't an `ocs__ticker`: the ticker runs one line of what's coming along the foot of a
page, a board lists the day in columns. Both take their items from the course calendar the same
way (`TickerItems`), so a page can show either. See [`elements/boards`](elements/boards).

### Readout

```html
<dl class="ocs__readout">
  <div class="ocs__readout-item"><dt>In the room</dt><dd>24</dd></div>
  <div class="ocs__readout-item"><dt>Hands up</dt><dd>3</dd></div>
  <div class="ocs__readout-item"><dt>Minutes left</dt><dd>12</dd></div>
</dl>
```

- `ocs__readout`: a few figures in a wrapping row, such as people in the room, hands up or
  minutes left.
- `ocs__readout-item`: one figure: a `<div>` with a `<dt>` (what it counts, in sentence case, muted)
  and a `<dd>` (the number, bold and tabular so a changing number keeps its width).
- `ocs__readout--large`: larger numbers, for a page's one headline row.

In a screen the term reads at `meta` size and the number at `lead`. A number the kit marks
`data-changed` rises in on a page and flaps on a TV. See [`elements/readouts`](elements/readouts).

```html
<dl class="ocs__readout ocs__readout--chapters">
  <div class="ocs__readout-item" data-edge data-tone="good"><dt>Shipped</dt><dd>2</dd>
    <dd class="ocs__readout-note">5 commits<ul><li>#13 Show the standup board in the lobby</li></ul></dd></div>
  <div class="ocs__readout-item" data-tone="warn"><dt>In review</dt><dd>1</dd>
    <dd class="ocs__readout-note"><ul><li>#7 Split the login form into two steps · 16 days</li></ul></dd></div>
  <div class="ocs__readout-item" data-tone="bad"><dt>Checks</dt><dd>Failing</dd>
    <dd class="ocs__readout-note">test</dd></div>
</dl>
```

- `ocs__readout--chapters`: a story's chapters, such as what a team did on GitHub since its last
  call. Each item has an edge on its start side: quiet at rest, the accent on the chapter with news
  (`data-edge`) and on good news (`data-tone="good"`), the status tones for `data-tone="warn"` and
  `data-tone="bad"`. The items fold by the room the readout has (a size container, `ocs-readout`):
  one across in a narrow box, two from 26rem, four from 52rem. Chapters the kit lands together
  (`data-fresh="landing"`, numbered with `--ocs-stagger-index`) come 60ms apart, the one with news
  grows its edge, and a figure set with the kit's `Flap` flaps once on a page too (MOTION 5.11);
  reduced motion keeps them still.
- `ocs__readout-note`: a `<dd>` under a figure in body text, never a number: a sentence, or a short
  `<ul>` of what the figure counts. A long title breaks inside its chapter.

### Columns

```html
<ol class="ocs__columns" aria-label="Commits per week since Sep 2">
  <li class="ocs__column" style="--ocs-value: 0.25" aria-label="6 in the week of Aug 31"></li>
  <li class="ocs__column" style="--ocs-value: 1" aria-label="24 in the week of Sep 7"></li>
  <li class="ocs__column" style="--ocs-value: 0.5" aria-label="12 in the week of Sep 14"></li>
</ol>
<p class="ocs__columns-axis"><time datetime="2026-08-31">Aug 31</time><time datetime="2026-09-14">Sep 14</time></p>
```

A count over time as a row of bars, such as a capstone team's commits week by week.

- `ocs__columns`: an `<ol>` of bars sharing the row's width; give it an `aria-label` that says
  what it counts, and each bar an `aria-label` with its count.
- `ocs__column`: one bar on a quiet track, filled from its foot to `--ocs-value` (0 to 1, the
  share of the tallest bar), which the kit sets. The fill is a scale, so it never lays the row out.
- `ocs__columns-axis`: the first and last periods under the bars, as `<time>`s.

The kit marks a new chart `data-changed`: the bars land left to right in one move (600ms, a
clip-path) after `--ocs-delay`, then hold still; nothing loops, and under reduced motion they are
simply there. In a screen, with `ocs__screen-fill`, the bars take the height the screen leaves and
the periods read at `meta` size. See [`elements/columns`](elements/columns).

### Timers

```html
<time class="ocs__countdown ocs__countdown--warn" datetime="PT1M30S">1:30 left</time>
<time class="ocs__countdown ocs__countdown--over">0:42 over</time>
<time class="ocs__countdown ocs__countdown--ring">0:37</time>
<time class="ocs__countdown ocs__countdown--ring ocs__countdown--over">0:12<small>over</small></time>
<time class="ocs__clock" datetime="09:41">9:41</time>
```

- `ocs__countdown`: time left, in bold tabular digits that never wrap. `ocs__clock`: the time of
  day, the same digits.
- `ocs__countdown--warn`: little time left: a tint of the warn tone and the soon triangle.
- `ocs__countdown--over`: time is up: a tint of the bad tone and the stop square. Say so in words
  too ("0:42 over"), since a tint alone isn't enough to read.
- `ocs__countdown--ring`: a ring that empties as time runs out. The kit sets
  `--ocs-countdown-left` from 1 (all the time left) down to 0 (`element.style.setProperty`).
  Warn and over change the ring's tone and tint its middle; once over, the whole ring takes the
  bad tone. The ring is edged in the text color, so its shape meets 3:1 in every theme. It keeps
  one size whatever it says: words such as "over" go in a `<small>` under the time. In a screen
  it is drawn at `title` size, about 40% of a TV's height; a compact screen's header countdown
  stays at `row` size.

In a screen's overlay layer (`ocs__screen-layer[data-layer="overlay"] > .ocs__countdown`) a countdown sits at
the screen's bottom end at `row` size, on the panel until it warns, riding on the captions band when
captions are on (pair mode's "Driver · 4:12 left"). It keeps one height in every state, and like the
captions band it is a row of its own: while the overlay holds it, every other layer keeps that row free
at its foot, so a card on the stage ends above it instead of running under it.

The tones change over 300ms. The ring's `conic-gradient` is the grammar's only gradient: it draws
data (time left), not decoration, and it lives only in `elements/timers/` (the guard test
`tests/ocs_grammar_guard.test.mjs` fails anywhere else). See [`elements/timers`](elements/timers).

### Codes

```html
<p class="ocs__code" aria-label="Join code K 7 Q 4 P X"><b>K7Q</b><b>4PX</b></p>
<figure class="ocs__qr">
  <span class="ocs__qr-code"><svg viewBox="0 0 29 29" role="img" aria-label="QR code for the join page"></svg></span>
  <figcaption>pages.opencodingsociety.com/join</figcaption>
</figure>
```

- `ocs__code`: a code read across a room and typed on a phone: large, heavy, spaced, uppercase,
  tabular with slashed zeros, in groups of three (`<b>` each). A new code fades up a hair.
- `ocs__qr`: a QR code with its caption. `ocs__qr-code`: the code's tile, dark modules on white
  with a quiet zone in every theme, since a scanner needs them; draw the modules in
  `currentColor`. 12rem on a page, up to a fifth of a TV's width in a screen (half the width of
  a phone that opens one).

In a screen a code reads at `figure` size. On a pairing screen, put the code and its steps first
and the QR last in an `ocs__split ocs__split--aside-end`: in a screen the QR's column is as wide as
the QR (its caption wraps under it), so the code keeps to one line; a phone stacks them. See
[`elements/codes`](elements/codes).

### Banner

```html
<div class="ocs__banner ocs__banner--warn" role="status">
  <p class="ocs__banner-text"><strong>Reconnecting…</strong> Your audio comes back on its own.</p>
  <button type="button" class="ocs__btn ocs__banner-action">Try now</button>
</div>
```

One line across the top of a page or a room screen that says what is happening and what to do.

- `ocs__banner`: one wrapping row on a quiet surface: the words, then an action or a close.
- `ocs__banner-text`: its words; a `<strong>` holds the headline.
- `ocs__banner-action`, `ocs__banner-close`: an `ocs__btn` that acts, or closes it.
- `ocs__banner--live`: something is live: the live tone over the page and the now edge.
- `ocs__banner--edge`: with `--live`, a moment that just happened, such as a pull request merging
  during a team's call: the now edge grows down from the top as the banner drops in, and a part the
  kit marks `data-changed` in an `ocs__flap-cell` (the pull request's number) flaps once. In a screen
  its box is a title line tall, so it lies over the screen's title row; its words stay at `row` size.
- `ocs__banner--warn`: a warning, such as "Reconnecting…" while a call finds its way back.
- `ocs__banner--bad`: something failed.
- `ocs__banner--toast`: a banner floating in the `ocs__toasts` region (see Toasts).

A banner drops in from above (200ms) when it appears and fades when the kit removes it
(`data-leaving`); under reduced motion it only fades. Give it `role="status"`, never `alert`: it
is news, not an interruption. In a screen it reads at `row` size.

A banner reuses the callout's quiet surface (text 5% over the panel) and the status pills' tones
(`$status-tones`); `ocs__callout` stays the box for advice that sits in the page's flow, a banner
is the line about what is happening now. See [`elements/banners`](elements/banners).

### Toasts

```html
<section class="ocs__toasts" popover="manual" aria-label="Notifications">
  <ol role="status">
    <li class="ocs__banner ocs__banner--toast"><p class="ocs__banner-text">Saved to the room’s record.</p></li>
  </ol>
  <ol role="alert"></ol>
</section>
```

- `ocs__toasts`: the region, one per page: a `popover="manual"` the kit opens when the first toast
  arrives and hides after the last leaves. Bottom centre on a phone (above the home bar), bottom
  end from tablet width. News goes in the `role="status"` list, errors in the `role="alert"` list.
- `ocs__banner--toast`: a banner on the raised panel (`--panel-mid`) with the grammar's one
  shadow, since it floats. It rises from below (240ms, `$ease-drawer`) and fades down a little
  to leave (150ms); under reduced motion it only fades.

A room screen never shows toasts: what it has to say goes in an `ocs__banner`.

### Viewer dock

```html
<div class="ocs__viewer ocs__viewer--dock" role="toolbar" aria-label="Call controls">
  <p class="ocs__viewer__status" role="status">6 in the call</p>
  <div class="ocs__viewer__actions"><button class="ocs__btn small" type="button">Mic</button></div>
</div>
```

- `ocs__viewer--dock`: the viewer bar at the foot of what it controls, like a call's toolbar. It stays in view at
  the bottom while its column scrolls, its actions in the middle; a row that opens under them (`role="group"`,
  like a call's reactions) takes the whole width. Other systems' buttons in an `ocs__links` inside the actions
  join the row as its own. On a phone it sits in thumb reach above the home indicator, every button on one row,
  each an icon over its word. See [`elements/_viewer.scss`](elements/_viewer.scss).
- `ocs__viewer__line`: a running mode's own line under the dock's actions (pair mode's turn: its words and its
  buttons), a child of the actions (or of a toolbar slot inside them). It takes the whole width after the row's
  own buttons, so Leave stays on the row and a phone's row keeps its buttons whole; the actions wrap only while
  a line is there. On a phone its buttons stay ordinary buttons, 44px to tap.

### Panes

```html
<div class="ocs__panes ocs__panes--2">
  <figure class="ocs__pane">
    <video class="ocs__pane-media" autoplay playsinline muted></video>
    <figcaption class="ocs__pane-label"><b>Ada</b> screen</figcaption>
  </figure>
  <figure class="ocs__pane ocs__pane--waiting">
    <abbr class="ocs__avatar" title="Grace Hopper">GH</abbr>
    <figcaption class="ocs__pane-label"><b>Grace</b> waiting to share</figcaption>
  </figure>
</div>
```

- `ocs__panes`: one, two or four shared screens or cameras side by side, filling the height they
  are given. `ocs__panes--2`: two across. `ocs__panes--4`: two by two. A phone stacks them.
- `ocs__pane`: one `<figure>` on the panel: the picture, then its label. A pane is positioned, so
  what lies over its picture (`ocs__ink`) sits on it.
- `ocs__pane-media`: the `<video>` or `<img>`, kept whole; it fades up (250ms) when its stream
  arrives.
- `ocs__pane-label`: the `<figcaption>`: whose (`<b>`), then what, muted.
- `ocs__pane--waiting`: a pane waiting for its picture, the person's `ocs__avatar` in its place.
- `ocs__capture`: an element of a page shared by itself into a call (Element Capture's restriction
  target) is its own stacking context while it is shared; nothing about it looks different.

A pane that appears grows into its place (200ms) and joins the `ocs-pane` view transitions the kit
starts, so the others move aside. When the presenter changes, the pane turns over like a
departure board (`ocs-swap`). Name each pane after the person it shows:
`pane.style.setProperty('--ocs-pane-name', 'ocs-pane-<id>')` becomes the pane's
`view-transition-name`, so a system's scripts still write only `--ocs-*` properties. The old
presenter's pane then has only an old picture and the new one's only a new picture, so those two
turn over while the panes that stay keep their live picture. Names must be unique on the page.
See [`elements/panes`](elements/panes).

A call's people are tiles: `ocs__pane--tile` on a `figure.ocs__pane` in an `ocs__grid` keeps a camera's shape
(16:10) and crops the picture to fill it; with no camera the person's `ocs__avatar` sits in the middle
(`ocs__pane--waiting`). The label floats over the foot of the picture on a panel chip, and its words and pills
shrink with the tile, so a small tile keeps its face; a long name stays on one line, cut short.
`ocs__pane--speaking` rings whoever is talking in the accent: the ring lies over the picture's edge and fades in
and out over 150ms, and nothing moves, since it changes many times a minute. `ocs__pane--spotlight` is Speaker
view's one large tile: no taller than a laptop screen leaves room for with the strip and the toolbar under it
(60vh), centred, the camera shown whole. Tiles that rise in together come one after another; under reduced
motion a tile only fades.

### Signal

```html
<p class="ocs__signal ocs__signal--go">Ready for review</p>
<p class="ocs__signal ocs__signal--soon">Almost ready</p>
<p class="ocs__signal ocs__signal--stop">Stuck</p>
<p class="ocs__signal ocs__signal--off">Not started</p>
<p class="ocs__signal ocs__signal--live">SHIPPED · #42</p>
```

- `ocs__signal`: a word with a mark, such as a capstone team's state; a `<button>` when it can be
  changed.
- `ocs__signal--go`: a circle in the go tone. `ocs__signal--soon`: a triangle in the warn tone.
  `ocs__signal--stop`: a square in the bad tone. `ocs__signal--off`: an empty ring on the plain
  panel, the word muted. `ocs__signal--live`: a diamond in the live tone, for a moment that just
  happened rather than a state someone set, such as SHIPPED on a team's tile for a minute after a merge.

The shape tells the states apart without color, and the mark is edged in the text color
(`status-mark`), so it meets 3:1 by itself in every theme. A change of state crossfades the colors
(200ms). In a screen a signal reads at `row` size. See [`elements/signals`](elements/signals).

### Captions

```html
<div class="ocs__captions">
  <p><b>Ada:</b> so the loop stops when the index</p>
  <p>reaches the length of the array.</p>
</div>
```

- `ocs__captions`: the last lines of what was said, centred on the panel at a readable measure,
  under a speaker's picture or along the foot of a room screen. A speaker's name is a `<b>`.

A new line replaces the oldest in place; nothing moves. It is not a live region: a screen reader
would read every half-finished line, so the call page offers the transcript instead. In a screen
captions read at `caption` size. See [`elements/captions`](elements/captions).

In a screen, the box sits along the foot of its layer. While a screen's overlay holds a caption box,
every other layer keeps the band's room at its foot (two lines at caption size), so captions never
cover the picture or the foot line; an empty box (its words cleared after a pause) keeps that room
and shows nothing, so the board never jumps.

### Listing

```html
<ol class="ocs__listing" start="12" aria-label="Loops.java">
  <li><code>for (int i = 0; i &lt; n; i++) {</code></li>
  <li class="ocs__listing-line--now" aria-current="true"><code>    total += scores[i];</code></li>
  <li><code>}</code></li>
</ol>
<p class="ocs__listing-more">and 14 more lines</p>
```

- `ocs__listing`: source code shown as text, not pixels, one `<li>` a line, numbered from `start`
  in the muted tone with no period; the code keeps its own spaces in the site's code face. A long
  line wraps under its own code, never under its number: the page sets `--ocs-listing-indent`
  (characters, at most twelve) on each line through `style.setProperty`. On a screen the lines read
  at `row` size and the listing clips anything past its height.
- `ocs__listing-line--now`: the line being talked about: the now edge and the accent tint.
- `ocs__listing-more`: "and 14 more lines" under a listing that was cut, at meta size on a screen.

See [`elements/listings`](elements/listings).

### Diff

```html
<ol class="ocs__diff" aria-label="src/Login.java, lines 40 to 44">
  <li class="ocs__diff-hunk">@@ -40,4 +40,5 @@ public boolean check(String name)</li>
  <li class="ocs__diff-line ocs__diff-line--context" style="--ocs-diff-indent: 2">
    <button class="ocs__diff-numbers" type="button" aria-label="Line 40" aria-pressed="false"><small class="ocs__diff-number">40</small><small class="ocs__diff-number">40</small></button>
    <b class="ocs__diff-sign" aria-hidden="true"></b>
    <code class="ocs__diff-code">String typed = name.trim();</code>
  </li>
  <li class="ocs__diff-line ocs__diff-line--removed" style="--ocs-diff-indent: 2">
    <button class="ocs__diff-numbers" type="button" aria-label="Removed line 41" aria-pressed="false"><small class="ocs__diff-number">41</small><small class="ocs__diff-number"></small></button>
    <b class="ocs__diff-sign">−</b>
    <code class="ocs__diff-code">return typed.equals(saved);</code>
  </li>
  <li class="ocs__diff-line ocs__diff-line--added ocs__diff-line--selected" style="--ocs-diff-indent: 2">
    <button class="ocs__diff-numbers" type="button" aria-label="Line 41" aria-pressed="true"><small class="ocs__diff-number"></small><small class="ocs__diff-number">41</small></button>
    <small class="ocs__diff-note" title="Should a blank name fail first?">2</small>
    <b class="ocs__diff-sign">+</b>
    <code class="ocs__diff-code">return typed.equalsIgnoreCase(saved);</code>
  </li>
  <li class="ocs__diff-line ocs__diff-line--note"><small>Mentor</small> Should a blank name fail first?</li>
</ol>
```

- `ocs__diff`: a pull request's changed lines as text, never pixels, one `<li>` a row, in the listing's code
  face. A new hunk lands (`data-fresh="landing"`, `motion-land`'s Lands) and its tint settles when the page
  clears `data-fresh`; under reduced motion it fades in instead (`motion-land`'s own branch).
- `ocs__diff-hunk`: the hunk's header row (`@@ -40,4 +40,5 @@ …`), muted.
- `ocs__diff-line`: one line: `ocs__diff-numbers`, then `ocs__diff-note` when it has notes, `ocs__diff-sign` and
  `ocs__diff-code`, kept on one row of four columns; a long line wraps under its own code.
- `ocs__diff-line--context`, `ocs__diff-line--added`, `ocs__diff-line--removed`: an unchanged line, and lines with
  the go and bad status tones mixed 12% into the panel. The sign column says `+` or `−` too, so the meaning
  never rests on colour; the text keeps the text colour, at 4.5:1 in every preset.
- `ocs__diff-line--selected`: the line being talked about: the 0.25em accent edge (the listing's edge), the
  12% accent tint on an unchanged line, and its numbers in the text colour. An added or removed line keeps its
  own tone under the edge. The edge and tint are the line's `::before`, a layer under its code, so a follower's
  view can Settle the highlight from the last line to this one (animate that layer alone, with `pseudoElement:
  '::before'`, `translate` and `scale` from its top) while no code moves.
- `ocs__diff-numbers`, `ocs__diff-number`: both numbers, old then new, each a `<small>` (muted, tabular, right
  aligned; an empty one where the line has no number on that side). A `<button>` (`aria-pressed`) where a line
  can be picked: the whole row is its target, with the focus ring inside the row.
- `ocs__diff-note`: the gutter's marker for the notes on a line, their count on an accent fill.
- `ocs__diff-code`: the code from its first character, keeping the spaces inside it, with no box of its own. The
  line's own indent is padding: each line sets `--ocs-diff-indent` (characters, through `style.setProperty`; leave
  it unset for none), and a wrapped line hangs 2ch under its code, so when a narrow diff wraps, a long first word
  starts on its line instead of leaving the line empty.
- `ocs__diff-line--note`: a note's own row under its line, in the text face, with its author's role first in a
  `<small>`, where no notes column fits.
- `ocs__diff--room`: a hunk on a room screen: lines at `row` size and numbers at `meta` size, no notes (a TV
  shows none).

See [`elements/diffs`](elements/diffs).

### Walk

```html
<section class="ocs__walk" aria-label="Pull request walkthrough">
  <div class="ocs__walk-layout">
    <div class="ocs__walk-summary"><p class="ocs__walk-title">#7 Login steps</p><p>Presented by the mentor</p></div>
    <nav class="ocs__walk-files" aria-label="Files">
      <select class="ocs__walk-picker ocs__input" aria-label="File"><option>src/Login.java</option></select>
      <ul><li><button class="ocs__walk-file" type="button" aria-current="true"><code>src/Login.java</code><small>+12 −3</small></button></li></ul>
    </nav>
    <div class="ocs__walk-diff"><p class="ocs__walk-path">src/Login.java</p><ol class="ocs__diff">…</ol></div>
    <div class="ocs__walk-notes"><ul><li><button class="ocs__walk-file" type="button"><code>src/Login.java:41</code></button><p>Should a blank name fail first?</p></li></ul></div>
  </div>
</section>
```

- `ocs__walk`: a pull request walkthrough, laid out by the room it has: a size container (`ocs-walk`), so a
  call's stage, a tablet and a phone each get their own layout, whatever the window.
- `ocs__walk-layout`: the grid of its parts. Narrow: the summary, a file picker, the diff with each note under
  its line, then the notes. From 44rem: the summary over the file list and the diff, the notes below. From
  64rem: the file list, the diff, and a right column with the summary over the notes.
- `ocs__walk-summary`, `ocs__walk-title`: the pull request's number and title (at the section title's size),
  its state and checks, who presents.
- `ocs__walk-files`, `ocs__walk-picker`: the file list (a `<ul>` of `ocs__walk-file` buttons), and the
  `<select>` a narrow walkthrough shows instead.
- `ocs__walk-file`: one file, or one note, as a flat row: its path in `<code>`, its figures in `<small>`;
  `aria-current="true"` marks the file shown with the accent edge and tint.
- `ocs__walk-diff`, `ocs__walk-path`: the file's path above its `ocs__diff`, and the note box.
- `ocs__walk-notes`: the notes column: a `<ul>` of notes, then Copy as GitHub review and Open on GitHub.
  Under 64rem the notes sit under their lines instead, so the list and its `ocs__section-title` heading
  stay out of the column; with no notes yet the heading stays over "No notes yet".

See [`elements/walks`](elements/walks).

### Route

```html
<ol class="ocs__route">
  <li class="ocs__route-part">
    <h2 class="ocs__route-name"><b class="ocs__route-mark"><i class="fas fa-book-open" aria-hidden="true"></i></b> Learn</h2>
    <p class="ocs__route-line">Pick a lesson and run the code.</p>
    <ol class="ocs__route-stops">
      <li class="ocs__route-stop" data-state="seen">
        <b class="ocs__route-mark"><i class="fas fa-graduation-cap" aria-hidden="true"></i></b>
        <a class="ocs__route-link" href="/navigation/courses/csse/">Your course</a>
        <p class="ocs__route-text">Your class lives here.</p>
      </li>
    </ol>
  </li>
  <li class="ocs__route-loop"><i class="fas fa-rotate-left" aria-hidden="true"></i> <b>Then it starts over.</b></li>
</ol>
```

A line with stops on it, like a transit map, for things that happen in an order.

- `ocs__route`: the map: one line down the page when narrow, a line for each part side by side from 56rem.
  `data-state="closed"` draws all of it in the accent; `"closing"` fills it in once, stop by stop, in the
  order of each stop's `--ocs-stagger-index` (it only fades under reduced motion).
- `ocs__route-part`, `ocs__route-name`, `ocs__route-line`, `ocs__route-stops`: one line of the map, its name
  after a larger mark, its sentence and its stops. `data-state="seen"` on a part fills its own mark.
- `ocs__route-stop`, `ocs__route-link`, `ocs__route-text`: one stop, its name and what it is.
  `data-state="seen"` fills its mark and the line past it; say "seen" in `ocs__sr-only` text too.
- `ocs__route-mark`: the round mark on the line, around an icon. Use `<b>`: themes recolour a `<span>`.
- `ocs__route-loop`: the last line, about where the route goes back to.
- `ocs__route--brief`: a short route of `ocs__route-stop` items without parts, such as in a dialog.
- `ocs__route-dots`, `ocs__route-chapter`: the route as dots: a `<button class="ocs__route-chapter">` for each part,
  with its name and a `<b aria-hidden="true">` of `<i>` stops whose `data-state` is `seen` or `here`. It skips to
  that part; `aria-current="step"` marks the one they are in. Say "Stop 4 of 15" in words too.

See [`elements/routes`](elements/routes).

### Spotlight

```html
<div class="ocs__spotlight" popover="manual" aria-hidden="true">
  <div class="ocs__spotlight-dim"></div><div class="ocs__spotlight-ring"></div>
</div>
<section class="ocs__coach" popover="manual" role="dialog" aria-labelledby="stop-title">
  <div class="ocs__coach-top"><small class="ocs__coach-kicker">Learn · Stop 2 of 10</small><button type="button" class="ocs__btn small">End tour</button></div>
  <h2 class="ocs__coach-title" id="stop-title" tabindex="-1">Grades</h2>
  <div class="ocs__coach-body"><p>Your grades and the feedback on your work.</p><p class="ocs__coach-find">Find it in the top menu.</p></div>
  <p class="ocs__coach-then"><i class="fas fa-arrow-turn-down" aria-hidden="true"></i><b>Want to go further? Topics has every lesson.</b></p>
  <div class="ocs__coach-actions"><button type="button" class="ocs__btn small">Back</button><button type="button" class="ocs__btn small accent fill">Next: Topics</button></div>
</section>
```

Dims the page except for one part, which still works, and explains it in a card.

- `ocs__spotlight`, `ocs__spotlight-dim`, `ocs__spotlight-ring`: the layer, the dim with a hole cut in it,
  and the ring that settles around the hole. The script sets `--ocs-spotlight-hole` (a `clip-path`) and
  `--ocs-spotlight-x`, `-y`, `-width`, `-height`; `data-empty` hides the ring. Clicks pass through the hole only.
  `data-aside` on the layer and the card hides both while the page shows a window of its own (a modal).
- `ocs__coach`: the card, at `--ocs-coach-x` and `--ocs-coach-y`. Under 768px it is docked at the bottom of
  the screen instead and says so in `--ocs-coach-dock: 1`.
- `ocs__coach-room`: an empty `<div>` for the end of the page while a card is open: under 768px it gives the
  page room to scroll its last part above the docked card.
- `ocs__coach-top`, `ocs__coach-kicker`, `ocs__coach-title`, `ocs__coach-body`, `ocs__coach-find`, `ocs__coach-then`,
  `ocs__coach-actions`: a row with where this is in the tour and End, the name, what it is for, where to find
  it later, the reason to go on, and Back and Next. Give the title `tabindex="-1"` and focus it when the card opens.

Both are popovers, so they sit above the site header and any page's own bars. The site tour
([`_projects/systems/tour`](../../_projects/systems/tour)) has the script. See [`elements/spotlights`](elements/spotlights).

### Pad

```html
<ul class="ocs__pad">
  <li><button type="button" class="ocs__pad-key ocs__btn--press" aria-pressed="true"><b>A</b>1976</button></li>
  <li><button type="button" class="ocs__pad-key ocs__btn--press" aria-pressed="false"><b>B</b>1984</button></li>
  <li><button type="button" class="ocs__pad-key ocs__btn--press" aria-pressed="false"><b>C</b>1991</button></li>
  <li><button type="button" class="ocs__pad-key ocs__btn--press" aria-pressed="false"><b>D</b>2007</button></li>
</ul>
```

- `ocs__pad`: two to four big lettered keys a phone answers with, two across.
  `ocs__pad--row`: the keys in one row. `ocs__pad--column`: the keys one under another, so a
  sentence or a line of code fits a phone's key (two across leave a few letters a line).
- `ocs__pad-key`: one key, at least 4rem tall, its letter in a `<b>`. Write the answer as plain
  text in the button: a preset theme recolors `<span>`s, which would hide it on the accent fill.
  A long word or a line of code breaks inside the key. Picked, it fills with the accent
  (`aria-pressed="true"`, 150ms). Keys press through `ocs__btn--press`.
- `ocs__pad--locked`: answers are in; keys that weren't picked step back.
- `aria-disabled="true"` on a key: it does nothing right now (it keeps focus and says why), so it
  steps back like a locked pad's other keys and never gives.
- `ocs__pad-key--right`: the right answer, ringed and tinted in the go tone, over a pick, a locked
  pad and `aria-disabled`; a picked right key keeps its letter's box, so it still reads as the pick.
- `ocs__pad--show`: the room screen's pad, read-only, with keys at `lead` size.

See [`elements/pads`](elements/pads).

### Ink

```html
<div class="ocs__ink" aria-hidden="true">
  <i class="ocs__ink-dot"><b>Ada</b></i>
</div>
```

- `ocs__ink`: the layer over a shared picture: it takes no clicks and is a size container.
  `--ocs-ink-inset` is the letterbox around a contained picture, so dots land on the picture.
- `ocs__ink-dot`: one person's point: the accent ringed in the page color and the text color, so
  it shows on any picture, with their name (a laptop) or role (a TV) beside it. The kit sets
  `--ocs-ink-x` and `--ocs-ink-y` (0 to 1, a share of the picture) through
  `style.setProperty`; the dot jumps to each spot, with no tween and no trail, and fades out
  (300ms) when the kit sets `data-idle` after 1.5s without a move.
- `ocs__ink--draw`: the layer of the person drawing takes the pen (clicks and touches draw instead
  of scrolling); the kit adds it only while Draw is on. `ocs__ink > svg` holds the strokes in a 4095
  grid of the picture itself, so a stroke lands on the same spot on every screen.
- `ocs__ink-stroke`: one stroke, a `<polyline>` in its drawer's tone (`data-tone`: the accent, `go`,
  `warn` or `text`), 4px (7px on a screen), the same width however far the picture is scaled; it
  only fades when it leaves (`data-leaving`, 300ms). A dot (`ocs__ink-dot`) with a `data-tone` takes
  the same tone, so a person's pointer, strokes and pen tip match.

See [`elements/ink`](elements/ink).

### Print

```html
<div class="ocs__print ocs__print-sheet">
  <article class="ocs__print-card ocs__print-card--answer">
    <b class="ocs__print-card-number">12</b>
    <i class="ocs__print-edge ocs__print-edge--top">A</i>
    <i class="ocs__print-edge ocs__print-edge--right">B</i>
    <i class="ocs__print-edge ocs__print-edge--bottom">C</i>
    <i class="ocs__print-edge ocs__print-edge--left">D</i>
  </article>
</div>
```

- `ocs__print`: something a teacher prints, such as quiz answer cards, booth QR cards or a mentor
  log. On screen it previews in the theme; in print the theme becomes paper and ink (the system
  colors `Canvas` and `CanvasText`), so a dark theme prints dark ink on white. Inside a sheet the
  ink also wins over a saved theme's text colour, which the theme engine sets on headings, `p`, `li`,
  `span` and `div` with `!important`.
- `ocs__print-sheet`: a grid of cards, two across on paper.
- `ocs__print-card`: one card that stays whole on its page, cut along its dashed edge. A QR code
  (`ocs__qr-code`) on a card shrinks to fit it, still square.
- `ocs__print-card--answer`: an answer card: its number (`ocs__print-card-number`) in the middle
  and a letter on each edge (`ocs__print-edge`, with `ocs__print-edge--top`,
  `ocs__print-edge--right`, `ocs__print-edge--bottom` and `ocs__print-edge--left`), each upright
  when its edge is held at the top.

See [`elements/print`](elements/print).

### Motion

The grammar's motion is calm in repeated use and cinematic at the moments a room watches: a
press gives, things that appear rise into place, a TV's changed values flap like a departure
board, broadcasts wipe in with a sweep. Every move animates only transforms, opacity and
`clip-path`, each has a reduced-motion version, and nothing loops on a screen a room watches.

Tokens (`mixins/_variables.scss`, mirrored as `--ocs-*` custom properties in
`elements/motion/properties.scss`):

- Curves: `$ease-out` (enters, answers a press), `$ease-in-out` (crosses the screen),
  `$ease-drawer` (toasts and sheets), and two springs as `linear()` curves, `$ease-settle` and
  `$ease-snap`, each written after a `cubic-bezier` fallback.
- Durations: `$transition-press` (120ms), `$motion-flap`, `$motion-shuffle`, `$motion-land`,
  `$motion-swap-out`, `$motion-swap-in`, `$motion-travel`, `$motion-settle`, `$motion-scene`,
  `$motion-scene-out`, `$motion-reveal`, `$motion-fresh` and `$motion-tick`.
- Steps and distances: `$motion-stagger`, `$motion-stagger-flap`, `$motion-stagger-scene`,
  `$motion-rise`, `$motion-rise-scene`, `$motion-press-scale`, `$motion-enter-scale` and
  `$motion-perspective`.

Mixins (`mixins/_motion.scss`): `motion-reduce`, `motion-hover` (a mouse only), `motion-full`
(not lite, not reduced), `motion-press`, `motion-enter`, `motion-leave`, `motion-change`,
`motion-stagger`, `motion-flap-cell` and `motion-land`. See the
[mixins README](mixins/README.md).

Hooks the call kit sets, styled once for every element:

- `data-state`: `pending` on an `ocs__btn` (keeps its width from `--ocs-lock-width`, shows a
  small spinner only after 150ms, never on a TV), `failed` on an `ocs__field` (the bad edge, the
  reason rising in, one head shake for an `aria-invalid` input), and `closed`, `opening`, `open`
  and `closing` on an `ocs__screen-layer--takeover`. Every `data-state` rule names its element:
  quiz and game pages use the attribute for their own states.
- `data-changed`: a value that just changed, for one beat (boards, readouts, `ocs__flap`).
- `data-fresh`: a new row or entry; `data-fresh="landing"` while it wipes in
  (`ocs__board`, `ocs__tree--timeline`). Rows that land together take `--ocs-stagger-index`
  (0, 1, 2...) and start 40ms apart in that order.
- `--ocs-delay`: a wait before a `data-changed` value turns over, set on it or an ancestor, such
  as a call line's figures turning 120ms after its wipe. Like every `--ocs-*` property, a script
  sets it with `style.setProperty`.
- `data-leaving`: anything the kit is about to remove fades and settles back first.
- `data-motion="lite"` on `<html>`: TV sticks and old Chromebooks: wipes become slides, cells
  flip once with no shuffle, and view-transition morphs and flips become 200ms crossfades.
- `ocs__flap` and `ocs__flap-cell`: a value that turns over like a departure board, each
  character an `<i class="ocs__flap-cell">`. `ocs__sweep`: the accent bar that rides an
  `ocs__screen-layer` takeover's wipe. `ocs__enter`: anything that should rise in when it first
  appears. `ocs__board--edge`: a now edge that travels. `ocs__btn--press`: a button that gives.
  `ocs__skeleton`: a flat `--panel` block at the content's final size while it loads, with no
  shimmer, shown only if loading passes 150ms; the content then fades in as it is removed. On a
  card, or a card or outline band, it steps one tone off the panel.
- `done`: the kit puts the new label ("Paired", "Posted") in an `ocs__flap-cell` with
  `data-changed`, so the word turns over once, and sets `data-state="done"` for 1.2s.
  `ocs__toasts` and `ocs__banner--toast`: see Toasts.

`ocs__reveal` on an element made of parts makes each part after the first rise in as it scrolls into
view, and its cards lift a little under a mouse. The browser's scroll timeline runs it, so there is no
script, and a browser without one just shows the page.

Keyframes (`elements/motion/keyframes.scss`): `ocs-flap-in`, `ocs-flap-out`, `ocs-rise-in`,
`ocs-fade-in`, `ocs-fade-out`, `ocs-edge-grow`, `ocs-wipe-down`, `ocs-wipe-up`, `ocs-sweep-down`,
`ocs-sweep-up`, `ocs-slide-down`, `ocs-slide-up`, `ocs-pane-in`, `ocs-pane-out`,
`ocs-pane-flip-in`, `ocs-pane-flip-out`, `ocs-land`, `ocs-nudge` and `ocs-dot-fill`.

At rest nothing moves (MOTION 9.3: `document.getAnimations()` is empty two seconds after a moment,
and 100ms after a page loads):

- A move that ends where its element rests fills `backwards` only, so once it is done it leaves
  `document.getAnimations()` and keeps no transform or clip, even while its hook is still set. A
  takeover layer's moves end in the next state instead, which the kit sets when they finish.
- Things that rise in when they appear (`ocs__banner`, toasts, `ocs__code`, `ocs__pane`,
  `ocs__enter`) and a live pill's dot do so whenever they first render, the page's first render
  included. Put them on the page when their data arrives, never in its first HTML, so a page
  that has just loaded is still.

View transitions (`elements/motion/view-transitions.scss`, inside an interpolated `@supports`
that Ruby Sass can compile): the kit names each with a type, and these rules turn off the root
crossfade for the types that move named parts: `ocs-pair` (a phone pairs with a TV), `ocs-golive`
(a room goes live), `ocs-pane` (panes come and go), `ocs-swap` (the presenter changes),
`ocs-edge` (the now edge moves down), `ocs-consent` (a consent prompt opens) and `ocs-admit`
(someone is let in, a quick 200ms). At most eight names run at once: the panes (each named
through `--ocs-pane-name`, see Panes) and the now edge. On lite TVs and under
reduced motion nothing travels or turns: a pane arriving or leaving crossfades where it is
(200ms) and the rest jump to their places. (The kit skips the view transition in both cases;
these rules cover a page that starts one itself.)

The page's own motion setting lives in the browser (the kit reads `ocs-motion`, `ocs-haptics` and
`ocs-sound-cues`); the grammar only styles `html[data-motion="lite"]` and the system's reduced
motion. See [`elements/motion`](elements/motion).

## Theme file reference

`user-preferences.scss` defines the current user-selectable theme contract.
New reusable OCS elements should use these tokens and derived UI variables such as `--panel`, `--ui-bg`, and `--ui-border`.

- `--pref-bg-color`
- `--pref-text-color`
- `--pref-font-family`
- `--pref-font-size`
- `--pref-accent-color`

`legacy/user-colors.scss` is the editable Sass palette used by older components.
`legacy/root-color-map.scss` is generated compatibility infrastructure.

The old paths `_sass/user-colors.scss`, `_sass/root-color-map.scss`, and
`_sass/open-coding/user-preferences.scss` remain compatibility wrappers.
