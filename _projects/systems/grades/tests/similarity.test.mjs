import assert from "node:assert/strict";
import test from "node:test";

import {
  SimilarityCheck, SimilarityPoller, SimilarityRequests, SimilarityView,
} from "../js/submissions/similarity.js";

const fetchOptions = {
  method: "GET", mode: "cors", cache: "default", credentials: "include",
  headers: { "Content-Type": "application/json", "X-Origin": "client" },
};
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[character]));
const reply = (status, body) => ({ status, ok: status < 400, json: async () => body });

function requestsAnswering(status, body, calls = []) {
  return new SimilarityRequests({
    javaURI: "http://spring.test", fetchOptions,
    request: async (url, options) => { calls.push({ url, options }); return reply(status, body); },
  });
}

test("starting a scan posts with the shared credentials and reads the 202", async () => {
  const calls = [];
  const result = await requestsAnswering(202, { scanId: 30, status: "RUNNING" }, calls).start(7);
  assert.deepEqual(result, { kind: "started", data: { scanId: 30, status: "RUNNING" }, message: "" });
  assert.equal(calls[0].url, "http://spring.test/api/assignments/7/similarity/scan");
  assert.equal(calls[0].options.method, "POST");
  assert.equal(calls[0].options.credentials, "include");
  assert.equal(calls[0].options.headers["X-Origin"], "client");
  assert.equal(calls[0].options.cache, "no-store");
  assert.equal(fetchOptions.method, "GET", "the shared options are not changed");
});

test("each Spring answer becomes one typed result", async () => {
  const kind = async (status, body, call = "latest") => (await requestsAnswering(status, body)[call](7, 3)).kind;
  assert.equal(await kind(200, { status: "DONE", flags: [] }), "scan");
  assert.equal(await kind(200, { flagId: 3 }, "pair"), "pair");
  assert.equal(await kind(409, { code: "SCAN_RUNNING", scanId: 29 }, "start"), "running");
  assert.equal(await kind(403, { code: "NOT_PERMITTED" }, "start"), "forbidden");
  assert.equal(await kind(401, null), "signedOut");
  assert.equal(await kind(404, { code: "NO_SCAN" }), "noScan");
  assert.equal(await kind(404, { code: "FLAG_NOT_FOUND" }, "pair"), "notFound");
  assert.equal(await kind(500, null), "error");

  const offline = new SimilarityRequests({ javaURI: "", fetchOptions, request: async () => { throw new Error("offline"); } });
  assert.deepEqual(await offline.latest(7), { kind: "error", message: "Could not reach Spring: offline" });
  assert.equal((await requestsAnswering(403, {}).start(7)).message, "Only teachers and admins can check similarity.");
});

/** Timers the test runs by hand. */
function manualTimers() {
  const pending = new Map();
  let next = 1;
  return {
    setTimer: (callback) => { pending.set(next, callback); return next++; },
    clearTimer: (id) => pending.delete(id),
    async fire() {
      const [id, callback] = [...pending][0];
      pending.delete(id);
      await callback();
    },
    get count() { return pending.size; },
  };
}

test("polling repeats while the scan runs and stops when it is DONE or FAILED", async () => {
  for (const finalStatus of ["DONE", "FAILED"]) {
    const timers = manualTimers();
    const answers = [{ kind: "scan", data: { status: "RUNNING" } }, { kind: "scan", data: { status: finalStatus } }];
    const seen = [];
    const poller = new SimilarityPoller({ ...timers, load: async () => answers.shift(), onUpdate: (result) => seen.push(result.data.status) });
    poller.start();
    await timers.fire();
    assert.equal(timers.count, 1, "still running, so another read is scheduled");
    await timers.fire();
    assert.deepEqual(seen, ["RUNNING", finalStatus]);
    assert.equal(timers.count, 0);
    assert.equal(poller.running, false);
  }
});

test("polling calls the timer functions without a receiver, as a browser's setTimeout requires", async () => {
  const pending = [];
  // Like window.setTimeout, these throw when called as a method of another object.
  function strictSet(callback) {
    if (this !== undefined) throw new TypeError("Illegal invocation");
    pending.push(callback);
    return pending.length;
  }
  function strictClear() {
    if (this !== undefined) throw new TypeError("Illegal invocation");
  }
  const seen = [];
  const poller = new SimilarityPoller({
    setTimer: strictSet, clearTimer: strictClear,
    load: async () => ({ kind: "scan", data: { status: "DONE" } }), onUpdate: (result) => seen.push(result.data.status),
  });
  poller.start();
  await pending.shift()();
  poller.stop();
  assert.deepEqual(seen, ["DONE"]);
});

test("polling stops on a refusal and when stopped, even mid-read", async () => {
  const timers = manualTimers();
  const refused = new SimilarityPoller({ ...timers, load: async () => ({ kind: "forbidden" }), onUpdate: () => {} });
  refused.start();
  await timers.fire();
  assert.equal(timers.count, 0);

  let finishRead;
  const seen = [];
  const closing = new SimilarityPoller({
    ...timers,
    load: () => new Promise((resolve) => { finishRead = resolve; }),
    onUpdate: (result) => seen.push(result),
  });
  closing.start();
  const reading = timers.fire();
  closing.stop();
  finishRead({ kind: "scan", data: { status: "RUNNING" } });
  await reading;
  assert.deepEqual(seen, [], "a read that ends after stop() is ignored");
  assert.equal(timers.count, 0, "and nothing more is scheduled");
});

const view = new SimilarityView({ escapeHtml });

test("names, reasons and texts are escaped", () => {
  const html = view.scan({
    status: "DONE", startedAt: "2026-12-10T17:00:00Z", finishedAt: "2026-12-10T17:04:00Z",
    submissionsCompared: 3, pairsSentToAi: 1, submissionsUnreadable: 0, pairsSkipped: 0,
    flags: [{ flagId: 1, score: 90, reason: "<img src=x onerror=alert(1)>",
      a: { name: "<script>alert(1)</script>" }, b: { name: "Ben & \"Co\"" } }],
  });
  assert.doesNotMatch(html, /<script>|<img/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /Ben &amp; &quot;Co&quot;/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);

  const pair = view.pair({ score: 70, reason: "<b>same</b>", a: { name: "<i>A</i>", revision: 2, text: "if (a < b) { x = \"</pre>\"; }" },
    b: { name: "B", revision: 1, text: "x" } });
  assert.doesNotMatch(pair, /<b>same<\/b>|<i>A<\/i>/);
  assert.equal((pair.match(/<\/pre>/g) || []).length, 2, "student text cannot close the pre early");
});

test("results list flags by score with a pill, or say there are none", () => {
  const base = { status: "DONE", startedAt: "2026-12-10T17:00:00Z", submissionsCompared: 12, pairsSentToAi: 4 };
  const html = view.scan({ ...base, flags: [
    { flagId: 1, score: 55, reason: "r", a: { name: "Ana" }, b: { name: "Ben" } },
    { flagId: 2, score: 92, reason: "r", a: { name: "Cy" }, b: { name: "Dee" } },
  ] });
  assert.ok(html.indexOf('data-similarity-compare="2"') < html.indexOf('data-similarity-compare="1"'));
  assert.match(html, /ocs__status-pill--bad">92</);
  assert.match(html, /ocs__status-pill--warn">55</);
  assert.match(html, /12 submissions compared, 4 close pairs checked/);

  assert.match(view.scan({ ...base, flags: [] }), /<p class="ocs__callout">No similar pairs were found/);
  assert.match(view.scan({ ...base, status: "FAILED", errorCode: "AI_UNAVAILABLE", flags: [] }), /ocs__callout">No AI model answered/);
  assert.match(view.scan({ ...base, status: "FAILED", errorCode: "SOMETHING_NEW", flags: [] }), /ocs__callout">The scan stopped with an error/);
  assert.match(view.scan({ ...base, status: "RUNNING" }), /Scanning…/);
});

test("the modal never asks for an AI key: scans use the grading path", () => {
  const html = view.scan({ status: "FAILED", errorCode: "AI_UNAVAILABLE", startedAt: "2026-12-10T17:00:00Z",
    submissionsCompared: 2, pairsSentToAi: 1, pairsSkipped: 1, flags: [] });
  assert.doesNotMatch(html, /profile|key on your/i);
});

// A modal with a body, a title and a close button; every other id is a plain stub.
function modalDom() {
  const elements = new Map();
  const classes = new Set(["hidden"]);
  const make = (id) => ({ id, innerHTML: "", textContent: "", listeners: {}, attributes: {},
    addEventListener(type, handler) { this.listeners[type] = handler; },
    setAttribute(name, value) { this.attributes[name] = value; }, focus() {}, querySelector: () => null });
  const modal = make("creator-similarity");
  modal.classList = { add: (name) => classes.add(name), remove: (name) => classes.delete(name), contains: (name) => classes.has(name) };
  elements.set("creator-similarity", modal);
  globalThis.document = {
    activeElement: null,
    addEventListener() {},
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, make(id));
      return elements.get(id);
    },
  };
  return elements;
}

test("the modal scans, polls to the result, and closing stops polling", async () => {
  const elements = modalDom();
  const timers = manualTimers();
  const answers = [
    reply(202, { scanId: 30, status: "RUNNING" }),
    reply(200, { scanId: 30, status: "RUNNING", startedAt: "2026-12-10T17:00:00Z" }),
    reply(200, { scanId: 30, status: "DONE", startedAt: "2026-12-10T17:00:00Z", submissionsCompared: 2, pairsSentToAi: 1,
      flags: [{ flagId: 1, score: 88, reason: "Same loop.", a: { name: "Ana" }, b: { name: "Ben" } }] }),
  ];
  const requests = new SimilarityRequests({ javaURI: "", fetchOptions, request: async () => answers.shift() });
  const check = new SimilarityCheck({ escapeHtml, requests, pollerOptions: timers });
  const body = () => elements.get("creator-similarity-body").innerHTML;

  await check.open({ id: 7, name: "Loops <b>" });
  assert.equal(elements.get("creator-similarity-title").textContent, "Loops <b>");
  assert.equal(check.isOpen(), true);
  assert.match(body(), /Scanning…/);
  await timers.fire();
  assert.match(body(), /Scanning…/);
  await timers.fire();
  assert.match(body(), /Same loop\./);
  assert.equal(timers.count, 0, "DONE stops polling");

  // A scan that's still running when the modal closes stops being read.
  answers.push(reply(202, { scanId: 31, status: "RUNNING" }));
  await check.open({ id: 8, name: "Arrays" });
  assert.equal(timers.count, 1);
  check.close();
  assert.equal(timers.count, 0);
  assert.equal(check.isOpen(), false);
});

test("a refused start shows Spring's message, escaped, and does not poll", async () => {
  const elements = modalDom();
  const timers = manualTimers();
  const requests = requestsAnswering(409, { code: "SCAN_ELSEWHERE", error: "Busy <b>now</b>" });
  const check = new SimilarityCheck({ escapeHtml, requests, pollerOptions: timers });
  await check.open({ id: 7, name: "Loops" });
  assert.match(elements.get("creator-similarity-body").innerHTML, /<p class="ocs__callout">Busy &lt;b&gt;now&lt;\/b&gt;<\/p>/);
  assert.equal(timers.count, 0);
});
