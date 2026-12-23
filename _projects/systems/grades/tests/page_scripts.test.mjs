import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const PAGES = new URL("../pages/", import.meta.url);

// A page's inline module scripts, with each Liquid output tag replaced by a literal so Node can parse them.
function moduleScripts(markdown) {
  return [...markdown.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)]
    .map(([, body]) => body.replace(/\{\{[\s\S]*?\}\}/g, "0"));
}

// One syntax error stops the whole module, leaving the page's loading spinners up forever.
for (const name of readdirSync(PAGES).filter((file) => file.endsWith(".md"))) {
  test(`${name}'s module scripts parse`, () => {
    for (const script of moduleScripts(readFileSync(new URL(name, PAGES), "utf8"))) {
      const check = spawnSync(process.execPath, ["--input-type=module", "--check"], { input: script, encoding: "utf8" });
      assert.equal(check.status, 0, check.stderr);
    }
  });
}
