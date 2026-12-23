import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// The Grader View shows what students typed (their name, comment, reflection and submission)
// to the teacher or grader who opens it. None of it may reach the page as markup.
const page = readFileSync(new URL("../pages/assign-grades.md", import.meta.url), "utf8");
const script = page.match(/<script type="module">([\s\S]*?)<\/script>/)[1]
  .replace(/^\s*import .*$/m, "");

const PAYLOAD = "<img src=x onerror=alert(1)>";

function element() {
  const listeners = {};
  return {
    innerHTML: "", textContent: "", children: [], listeners,
    classList: { add() {}, remove() {} },
    appendChild(child) { this.children.push(child); },
    addEventListener(type, handler) { listeners[type] = handler; },
    querySelector() { return this.button ??= element(); },
  };
}

async function loadPage(responses) {
  const elements = {};
  const document = {
    getElementById: (id) => (elements[id] ??= element()),
    createElement: () => element(),
    addEventListener() {},
  };
  const window = {};
  const fetch = async (url) => ({ json: async () => responses(String(url)) });
  const AsyncFunction = (async () => {}).constructor;
  const run = new AsyncFunction("window", "document", "fetch", "javaURI", "fetchOptions", "alert",
    `${script}\nreturn { fetchAssignments };`);
  const { fetchAssignments } = await run(window, document, fetch, "https://spring.test", {}, () => {});
  return { elements, window, fetchAssignments };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

test("student-typed submission fields are shown as text to the grader", async () => {
  const { elements, window } = await loadPage(() => [{
    submitter: { id: 3, name: PAYLOAD },
    assignment: { id: 9 },
    isGroup: false,
    content: { type: "link", url: `https://example.com/${PAYLOAD}` },
    comment: PAYLOAD,
    selfAssessmentReflection: `"${PAYLOAD}`,
    technicalExcellence: 4,
    grade: null,
  }]);
  window.viewSubmissions(9, PAYLOAD);
  await flush();
  const [row] = elements.submissionsList.children;
  assert.ok(row, "a submission row is rendered");
  assert.ok(!row.innerHTML.includes("<img"), row.innerHTML);
  assert.match(row.innerHTML, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.ok(row.innerHTML.includes("Tech 4/5"));
});

test("assignment names reach the View Submissions button as data, not script", async () => {
  const { elements, fetchAssignments } = await loadPage(() => [{
    id: 9, name: `x'); alert(1); ('${PAYLOAD}`, type: "HW", description: PAYLOAD, points: 5, dueDate: "2026-12-01",
  }]);
  fetchAssignments();
  await flush();
  const [row] = elements.assignmentList.children;
  assert.ok(!row.innerHTML.includes("<img"), row.innerHTML);
  assert.ok(!row.innerHTML.includes("onclick"), "no inline handler is built from the name");
  assert.equal(typeof row.button.listeners.click, "function");
});
