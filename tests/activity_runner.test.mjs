// assets/js/activity-runner.js: what a lesson shows and submits for every answer Flask can give about its game levels.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { fakeEvent, installFakeDom } from "../_projects/systems/messages/tests/fake-dom.mjs";

const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
  clear: () => storage.clear(),
};

const { mountActivityRunner, readLevels, recordText } = await import("../assets/js/activity-runner.js");
const { SAVED_CHANGE_EVENT, readRunners, readRunnerKinds, setRunnerSelected } = await import("../assets/js/runner-io.js");
const { submissionError } = await import("../assets/js/runner-submission.js");

const LEVELS = [
  { activity_id: "build_computer.identify_components", title: "Identify the components" },
  { activity_id: "build_computer.assemble_system", title: "Assemble the system" },
  { activity_id: "build_computer.build_your_own", title: "Build your own PC" },
];
const KEY = "_csp_unit-4_build-a-pc_game-levels";
const NOW = new Date("2027-01-04T18:00:00Z");
const done = (at, more = {}) => ({
  activity_id: LEVELS[at].activity_id, finished: true, first_completed_at: "2027-01-04T17:00:00Z",
  best_score: 90, tries: 2, duration_s: 340, mistakes: 1, hints: 0, ...more,
});
const answer = (status, body) => ({ ok: status < 400, status, json: async () => body });
const results = (activities, uid = "ada") => answer(200, { lesson_id: "/csp/unit-4/build-a-pc", uid, activities });
const settle = () => new Promise((resolve) => { setTimeout(resolve, 5); });

/** The page with one runner. reply is Flask's answer, or a function that gives it. */
function lesson(reply, { saved = null } = {}) {
  const { document, window } = installFakeDom(); // a new page, without the last test's runner
  document.querySelectorAll = (selector) => document.body.querySelectorAll(selector);
  localStorage.clear();
  if (saved !== null) localStorage.setItem(KEY, saved);
  const container = document.createElement("div");
  container.className = "code-runner-container";
  Object.assign(container.dataset, { runnerId: "game-levels", runnerKind: "activity", storageKey: KEY, lessonId: "/csp/unit-4/build-a-pc" });
  const box = document.createElement("div");
  box.className = "challenge-box";
  for (const [tag, text] of [["h3", "Your game levels"], ["p", "Finish them."]]) box.appendChild(document.createElement(tag)).textContent = text;
  const root = document.createElement("section");
  root.setAttribute("data-activity-root", "");
  container.append(box, root);
  document.body.replaceChildren(container);
  const state = { reply, asked: [] };
  mountActivityRunner(container, LEVELS, {
    pythonURI: "http://flask.test", fetchOptions: { credentials: "include", headers: {} }, loginUrl: "/login", now: () => NOW,
    fetchImpl: async (url, options) => {
      state.asked.push({ url, options });
      const given = typeof state.reply === "function" ? state.reply() : state.reply;
      if (given instanceof Error) throw given;
      return given;
    },
  });
  return {
    state, container,
    status: () => container.querySelector('[role="status"]').textContent,
    rows: () => container.querySelectorAll("tr").slice(1).map((row) => [...row.children].map((cell) => cell.textContent)),
    button: () => container.querySelector("button"),
    saved: () => localStorage.getItem(KEY),
    comeBack: async () => { window.dispatchEvent(fakeEvent("focus")); await settle(); },
  };
}

const NOT_YET = ["Not finished", "–", "–", "–"];

test("nothing finished: every level is listed, and the submission says so", async () => {
  const page = lesson(results([]));
  await settle();
  assert.equal(page.state.asked[0].url, "http://flask.test/api/activities/results?lesson_id=%2Fcsp%2Funit-4%2Fbuild-a-pc");
  assert.equal(page.state.asked[0].options.credentials, "include");
  assert.deepEqual(page.rows(), LEVELS.map(({ title }) => [title, ...NOT_YET]));
  assert.equal(page.status(), "You finished 0 of 3 levels.");
  assert.match(page.saved(), /Levels finished: 0 of 3/);
});

test("one level finished: its best score, time and mistakes show, and the others wait", async () => {
  const page = lesson(results([done(1)]));
  await settle();
  assert.deepEqual(page.rows(), [["Identify the components", ...NOT_YET], ["Assemble the system", "Finished", "90", "6m", "1"], ["Build your own PC", ...NOT_YET]]);
  assert.equal(page.status(), "You finished 1 of 3 levels.");
});

test("all finished: the submission holds the student, each level's result and what the lesson asked", async () => {
  const page = lesson(results([done(2, { best_score: 100, mistakes: 0 }), done(0), done(1, { best_score: 0 })]));
  await settle();
  assert.equal(page.status(), "You finished all 3 levels.");
  assert.match(submissionError(), /Select at least one runner/, "the student adds it, like every runner");
  setRunnerSelected(page.container, true);
  assert.equal(submissionError(), null);
  const { content } = readRunners({ selectedOnly: true })["game-levels.md"];
  assert.ok(content.startsWith("Question: Your game levels\nFinish them."));
  for (const part of ["OCS user ID: ada", "Levels finished: 3 of 3", "| Build your own PC | finished | 100 | 0 | 6m | 2027-01-04T17:00:00Z |", "| Assemble the system | finished | 0 |", "Read from OCS: 2027-01-04T18:00:00.000Z"]) {
    assert.ok(content.includes(part), `${part}\n${content}`);
  }
  assert.deepEqual(readRunnerKinds({ selectedOnly: true }), { "game-levels.md": "activity" }, "not a reflection: Spring would grade that as an essay");
});

test("not logged in: a link to the login, and nothing of the last student stays", async () => {
  const page = lesson(answer(401, { message: "no" }), { saved: "somebody else" });
  assert.equal(page.saved(), null, "gone before Flask answers");
  await settle();
  assert.match(page.status(), /Log in to OCS/);
  assert.equal(page.container.querySelector("a").getAttribute("href"), "/login");
  assert.deepEqual([page.saved(), page.rows()], [null, []]);
});

test("another student on the same computer: nothing of the last one can be sent, not even while Flask is asked", async () => {
  const page = lesson(results([done(0), done(1), done(2)]));
  await settle();
  setRunnerSelected(page.container, true);
  assert.match(page.saved(), /ada/);
  let answerNow;
  page.state.reply = () => new Promise((resolve) => { answerNow = resolve; });
  await page.comeBack();
  assert.equal(page.saved(), null);
  assert.match(submissionError(), /Your game levels/, "the submit waits for the new answer");
  answerNow(results([done(0)], "ben"));
  await settle();
  assert.equal(page.status(), "You finished 1 of 3 levels.");
  assert.match(page.saved(), /OCS user ID: ben/);
  assert.equal(submissionError(), null);
});

test("the results are read again when the page is shown, not when it is hidden", async () => {
  const page = lesson(results([]));
  await settle();
  document.visibilityState = "hidden";
  document.dispatchEvent(fakeEvent("visibilitychange"));
  document.visibilityState = "visible";
  assert.equal(page.state.asked.length, 1);
  document.dispatchEvent(fakeEvent("visibilitychange"));
  assert.equal(page.state.asked.length, 2);
  await settle();
});

test("Flask down, busy or not making sense: say so, submit no old result, and try again works", async (t) => {
  t.mock.method(console, "error", () => {});
  const broken = [new TypeError("Failed to fetch"), answer(503, {}), answer(404, {}), answer(200, { message: "odd" }), answer(200, { uid: "ada", activities: [null] }),
    { ok: true, status: 200, json: async () => { throw new SyntaxError("<html>"); } }];
  for (const reply of broken) {
    const page = lesson(reply, { saved: "old" });
    await settle();
    assert.match(page.status(), /can't be read right now/);
    assert.deepEqual([page.saved(), page.rows()], [null, []]);
    page.state.reply = results([done(0)]);
    page.button().click();
    await settle();
    assert.equal(page.status(), "You finished 1 of 3 levels.");
  }
});

test("403 shows the reason Flask gives", async (t) => {
  t.mock.method(console, "error", () => {});
  const page = lesson(answer(403, { message: "Guest accounts can't use this." }));
  await settle();
  assert.equal(page.status(), "Guest accounts can't use this.");
});

test("a slow first answer, good or bad, never replaces a newer one", async () => {
  const gone = Promise.reject(new TypeError("Failed to fetch"));
  gone.catch(() => {}); // it is handled later, when the runner gets it
  for (const late of [results([done(0), done(1), done(2)], "ada"), answer(503, {}), answer(401, {}), gone]) {
    let finishFirst;
    const page = lesson(() => new Promise((resolve) => { finishFirst = resolve; }));
    page.state.reply = results([done(0)], "ben");
    await page.comeBack();
    finishFirst(late);
    await settle();
    assert.match(page.saved(), /ben/);
    assert.equal(page.status(), "You finished 1 of 3 levels.");
  }
});

test("the submit panel hears of every change, and only a 403 shows Flask's own words", async (t) => {
  t.mock.method(console, "error", () => {});
  const page = lesson(answer(500, { message: "sqlite3.OperationalError" }));
  await settle();
  let heard = 0;
  document.addEventListener(SAVED_CHANGE_EVENT, () => { heard += 1; });
  assert.doesNotMatch(page.status(), /sqlite/);
  page.state.reply = results([]);
  await page.comeBack();
  assert.equal(heard, 2, "once when the old results go, once when the new ones are here");
});

test("a level of another lesson, or one that isn't finished, doesn't count", () => {
  const read = readLevels(LEVELS, [done(0, { finished: false }), { ...done(1), activity_id: "build_network.switch" }]);
  assert.deepEqual(read.map(({ result }) => result), [null, null, null]);
});

test("names stay text, on the page and in the submission", async () => {
  const page = lesson(results([done(0, { best_score: "<img src=x>" })], "<b>x</b>"));
  await settle();
  assert.equal(page.container.querySelector("img, b"), null);
  assert.match(recordText({ uid: "a", levels: readLevels(LEVELS, [done(0, { duration_s: null, mistakes: null })]), now: NOW }), /\| finished \| 90 \| – \| – \|/);
});

test("the build a pc lesson lists the three levels the game sends, and the include passes on what the runner reads", () => {
  const lessonPage = readFileSync(new URL("../_posts/CSP/big-ideas/big-idea-4/2026-12-31-build-a-pc.md", import.meta.url), "utf8");
  const listed = [...lessonPage.split("\n---\n")[0].matchAll(/- activity_id: (\S+)\n\s+title: (.+)/g)].map(([, id, title]) => ({ activity_id: id, title }));
  assert.deepEqual(listed, LEVELS);
  assert.match(lessonPage, /^permalink: \/csp\/unit-4\/build-a-pc$/m, "the lesson's id in Flask");
  const include = readFileSync(new URL("../_includes/runners/activity.html", import.meta.url), "utf8");
  for (const part of ['data-lesson-id="{{ page.permalink }}"', 'data-runner-kind="activity"', "data-storage-key=", "data-activity-root", "{{ page.activities | jsonify }}"]) assert.ok(include.includes(part), part);
});
