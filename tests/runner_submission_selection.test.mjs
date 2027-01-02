import assert from "node:assert/strict";
import test from "node:test";

// Students pick which runners a code submission sends (issue #71). Minimal page stand-ins:
// runner-io only needs querySelectorAll, dataset, a few child lookups, localStorage and events.
const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => (storage.has(key) ? storage.get(key) : null),
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
};
let containers = [];
const events = [];
globalThis.document = {
  querySelectorAll: () => containers,
  dispatchEvent: (event) => events.push(event),
};

function runner({ id, kind, lang = "python", title, declaredLanguage, fileName, fileSource }) {
  const children = {
    ".languageSelect": kind || declaredLanguage || fileName ? null : { value: lang },
    ".challenge-box": { querySelector: (selector) => ({ textContent: selector === "h3" ? title : "Do the task." }) },
  };
  return {
    dataset: {
      runnerId: id,
      storageKey: `page_${id}`,
      ...(kind ? { runnerKind: kind } : {}),
      ...(declaredLanguage ? { runnerLanguage: declaredLanguage } : {}),
      ...(fileName ? { fileName } : {}),
      ...(fileSource ? { fileSource } : {}),
    },
    querySelector: (selector) => children[selector] ?? null,
  };
}

const io = await import("../_projects/systems/runners/js/runner-io.js");
const { submissionError } = await import("../_projects/systems/runners/js/runner-submission.js");

const ids = (els) => els.map((el) => el.dataset.runnerId);

test.beforeEach(() => {
  storage.clear();
  events.length = 0;
  containers = [
    runner({ id: "warmup", title: "Code Runner Challenge #1" }),
    runner({ id: "hack-1", title: "Popcorn Hack #1" }),
    runner({ id: "hack-2", lang: "java", title: "Homework Hack" }),
    runner({ id: "why", kind: "reflection", title: "Reflection #1" }),
  ];
});

test("nothing is selected by default, so lesson creators never mark runners", () => {
  assert.deepEqual(io.selectedRunners(), []);
  assert.match(submissionError(), /Select at least one runner/);
});

test("selecting a runner survives a reload and can be undone", () => {
  io.setRunnerSelected(containers[1], true);
  assert.equal(storage.get("page_hack-1__submit"), "true");
  assert.deepEqual(ids(io.selectedRunners()), ["hack-1"]);

  io.setRunnerSelected(containers[1], false);
  assert.equal(storage.has("page_hack-1__submit"), false);
  assert.deepEqual(io.selectedRunners(), []);
});

test("every change is announced so the toggles and the submit panel stay in step", () => {
  io.setRunnerSelected(containers[2], true);
  io.setRunnerSelected(containers[2], false);

  assert.deepEqual(events.map((e) => [e.type, e.detail.selected]), [
    [io.SELECTION_CHANGE_EVENT, true],
    [io.SELECTION_CHANGE_EVENT, false],
  ]);
});

test("unsaved runners that were not selected never block the submit", () => {
  storage.set("page_hack-1", "print('hack')");
  io.setRunnerSelected(containers[1], true);

  assert.equal(io.unsavedRunners().length, 3, "the other runners are still unsaved");
  assert.equal(submissionError(), null);
});

test("a selected runner with nothing saved blocks the submit and is named", () => {
  storage.set("page_hack-1", "print('hack')");
  io.setRunnerSelected(containers[1], true);
  io.setRunnerSelected(containers[2], true);

  assert.deepEqual(ids(io.submissionStatus().selectedUnsaved), ["hack-2"]);
  assert.match(submissionError(), /Save these selected runners.*Homework Hack/);
});

test("only selected runners are bundled, keeping their usual file names", () => {
  storage.set("page_warmup", "print('practice')");
  storage.set("page_hack-2", "System.out.println(1);");
  storage.set("page_why", "Loops avoid repetition.");
  io.setRunnerSelected(containers[2], true);
  io.setRunnerSelected(containers[3], true);

  assert.deepEqual(Object.keys(io.readRunners({ selectedOnly: true })), ["hack-2.java", "why.md"]);
  assert.deepEqual(io.readRunnerKinds({ selectedOnly: true }), { "hack-2.java": "code", "why.md": "reflection" });
  // Without the option every saved runner is read, as the Gist export button expects.
  assert.deepEqual(Object.keys(io.readRunners()), ["warmup.py", "hack-2.java", "why.md"]);
});

test("runners without a language menu are bundled in the language they declare", () => {
  containers = [
    runner({ id: "jokes", title: "API Runner", declaredLanguage: "javascript" }),
    runner({ id: "jokes-ui", title: "API UI", declaredLanguage: "javascript" }),
  ];
  storage.set("page_jokes", "// @request GET count: Count jokes\nreturn fetch(url);");
  storage.set("page_jokes-ui", "// @request count\noutputElement.textContent = response.data.count;");
  containers.forEach((el) => io.setRunnerSelected(el, true));

  assert.deepEqual(Object.keys(io.readRunners({ selectedOnly: true })), ["jokes.js", "jokes-ui.js"]);
});

test("file runners are bundled under the student's own file names, beside the API runners", () => {
  containers = [
    runner({ id: "hacks-votes-py", title: "hacks/votes.py", fileName: "votes.py" }),
    runner({ id: "hacks-vote-http", title: "hacks/vote.http", fileName: "vote.http" }),
    runner({ id: "votes", title: "API Runner", declaredLanguage: "javascript" }),
  ];
  containers.forEach((el) => { storage.set(el.dataset.storageKey, "saved"); io.setRunnerSelected(el, true); });

  assert.deepEqual(io.readRunnerKinds({ selectedOnly: true }), { "votes.py": "code", "vote.http": "code", "votes.js": "code" });
});

test("GitHub file runners save a link, and a submission reads the pushed file", async () => {
  const link = "https://github.com/team/survey-app/blob/main/hacks/candy/votes.py";
  containers = [
    runner({ id: "hacks-votes-py", title: "votes.py", fileName: "votes.py", fileSource: "github" }),
    runner({ id: "votes", title: "API Runner", declaredLanguage: "javascript" }),
  ];
  storage.set("page_hacks-votes-py", link);
  storage.set("page_votes", "return fetch(url);");
  containers.forEach((el) => io.setRunnerSelected(el, true));
  const requested = [];
  const fetchImpl = async (url) => { requested.push(url); return new Response("def init_votes():\n    pass\n"); };

  // localStorage and the synchronous reader hold only the link.
  assert.match(io.readRunners({ selectedOnly: true })["votes.py"].content, /:\n\nhttps:\/\/github\.com\/team/);
  const files = await io.fetchRunnerFiles({ selectedOnly: true }, fetchImpl);

  assert.deepEqual(Object.keys(files), ["votes.py", "votes.js"]);
  assert.deepEqual(requested, ["https://raw.githubusercontent.com/team/survey-app/main/hacks/candy/votes.py"]);
  assert.equal(files["votes.py"].content,
    `Question: votes.py\nDo the task.\n\nAnswer (runner: hacks-votes-py, from ${link}):\n\ndef init_votes():\n    pass`);
  assert.match(files["votes.js"].content, /return fetch\(url\);$/);
  assert.deepEqual(io.readRunnerKinds({ selectedOnly: true }), { "votes.py": "code", "votes.js": "code" });
});

test("a GitHub file that cannot be read stops the submission and names the file", async () => {
  containers = [runner({ id: "hacks-vote-http", title: "vote.http", fileName: "vote.http", fileSource: "github" })];
  storage.set("page_hacks-vote-http", "https://github.com/team/survey-app/blob/main/hacks/candy/vote.http");
  io.setRunnerSelected(containers[0], true);

  await assert.rejects(io.fetchRunnerFiles({ selectedOnly: true }, async () => new Response("", { status: 404 })),
    /^Error: vote\.http: GitHub can't find this file/);
  // A runner left out of the submission is never fetched.
  io.setRunnerSelected(containers[0], false);
  assert.deepEqual(await io.fetchRunnerFiles({ selectedOnly: true }, () => assert.fail("fetched")), {});
});

test("unnamed runners keep their position-based name when earlier runners are skipped", () => {
  containers = [runner({ title: "Practice" }), runner({ title: "Popcorn Hack" })];
  containers.forEach((el, i) => { el.dataset.storageKey = `page_unnamed_${i}`; storage.set(`page_unnamed_${i}`, "x = 1"); });
  io.setRunnerSelected(containers[1], true);

  assert.deepEqual(Object.keys(io.readRunners({ selectedOnly: true })), ["runner_2.py"]);
});

test("the manifest summary lists submitted and skipped runners by id and title", () => {
  storage.set("page_hack-1", "print('hack')");
  storage.set("page_warmup", "print('practice')");
  io.setRunnerSelected(containers[1], true);

  assert.deepEqual(io.runnerSelectionSummary(), {
    total: 4,
    submitted: [{ id: "hack-1", title: "Popcorn Hack #1" }],
    skipped: [
      { id: "warmup", title: "Code Runner Challenge #1" },
      { id: "hack-2", title: "Homework Hack" },
      { id: "why", title: "Reflection #1" },
    ],
  });
});

test("a page with no runners cannot be submitted", () => {
  containers = [];
  assert.match(submissionError(), /no runners/);
});

test("a transferred dependency must be saved before its selected runner can be submitted", () => {
  const selected = containers[1];
  storage.set("page_hack-1", "old saved code");
  io.setRunnerSelected(selected, true);
  selected.dataset.dependencyDirty = "true";
  assert.equal(io.readRunner(selected), null);
  assert.match(submissionError(), /save/i);
  assert.deepEqual(io.readRunners({ selectedOnly: true }), {});

  storage.set("page_hack-1", "complete program with transferred class");
  delete selected.dataset.dependencyDirty;
  assert.equal(submissionError(), null);
  assert.match(io.readRunners({ selectedOnly: true })["hack-1.py"].content, /transferred class/);
});
