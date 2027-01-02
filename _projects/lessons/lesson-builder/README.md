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
repo's `main` on GitHub), and shows each cell's text with what students will see under it (stacked, so wide runner output
can't squeeze the text box; output uses the runner includes' own `.output-content` / `.ui-output`
markup, so it wraps and scrolls as on the lesson page). OCS grammar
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
  `HtmlExecutor` from `assets/js/projects/runners/`, so a runner runs here as it will on the page:
  Python and JavaScript through Flask, Java through Spring.

### Open and save on GitHub

On a site with Spring, the GitHub card opens a lesson from the student's fork of pages, saves it
back, and links to GitHub's page for a pull request. Spring's `/api/lesson-files` does the GitHub
calls with the token the student saved in Profile (GitHub Gist connection), so the browser never
holds it. That token also needs Contents: Read and write on the fork (classic: `public_repo`).

- `js/lesson-github.js`: the client for `/api/lesson-files`, which lessons it may touch
  (`.ipynb`/`.md` in a project's `notebooks/` or `docs/`, the same rule as Spring's
  `LessonFileRules`), new file paths, and the pull request link. Pure apart from the fetch.
- `js/lesson-github-panel.js`: the card. Where the open lesson lives (owner, repo, branch, path
  and the revision it was opened at) is kept with the draft. A save sends that revision, so a
  file that changed on GitHub since is never overwritten: the card offers to open GitHub's version
  or save as a new file, and checks again when a remembered lesson is reopened. A new file
  warns when its name is taken on the branch. A `.md` lesson is saved as a new notebook.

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
