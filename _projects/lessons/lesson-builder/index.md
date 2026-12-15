---
layout: post
title: Lesson Builder
description: Build a lesson with code runners that the AI grader can score. Pick a template, then follow the parts, runners, submission types and checks here.
categories: [Lesson-Building]
permalink: /lesson-builder/
author: Sathwik
date: 2026-12-01
---

Lesson Building is the next step after Wayfinding and tool setup. You write a lesson as a Jupyter notebook, and the site turns its marked cells into runners: code that runs on the page, an MCQ, a reflection box or a game. A lesson built this way can be graded by the AI grader, because students turn in their runners or a link that it can read.

You can build a lesson in the browser two ways. The editor opens any lesson and shows each part as students will see it while you write. The form asks for each part and writes the notebook for you: front matter, runner markers, weighted hack headings and every part below. Each example asks students to predict before they run, popcorn hacks come in Beginner, Intermediate and Advanced, and checks beside the form catch what would break the page or the AI grader before you download.

<div class="ocs__callout">
  <p><strong>Lesson editor.</strong> Open a lesson notebook or Markdown file, or start from the sections starter, and edit it cell by cell. Each cell shows what students will see next to its text, and code runners run right in the editor, so you see the lesson as you build it.</p>
  <div class="ocs__links">
    <a class="ocs__btn pill accent fill" href="{{ site.baseurl }}/lesson-builder/edit/">Edit a lesson</a>
  </div>
</div>

<div class="ocs__callout">
  <p><strong>New lesson form.</strong> Pick Java, Python or JavaScript, fill in the parts, and download a notebook that is ready for your lesson folder. Open the sample, a predict-first Anatomy of a Class, to see a finished one.</p>
  <div class="ocs__links">
    <a class="ocs__btn pill accent fill" href="{{ site.baseurl }}/lesson-builder/new/">Build a lesson</a>
  </div>
</div>

<div class="ocs__callout">
  <p><strong>VR game.</strong> Turn the lesson you are building into a VR game that practices what it teaches: sorting, loops, arrays, conditions, binary, or the lesson's own code, with a new round every time. Try it here, then scan the QR code with a Meta Quest to play it in the headset. Share my view shows the class what the player sees.</p>
  <div class="ocs__links">
    <a class="ocs__btn pill accent fill" href="{{ site.baseurl }}/lesson-builder/vr/">Create a VR game</a>
  </div>
</div>

Or start from a notebook. The sections starter has every part of a lesson with a one-line prompt and nothing to delete. The other two are short working lessons, so you can see every part run before you replace it with your own topic.

<div class="ocs__grid ocs__grid--standard cols-3">
  <div class="ocs__grid-cell">
    <h3>Sections starter</h3>
    <p>Every section in order, from the opening question to the references, with a working runner in each place. Fill in each ✏️ line from top to bottom. JavaScript, for CSSE.</p>
    <div class="ocs__links">
      <a class="ocs__btn pill accent fill" href="{{ site.baseurl }}/lesson-builder/templates/sections/">Preview</a>
      <a class="ocs__btn pill" href="https://github.com/{{ site.github_username }}/{{ site.github_repo }}/blob/main/_projects/lessons/lesson-builder/notebooks/2026-12-11-template-lesson-sections.ipynb">Notebook</a>
    </div>
  </div>
  <div class="ocs__grid-cell">
    <h3>JavaScript lesson</h3>
    <p>Code runners, a popcorn hack, an MCQ, a homework hack with PASS checks, and a reflection. Turned in as one Gist. Use it for Teaching JavaScript, or switch the cells to Python or Java.</p>
    <div class="ocs__links">
      <a class="ocs__btn pill accent fill" href="{{ site.baseurl }}/lesson-builder/templates/javascript/">Preview</a>
      <a class="ocs__btn pill" href="https://github.com/{{ site.github_username }}/{{ site.github_repo }}/blob/main/_projects/lessons/lesson-builder/notebooks/2026-12-01-template-javascript-lesson.ipynb">Notebook</a>
    </div>
  </div>
  <div class="ocs__grid-cell">
    <h3>Frontend lesson</h3>
    <p>HTML runners built from <code>ocs__</code> classes instead of CSS: the same classes the UI Builder uses. Turned in as one Gist. Use it for About pages, layouts and OCS Sass.</p>
    <div class="ocs__links">
      <a class="ocs__btn pill accent fill" href="{{ site.baseurl }}/lesson-builder/templates/frontend/">Preview</a>
      <a class="ocs__btn pill" href="https://github.com/{{ site.github_username }}/{{ site.github_repo }}/blob/main/_projects/lessons/lesson-builder/notebooks/2026-12-01-template-frontend-lesson.ipynb">Notebook</a>
    </div>
  </div>
</div>

## Make a lesson from a template

1. Open a template's **Notebook** link on GitHub and click **Download raw file** above the notebook.
2. Put it in the lesson folder for your language, renamed `YYYY-MM-DD-your-topic.ipynb`: `_projects/lessons/javascript/notebooks/`, `python/`, `java/` or `sass/`.
3. Follow the **Start here** box at the top of the notebook: change the front matter, replace every part marked ✏️, and delete the box.
4. Build and check it (see [Before you open a PR](#before-you-open-a-pr)), then open a pull request with just your notebook.

## The parts of a lesson

Every template follows the layout of the site's current lessons, such as [1.09 Method Signatures]({{ site.baseurl }}/csa/unit_01/1_9). The sections starter also opens with an **Opening Question**, a reflection runner students answer in the first five minutes, and puts the Lesson Plan before the Reference Guide.

1. **Reference Guide**: the words and syntax, one example each.
2. **Lesson Plan**: one learning objective, its success criteria, and a five-minute tech talk.
3. **Code Examples**: runners students read, run, then change.
4. **Hacks & Practice Tasks**: the grading plan, how to submit, then the popcorn hack, MCQ, homework hack and reflection.
5. **Lesson Revisions**: what you changed after teaching it.
6. **Feedback Evidence**: the feedback that led to those changes.
7. **LxD Cycle Process**: empathize, define, ideate, prototype and test, for your topic.
8. **References**: every source, in APA style.

## The runners

A runner is a cell whose first lines mark it. The converter (`scripts/convert_notebooks.py`) replaces the cell with that runner when the site builds.

<div class="ocs__table-wrap">
  <table class="ocs__table">
    <thead>
      <tr><th>Runner</th><th>Cell</th><th>First lines</th><th>Graded in a <code>code</code> lesson</th></tr>
    </thead>
    <tbody>
      <tr><td>JavaScript code</td><td>code</td><td><code>%%js</code>, then <code>// CODE_RUNNER: challenge</code></td><td>Yes</td></tr>
      <tr><td>Python code</td><td>code</td><td><code># CODE_RUNNER: challenge</code></td><td>Yes</td></tr>
      <tr><td>Java code</td><td>code</td><td><code>// CODE_RUNNER: challenge</code>, and the last line is <code>Main.main(null);</code></td><td>Yes</td></tr>
      <tr><td>HTML code</td><td>code</td><td><code>%%html</code>, then <code>&lt;!-- CODE_RUNNER: challenge --&gt;</code></td><td>Yes</td></tr>
      <tr><td>MCQ</td><td>markdown</td><td><code>&lt;!-- MCQ_RUNNER: title --&gt;</code>, then the questions as JSON</td><td>Yes</td></tr>
      <tr><td>Reflection</td><td>markdown</td><td><code>&lt;!-- REFLECTION_RUNNER: question --&gt;</code></td><td>Yes</td></tr>
      <tr><td>UI</td><td>code</td><td><code>%%html</code>, then <code>&lt;!-- UI_RUNNER: notes --&gt;</code></td><td>No: a live demo</td></tr>
      <tr><td>Game</td><td>code</td><td><code>%%js</code>, then <code>// GAME_RUNNER: challenge</code></td><td>No: grade it with a link</td></tr>
    </tbody>
  </table>
</div>

Options go after a `|` on the same line, separated by commas. Give each MCQ and reflection an `id`: it becomes the answer's file name in the Gist.

```text
// CODE_RUNNER: Run it, then change the score | output_height: 200px
<!-- CODE_RUNNER: Restyle the buttons | autostart: true, output_height: 300px -->
<!-- MCQ_RUNNER: MCQ: let and const | id: let-const-mcq -->
<!-- REFLECTION_RUNNER: Why use const here? | id: const-why -->
// GAME_RUNNER: Move with WASD | output_height: 320px
```

Game runners have more options (pairing a game with a UI panel, hiding the editor) on the [Game Runner examples]({{ site.baseurl }}/rpg/game) page.

### Python or Java instead of JavaScript

Use the JavaScript template and change its code cells. The code runner detects the language from the cell:

```python
# CODE_RUNNER: Run it, then change the score
score = 0
score += 10
print("Score:", score)
```

```java
// CODE_RUNNER: Run it, then change the score
public class Main {
    public static void main(String[] args) {
        int score = 0;
        score += 10;
        System.out.println("Score: " + score);
    }
}
Main.main(null);
```

Then set `lesson_language` to `Python` or `Java`, and move the notebook to `_projects/lessons/python/notebooks/` or `java/notebooks/`.

## Submissions and AI grading

A lesson becomes an assignment when its front matter has `assignment: true`. Merging that page creates the assignment, so the templates ship with `assignment: false`. Turn it on when your lesson is ready, and put your GitHub ID under `assignment_creator_uids`.

`assignment_submission_type` decides what students turn in:

- **`code`**: students click **➕ Add to submission** on the runners they want graded (code, HTML, MCQ and reflection runners), then **Submit Code**. The runners are saved as one Gist, and the AI grader reads the Gist. The JavaScript and frontend templates use this.
- **`link`**: students paste a link. The AI grader only reads a **GitHub file link** (`https://github.com/you/repo/blob/main/file.js`) or a **GitHub issue link**. A github.io page link is not graded, so everything graded goes in that one file. An issue link is a good way to grade planning work: students write their plan as an issue and submit its link.

The grader also reads the lesson page itself:

- **Weighted hacks.** A heading worded `Hack #1 (Weight: 20%)` gives that hack its weight, and the grader scores it against the instructions right under the heading (the first 600 characters). It needs at least two weighted hacks. Keep the headings the templates use, and keep each set of instructions short and checkable.
- **The rubric.** The backend writes each assignment's rubric from the lesson page. Until it has one, the grader uses a default rubric and regrades later. A clear objective, grading plan and hack instructions make a better rubric.

## Styling: OCS Sass elements, not page CSS

Plain CSS styles one page: its colors and sizes are written into that page. OCS Sass styles a type of thing once for the whole site, such as a card, a grid or a button, and every page reuses it by class name. The `ocs__` classes read the reader's saved theme, so a page built from them still reads well under Midnight or Light. Colors written into a page stay the same, and can become unreadable.

- **Compose existing elements.** `ocs__card`, `ocs__grid`, `ocs__links`, `ocs__btn`, `ocs__table`, `ocs__callout`.
- **No styles in a lesson.** No `<style>` block, no `style="..."` attribute, no colors written as `#hex`, `rgb()`, `white` or `black`, and no new class names. The only CSS in the frontend template is the "before" code that students rewrite.
- **New Sass goes in a shared element.** When no class does the job, add or extend an element under `_sass/open-coding/elements/`, built from the mixins in `_sass/open-coding/mixins/` and named by type (a `grid`, not a `grades-grid`), so any page can use it. That is its own PR, never part of a lesson.

Learn the classes in the [SASS Reference]({{ site.baseurl }}/navigation/sass/) and the lesson [Designing SASS Utilities and Runners like Tailwind]({{ site.baseurl }}/csa/unit_03/sass-utilities-runners). The [UI Builder]({{ site.baseurl }}/ui-builder/) builds whole pages from these classes.

## Before you open a PR

- **Front matter.** Delete `hide: true` and `lesson_status: draft`, add `courses`, and set a unique `permalink`. Leave `assignment: false` until the lesson is ready to grade.
- **One runner per cell.** Put each runner in its own cell, with its marker on the first line (after `%%js` or `%%html`).
- **Liquid.** Don't write double curly braces or curly-brace-percent tags in a notebook, except the site's base URL.
- **Runners.** Build the site and run every runner. Starter code should fail its checks, and your solution should pass them.
- **Themes.** Save the Light and Midnight themes under Preferences, then check that the page still reads well.
- **Small PR.** Your notebook only: no screenshots or unrelated files.

## Next: Teaching JavaScript

In Sprint 2, CSSE students teach JavaScript lessons to each other. Each student owns part of a lesson, a popcorn hack and the homework. Start from the JavaScript template, and read the [Lesson Planning]({{ site.baseurl }}/csse/sprint2/outline) guide for the teaching day.
