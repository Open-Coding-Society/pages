// The dashboard's unit keys ("java:2") must match the ones scripts/sync_assignments.py sends to
// Spring, because lesson requirements count lessons by that key. Both read the same fixture.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { describeLessons } from "../js/submissions/dashboard-filters.js";
import { unitOf } from "../../topics/js/model.js";

const read = (relative) => readFileSync(new URL(relative, import.meta.url), "utf8");

// topics_primary.yml is a plain YAML list ("- Java"), so no YAML parser is needed.
const primaryTopics = read("../../topics/data/topics_primary.yml")
  .split("\n")
  .map((line) => /^-\s+(.+?)\s*$/.exec(line)?.[1])
  .filter(Boolean);
const { cases } = JSON.parse(read("../../../../tests/fixtures/lesson_units.json"));

test("primary topics are read from Topics", () => {
  assert.ok(primaryTopics.includes("Java"));
});

for (const { title, categories, unit } of cases) {
  test(`unit key of "${title}" with [${categories.join(", ")}] is ${unit}`, () => {
    const [lesson] = describeLessons([{ title, topics: categories }], { primaryTopics, unitOf });
    assert.equal(lesson.unitKey, unit);
  });
}
