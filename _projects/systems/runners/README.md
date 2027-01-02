# Runners

Runners put interactive exercises in a lesson. Use the same runner in a
standalone post, a course document or a notebook converted to Markdown.
For how the system is built and where students' work goes, see
[Runners architecture](docs/ARCHITECTURE.md).

## Choosing a runner

| Exercise | Authoring entry point |
| --- | --- |
| Code, pseudocode or robot instructions | `projects/runners/code.html` |
| JavaScript that draws an interface, or a complete HTML example | `projects/runners/ui.html` or `projects/runners/html.html` |
| Game with a playable level | [Game runner](#game-runner-level-selector) |
| HTTP requests and a custom display of the responses | [API Runner](#api-runner) and [API UI](#api-ui) |
| Written answer or quiz | `REFLECTION_RUNNER` or `MCQ_RUNNER` at the start of a notebook Markdown cell |
| Results from a game played separately | `projects/runners/activity.html` with `activities` in the lesson front matter |
| A student's own file | [Paste a file](#file-runner) or [link a GitHub file](#github-file-runner) |

For example, in a Markdown lesson with `codemirror: true`:

```liquid
{% capture greeting %}print("Hello!"){% endcapture %}
{% include projects/runners/code.html runner_id="hello" language="python" code=greeting challenge="Change the greeting." %}
```

Keep the lesson permalink and runner IDs stable and unique on the page.
On a code assignment, students save their work and choose **Add to submission**
on the runners they want graded. Nothing is selected by default. At least one
runner must be selected, and each selected runner must be saved. Unselected
practice does not block submission.

## Game runner level selector

When including `projects/runners/game.html` directly, pass `hide_level_select="true"`
to omit the level selector, or `hide_engine_select="true"` to hide the engine
selector. Both are shown by default. Hiding a selector does not prevent game
code from changing levels.

## API Runner

Use one editor for several browser requests. Put this block in a Markdown
page or post, a notebook **Markdown** cell, or a Flask or Spring reading:

````markdown
<!-- API_RUNNER: Compare the two responses. | id: jokes -->
```javascript
// @request GET count: Count jokes
return fetch(`${pythonURI}/api/jokes/count`, { ...fetchOptions, method: 'GET' })
  .then(response => response.json())
  .then(data => console.log('Joke count:', data.count));

// @request GET list: Read all jokes
return fetch(`${pythonURI}/api/jokes`, { ...fetchOptions, method: 'GET' })
  .then(response => response.json())
  .then(data => console.table(data));
```
````

- Give each runner a stable ID on the page and each request a stable ID in
  the runner. Use letters, digits, `-` and `_`. Each example runs independently.
  Selecting one changes the source without sending a request. Save and Reset
  apply to that example only. On a code assignment, **➕ Add to submission**
  sends every saved example, each under its `// @request` line.
- Use `GET`, `POST`, `PUT`, `PATCH` or `DELETE` to match a real route. For an
  update, put `method: 'PUT'` or `method: 'PATCH'` **after** `...fetchOptions`.
  Use `// @request POST create [local]: Create a test record` to limit a
  practice example to localhost. The backend still needs to enforce access.
- **Return** the `fetch(...)` chain, or use `await`. The worker ends when the
  example's code finishes, so an unreturned chain stops before its `.then`
  callbacks run and the runner reports "No response". `.catch` sees failed
  requests and thrown errors, not HTTP error statuses; check `response.ok`
  in the first `.then`. Rethrow in `.catch` so the runner shows the message.
- If the worker has not started after 4 seconds (`ApiRunner.START_WAIT_MS`),
  the status turns to **Waiting** with a note. A debugger or automation tool
  attached to the browser can hold new workers paused; the note clears if the
  worker then starts. Open the page in a regular browser window.
- Use `pythonURI` for Flask or `javaURI` for Spring when enabled. The site's
  `fetchOptions` lets the browser send eligible login cookies. Only run code
  you trust; never put passwords, tokens or cookies in examples or saved code.
- For a deployed team survey, put `api_team_runner: votes` in the lesson's
  front matter, where `votes` is the API Runner ID. Only that runner receives
  `fetchOptions` without the site's URI variables. A [saved dependency](#progressive-runner-dependencies)
  defines `pythonURI` as `https://<subdomain>.opencodingsociety.com` and adds
  the survey path. Update and save each request separately. The worker allows
  one HTTPS subdomain on the default port, omits credentials on GET and keeps
  the supplied options on PUT. Other methods and localhost are not supported.
  See the [Flask voting assignment](../../lessons/flask/docs/2026-10-15-easy-api-jokes.md).
- **Run** (Ctrl/Cmd+Enter) shows HTTP **Status** and **Data**, including error
  responses. `console.log`, `warn`, `error` and `table` show under **Log**.
  Use the browser's Network tab or add `debugger;`. **Stop** ends the worker
  but cannot undo a request already sent.
- A submission shows each saved request's last run as `//` lines beneath it
  (Request, Status, clipped Data, up to 10 Log lines, any Error). A run counts
  only if its code matches the saved code and ran on the site that submits
  (localhost runs stay on localhost). Limits are `ApiRunner.RECORD`.

### API UI

Pair an API Runner with page code that turns each response into elements.
Put the block after its API Runner; `for:` names the runner's `id`, and each
section names a request id from it:

````markdown
<!-- API_UI: Turn each response into page elements. | for: jokes -->
```javascript
// @request count
const total = document.createElement('p');
total.textContent = `${response.data.count} jokes`;
outputElement.append(total);

// @request list
outputElement.textContent = response.data.map(joke => joke.joke).join('\n');
```
````

- Each section runs on the page as `function (outputElement, response)`, where
  `response` is `{ method, url, status, statusText, ok, data }` (a copy).
  Check `response.ok` for refusals; a top-level `return` ends the drawing.
- The API UI follows the request selected in the API Runner. Each Run shows
  the raw Status and Data in the API Runner and draws the formatted result
  here, with the motion grammar's landing wipe (`data-fresh="landing"`).
- **Stop** stops following. **Play** (Ctrl/Cmd+Enter) draws the last response
  again with the code in the editor and follows again.
- The API Runner announces `api-runner:select`, `run`, `request`, `response`
  and `error` events (`ApiRunner.EVENTS`) on its container; the API UI only
  listens. The build fails if no API Runner with the `for:` id is above the
  block, a section names an unknown request, or a request has no section.
- Both runners save each section under `<data-storage-key>:<id>` and keep
  every saved section bundled under the key itself, so each joins a code
  submission like any other runner. Each API UI section is followed by the
  HTML it last drew with the saved code (up to `ApiUiRunner.HTML_CHARS`).

## File runner

Ask students to paste a file they wrote elsewhere, such as a Flask module:

```liquid
{% include projects/runners/file.html file="hacks/votes.py" challenge="Data functions: init, read, count and vote." %}
```

The editor highlights by extension. On a code assignment, **➕ Add to
submission** sends the saved file under its own name (`votes.py`), so each
`file` must have a unique name on the page.

## GitHub file runner

For a file students push to their own repository, save only its GitHub link:

```liquid
{% include projects/runners/github-file.html file="hacks/votes.py" challenge="Data functions: init, read, count and vote." %}
```

**Save** checks that GitHub serves the file, then stores only the link. Submit
Code and **Export to Gist** read the pushed file at that moment
(`fetchRunnerFiles` in `assets/js/projects/runners/runner-io.js`), so students push before they
submit. Files are read from `raw.githubusercontent.com`: the repository must be
public, and a new push can take about 5 minutes to show.

## Progressive runner dependencies

Code, pseudocode, UI/HTML, API and editable game runners can carry saved code between
cells on the same page. Mark the original reusable region with `@provides` and
the destination starter with `@dependency`. End both regions with `@end`:

```java
/**
 * A mentoring area.
 * @provides Expertise
 */
class Expertise {
    // Student implementation
}
/** @end Expertise */
```

In a later runner, use `@dependency Expertise` instead of `@provides Expertise`
around its copy of the class. Save the original runner, select **Expertise** in
the destination's **Dependencies** dropdown, and click the update icon after it.
The destination keeps its annotations and all code outside that region. Save it
after updating; submitted code includes the transferred implementation.
Multiple dependencies offer **Update all**. Updates use the original saved
provider, never another runner's dependency copy or unsaved edits. Edited
destination regions require confirmation before replacement.

The dropdown and its update icon (`fa-arrows-rotate`; hovering names the
selected dependency) sit in an `ocs__links` row in the runner's header, just before
**Add to submission**. A provider that only holds values can omit Run and
output with `run="false"` on `projects/runners/code.html`; students edit it and Save.

Use names unique to the page, and keep regions separate (no nesting). Java,
JavaScript and SCSS support `/** ... */` or `/* ... */`; Python uses
`# @provides Helpers` / `# @end Helpers`; CB pseudocode uses `//`; HTML uses
`<!-- @dependency Card -->` / `<!-- @end Card -->`.
Tags must occupy comment lines, not share a line with executable code.
The default region language is the runner's language. For embedded styles in a
UI runner, explicitly match it on both sides, for example
`/* @provides Palette scss */` and `/* @dependency Palette scss */`.
The allowed languages are `java`, `javascript`, `python`, `pseudocode`, `html`,
`css`, and `scss`. This transfers source only; it does not add SCSS compilation
or cross-language execution.

Missing saved providers, duplicate names, malformed boundaries, and language
mismatches are reported without changing the destination. Existing runners
without tags remain independent. Older saved code without tags is not silently
rewritten; add the documented tags to that saved code to enable dependencies.

## Build and test

Run from the repository root. `make dev` includes Runners. To publish just
the project and run its focused checks:

```sh
make generate-makefiles
make -C _projects/systems/runners build
bundle exec ruby _projects/systems/runners/tests/test_api_runner.rb
bundle exec ruby scripts/test_game_runner_include.rb
bundle exec ruby scripts/test_ui_runner_include.rb
node --test tests/runner_*.test.mjs tests/api_runner.test.mjs tests/activity_runner.test.mjs tests/mcq_runner.test.mjs tests/github_file_link.test.mjs
```

Edit `js/`, `includes/`, `sass/` and `plugins/` here. The [manifest](distribution.json)
publishes them to `assets/js/projects/runners/`, `_includes/projects/runners/`,
`_sass/projects/runners/` and `_plugins/projects/runners/`. JavaScript and
Sass use standard publication. The two mappings publish includes and plugins.
Use `projects/runners/` in Liquid, including for the shared `fragments/`.
