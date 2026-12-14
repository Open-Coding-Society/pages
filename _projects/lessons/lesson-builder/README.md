# Lesson Builder

Templates and a guide for building lessons with code runners that the AI grader can score.
This is the Lesson Building step that follows Wayfinding.

## Source layout

- `index.md` is the guide, published at `/lesson-builder/`. It covers the parts of a lesson,
  the runner markers, the `code` and `link` submission types, the AI grader's weighted hacks,
  OCS Sass styling, and a pre-PR checklist.
- `notebooks/` holds the templates, each published as a preview:
  - `2026-12-11-template-lesson-sections.ipynb` at `/lesson-builder/templates/sections/`: every
    section with a one-line ✏️ prompt and a working runner in each place, and no sample lesson to
    delete. Its runner ids start with `starter-`, which authors change to their topic.
  - `2026-12-01-template-javascript-lesson.ipynb` at `/lesson-builder/templates/javascript/`:
    code runners, an MCQ, a homework hack with PASS checks and a reflection, turned in as one Gist.
  - `2026-12-01-template-frontend-lesson.ipynb` at `/lesson-builder/templates/frontend/`:
    HTML runners built from `ocs__` classes, turned in as one Gist.

## The lesson form (`/lesson-builder/new/`)

`pages/new.html` is a form that writes a lesson notebook. It is OCS grammar only (no page
stylesheet), and it keeps everything in the browser: the draft in `localStorage`, the notebook as
a download.

- `js/lesson-spec.js`: the lesson spec the form edits (defaults, starter code per language,
  permalink and language switching). Pure.
- `js/lesson-notebook.js`: spec to notebook. Writes the front matter, the runner markers the
  converter reads, `Hack #N (Weight: N%)` headings for weighted hacks only, and the spec itself in
  `metadata.lesson_builder`, so the form can reopen the notebook. Pure.
- `js/lesson-checks.js`: what the form shows beside the lesson. Errors (the notebook would break
  or grade wrong) disable the download; tips coach the lesson (an opening question, predict-first
  examples, three ideas, a tech talk under 120 words). Pure.
- `js/lesson-sample.js`: a finished sample, a predict-first Anatomy of a Class, that passes every check.
- `js/lesson-form.js`: binds the page to those modules.

## The lesson editor (`/lesson-builder/edit/`)

`pages/edit.html` opens a `.ipynb` or `.md` lesson, or the sections starter (fetched from this
repo's `main` on GitHub), and shows each cell's text beside what students will see. OCS grammar
only, no page stylesheet; nothing is uploaded (the draft is kept in `localStorage` under
`ocs-lesson-editor-draft`, and the notebook is a download).

- `js/lesson-editor-model.js`: adding, moving, removing and editing cells, new cells that are
  already working runners, runner code cleaned as the converter's `clean_code` does, and MCQ
  questions checked with the converter's rules and wording. Pure.
- `js/lesson-markdown.js`: text cells as plain data (blocks and inline spans). Pure.
- `js/lesson-preview.js`: draws a cell's preview with text nodes only, so an opened file can't
  run HTML. A code runner's Run button calls the `runCode` the page passes in.
- `js/lesson-editor.js`: binds the page. Typing redraws only that cell's preview, so the box
  keeps its focus.
- The page's script passes `runCode`, which uses the site's own `CodeExecutor` and
  `HtmlExecutor` from `assets/js/pages/runners/`, so a runner runs here as it will on the page:
  Python and JavaScript through Flask, Java through Spring.

### AI help

Under each text, code, reflection and MCQ cell, **Ask AI** takes a request ("make it shorter",
"add a popcorn hack") and shows the AI's version of the cell beside its own preview, with
**Use it** and **Discard**. **Review my lesson** in the side column sends every cell and shows
at most six changes, most important first.

- `js/lesson-ai.js` (pure) writes the requests: the lesson's title and language, the cell's
  section and kind, and the converter's rules for that kind (marker lines, `##` not `#`, `~~~`
  fences, the Java runner's banned words). It refuses a reply that would change what the cell
  is or its language, or an MCQ that would stop the build, so a reply can't break the page.
- The page passes `askAi`, which calls Flask's `/api/gemini` through
  `assets/js/api/gemini.js`. On the live site the endpoint needs a logged-in user; a failed
  request tells the author to log in, wait, or try again (`aiErrorMessage`).
- The lesson text goes to Google's Gemini, and the card says to leave out student names.

## Notebook cells (`js/lesson-cells.js`)

The start of the notebook editor: it opens any lesson, not only ones the form made. Pure.

- `readNotebook` / `writeNotebook`: an `.ipynb` file as a list of cells and back. Every field
  of the file is kept, so a lesson opened and saved without edits is the same notebook. A test
  opens every notebook in the repo and checks this.
- `classifyCell`: what a cell becomes on the page (code, reflection, MCQ, UI, game or
  pseudocode runner, front matter, markdown), read with the same markers and language rules as
  `scripts/convert_notebooks.py`.
- `readMarkdown`: a `.md` lesson as cells. Front matter becomes the first cell, each `##` heading
  starts a cell, fenced code with a runner marker becomes a code cell, reflection and MCQ markers
  get their own cells, and other fenced code stays in its section with `~~~` fences.
  `readLessonFile` picks the reader by file name.
- `frontMatterFields` / `setFrontMatterField`, and `sectionsOf` for the outline.

Things the checks guard against:

- The converter writes front matter back as `key: value` without quotes, so a title, description
  or author with `: `, `#` or a leading YAML character would break the published page.
- A `|` in runner text starts the runner's options, and `-->` ends a comment marker.
- The Java runner starts at `public class Main` and refuses words such as File, Thread and sleep,
  even in comments.
- The AI grader needs at least two weighted hacks, weights that add to 100, and reads the first
  600 characters of each hack's instructions.

Tests: `node --test _projects/lessons/lesson-builder/tests/*.test.mjs`,
`venv/bin/python -m unittest tests.test_lesson_builder_import` (the imported Markdown fixture,
`tests/fixtures/lesson-builder/imported-lesson.ipynb`, through the real converter),
`venv/bin/python -m unittest tests.test_lesson_sections_starter` (the sections starter's sections,
runners and hack headings after conversion), and
`venv/bin/python -m unittest tests.test_lesson_builder_notebook`, which runs the sample's notebook
(`tests/fixtures/lesson-builder/anatomy-of-a-class.ipynb`) through the real converter. After a
deliberate change to the notebook, rewrite the fixture with `UPDATE_FIXTURES=1` on the node test.

## Why the templates stay out of catalogs and assignments

The templates have `hide: true` and `lesson_status: draft`, so the blog lists and the topics
catalog skip them. They also have `assignment: false`, so merging them never creates an assignment.
The Start here box in each template tells authors which of these to change in their copy.

## Build

```bash
make -C _projects/lessons/lesson-builder build
```

The project Makefile (copied from `_projects/_template/`) publishes `index.md` and converts the
notebooks with `scripts/convert_notebooks.py`.
