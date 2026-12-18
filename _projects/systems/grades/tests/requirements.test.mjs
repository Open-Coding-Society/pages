import assert from "node:assert/strict";
import test from "node:test";

import { REQUIREMENT_MESSAGES, RequirementsApi, RequirementsApiError } from "../js/requirements/requirements-api.js";
import {
  createUnitLabel, dateLabel, formatProgress, lessonsShort, mergeStudents, requirementBody, requirementTitle,
} from "../js/requirements/requirements-format.js";
import {
  lessonHref, renderProgressTable, renderRequirementList, renderSearchResults, renderStudentChips, renderUnitOptions,
} from "../js/requirements/requirements-render.js";

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

// ---- request class

function respond(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => {
    if (body === undefined) throw new SyntaxError("not JSON");
    return body;
  } };
}

function apiAnswering(response) {
  const calls = [];
  const api = new RequirementsApi({
    javaURI: "https://spring.test",
    fetchOptions: { credentials: "include", method: "GET", headers: { "X-Origin": "client" } },
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      if (response instanceof Error) throw response;
      return response;
    },
  });
  return { api, calls };
}

test("create posts the body with the shared fetch options and returns the saved requirement", async () => {
  const { api, calls } = apiAnswering(respond(201, { id: "r1" }));
  const body = { unit: "java:1", requiredCount: 3, dueDate: null, studentIds: [4] };

  assert.deepEqual(await api.create(body), { id: "r1" });
  assert.equal(calls[0].url, "https://spring.test/api/lesson-requirements");
  assert.equal(calls[0].options.method, "POST");
  assert.equal(calls[0].options.credentials, "include");
  assert.deepEqual(JSON.parse(calls[0].options.body), body);
});

test("each call uses its own route, with ids and query text encoded", async () => {
  const { api, calls } = apiAnswering(respond(200, []));
  await api.list();
  await api.update("a/b", {});
  await api.progress("r 1");
  await api.units();

  assert.deepEqual(calls.map(({ url, options }) => `${options.method} ${url.replace("https://spring.test", "")}`), [
    "GET /api/lesson-requirements",
    "PUT /api/lesson-requirements/a%2Fb",
    "GET /api/lesson-requirements/r%201/progress",
    "GET /api/lesson-requirements/units",
  ]);
  assert.equal(calls[0].options.body, undefined);
});

test("delete resolves to null on 204 without reading a body", async () => {
  const { api, calls } = apiAnswering(respond(204));
  assert.equal(await api.remove("r1"), null);
  assert.equal(calls[0].options.method, "DELETE");
});

test("Spring's error text is kept on a 400", async () => {
  const { api } = apiAnswering(respond(400, { error: "Unit java:9 has no lessons" }));
  await assert.rejects(api.create({}), (error) => error instanceof RequirementsApiError
    && error.status === 400 && error.message === "Unit java:9 has no lessons");
});

test("a 403 without a message explains who may use the section", async () => {
  const { api } = apiAnswering(respond(403));
  await assert.rejects(api.list(), { status: 403, message: REQUIREMENT_MESSAGES[403] });
});

test("a server that was not reached is status 0 with a network message", async () => {
  const { api } = apiAnswering(new TypeError("Failed to fetch"));
  await assert.rejects(api.list(), { status: 0, message: REQUIREMENT_MESSAGES.network });
});

test("an error page that is not JSON still reports the status", async () => {
  const { api } = apiAnswering(respond(502));
  await assert.rejects(api.list(), { status: 502, message: "The request failed (HTTP 502)." });
});

test("the people and group searches keep only what the picker needs, without mentors", async () => {
  const { api: people } = apiAnswering(respond(200, [{ id: 1, uid: "alex", name: "Alex", grades: [1] }, { uid: "noid" }]));
  assert.deepEqual(await people.searchPeople("al"), [{ id: 1, uid: "alex", name: "Alex" }]);

  const { api: groups } = apiAnswering(respond(200, [{
    id: 9, name: "CSA", period: "3", course: "CSA",
    members: [{ id: 1, uid: "alex", name: "Alex" }, { id: 2, uid: "mentor", name: "M", mentor: true }],
  }]));
  const [group] = await groups.searchGroups("CSA");
  assert.equal(group.period, "3");
  assert.deepEqual(group.members.map((member) => member.uid), ["alex"]);
});

test("the client refuses to start without javaURI", () => {
  assert.throws(() => new RequirementsApi({}), /javaURI/);
});

// ---- formatting

const ROWS = [
  { personId: 1, uid: "alex", name: "Alex", completedCount: 3, requiredCount: 3, met: true,
    lessons: [{ assignmentId: 10, name: "A", contentUrl: "csa/a", firstSubmittedAt: "2027-01-16T08:00", late: true }] },
  { personId: 2, uid: "blake", name: "Blake", completedCount: 1, requiredCount: 3, met: false, lessons: [] },
];

test("progress rows read 'x of N' with status, shortfall and late count", () => {
  const { rows, counts } = formatProgress(ROWS);
  assert.deepEqual(rows.map((row) => [row.label, row.status, row.shortBy, row.lateCount]),
    [["3 of 3", "met", 0, 1], ["1 of 3", "short", 2, 0]]);
  assert.deepEqual(counts, { total: 2, met: 1, short: 1 });
});

test("the not-met filter keeps only students who are short, and the counts stay whole-class", () => {
  const { rows, counts } = formatProgress(ROWS, "not-met");
  assert.deepEqual(rows.map((row) => row.uid), ["blake"]);
  assert.equal(counts.total, 2);
});

test("a missing progress list formats as empty", () => {
  assert.deepEqual(formatProgress(null), { rows: [], counts: { total: 0, met: 0, short: 0 } });
  assert.equal(lessonsShort({ completedCount: 5, requiredCount: 3 }), 0);
});

const unitLabel = createUnitLabel({
  primaryTopics: ["Python", "Java", "JavaScript"],
  unitNames: { java: { 1: "Using Objects and Methods", 2: "Selection and Iteration" } },
});

test("unit keys read as the topic, the unit and its Topics name", () => {
  assert.equal(unitLabel("java:2"), "Java Unit 2 · Selection and Iteration");
  assert.equal(unitLabel("javascript:3"), "JavaScript Unit 3");
  assert.equal(unitLabel("rust:1"), "rust Unit 1", "a topic Topics does not list keeps its key");
  assert.equal(unitLabel("Arrays"), "Arrays", "other text reads as it is");
});

test("titles name the unit and count its lessons", () => {
  assert.equal(requirementTitle({ unit: "java:1", requiredCount: 3, lessonCount: 15 }, unitLabel),
    "Java Unit 1 · Using Objects and Methods: any 3 of 15 lessons");
  assert.equal(requirementTitle({ unit: "java:2", requiredCount: 1 }), "java:2: any 1 lesson");
});

test("unit options name each unit with its lesson count", () => {
  const html = renderUnitOptions([{ unit: "java:1", lessonCount: 15 }, { unit: "java:2", lessonCount: 1 }],
    "java:2", escapeHtml, unitLabel);
  assert.match(html, /value="java:1"[^>]*>\s*Java Unit 1 · Using Objects and Methods \(15 lessons\)/);
  assert.match(html, /value="java:2"[^>]*selected>\s*Java Unit 2 · Selection and Iteration \(1 lesson\)/);
});

test("dates read as written, whatever the time zone", () => {
  assert.equal(dateLabel("2027-01-15"), "Jan 15, 2027");
  assert.equal(dateLabel("2027-01-15T23:59:59"), "Jan 15, 2027");
  assert.equal(dateLabel(null), "");
});

test("students merge once each, sorted by name", () => {
  const merged = mergeStudents([{ id: 2, name: "blake" }], [{ id: 1, name: "Alex" }, { id: 2, name: "blake" }, null]);
  assert.deepEqual(merged.map((student) => student.id), [1, 2]);
});

test("the form becomes Spring's body, or the first problem", () => {
  const form = { unit: "java:1", requiredCount: "3", dueDate: "", students: [{ id: 4 }], lessonCount: 5 };
  assert.deepEqual(requirementBody(form).body,
    { unit: "java:1", requiredCount: 3, dueDate: null, studentIds: [4] });
  assert.equal(requirementBody({ ...form, unit: "" }).error, "Choose a unit.");
  assert.match(requirementBody({ ...form, requiredCount: "0" }).error, /at least 1/);
  assert.match(requirementBody({ ...form, requiredCount: "2.5" }).error, /whole number/);
  assert.equal(requirementBody({ ...form, requiredCount: "6" }).error, "This unit has only 5 lessons.");
  assert.match(requirementBody({ ...form, dueDate: "1/15/2027" }).error, /2027-01-15/);
  assert.equal(requirementBody({ ...form, students: [] }).error, "Add at least one student.");
});

// ---- escaping

const HOSTILE = '<img src=x onerror="alert(1)">';

test("progress escapes student names, uids, lesson titles and URLs", () => {
  const html = renderProgressTable(formatProgress([{
    personId: 1, uid: HOSTILE, name: HOSTILE, completedCount: 1, requiredCount: 1, met: true,
    lessons: [{ assignmentId: 1, name: HOSTILE, contentUrl: '"><script>x</script>', firstSubmittedAt: null, late: false }],
  }]), "/base", escapeHtml);
  assert.doesNotMatch(html, /<img|<script/);
  assert.match(html, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
});

test("lesson links always stay on this site", () => {
  assert.equal(lessonHref("/base", "csa/lesson"), "/base/csa/lesson");
  assert.equal(lessonHref("", "//evil.example/x"), "/evil.example/x");
  assert.equal(lessonHref("", "javascript:alert(1)"), "/javascript:alert(1)");
});

test("lists, chips, units and search results escape what people typed", () => {
  const requirement = { id: '"r', unit: HOSTILE, requiredCount: 1, lessonCount: 1, studentCount: 1, dueDate: null };
  const pieces = [
    renderRequirementList([requirement], null, escapeHtml, unitLabel),
    renderRequirementList([{ ...requirement, unit: `java:1` }], null, escapeHtml,
      createUnitLabel({ primaryTopics: ["Java"], unitNames: { java: { 1: HOSTILE } } })),
    renderStudentChips([{ id: 1, name: HOSTILE }], escapeHtml),
    renderUnitOptions([{ unit: HOSTILE, lessonCount: 2 }], "", escapeHtml, unitLabel),
    renderSearchResults({ groups: [{ id: 1, name: HOSTILE, period: HOSTILE, members: [] }],
      people: [{ id: 2, uid: HOSTILE, name: HOSTILE }] }, escapeHtml),
  ];
  for (const html of pieces) assert.doesNotMatch(html, /<img/);
  assert.match(pieces[0], /data-select-requirement="&quot;r"/);
});

test("progress shows Met and Not met pills and a late marker", () => {
  const html = renderProgressTable(formatProgress(ROWS), "", escapeHtml);
  assert.match(html, /ocs__status-pill--good">Met</);
  assert.match(html, /ocs__status-pill--bad">Not met</);
  assert.match(html, /2 short/);
  assert.match(html, /1 late/);
  assert.match(html, /href="\/csa\/a"/);
});
