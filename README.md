# Introduction

Founded and maintained by John Mortensen.

Open Coding Society `Pages` is a project designed to support students in their Computer Science education. It offers a wide range of resources including tech talks, code examples, and educational blogs.

This GitHub Pages repository can be customized by the blogger to support computer science learning as the student works through the pathways of using Javascript, Python/Flask, Java/Spring. It is intended to support course work for Computer Science and Software Engineering (CSSE), AP Computer Science Principles (APCSP or CSP), AP Computer Science 'A' (APCSA or CSA), and Computer Science Honors (CSH).

"Open Coding Society's instructional model is grounded in **Connectivism**, recognizing that learning happens through diverse networks of people, platforms, and AI. OCS is refining `pages` using **Merrill's structure**, deepening learning through **Fink**, ensuring access via **UDL**, and supporting our classroom through **Agile and Design Thinking ceremonies**, with a touch of **Gagné** to focus each classroom day. OCS wants to create projects that support learning for today's digital, open, and connected world."

## Student Requirements

HS students will have the opportunity to create their personal GitHub Pages repository as they progress through their coursework.
In general, students and instructors are expected to use GitHub Pages to build lessons, complete classroom hacks/challenges and perform exploratory work.
Exchange of information from this repository to you personal GitHub Pages can be done in many ways...

1. sharing a file, ie: `wget "raw-link.ipynb"`
2. creating a template from this repository to break off into custom projects
3. creating a fork to be shared by you and team members to contribute back to OCS `pages`

---

## Game runner level selector

When including `runners/game.html` directly, pass `hide_level_select="true"`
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
  See the [Flask voting assignment](_projects/lessons/flask/docs/2026-10-15-easy-api-jokes.md).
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

### File runner

Ask students to paste a file they wrote elsewhere, such as a Flask module:

```liquid
{% include runners/file.html file="hacks/votes.py" challenge="Data functions: init, read, count and vote." %}
```

The editor highlights by extension. On a code assignment, **➕ Add to
submission** sends the saved file under its own name (`votes.py`), so each
`file` must have a unique name on the page.

### GitHub file runner

For a file students push to their own repository, save only its GitHub link:

```liquid
{% include runners/github-file.html file="hacks/votes.py" challenge="Data functions: init, read, count and vote." %}
```

**Save** checks that GitHub serves the file, then stores only the link. Submit
Code and **Export to Gist** read the pushed file at that moment
(`fetchRunnerFiles` in `assets/js/runner-io.js`), so students push before they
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
output with `run="false"` on `runners/code.html`; students edit it and Save.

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
Tests: `node --test tests/runner_dependencies.test.mjs tests/runner_dependency_controls.test.mjs tests/runner_submission_selection.test.mjs`.

## History

This project is in its 4th revision (aka 4.0).

The project was initially based on a project called Fastpages. But this project has diverged from those roots into an independent entity, in fact most things (like the build system), are completely different.  The decision to separate from Fastpages was influenced by it's deprecation by the original authors.  It is believed by our community that the authors of Fastpages turned toward the support of Quatro.  After that change of direction Fastpages did not align with the OCS `pages` goals. Thus, `pages` has more of a raw development and classroom blogging purpose. But, as we parted we were grateful to Fastpages for their inspiration.  Also, this project originations were focused around the GitHub Pages Minima theme and still uses it as a remote.

### License

The Apache license has its roots in Fastpages.  Thus, it carries that license forward.  However, most of the code is likely unrecognizable from those original roots.

### Key Features

- **Code Examples**: Provides practical coding examples in JavaScript, including a platformer game, and frontend code for user databases using Python and Java backends.
- **Educational Blogs**: Offers instructional content on various topics such as developer tools setup, deployment on AWS, SQL databases, machine learning, and data structures. It utilizes Jupyter Notebooks for interactive lessons and coding challenges, often referred to as `hacks`.
- **Tools and Integrations**: Features GitHub actions for blog publishing, Utterances for blog commenting, local development support via Makefile and scripts, and styling with the Minima Theme and SASS. It also includes an Agile Toolkit to assist in Student Teaching, Assignment Tracking, Live Reviews, and more.
- **Keyboard Shortcuts**: Pages supports keyboard shortcuts using `Alt+Shift+key` (e.g. `Alt+Shift+C` for calendar, `Alt+Shift+H` for home, `Alt+Shift+S` for student toolkit). Press `Alt+Shift+?` to see all shortcuts. These use a non-conflicting modifier so browser defaults (copy, save, print, etc.) are unaffected.

### Contributions

- **Notable Contributions**: Highlights significant contributions to the project, including theme development, search and tagging functionality, GitHub API integration, and the incorporation of GitHub Projects into GitHub pages. Contributors such as Tirth Thakker, Mirza Beg, and Toby Ledder have played crucial roles in these developments.

- **Blog Contributions**:  Often students contribute articles and blogs to this project.  Their names are typically listed in the front matter of their contributing post.

### Mentorship

OCS's AI initiatives have also benefited from mentorship and technical discussions with **Eduardo Revollo, Founder/CEO of Prometheus**. OCS welcomes continued collaboration with industry practitioners as students explore open intelligence, AI infrastructure, and practical applications of emerging technology.

The RFID-based Classroom Presence System has benefited from the mentorship of **Dr. Douglas Fenner, President of Fenner Consulting Group**, whose guidance has shaped its hardware design, integration with OCS, and research direction. OCS welcomes continued collaboration with mentors as students build connected classroom systems.

---

## GitHub Pages setup

The absolutes in setup up...

**Activate GitHub Pages Actions**: This step involves enabling GitHub Pages Actions for your project. By doing so, your project will be automatically deployed using GitHub Pages Actions, ensuring that your project is always up to date with the latest changes you push to your repository.

- On the GitHub website for the repository go to the menu: Settings -> Pages ->Build
- Under the Deployment location on the page, select "GitHub Actions".

**Update `_config.yml`**: You need to modify the `_config.yml` file to reflect your repository's name. This configuration is crucial because it ensures that your project's styling is correctly applied, making your deployed site look as intended rather than unstyled or broken.

```text
github_repo: "pages" 
baseurl: "/pages"
```

**Set Repository Name in Makefile**: Adjust the `REPO_NAME` variable in your Makefile to match your GitHub repository's name. This action facilitates the automatic updating of posts and notebooks on your local development server, improving the development process.

```make
# Configuration, override port with usage: make PORT=4200
PORT ?= 4500
REPO_NAME ?= pages
LOG_FILE = /tmp/jekyll$(PORT).log
```

### Tool requirements

All `GitHub Pages` websites are managed on GitHub infrastructure and use GitHub version control.  Each time we change files in GitHub it initiates a GitHub Action, a continuous integration and development toolset, that rebuilds and publishes the site with Jekyll.  

- GitHub uses `Jekyll` to transform your markdown and HTML content into static websites and blogs. [Jekyll](https://jekyllrb.com/).
- A Linux shell is required to work with this project integration with GitHub Pages, GitHub and VSCode.  Ubuntu is the preferred shell, though MacOS shell is supported as well.  There will be some key setup scripts that follow in the README.
- Visual Studio Code is the Pages author's preferred code editor and extensible development environment.  VSCode has a rich ecosystem of developer extensions that ease working with GitHub Pages, GitHub, and many programming languages.  Setting up VSCode and extensions will be elaborated upon in this document.
- An anatomy section in this README will describe GitHub Pages and conventions that are used to organize content and files.  This includes file names, key coding files, metadata tagging of blogs, styling tooling for blogs, etc.

### Development Environment Setup

Comprehensive start. A topic-by-topic guide to getting this project running is published [here](https://pages.opencodingsociety.com/tools/).

Quick start.  A quick start below is a reminder, but is dependent on your knowledge.  Only follow this instruction if you need a refresher.  Always default to the comprehensive start if any problem occurs.

#### Create From Template, Then Clone

Use **GitHub "Use this template"** on this repository and create your own repository named `pages`.
Keeping the repository name as `pages` avoids `site.baseurl` mismatch problems.

Then clone your own repository and enter the project root (not the scripts folder):

```bash
git clone https://github.com/<your-username>/pages.git
cd pages
```

Add Open Coding Society as an `upstream` remote once, then periodically merge updates. This help you keep up with dynamic character of a portfolio project.

```bash
#  In your repository, do this once
git remote add upstream https://github.com/open-coding-society/pages.git
git remote -v # verify sucess

# first sync for template-created repos (run once if you see unrelated histories)
git fetch upstream
# if fetch fails, remove and try again with correct location: get remote remove upstream

# this part is the downstream update, work through best option
git merge upstream/main
git merge upstream/main --allow-unrelated-histories
git merge upstream/main --allow-unrelated-histories -X theirs # destructive resolve

# resolve conflicts, for instance VSCode will have them in Version Control secton with Continue button 
```

#### Windows WSL and/or Ubuntu, Kali, or Mint Users

- Execute the script: `./scripts/activate_ubuntu.sh`
- Then run `./scripts/verifyTools.sh` to confirm your setup.

On Ubuntu, the setup script refreshes APT's package index and installs
`libssl-dev` and `pkg-config` before building Ruby gems. If an OpenSSL gem
install fails on an existing setup, update the checkout, rerun
`./scripts/activate_ubuntu.sh`, and then rerun `./scripts/venv.sh`. If it
still fails, inspect the `gem_make.out` path printed by Bundler.

#### macOS Users

- Execute the script: `./scripts/activate_macos.sh`
- Then run `./scripts/verifyTools.sh` to confirm your setup.

#### Setup connection to GitHub

- Execute the script: `./scripts/activate.sh`
- Then run `./scripts/verifyTools.sh` to confirm your setup.

#### Prep project to serve on localhost

- Execute the script: `./scripts/venv.sh`
- Source the virtual environment: `source venv/bin/activate`
- Build localhost server:  `make`
- Look for and click on server line output, perhaps `Server address: http://localhost:4500/portfolio/`.  The Port and baseurl may change.```

Make defaults to `LC_ALL=C.UTF-8` for Ruby Sass, including on macOS, where
`C.utf8` is not recognized. If Sass reports `Invalid US-ASCII character`, remove
an inherited non-UTF-8 `LC_ALL` or run `LC_ALL=C.UTF-8 make`.
Regression test: `bundle exec ruby scripts/test_make_locale.rb`.

#### DOCX conversion diagnostics

Normal builds keep DOCX conversion parallel and summarize conversion warnings
per document. Errors remain visible. Explicit `make convert` and
`make convert-docx` show individual warnings, grouped by source document.
Unchanged documents are still skipped; to see all diagnostics again, run
`make convert-docx DOCX_FLAGS=--force`. To request detailed warnings during a
normal build, use `make DOCX_FLAGS=--verbose`.

These settings only change diagnostics, not how Word styles are converted.
Test: `venv/bin/python -m unittest discover -s tests -p test_convert_docx.py`.

### Verify Your Environment

Run this after cloning and before starting any sprint work:

```bash
./scripts/verifyTools.sh
```

It auto-detects your repo location, checks required tools (git, ruby, bundler,
python, pip), validates `_config.yml` and `venv/` setup, and confirms Jekyll can
run. Its Markdown report lists each check as `PASS`, `WARN` (non-blocking, e.g.
optional tools like Jupyter/Java), or `FAIL` with a remediation hint. Exit code
`0` means there are no failures; exit code `1` means at least one check failed.
The full report is written to `verifyTools.md` in the repo root.

To print every check and its remediation directly in the terminal without
creating a Markdown report, run:

```bash
bash scripts/verifyToolsTerminal.sh
```

### macOS Terminal Setup Helper (optional)

On macOS, you can opt into a live terminal companion that watches setup commands
(`brew`, `xcode-select`, `java`, `git`, `python3`, `pip3`, `code`, ...) as you run them
and prints an inline fix the moment one fails. It's local-only — no network calls, no
browser/game integration, and it never runs for commands outside that list. Add one
line to `~/.zshrc` to enable it:

```bash
source /absolute/path/to/pages/scripts/mac_setup_agent.zsh
```

Run `mac_agent_pause` / `mac_agent_resume` in a shell to temporarily turn it off/on.

To check your whole Mac setup at once (Xcode tools, Homebrew, Git and its name/email, Python/pip/venv,
Ruby/Bundler, Java, VS Code's `code` command, this repo and its venv), run from the repo folder:

```bash
python3 scripts/mac_setup_agent.py --check
```

It only reads versions and settings; nothing is installed or changed. It prints a report with a fix for
each failed check and exits `0` (all passed), `1` (something to fix), or `2` (not a Mac).

In the CS Pathway game, the **Set up & check my Mac** button in Toolchain Trail (shown when macOS is selected)
walks students through these commands in their own Terminal: `source scripts/mac_setup_agent.zsh` (agent on),
`bash scripts/activate_macos.sh` (install), `source ~/.zshrc`, then `bash scripts/verifyToolsTerminal.sh`
(verify). They paste the verifier's output back and the page shows what passed and the next steps. The agent
also watches the install script, so a failed install gets a fix tip. Scripts are run with `bash` because they
are committed without the execute bit. Tests: `python3 -m unittest discover -s scripts -p 'test_mac_setup_agent.py'`
and `node --test tests/test_verify_tools_report.mjs`.

### Jupyter Kernels

To run many of the IPYNB files you will need to install Jupyter kernels for the languages you want to use. Here are the most common and recommended kernels:

#### Recommended Kernels

- **Python3** (ipykernel): For Python code cells and most data science workflows.
- **Java** (IJava or jbang-ijava): For Java code cells and Java notebooks.
- **JavaScript** (tslab): For JavaScript code cells and JavaScript notebooks.

#### Installing tslab

First, Install tslab
```
npm install -g tslab
```

Second, confirm it's installed
```
tslab install --version
```

Finally, register it to your Jupyter environment
```
tslab install
```

#### Installing IJava or JBang

**macOS (Homebrew):**

```bash
# For Java kernel (IJava)
brew install coursier
cs install --channel=https://github.com/SpencerPark/IJava/releases/latest/download/channel.json ijava
# Or for jbang-ijava
brew install jbang
jbang app install ijava
```

**Ubuntu/Linux (apt):**

```bash
# For Java kernel (IJava)
sudo apt install coursier
cs install --channel=https://github.com/SpencerPark/IJava/releases/latest/download/channel.json ijava

# Or for jbang-ijava
sudo apt install jbang
# or sudo snap install jbang --classic
jbang app install ijava
```

#### List your installed kernels

```shell
(venv) username@machine path % jupyter kernelspec list
Available kernels:
  python3        /Users/username/Library/Jupyter/kernels/python3
  java           /Users/username/Library/Jupyter/kernels/java
  jbang-ijava    /Users/username/Library/Jupyter/kernels/jbang-ijava
  jslab          /Users/username/Library/Jupyter/kernels/jslab
  tslab          /Users/username/Library/Jupyter/kernels/tslab
```

Recommended Kernels

### Start the Server  

This requires running terminal commands `make`, `make stop`, `make clean`, or `make convert` to manage the running server.  Logging of details will appear in the terminal.   A `Makefile` has been created in the project to support commands and start processes.

Start the server, this is the best choice for initial and iterative development.  Note. after the initial `make`, you should see files automatically refresh in the terminal on VSCode save.

Full Build

  ```bash
  make
  ```

Fast Build

  ```bash
  make dev
  ```

For a local Website-themed preview, use `make website`. It uses the same Pages
development server and watchers, adds the `website`-tagged projects and the
OCS-in-a-Kit preview helper to the normal dev projects, and displays the
Website home and About example. The preview menu is Index, Topics, About and
Login, and the home shows GameBuilder and UI Builder cards. It still
contains Pages content and backend integrations; it is not the isolated
Website repository. Stop it with `make stop`.

For a Business-themed preview, use `make business`. It adds the `business`-tagged
projects to the normal dev set and enables Spring, Messages and the Business hub.
Like `make website`, it is a Pages preview rather than an isolated derivative.

For an Education-themed preview, use `make education`. It adds the `education`-tagged
projects to the normal dev set and enables Spring, Courses, Messages, Profile and
the Education hub. It is also a Pages preview rather than an isolated derivative.

For easier build failure logging, run:

```bash
python _projects/make-helper/run_make.py
```

### Load web application into the Browser

Start the preview server in the terminal,
The terminal output from `make` shows the server address. "Cmd" or "Ctl" click the http location to open the preview server in a browser. Here is an example Server address message, click on the Server address to load:...

  ```text
  http://0.0.0.0:4500/pages/
  ```

### Regeneration of web application

Save on ".ipynb" or ".md" file activiates "regeneration". An example terminal message is below.  Refresh the browser to see updates after the message displays.

  ```text
  Regenerating: 1 file(s) changed at 2023-07-31 06:54:32
      _notebooks/2024-01-04-cockpit-setup.ipynb
  ```

### Other "make" commands

Terminal messages are generated from background processes.  At any time, click return or enter in a terminal window to obtain a prompt.  Once you have the prompt you can use the terminal as needed for other tasks.  Always return to the root of project `cd ~/open/pages` for all "make" actions.

#### Stop the preview server

Stopping the server ends the web server applications running process.  However, it leaves constructed files in the project in a ready state for the next time you run `make`.

  ```bash
  make stop
  ```

### Clean the local web application environment

This command will top the server and "clean" all previously constructed files (ie .ipynb -> .md). This is the best choice when renaming files has created duplicates that are visible when previewing work.

  ```bash
  make clean
  ```

### Observe build errors

Test Jupyter Notebook conversions (ie .ipynb -> .md), this is the best choice to see if an IPYNB conversion error is occurring.

  ```bash
  make convert
  ```

Notebook conversion is incremental. Registered projects publish directly from
`_projects/<category>/<project>/` to `_posts/projects/<project>/`; they no longer
stage notebook copies under `_notebooks/projects/`. Existing filenames, lesson
permalinks, and runner markup are retained.

```bash
# Publish changed notebooks in one project
make -C _projects/lessons/java build

# Convert one project or legacy source
make convert-single NOTEBOOK_FILE=_projects/lessons/java/notebooks/2025-09-21-3.1.ipynb

# Force legacy notebook conversion, or reduce conversion workers
make convert CONVERT_FLAGS=--force CONVERT_JOBS=1
```

Project builds use one Python batch with up to four workers. Unchanged notebooks
are skipped using `.notebook-conversion-cache/`; editing the source or converter,
or deleting/modifying the output, causes reconversion. Identical Markdown is not
rewritten. `make convert` scans legacy notebook sources only; registered-project
build targets handle project sources. `make split-courses` now publishes small
compatibility redirects at former per-course URLs, not duplicated lesson bodies.
The shared reader uses the original permalink with Course/Topics query context;
titles, source front matter and canonical submission identity stay unchanged.

`make dev` now retains generated output and performs one incremental build of
the selected projects instead of cleaning and converting them twice. It also
publishes the documentation of registered systems with an `ARCHITECTURE.md`,
including systems not built in dev, so their architecture appears in Topics.
Use `make clean` explicitly when a fresh start is needed. Generated project Makefiles
are refreshed by registered builds or `make generate-makefiles`, while tracked
overrides are preserved. After changing the pipeline, restart existing watchers
so they use the new recipes.

Converter regression tests:
`venv/bin/python -m unittest discover -s tests -p test_convert_notebooks.py`.

---

## Security check on pull requests

Every pull request is scanned for committed keys, unescaped user text, text run as code and vulnerable new
dependencies. When the check fails, or to run it before you push, see [.github/security/README.md](.github/security/README.md).

## Development Support

### File Names in "_posts", "_notebooks"

There are two primary directories for creating blogs.  The "_posts" directory is for authoring in markdown only.  The "_notebooks" allows for markdown, pythons, javascript and more.

To name a file, use the following structure (If dates are in the future, review your config.yml setting if you want them to be viewed).  Review these naming conventions.

- For markdown files in _posts:
  - year-month-day-fileName.md
    - GOOD EXAMPLE: 2021-08-02-First-Day.md
    - BAD EXAMPLE: 2021-8-2-first-day.md
    - BAD EXAMPLE: first-day.md
    - BAD EXAMPLE: 2069-12-31-First-Day.md

- For Jupyter notebooks in _notebooks:
  - year-month-day-fileName.ipynb
    - GOOD EXAMPLE: 2021-08-02-First-Day.ipynb
    - BAD EXAMPLE: 2021-8-2-first-day.ipynb
    - BAD EXAMPLE: first-day.ipynb
    - BAD EXAMPLE: 2069-12-31-First-Day.ipynb

### Tags

Tags are used to organize pages by their tag the way to add tags is to add the following to your front matter such as the example seen here `categories: [Tools]` Each item in the same category will be lumped together to be seen easily on the search page.

### Search

All pages can be searched for using the built-in search bar. This search bar will search for any word in the title of a page or in the page itself. This allows for easily finding pages and information that you are looking for. However, sometimes this may not be desirable so to hide a page from the search you need to add `search_exclude: true` to the front matter of the page. This will hide the page from appearing when the viewer uses search.

### Navigation Bar

To add pages to the top navigation bar use _config.yml to order and determine which menus you want and how to order them.  Review the_config.yml in this project for an example.

### Blog Page

There is a blog page that has options for images and a description of the page. This page can help the viewer understand what the page is about and what they can expect to find on the page. The way to add images to a page is to have the following front matter `image: /images/file.jpg` and then the name of the image that you want to use. The image must be in the `images` folder. Furthermore, if you would like the file to not show up on the blog page `hide: true` can be added to the front matter.

### SASS support

Pages supports a variety of different themes that are each overlaid on top of minima. To use each theme, go to the "_sass/minima/custom-styles.scss" file and simply comment or uncomment the theme you want to use.

To learn about the minima themes search for "GitHub Pages minima" and review the README.

To find a new theme search for "GitHub Pages Themes".

### Includes

- Pages uses liquid syntax to import many common page elements that are present throughout the repository. These common elements are imported from the _includes directory. If you want to add one of these common elements, use liquid syntax to import the desired element to your file. Here’s an example of the liquid syntax used to import: `{%- include post_list.html -%}` Note that the liquid syntax is surrounded by curly braces and percent signs. This can be used anywhere in the repository.

### Layouts

- To use or create a custom page layout, make an HTML page inside the _layouts directory, and when you want to use that layout in a file, use the following front matter `layout: [your layout here]`.  All layouts will be written in liquid to define the structure of the page.

### Metadata

Metadata, also known as "front matter", is a set of key-value pairs that can provide additional information to GitHub Pages about .md and .ipynb files. This can and probably will be used in other file types (ie doc, pdf) if we add them to the system.

In the front matter, you can also define things like a title and description for the page.  Additional front matter is defined to place content on the "Computer Science Lab Notebook" page.  The `courses:` key will place data on a specific page with the nested `week:` placing data on a specific row on the page.  The `type:` key in "front matter" will place the blog under the plans, hacks(ToDo), and tangibles columns.

- In our files, the front matter is defined at the top of the page or the first markdown cell.

  - First, open one of the .md or .ipynb files already included in either your _posts|_notebooks folder.

  - In the .md file, you should notice something similar to this at the top of the page. To see this in your .ipynb files you will need to double-click the markdown cell at the top of the file.

  ```yaml
  ---
  toc: true
  comments: true
  layout: post
  title: Jupyter Python Sample
  description: Example Blog!!!  This shows code and notes from hacks.
  type: ccc
  courses: { csa: {week: 5} }
  ---
  ```

- The front matter will always have '---' at the top and bottom to distinguish it and each key-value pair will be separated by a ':'.

- Here we can modify things like the title and description.

- The type value will tell us which column this is going to appear under the time box supported pages.  The "ccc" stands for Code, Code, Code.

- The courses will tell us which menu item it will be under, in this case, the `csa` menu, and the `week` tells it what row (week) it will appear under that menu.

## Open Coding Society: Instructional Framework

A flexible, inclusive, and modern teaching model grounded in **Connectivism**, with structured learning through **Merrill**, **Fink**, **UDL**, **Agile**, and select **Gagné** elements. This framework prepares learners to thrive in collaborative, networked, AI-augmented environments.

---

### Guiding Philosophy: Connectivism

> “Learning is a process of connecting specialized nodes or information sources.” – George Siemens

OCS is grounded in a **Connectivist philosophy**, recognizing that:

- **Knowledge is distributed** across people, platforms, and digital tools
- Students learn by **building and navigating networks** — with peers, mentors, experts, and AI
- **Internet and AI** are not just resources but **learning partners**
- **Decision-making** (what to learn, when to seek help, what tools to use) is a critical skill
- **Diverse collaboration** and **community contribution** are essential for relevant, authentic learning

#### Connectivist Practices in OCS education

- Promote **open collaboration** via GitHub, blogs, scrum-team projects and cross-class projects
- Encourage learners to **curate, remix, and build upon** knowledge from global networks
- Teach students to **evaluate digital sources**, verify code, and contribute to public knowledge
- Incorporate **AI tools** for coding, writing, design, reflection, and peer modeling

✅ **Connectivism provides the underlying philosophy** that unifies Merrill’s structure, Fink’s depth, UDL’s accessibility, and Agile’s team-based iteration — all in a digital, networked world.

---

### Instructional Core: Merrill’s First Principles of Instruction

> “Make instruction Effective, Efficient, Engaging.”

- **Problem (Anchor):** Begin with a real-world task or problem that students must solve, `pages` is considered launch point project.
- **Activation:** Connect to prior knowledge or personal experience, GitHub OCS contains projects from many years of instruction.
- **Demonstration:** Show examples or models — how it’s done, `pages` has blogs and OCS has many projects to build upon.
- **Application:** Provide practice — guided then independent, OCS learning uses sprints to practice and iterate.
- **Integration:** Encourage students to reflect, share, or transfer skills to new contexts, students are encouraged to add to OCS.

---

### Learning Depth: Fink’s Significant Learning

> Emphasize holistic, transformative learning.  These words and associated actions help learners become assets to the Connectivist landscape. 

- **Foundational Knowledge** – Core facts, tools, syntax, concepts
- **Application** – Use of knowledge in projects, analysis, creation
- **Integration** – Connect coding with design, ethics, community
- **Human Dimension** – Team roles, collaboration, self-discovery
- **Caring** – Projects that matter to learners
- **Metacognition** – Learning how to learn, reflect, self-evaluate
- **Intersection** – True learning happens when all areas overlap

---

### Access & Inclusion: Universal Design for Learning (UDL)

> Proactively reduce barriers and support diverse learners. OCS maintains social and coding platforms that support UDL thinking (GitHub, YouTube, LinkedIn, X)

- **Multiple Means of Engagement** – Interests, choices, autonomy
- **Multiple Means of Representation** – Videos, code, diagrams, demos
- **Multiple Means of Action & Expression** – Presentations, repos, recordings, blogs

UDL is not a method but a **design lens** to make learning **accessible and meaningful** for all.

---

### Structure & Ceremonies: Agile + Design Thinking + Gagné (selective)

> Use classroom **ceremonies** for rhythm, reflection, and real-world alignment.

#### Gagné Elements (selective use)

- **Gain Attention** – Start with prompts, demos, tech news, or student input
- **Set Objectives** – Clarify sprint, lesson, or project goals
- **Reflection** – Use reflections and live reviews at the end of lessons/sprints

#### Agile & Design Thinking Ceremonies

- **Empathy** – Interviews, personas, build "Point of View" and “How Might We…” prompts
- **Ideation** – Brainstorms, sticky notes, sketches, synthesize
- **Planning** – User stories, task boards (Kanban, GitHub Issues)
- **Sprints** – Iterative cycles with visible progress
- **Standups/PinUps** – Feedback-oriented checkpoints
- **Burndown Charts** – Track group/team/individual progress
- **In-Sprint Checkpoints** – Product Owner reviews, Demo products or features, receive feedback, plan iterations
- **Close-Sprint Assessment** - Rubric close out, learning and competency demonstrations
- **Retrospectives** – Reflect on process and teamwork, next steps

---

## Summary of Learning Philosophies

| Layer | Model | Role |
|-------|-------|------|
| **Philosophy** | Connectivism | Foundation – learning is networked, shared, tech-augmented |
| **Core Instruction** | Merrill | Scaffolded, problem-first instruction |
| **Depth & Growth** | Fink | Human, affective, reflective development |
| **Access & Design** | UDL | Inclusive and flexible access to all learners |
| **Workflow & Rhythm** | Agile + Design Thinking + Gagné | Iteration, planning, feedback, reflection ceremonies |

Preferences page redesign (dashboard v2) - work in progress

What it does
- Preferences tab split into: Appearance | Language & voice | Head tracking
- Step 1 "Pick a starting point": Presets, My themes and Create with AI in one card
- Step 2 "Fine-tune": all four colors together, then font, size and button style
- Live preview with readability checks, and one Save / Reset

How to try it
1. In the pages repo (branch themes-front), copy each file over the one at the same path.
   preferences-layout.js is a new file.
2. Rebuild the site and open /dashboard/v2

Files
- _layouts/dashboard-v2.html                         new layout for the Preferences tab
- _sass/open-coding/dashboard-v2.scss                styles (bottom: "Preferences tab")
- assets/js/pages/dashboard/preferences-layout.js    NEW: tabs, live preview, readability checks
- assets/js/pages/dashboard/preferences.js           presets / saved themes fill step 2 instead of saving
- assets/js/pages/dashboard/ai-theme.js              an AI theme fills step 2 too
- changes.diff                                       the same edits as a patch, for review
                                                     (the new file isn't in it; it's in the folder above)