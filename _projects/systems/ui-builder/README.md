# UI Builder

The UI Builder lets a student build a page on this site from parts instead of HTML: page
headers, cards, numbers, tables and link cards from the shared `ocs__` grammar, live
communication blocks (group chat, announcements, message us, team members, class calendar,
kanban board, visitor feedback) and project blocks (data from your own API, your app). A CSP
team can put its project, its board, its chat and its live Flask data on one page, publish it
for the class, and have a teacher approve it for everyone on showcase night.

**Build with AI** makes a first page in five short steps: what you're making (Night at the Museum, a
Java Spring project, a team teach...), what it's about, a look, a color and what goes on it. Your own page
is drawn beside the steps and changes with every answer. The AI then writes it, and you edit it like any
other page. See
[Build with AI](docs/ARCHITECTURE.md#build-with-ai).

See [UI Builder architecture](docs/ARCHITECTURE.md) for how it fits together, the safety rules,
the backend routes and the tests.

## Flask only or Flask + Spring

`spring` in `_config.yml` decides, as for Profile and login. Each page reads it once, as
`config.js` `springEnabled`, and picks where pages are kept:

- `spring: false` (OCS for Business): pages save in the browser and are shared as a page file
  or JSON. Blocks that need Spring are turned off in the block menu: group chat, team members,
  message us, class announcements, class calendar and visitor feedback. Feedback posts go to
  Flask, but they are filed under the page's published address, and only Spring publishes.
- `spring: true` (OCS for Education, this site): pages save to Spring's `mvc/uibuilder`, team
  members edit together, and published pages show at `/ui-builder/view/?page=<address>` and in
  `/ui-builder/gallery/`.

Sites without Courses or Messages can also set `courses_enabled: false` and
`messages_enabled: false`. Their blocks and incompatible templates are hidden; existing
pages retain the block data and display an unavailable notice instead of loading them.

## Try it

1. Run Spring (`./mvnw spring-boot:run`, ports 8585 and 8589) with the local cookie settings in
   its `.env` (`jwt.cookie.secure=false`, `jwt.cookie.same-site=Lax`).
2. Build this site with a full `make` and open it on `http://localhost:4500` (or 4600):
   `localhost`, not `127.0.0.1`, because the local login cookie is for the host name. The
   UI Builder is registered without `:dev` (it has many files), so `make dev` leaves it out.
3. Sign in, open `/ui-builder/`, pick a template (try **Flask API starter**), press
   **Test connection** in "Data from your API", then **Publish**.
4. On the start screen, pick what you're making under **Build with AI**, go through the steps and press
   **Build my page**. It needs your own Gemini or Groq key (**Profile > AI connections**) or `AI_HOUSE_API_KEY` in Spring's
   `.env` for OCS Intelligence. While that AI is off, a small daily share of the school's `GROQ_API_KEY` writes. Its
   `GEMINI_API_KEY` is never used for it.
   With neither, the steps say the AI is off and open the page in the editor for you to write.
   A Flask-only site doesn't show it.
5. Press **Code** in the editor's bar to see the page's HTML, block by block, and **Preview** to
   go back.

## Files

| Source | Published to | What it is |
|---|---|---|
| `data/ui_builder.yml` | `_data/ui_builder.yml` | the registry: blocks, fields, limits, templates, every string |
| `data/ui_builder_school.yml` | `_data/ui_builder_school.yml` | the school pack: courses, announcements and calendar blocks, CSP templates |
| `data/ui_builder_editor.yml` | `_data/ui_builder_editor.yml` | the editor's strings |
| `data/ui_builder_ai.yml` | `_data/ui_builder_ai.yml` | Build with AI: what the AI is told, its limits and the example page |
| `data/ui_builder_kinds.yml` | `_data/ui_builder_kinds.yml` | Build with AI's steps: the kinds of page OCS students make, their questions, the parts a page can have, the tools each class uses and what each color says |
| `pages/*.md` | `navigation/projects/ui-builder/` | the editor, canvas, viewer and gallery pages |
| `layouts/ui-builder-canvas.html` | `_layouts/` | the canvas frame: the site's styles and theme, nothing else from the site head |
| `_includes/ui_builder_data.html` | `_includes/projects/ui-builder/` | the registry and widget data as JSON scripts |
| `js/*.js` | `assets/js/projects/ui-builder/` | the modules (the next table) |
| `sass/` | `_sass/projects/ui-builder/` | the editor and canvas chrome, scoped under `.ui-builder` and `.ui-builder-canvas`, plus two rules for published pages and the gallery: one keeps their titles visible, one fits the grammar's badge into the viewer's bar |
| `docs/ARCHITECTURE.md` | `/systems/ui-builder/architecture/` | how it works |

The modules, by job:

| Modules | Job |
|---|---|
| `editor-*.js` | the editor at `/ui-builder/`. `editor-app.js` starts it and opens the start screen or a page; the others are the start screen, the editing shell, the outline, the inspector and its fields, the block menu, the dialogs, the shortcuts and saving |
| `canvas.js`, `canvas-bridge.js`, `canvas-text-edit.js` | the preview inside the editor: the page drawn in its iframe, the editor's side of the connection, and text edited in place by double-clicking it |
| `editor-code.js`, `pretty-html.js` | the code view in the preview's place: the page-file HTML block by block, indented and colored like lesson code, with what each block's markup does and the `ocs__` classes it uses |
| `editor-ai*.js` | Build with AI on screen: `editor-ai-composer.js` is the frame around the steps (`-kind`, `-about`, `-look`, `-color`, `-parts`), `-preview` the page beside them, `-themes` that page in other themes, `-wash` the color that spreads over the card; then the progress while it writes, `-off` the note when no AI can write, the "Finish your page" list and the Change with AI dialog |
| `page-ai.js`, `spring-page-ai.js`, `ai-writers.js` | asking for a page: `PageAi` knows the steps, `SpringPageAi` how to ask Spring, and `AiWriters` whether the person's own key or OCS Intelligence writes it |
| `ai-choices.js`, `ai-kinds.js`, `ai-sample.js` | what was picked and typed so far, the kinds and parts there are, and the page made from them before the AI has written a word, which is also the one that opens when no AI can write |
| `page-looks.js`, `section-style.js`, `editor-style.js` | a page's look: its color, backdrop, motion and section styles in one click, in the steps and in Page settings |
| `ai-*.js`, `github-project.js` | what the AI is told, and turning its answer into a page that is checked like an imported one |
| `page-store.js`, `spring-page-store.js`, `draft-store.js` | the stores: pages kept in this browser or in Spring, and the crash copy of the page being edited |
| `render.js`, `vnode.js`, `rich-content.js` | turning a page into `ocs__` markup through an allowlist (a fixed list of allowed tags and attributes) |
| `blocks-content.js`, `blocks-live.js`, `blocks-project.js` | each block's markup, the live blocks, and Data from your API with the click-to-load video and app cards |
| `blocks-runner.js` | the code runner block on a published page: `CodeRunnerBlock` swaps its code text for the site's code runner |
| `viewer.js` | one page at `/ui-builder/view/` |
| `gallery.js` | the published pages at `/ui-builder/gallery/` |
| the rest | pure helpers, tested with Node: the registry, the page model and its rules, reading rich text as Spring's jsoup does, the address rules, undo history, autosave, reading API data and the page-file export |

Edit the sources here, never the published copies. The modules import each other only with
`./`; each page imports `config.js`, `rich-text.js` and the other systems' modules with
`{{ site.baseurl }}` and passes them in.

## Other systems it uses

| System | What the UI Builder calls |
|---|---|
| Messages | `conversation-embed.js` `mountGroupChat` (group chat, and class announcements read-only); `messages-model.js` `isClassGroup` / `isCourseChannel` |
| Courses | `calendar-card.js` `createCalendarCardSection` / `mountCalendarCard`, `ocs_calendar_card.html template=true`, `ocs_calendar_card_data.html`; `calendar-model.js` `extractEventMarkers` (events in announcements) |
| Kanban (root) | `kanban-board.js` `createKanbanSection` / `mountKanbanBoard` / `parseBoardUrl`, `ocs_kanban_board.html template=true`, `ocs_kanban_board_data.html` |
| Flask microblog | `microblog.js` `createPost` to post feedback; Flask's public `GET /api/microblog/page/<key>` to read it, through `microblog-topic.js` `MicroblogTopic.latest` (with `firstName`, `timeOf` and `timeLabel` to show each post) |
| AI in Spring | `/api/ui-builder/ai` for who would write the page and `/api/ui-builder/ai/answers` to have it written; Flask's `GET /api/id` for a first name, GitHub name and classes |
| Chat rich text | `rich-text.js` `createRichComposer({enterKey: 'newline'})`, `renderRichMessage` |
| Grammar | `ocs__split--aside-end`, `ocs__embed` and `ocs__band` (added for this system) |

## A page presents a project; it isn't the project

A builder page shows a team's work. It is not their CPT program: the College Board doesn't
count builder output as a student-developed procedure. "Show code" in "Data from your API"
gives `fetch` code that reads the same items the block reads, with a comment saying the UI
Builder generated it, so a student who reuses it can say so. When no list is picked, the code
finds the list the way the block does, so it works before Test connection too.

## Tests

```bash
node --test _projects/systems/ui-builder/tests/*.test.mjs
bundle exec ruby scripts/test_ui_builder.rb
node --test tests/ui_builder.test.mjs
```

The last one runs the same Node tests from the site's `tests/` folder. It imports the test
files one by one, so a new test file is added there too.
