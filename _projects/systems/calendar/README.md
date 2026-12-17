# Calendar System

A comprehensive calendar management system for the Open Coding Society platform, providing event scheduling, issue tracking, CS Pathway task management, and threaded discussions.

## Overview

The Calendar System is a full-featured dashboard that integrates:
- **FullCalendar** for visual event management
- **Event Management** with priority levels, groups, and breaks
- **Issue Tracking** with kanban boards and list views
- **CS Pathway Tasks** synced from user gameplay progress
- **Threaded Discussions** for issue comments and replies

## Architecture

### Source Structure

```
_projects/systems/calendar/
├── README.md                   # This file
├── Makefile                    # Build and deploy configuration (auto-generated)
├── index.md                    # Main calendar page
├── js/                         # JavaScript modules
│   ├── CalendarData.js        # School calendar data + date utilities
│   ├── EventBuilder.js        # Event construction helpers
│   ├── CalendarApi.js         # Backend API communication
│   ├── CalendarUI.js          # DOM rendering + modals
│   ├── calendar.js            # Main orchestrator
│   └── CalendarTests.js       # Test suite
├── sass/                      # Stylesheets
│   └── main.scss             # Calendar styles (theme-aware)
└── docs/                      # Documentation
    └── ARCHITECTURE.md       # Detailed module documentation
```

### Distribution

When built via `make build`, files are copied to:
- **JavaScript**: `assets/js/projects/calendar/` (first)
- **SASS**: `_sass/projects/calendar/` (second)
- **CSS**: `assets/css/projects/calendar/` (third)
- **Page**: `navigation/projects/calendar/index.md`

Registered projects are published before Jekyll starts, so the page can be detected by the home card.

**Note**: All distribution files are in `.gitignore` and regenerated during builds.

### Load Order

The calendar JavaScript modules are loaded via `_includes/calendar.html` in this order:

1. `CalendarData.js` — School calendar data + date utilities
2. `EventBuilder.js` — Event construction helpers
3. `CalendarApi.js` — Backend communication + error types
4. `CalendarUI.js` — DOM rendering + modals
5. `calendar.js` — Main orchestrator

### Interface Layer

**`_includes/calendar.html` is NOT part of this project:**
- It's the **interface layer** between sprint pages and the calendar system
- Source lives in [courses/_includes/calendar.html](../courses/_includes/calendar.html);
  the courses manifest publishes it to `_includes/calendar.html`
- Used by `_layouts/sprint.html` to provide "Sync to Calendar" UI
- Loads deployed calendar JS modules from `assets/js/projects/calendar/`
- **Belongs to the courses/sprint system** - it's a consumer of this calendar API

**Architecture Flow:**
```
Sprint Pages (_layouts/sprint.html)
  ↓
Interface Layer (_includes/calendar.html)
  ↓
Calendar System (this project)
  ├─ JS Modules (assets/js/projects/calendar/)
  ├─ Styles (_sass/projects/calendar/)
  └─ Backend API (Spring Boot)
```

For detailed module documentation, see [ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Features

### Event Management
- Create, edit, and delete calendar events
- Priority levels (P0-P3) with visual indicators
- Group assignment and filtering
  - The event modal's Group box lists the user's own groups, then the other groups `GET /api/groups` returns, told apart by id (`CalendarGroups.unlisted`), so two groups with one name each get an option; reopening an event picks the one whose group has the event's saved course (`CalendarGroups.optionForEvent`), so saving an edit keeps that course
  - An event saves its group's course as `period`, found by the group's id (by its exact name for a Group box option without one): from the user's own groups, then from the groups `GET /api/groups` returns ([CalendarGroups.js](js/CalendarGroups.js)), so a group the user isn't in, such as the class a call picks, keeps its course
  - Coming up on a course home filters only by course: an event shows on its course's home, and a new event for a group with no course (such as "Demo Team — Period 1") shows on every course home (an edit saves it as `Personal`, which no course home shows)
  - Test: `node --test tests/calendar_groups.test.mjs` (it also reads the page's `index.md` to check its group wiring: each option's group id, Save's group id, the launch and reopen picks and `everyGroup`)
- Break day management
- Recurring event support
- Linked docs: an event's **Linked Doc** field picks a site doc (from the Topics catalog, `site.data.topics_catalog`) or takes any web link
  - Spring's `CalendarEvent` has no doc column, so the link is the description's last line, `Linked doc: <url>` ([CalendarDocLinks.js](js/CalendarDocLinks.js)); sprint-synced lesson URLs in a description count as the linked doc
  - Every doc page (Blogs `post.html`) has an **Add to Calendar** button that opens `/calendar?doc=<url>&title=<title>` with the Add New Event modal filled in
  - A teacher's **Add to calendar** in a group's or a course's call (this system's call panel, below) sends the call's link the same way, such as `/calls/?course=CSA`, so a doc's query string is part of its address
  - A link can also send the event's group, as a call does with its class: `&groupId=<group id>` for a group's call, or `&group=<exact group name>` for a course's call, its class group. The Group box picks that group by id or exact name when it lists it (the box lists the user's own groups, then the other groups `GET /api/groups` returns) and otherwise stays on -- Select Group -- (`pickLaunchGroup`). A doc page sends no group
  - The call panel is this system's own: `data/call_panels/add-to-calendar.yml` puts **Add to calendar** in the Tools tab of a
    group's or a course's call for its moderators, and `js/panel-add-to-calendar.js` (`AddToCalendarPanel`) opens this page
    in a new tab, with the address the calls kit's `CallLink.forCalendar` makes (loaded by the site's address, never with
    `../`). A DM's call has no calendar event, so it has no panel. Test: `node --test _projects/systems/calendar/tests/panel_add_to_calendar.test.mjs`
  - **Open the room**: an event of a group the viewer is in, or of a class group (CSSE, CSP, CSA, CSH), shows **Open the room**
    in its details, linking the room's call (`js/CalendarRoomLink.js` picks the room, the calls kit's `CallLink` makes the
    link). Two of the viewer's groups with one name: the one whose course is the event's period. Only where calls are on
    (`site.spring != false` and `site.calls.enabled`); elsewhere the page loads neither module. Spring still decides who may
    join. Test: `node --test _projects/systems/calendar/tests/room_link.test.mjs`
  - Edits always send a `period` (the backend requires one); events with no course are saved as `Personal`, which the calendar treats as no course
  - Test: `node --test tests/calendar_doc_links.test.mjs`
- Ticker alerts: an event's **Ticker alert** field sets how many days before its date the course home's calendar ticker starts showing it (0 means only on the day; blank means the ticker's default, `calendar_ticker` in `_config.yml`)
  - Like the linked doc, it is a description line, `Alert: 14 days before`, just before the `Linked doc:` line ([CalendarAlerts.js](js/CalendarAlerts.js)); the event window shows it as its own field and keeps it out of the description text
  - The box takes 0 to `alert_limit_days` (the ticker looks no further ahead for alerts); a break's window has no alert field, since breaks never show on the ticker
  - Test: `node --test tests/calendar_alerts.test.mjs`
- Safe event text: any signed-in account can save an event, so the page never puts its text in as raw HTML
  - Descriptions go through DOMPurify; if DOMPurify didn't load, they're escaped instead
  - Saving reads the editor back through `CalendarSafeHtml.editorHtml`, so without DOMPurify a description is saved exactly as it was, not as escaped text
  - Titles, names and group labels on the grid, in the CS Pathway list and in the Issues list and board are escaped (Spring sends back an unknown group value as its label)
  - Both go through [CalendarSafeHtml.js](js/CalendarSafeHtml.js); a new spot that writes an event value into HTML uses it too
  - Test: `node --test tests/calendar_safe_html.test.mjs`

### Issue Tracking
- GitHub-style issue creation and management
- Status tracking (open, in-progress, blocked, done)
- Priority assignment
- Tag-based organization
- Kanban board view
- List view with filtering
- Markdown support in descriptions
- Event linking

### CS Pathway Integration
- Auto-sync tasks from CS Pathway game
- Individual user timeline
- Task progress tracking
- Calendar integration for deadlines

### Discussion Threads
- Nested reply system for issues
- Real-time comment updates
- Markdown formatting
- Author attribution
- Timestamp tracking

## Theme System

The calendar uses CSS custom properties from `user-preferences.js` for theme consistency:

- `--pref-bg-color`, `--pref-text-color`
- `--pref-font-family`, `--pref-font-size`
- `--pref-accent-color`, `--pref-selection-color`
- `--panel`, `--panel-mid`, `--bg-0` through `--bg-3`
- `--text`, `--text-strong`, `--text-muted`
- `--accent`, `--ui-border`

Priority colors also use CSS custom properties:
- `--priority-p0` (Critical - Red)
- `--priority-p1` (High - Orange)
- `--priority-p2` (Medium - Yellow)
- `--priority-p3` (Low - Green)

## Development

### Building

```bash
# First-time setup: generate Makefiles for all registered projects
make generate-makefiles

# Build calendar project (from workspace root)
make -C _projects/systems/calendar build

# Or build all registered projects
make build-registered-projects

# Watch for changes (auto-rebuild)
make -C _projects/systems/calendar watch

# Clean distribution files (removes page and assets)
make -C _projects/systems/calendar clean
```

**Note**: 
- Direct project builds (`make -C _projects/systems/calendar build`) require the Makefile to exist
- `make dev` automatically generates Makefiles for all dev projects, so manual generation is only needed for standalone builds
- Project pages deploy to `_posts/projects/` directory (not version controlled)
- Jekyll watches `_posts/` and automatically triggers incremental rebuilds when pages change
- The page is copied LAST in the build chain to ensure all JS/CSS assets are ready first

### Dev Mode Control

Add `:dev` suffix in `_projects/.makeprojects` to control dev mode behavior:

**With `:dev`** (`systems/calendar:dev`):
- Auto-builds during `make dev`
- Auto-rebuilds on file changes
- Calendar available at `/calendar`

**Without `:dev`** (`systems/calendar`):
- Only builds during `make build` or explicit project build
- Calendar page NOT present during `make dev`
- Use for production-only features or when developing other systems

### Testing

The `CalendarTests.js` file contains comprehensive test suites for all calendar modules. Run tests by loading the test page or including the test script.

### Adding Features

## Page Deployment

The calendar page is deployed to `/calendar` via:
1. **Source**: `_projects/systems/calendar/index.md`
2. **Build**: The project publisher copies it to `navigation/projects/calendar/index.md`.
3. **Jekyll**: Builds the page with the `opencsplus` layout.

The old `/student/calendar` and `/student/calendar/v2` addresses redirect to
`/calendar`, preserving query parameters and fragments when JavaScript is enabled.
The home page's Calendar card appears only when the project is published.

The page requires:
- `permalink: /calendar` for the URL path
- `tailwind: true` for utility classes
- `active_tab: calendar` for sidebar highlighting
- Scripts loaded via `_includes/calendar.html`

## Backend Integration

The calendar communicates with the Spring Boot backend at:
- **Events**: `/api/calendar/events`
- **Issues**: `/api/Comment/issue`
- **Threads**: `/api/Comment/reply`
- **Groups**: `/api/Group`

All API calls use the `fetchOptions` configuration from `/assets/js/api/config.js` for authentication and CORS handling.

## Page Integration

The calendar is used on:
- `/calendar` (main calendar page)
- Embedded in other dashboards via `_includes/calendar.html`

The page uses the `opencsplus` layout and requires:
- `tailwind: true` for utility classes
- `active_tab: calendar` for sidebar highlighting

## Contributing

When modifying the calendar system:
1. Edit source files in `_projects/systems/calendar/`
2. Run `make build` to distribute changes
3. Test thoroughly across all tabs (Calendar, CS Pathway, Issues, Threads)
4. Ensure theme compatibility (test dark/light/sepia modes)
5. Update this README if adding new features

## Related Files

- **Layo Source**: `_projects/systems/calendar/calendar.md`
- **Page Build**: `navigation/calendar.md` (generated).html`
- **Include**: `_includes/calendar.html`
- **Page**: `navigation/calendar.md`
- **SASS Import**: `_sass/open-coding/_main.scss`
- **School Calendar Data**: `_data/school_calendar.yml`
