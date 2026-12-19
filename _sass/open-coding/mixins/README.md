# OCS SCSS Mixins Reference

Quick reference for all available mixins in the Open Coding Society SCSS framework.

## Button Mixins (`_buttons.scss`)

### `@mixin text-button`
Standard rectangular button with text content.

```scss
.my-button {
  @include text-button;
}
```

**Provides:**
- Height: 38px (44px on mobile)
- Padding: 8px 12px
- Border radius: 6px
- Hover effects: scale(1.05), opacity 0.9
- Theme-aware colors

---

### `@mixin icon-button($size, $spacing)`
Square button for icon-only content.

```scss
.my-icon-btn {
  @include icon-button;        // Default: 38px
  @include icon-button(48px);  // Custom size
  @include icon-button(48px, 12px); // Custom size + spacing
}
```

**Parameters:**
- `$size`: Button dimensions (default: 38px)
- `$spacing`: Margin-left (default: 8px)

**Mobile:** Automatically adjusts to 44px width

---

### `@mixin emphasized-icon-button($size, $spacing)`
Primary action button with inverted colors.

```scss
.ocs__btn.utility.run {
  @include emphasized-icon-button;
}
```

For runner behavior wiring, prefer markup hooks such as `data-hook="run"` in HTML instead of JS-specific classes.

**Provides:**
- Accent color background
- Inverted text color
- Same size options as icon-button
- Enhanced hover effects

---

### `@mixin toggle-button`
Button with icon that can rotate or change state.

```scss
.my-toggle {
  @include toggle-button;
}
```

**Provides:**
- Padding: 8px 16px
- Inline-flex display
- Border radius: 6px

---

### `@mixin select-control($min-width)`
Standardized dropdown/select styling.

```scss
.languageSelect {
  @include select-control;         // Default: 150px min-width
  @include select-control(200px);  // Custom width
}
```

**Parameters:**
- `$min-width`: Minimum width (default: 150px)

---

## Panel Mixins (`_panel.scss`)

### `@mixin info-panel($padding, $border-width, $margin-bottom)`
Standard panel with border and background.

```scss
.my-panel {
  @include info-panel;                        // Defaults
  @include info-panel(1rem, 1px, 0.5rem);    // Custom
}
```

**Parameters:**
- `$padding`: Inner padding (default: 1.5rem)
- `$border-width`: Border width (default: 2px)
- `$margin-bottom`: Bottom margin (default: 1rem)

**Provides:**
- Accent-colored border
- Box shadow
- Styled h3 and p elements

---

### `@mixin output-panel($min-height, $max-height)`
Panel for code/content display with scrolling.

```scss
.output-content {
  @include output-panel;                  // Defaults
  @include output-panel(200px, 500px);   // Custom heights
}
```

**Parameters:**
- `$min-height`: Minimum height (default: 100px)
- `$max-height`: Maximum height (default: 300px)

**Provides:**
- Monospace font
- Custom scrollbar
- Pre-wrap text
- Auto vertical scroll

---

### `@mixin input-panel`
Panel for code editors (CodeMirror compatible).

```scss
.CodeMirror {
  @include input-panel;
}
```

**Provides:**
- Panel background
- Border styling
- Monospace font (14px)

---

### `@mixin control-panel($padding, $gap, $border-radius)`
Horizontal bar for controls and buttons.

```scss
.control-bar {
  @include control-panel;                               // Defaults
  @include control-panel(0.5rem, 0.5rem, 8px);        // Custom
}
```

**Parameters:**
- `$padding`: Inner padding (default: 0.75rem 1rem)
- `$gap`: Gap between items (default: 1rem)
- `$border-radius`: Corner radius (default: 10px 10px 0 0)

**Responsive:** Automatically wraps on mobile

---

### `@mixin surface($radius, $padding, $border, $background, $color)`
What a card, a file row, a menu or a preview is drawn on. The grammar's elements include
it and add only their own layout. `open-coding/_main.scss` imports `_panel.scss` first, so
every element can use it.

```scss
.ocs__card { @include surface(1rem, 1.5rem 1.75rem); }
.ocs__file-preview { @include surface($color: null); } // null leaves a property out
```

**Parameters:**
- `$radius`: Corner radius (default: `$radius-sm`)
- `$padding`: Inner padding (default: none)
- `$border`, `$background`, `$color`: the 1px ring, the fill and the text (default: `$panel-border`, `$panel-bg`, `$panel-text`)

---

### `@mixin overlay-panel`
A surface with a stronger theme-aware border and a soft shadow that lightens
dark themes and darkens light themes. It does not position, show, hide or add
a backdrop to the panel. Override its square corners as needed.

```scss
.my-drawer { @include overlay-panel; }
```

---

### `@mixin accent-tint($amount, $ring)`
The hovered, active or chosen item: the accent mixed into the panel, with an accent ring.

```scss
.ocs__nav-card:hover { @include accent-tint; }               // 10%
.ocs__menu-item:hover { @include accent-tint(16%, null); }   // no ring: the item has no border
```

---

### `@mixin kicker($size, $tracking)`
Small capitals over a title or a group: 700 weight, uppercase, `$tracking` letter spacing
(default 0.08em). Nav card kickers, section titles, stat labels and menu headings use it.

---

### `@mixin status-mark($shape, $tone, $size, $start, $edge)`

A small shape in a status tone that leads a word, such as a signal or a countdown that warns. The
shape (`circle`, `triangle` or `square`) tells the states apart without color, and its edge is
the text color, so the mark meets 3:1 against any surface by itself. Two layers, since a
`clip-path` would cut an outline: `::before` is the edge, `::after` the tone inside it. The
element keeps room at its start for the mark.

```scss
.ocs__signal--soon {
  padding-inline-start: 2.15em;
  @include status-mark(triangle, map-get($status-tones, warn));
}
```

- `$size`: the mark's width and height (default `0.9em`); `$start`: its distance from the start
  edge (default `0.75em`); `$edge`: the edge color (default `var(--pref-text-color)`; an off
  signal passes `var(--field-border)` and the panel as its tone, for an empty ring).

## Modal Mixins (`_modals.scss`)

### `@mixin modal-overlay`
Full-screen modal overlay with dark background.

```scss
#my-modal {
  @include modal-overlay;
}
```

**Provides:**
- Fixed position, full viewport
- Dark background (rgba(0,0,0,0.85))
- z-index: 1000
- Scrollable overflow
- Responsive padding

---

### `@mixin modal-content`
Centered modal content container.

```scss
#my-modal > div {
  @include modal-content;
}
```

**Provides:**
- Max-width: 600px
- Centered with margin: auto
- Border radius: 12px
- Box shadow
- Responsive: Full-width on mobile

---

### `@mixin modal-close-btn`
Styled close button for modals.

```scss
#my-modal .close-btn {
  @include modal-close-btn;
}
```

**Provides:**
- Positioned top-right (28px from edges)
- Font size: 28px (20px on mobile)
- Inherits icon-button styles

---

## Container Mixins (`_container.scss`)

### `@mixin main-container($margin-bottom)`
Top-level wrapper for sections.

```scss
.code-runner-container {
  @include main-container;       // Default: 2rem
  @include main-container(3rem); // Custom
}
```

**Parameters:**
- `$margin-bottom`: Bottom margin (default: 2rem)

---

### `@mixin sub-container($margin-bottom)`
Groups related elements with subtle styling.

```scss
.editor-container {
  @include sub-container;        // Default: 20px
  @include sub-container(15px);  // Custom
}
```

**Parameters:**
- `$margin-bottom`: Bottom margin (default: 20px)

---

### `@mixin inline-container($display, $gap)`
Lightweight container for inline grouping.

```scss
.button-group {
  @include inline-container;              // Defaults: flex, 1rem
  @include inline-container(flex, 0.5rem); // Custom gap
}
```

**Parameters:**
- `$display`: Display type (default: flex)
- `$gap`: Gap between items (default: 1rem)

---

## GameBuilder Layout Mixins (`game-builder.scss`)

### `@mixin three-panel-layout($gap, $padding, $height)`
Creates a three-column builder layout.

```scss
.my-builder {
  @include three-panel-layout;                    // Defaults
  @include three-panel-layout(15px, 10px, 90vh); // Custom
}
```

**Parameters:**
- `$gap`: Space between panels (default: 10px)
- `$padding`: Container padding (default: 10px)
- `$height`: Viewport height (default: 92vh)

**Responsive:** Stacks vertically on mobile

---

### `@mixin asset-panel($flex-basis)`
Left panel for controls and configuration.

```scss
.config-panel {
  @include asset-panel;      // Default: 20%
  @include asset-panel(25%); // Custom width
}
```

**Parameters:**
- `$flex-basis`: Width percentage (default: 20%)

---

### `@mixin main-content-panel`
Flexible panel for primary content.

```scss
.main-panel {
  @include main-content-panel;
}
```

**Responsive:** 600px min-height on mobile

---

### `@mixin glass-panel-effect($bg, $blur, $border-radius)`
Modern glassmorphic panel effect.

```scss
.glass-panel {
  @include glass-panel-effect;                             // Defaults
  @include glass-panel-effect(rgba(0,0,0,0.5), 30px, 8px); // Custom
}
```

**Parameters:**
- `$bg`: Background color (default: rgba(0,0,0,0.3))
- `$blur`: Backdrop blur (default: 20px)
- `$border-radius`: Corner radius (default: 12px)

---

### `@mixin panel-header-bar($padding)`
Consistent header with title and controls.

```scss
.panel-header {
  @include panel-header-bar;       // Default: 16px
  @include panel-header-bar(20px); // Custom
}
```

**Parameters:**
- `$padding`: Inner padding (default: 16px)

---

### `@mixin view-mode-controls`
Container for view toggle buttons.

```scss
.view-controls {
  @include view-mode-controls;
}
```

**Responsive:** Hidden on mobile

---

### `@mixin view-toggle-button`
Individual toggle button for views.

```scss
.view-btn {
  @include view-toggle-button;
  
  &.active {
    // Active state handled automatically
  }
}
```

**Provides:**
- Uppercase text
- Transition effects
- Active state styling

---

### `@mixin code-editor-container`
Dual-layer container for syntax highlighting.

```scss
.editor-container {
  @include code-editor-container;
}
```

---

### `@mixin code-text-layer`
Transparent textarea for code input.

```scss
.code-layer {
  @include code-text-layer;
}
```

**Provides:**
- Monospace font: 'Fira Code', Monaco, Courier
- Font size: 13px
- Line height: 20px
- Padding: 20px

---

### `@mixin code-highlight-layer`
Visual overlay for syntax highlighting.

```scss
.highlight-layer {
  @include code-highlight-layer;
}
```

**Provides:**
- Absolute positioning
- Pointer-events: none
- Same padding as code layer

---

### `@mixin preview-frame`
Container for iframe or canvas preview.

```scss
.game-frame {
  @include preview-frame;
}
```

**Styles:** Auto-sized iframe/canvas children

---

### `@mixin scrollable-form($padding)`
Scrollable area for form inputs.

```scss
.scroll-form {
  @include scrollable-form;       // Default: 15px
  @include scrollable-form(20px); // Custom
}
```

**Parameters:**
- `$padding`: Inner padding (default: 15px)

---

### `@mixin form-section-group($padding, $margin-bottom)`
Grouped section for related fields.

```scss
.asset-group {
  @include form-section-group;                  // Defaults
  @include form-section-group(20px, 20px);     // Custom
}
```

**Parameters:**
- `$padding`: Inner padding (default: 14px)
- `$margin-bottom`: Bottom margin (default: 15px)

---

### `@mixin section-group-title`
Title header for form sections.

```scss
.group-title {
  @include section-group-title;
}
```

**Provides:**
- Font size: 0.8em
- Bold weight
- Flexbox with space-between

---

### `@mixin icon-button-tooltip($size)`
Icon button with hover tooltip support.

```scss
.icon-btn {
  @include icon-button-tooltip;       // Default: 32px
  @include icon-button-tooltip(40px); // Custom
}
```

**Parameters:**
- `$size`: Button size (default: 32px)

**Usage:** Add `data-tooltip="Text"` attribute

---

## Screen Mixins (`_screen.scss`)

### `@mixin screen-type($role)`

The room scale for `ocs__screen` pages a room reads from across the room: one of six roles,
`figure`, `title`, `lead`, `caption`, `row` or `meta` (192, 88, 64, 56, 48 and 32px on a 1080p
TV). Sets the size, weight, line height and tracking. The size grows with whichever of the
window's height or width is smaller, between a phone floor and the TV size, and both ends follow
the text size picked in preferences.

```scss
.ocs__screen .ocs__readout-item > dd {
  @include screen-type(lead);
}
```

An unknown role stops the build with the list of roles.

### `@mixin screen-type-preview($role)`

The same six roles at the TV's proportions of a preview's width, for a 16:9 picture of a TV drawn
inside a page (`ocs__screen--preview`, the broadcast console's preview). The size is the role's
1080p size over the reference width in `cqw`, so the preview's figure must be an inline-size
container; there is no phone floor, since the preview is a picture of the TV.

```scss
.ocs__screen--preview .ocs__takeover-bar {
  @include screen-type-preview(row);
}
```

An unknown role stops the build with the list of roles.

### `@mixin screen-focus`

A focus ring a room can see: as thick as the text is large (0.12em), never under 2px, in the
accent.

## Motion Mixins (`_motion.scss`)

The motion grammar's building blocks, from the tokens in `_variables.scss`. See the Motion
section of the [grammar README](../README.md).

### `@mixin motion-reduce`

The rules for people who asked their system for less motion: fades and color changes stay,
travel goes.

### `@mixin motion-hover`

A hover look for a mouse or trackpad only (`(hover: hover) and (pointer: fine)`): a phone taps,
and a tap would leave the hover stuck. The content applies to `&:hover`.

### `@mixin motion-full`

Motion only full-motion devices get: not lite (`html[data-motion="lite"]`, which the kit sets on
TV sticks and old Chromebooks) and not when reduced motion is asked for.

### `@mixin motion-press($scale)`

A pressed control gives a little: `scale` 0.97 over 120ms (`$ease-out`), with its colors easing
over 150ms. Under reduced motion it dims instead. Only `elements/buttons/press.scss` includes it,
for buttons in calls and screens and `ocs__btn--press`.

- `$scale`: how far a press gives (default `var(--ocs-press-scale)`, 1 under reduced motion)

### `@mixin motion-enter($rise, $duration)`

An element rises into place and fades up when it first appears (`@starting-style`).

- `$rise`: how far it rises (default `var(--ocs-rise)`, 0 under reduced motion, so it only fades)
- `$duration`: how long (default `$transition-base`)

### `@mixin motion-leave($duration)`

An element the kit is about to remove (`data-leaving`) fades and settles back to 0.98, and takes
no clicks on its way out; under reduced motion it only fades.

- `$duration`: how long (default `$transition-fast`)

### `@mixin motion-change($max)`

A value that just changed (`data-changed`, for one beat): on a page it rises in; in an
`ocs__screen` it flips down like a departure board's flap, siblings one step apart. A lite TV
flips too (one flip, never a shuffle); under reduced motion it only fades. The move fills
backwards only, so once it is done nothing is left animating, even before the kit clears
`data-changed`. `--ocs-delay` on the value or an ancestor (default `0ms`) holds every step back
that long, for a value that turns over a beat after something else moves.

- `$max`: siblings that get their own step before the rest start together (default 4)

### `@mixin motion-stagger($step, $max, $property, $offset)`

Siblings start one step after another: `sibling-index()` where the browser has it, `nth-child`
rules up to `$max` elsewhere.

- `$step`: the step (default `$motion-stagger`, 40ms)
- `$max`: siblings that get their own step (default 12)
- `$property`: `transition-delay` or `animation-delay` (default `transition-delay`)
- `$offset`: a wait before the first step that every step adds to, such as
  `var(--ocs-delay, 0ms)` (default none)

### `@mixin motion-flap-cell`

A cell that turns over like a departure board's flap: it hinges on its top edge and hides its
back, so `ocs-flap-in` and `ocs-flap-out` look like a card turning.

### `@mixin motion-land($duration, $settle, $layer)`

A new row lands: with `data-fresh="landing"` it wipes in from its start edge; while `data-fresh`
is set it keeps a 12% accent tint, which settles back when the kit removes it. The wipe fills
backwards only, so a landed row keeps no clip (a focus ring stays whole). Rows that land together
start `$motion-stagger` apart in the order the kit numbers them with `--ocs-stagger-index` (0, 1,
2...); a row with no index lands at once, wherever it sits.

- `$duration`: the wipe (default `$motion-land`, 320ms)
- `$settle`: the tint fading back (default `$motion-fresh`, 1.2s)
- `$layer`: `true` draws the tint on the row's `::after` (the row becomes `position: relative`)
  and fades it out, for a row whose own colour changes on another beat, such as a board's now row:
  a transition takes the timing of the state the row arrives in, and both end on the plain row
  (default `false`, the row's own background)

## Variable Reference

### Panel Colors
```scss
$panel-bg: var(--panel);
$panel-text: var(--pref-text-color);
$panel-border: var(--ui-border);
$panel-accent: var(--pref-accent-color);
$panel-bg-primary: var(--pref-bg-color);
$panel-bg-hover: var(--panel-mid);
```

### Font Stacks
```scss
$mono-font: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
```

### Background Colors (from root-color-map.scss)
```scss
$bg-0: #000;
$bg-1: #1F2020;
$bg-2: #1F1F1F;
$bg-3: #2A2D2D;
```

---

## CSS Custom Properties (Theme System)

All mixins automatically use these CSS custom properties when available:

### Colors
- `--pref-bg-color` - Background color
- `--pref-text-color` - Text color
- `--pref-accent-color` - Accent/highlight
- `--pref-selection-color` - Selection highlight
- `--panel` - Panel background
- `--panel-mid` - Panel mid-tone
- `--ui-bg` - UI element background
- `--ui-border` - UI borders
- `--text-muted` - Muted text
- `--background` - Page background

### Typography
- `--pref-font-family` - Font family
- `--pref-font-size` - Font size

---

## Quick Start Examples

### Simple Button
```scss
.my-btn {
  @include text-button;
  background: var(--pref-accent-color);
}
```

### Panel with Header
```scss
.my-panel {
  @include glass-panel-effect;
  
  .header {
    @include panel-header-bar;
  }
  
  .content {
    @include scrollable-form;
  }
}
```

### Three-Panel Builder
```scss
.my-builder {
  @include three-panel-layout;
  
  .left {
    @include asset-panel(30%);
  }
  
  .main {
    @include main-content-panel;
  }
}
```

### Modal Dialog
```scss
#my-modal {
  @include modal-overlay;
  
  > div {
    @include modal-content;
  }
  
  .close {
    @include modal-close-btn;
  }
}
```

---

## Import Guide

```scss
// Import individual mixin files
@import "mixins/buttons";
@import "mixins/panel";
@import "mixins/modals";
@import "mixins/container";

// Import full GameBuilder system (includes above)
@import "game-builder";

// Use mixins
.my-component {
  @include text-button;
  @include info-panel;
}
```

---

## Documentation Files

- **`_buttons.scss`** - Button patterns and controls
- **`_panel.scss`** - Panel and content containers
- **`_modals.scss`** - Modal overlays and dialogs
- **`_container.scss`** - Layout containers
- **`game-builder.scss`** - Three-panel builder system
- **`BUILDER_PATTERN_GUIDE.md`** - Comprehensive usage guide
- **`BEFORE_AFTER_COMPARISON.md`** - Visual examples

---

**Last Updated**: February 2026  
**Maintained by**: Open Coding Society  
**Purpose**: Reusable SCSS patterns for OCS interfaces
