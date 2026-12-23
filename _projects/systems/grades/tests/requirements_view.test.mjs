// The Requirements section wired to its elements, on the Messages system's fake DOM: units load
// once and read with their Topics names, and the form sends Spring a unit key, no course.
import assert from "node:assert/strict";
import test from "node:test";

import { fakeEvent, installFakeDom, settle } from "../../messages/tests/fake-dom.mjs";
import { mountRequirements } from "../js/requirements/requirements-view.js";

const IDS = [
  "requirement-form", "requirement-form-title", "requirement-unit", "requirement-count", "requirement-due",
  "requirement-student-search", "requirement-student-results", "requirement-students", "requirement-form-status",
  "requirement-submit", "requirement-cancel", "requirements-error", "requirements-list",
  "requirement-progress-panel", "requirement-progress-title", "requirement-progress-summary", "requirement-progress",
];

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

const UNITS = [{ unit: "java:1", lessonCount: 15 }, { unit: "java:2", lessonCount: 14 }];
const STORED = { id: "r1", unit: "java:2", requiredCount: 3, dueDate: null, lessonCount: 14, studentCount: 1,
  students: [{ id: 4, uid: "alex", name: "Alex" }] };

function section() {
  const { document } = installFakeDom();
  const root = document.createElement("section");
  const elements = {};
  for (const id of IDS) {
    elements[id] = document.createElement(id === "requirement-unit" ? "select" : "div");
    elements[id].id = id;
    root.append(elements[id]);
  }
  elements["requirement-form"].reset = () => {};
  // The fake DOM has no #id selector; the view only looks its elements up by id.
  const querySelector = root.querySelector.bind(root);
  root.querySelector = (selector) => (selector.startsWith("#") ? elements[selector.slice(1)] ?? null : querySelector(selector));
  return { root, elements };
}

/** A RequirementsApi stand-in that records calls; `units` may be a promise the test settles. */
function fakeApi({ units = Promise.resolve(UNITS), list = [STORED] } = {}) {
  const calls = [];
  return {
    calls,
    units: (...args) => { calls.push(["units", ...args]); return units; },
    list: async () => { calls.push(["list"]); return list; },
    create: async (body) => { calls.push(["create", body]); return { ...body, id: "r2" }; },
    update: async (id, body) => { calls.push(["update", id, body]); return { ...body, id }; },
    progress: async () => [],
    searchPeople: async () => [{ id: 4, uid: "alex", name: "Alex" }],
    searchGroups: async () => [],
  };
}

const mount = (root, api) => mountRequirements({
  root, api, escapeHtml, baseUrl: "",
  primaryTopics: ["Python", "Java"],
  unitNames: { java: { 1: "Using Objects and Methods", 2: "Selection and Iteration" } },
});

const click = (element, target) => element.dispatchEvent(fakeEvent("click", { target }));

function button(document, attribute, value) {
  const element = document.createElement("button");
  element.setAttribute(attribute, value);
  return element;
}

test("units load once, with no course, and read with their Topics names", async () => {
  const { root, elements } = section();
  const api = fakeApi();
  await mount(root, api);
  await settle();

  assert.deepEqual(api.calls.filter(([name]) => name === "units"), [["units"]]);
  const options = elements["requirement-unit"].innerHTML;
  assert.match(options, /Java Unit 1 · Using Objects and Methods \(15 lessons\)/);
  assert.match(options, /value="java:2"/);
  assert.equal(elements["requirement-unit"].disabled, false);
});

test("creating sends the unit key, the count and the students, and no course", async () => {
  const { root, elements } = section();
  const api = fakeApi();
  await mount(root, api);
  await settle();

  const search = elements["requirement-student-search"];
  search.value = "al";
  search.dispatchEvent(fakeEvent("input"));
  await new Promise((resolve) => setTimeout(resolve, 300)); // the search waits for typing to pause
  click(elements["requirement-student-results"], button(document, "data-add-person", "4"));

  elements["requirement-unit"].value = "java:1";
  elements["requirement-count"].value = "2";
  elements["requirement-form"].dispatchEvent(fakeEvent("submit"));
  await settle();

  assert.deepEqual(api.calls.find(([name]) => name === "create"),
    ["create", { unit: "java:1", requiredCount: 2, dueDate: null, studentIds: [4] }]);
});

test("editing before the units arrive keeps the requirement's unit chosen", async () => {
  const { root, elements } = section();
  let deliverUnits;
  const api = fakeApi({ units: new Promise((resolve) => { deliverUnits = resolve; }) });
  await mount(root, api);

  click(elements["requirements-list"], button(document, "data-edit-requirement", "r1"));
  assert.equal(elements["requirement-form-title"].textContent,
    "Edit: Java Unit 2 · Selection and Iteration: any 3 of 14 lessons");

  deliverUnits(UNITS);
  await settle();
  assert.match(elements["requirement-unit"].innerHTML, /value="java:2"[^>]*selected/);
});
