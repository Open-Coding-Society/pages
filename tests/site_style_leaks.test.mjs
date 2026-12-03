// Project and OCS stylesheets are compiled into the site-wide style.css, so a bare element
// rule in one of them restyles that element on every page. A bare `header { z-index: 1000 }`
// in the Calendar system once lifted every card header (a <header> in a flex stack) above
// ocs__modal dialogs, so the Teacher Dashboard heading showed through its View dialog.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

function scssFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "node_modules" ? [] : scssFiles(path);
    return name.endsWith(".scss") ? [path] : [];
  });
}

const sources = [
  ...scssFiles("_sass/open-coding"),
  ...readdirSync("_projects/systems").flatMap((system) => {
    const sass = join("_projects/systems", system, "sass");
    try { return scssFiles(sass); } catch { return []; }
  }),
];

test("no shared stylesheet gives every <header> a z-index", () => {
  const leaks = sources.filter((file) =>
    /^header\s*\{[^}]*z-index/m.test(readFileSync(file, "utf8")));
  assert.deepEqual(leaks, []);
});

test("the sidebar layout's fill container keeps its full width", () => {
  const containers = readFileSync("_sass/open-coding/elements/containers/common.scss", "utf8");
  const fill = containers.match(/&--fill\s*\{([^}]*)\}/)?.[1] || "";
  // Without it, the auto margins shrink the main column to its content and it moves sideways.
  assert.match(fill, /width:\s*100%/);
});
