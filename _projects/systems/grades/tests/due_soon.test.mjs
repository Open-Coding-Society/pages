// "Due soon" on My Submissions (js/submissions/due-soon.js).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { dueLabel, mountDueSoon, renderDueSoon } from "../js/submissions/due-soon.js";

const escapeHtml = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const now = new Date(2027, 0, 15, 23, 30);
const loops = { id: 1, name: "Loops", contentUrl: "/csa/loops", dueDate: "2027-01-16", courses: ["CSA", "CSP"], submitted: false, overdue: false };

test("due dates read as days from the viewer's today", () => {
  assert.equal(dueLabel("2027-01-15", now), "Today");
  assert.equal(dueLabel("2027-01-16", now), "Tomorrow");
  assert.match(dueLabel("2027-01-20", now), /20.* · in 5 days$/);
  assert.match(dueLabel("2027-01-14", now), /14.* · 1 day late$/);
  assert.match(dueLabel("2027-01-08", now), / · 7 days late$/);
  // Across the day the clocks change in March
  assert.match(dueLabel("2027-03-16", new Date(2027, 2, 13, 12)), / · in 3 days$/);
});

test("each row links its lesson, names its courses and says where it stands", () => {
  const html = renderDueSoon([
    loops,
    { ...loops, name: "<b>Quiz</b>", contentUrl: null, submitted: true },
    { ...loops, name: "Old", dueDate: "2027-01-10", overdue: true },
  ], { escapeHtml, baseUrl: "/site", now });
  assert.match(html, /<a href="\/site\/csa\/loops">Loops<\/a>/);
  assert.match(html, /CSA, CSP/);
  assert.match(html, /<td>&lt;b>Quiz&lt;\/b><\/td>/);
  assert.match(html, /2 to hand in/);
  for (const status of ["Not submitted", "Submitted", "Overdue"]) assert.match(html, new RegExp(`>${status}<`));
  assert.match(renderDueSoon([{ ...loops, submitted: true }], { escapeHtml, now }), /Everything due soon is handed in/);
});

test("the section shows only when there is something due", async () => {
  const { fetch: realFetch } = globalThis;
  const realWarn = console.warn;
  console.warn = () => {};
  const mount = async (answer) => {
    const root = { hidden: true, innerHTML: "" };
    globalThis.fetch = answer;
    await mountDueSoon({ root, javaURI: "https://spring.test", fetchOptions: { credentials: "include" }, escapeHtml, baseUrl: "" });
    return root;
  };
  try {
    let asked;
    const shown = await mount(async (url, options) => { asked = [url, options]; return { ok: true, json: async () => [loops] }; });
    assert.deepEqual(asked, ["https://spring.test/api/assignments/upcoming?days=14", { credentials: "include" }]);
    assert.equal(shown.hidden, false);
    assert.match(shown.innerHTML, /Loops/);
    assert.equal((await mount(async () => ({ ok: true, json: async () => [] }))).hidden, true);
    assert.equal((await mount(async () => ({ ok: false, status: 404 }))).hidden, true);
    assert.equal((await mount(async () => { throw new Error("offline"); })).hidden, true);
  } finally {
    globalThis.fetch = realFetch;
    console.warn = realWarn;
  }
});

test("the page has the section inside My Submissions, hidden until it is filled", () => {
  const page = readFileSync(new URL("../pages/submissions.md", import.meta.url), "utf8");
  const mine = page.slice(page.indexOf('data-section="my-submissions"'), page.indexOf('id="my-submissions-container"'));
  assert.match(mine, /<section id="due-soon"[^>]* hidden><\/section>/);
  assert.match(page, /mountDueSoon\(\{[\s\S]*?getElementById\('due-soon'\)/);
});
