// The Submissions page shows teachers what students typed: comments (also as a hover title)
// and link submissions, whose URL Spring accepts as any text. Its script is inline in
// submissions.md, so this reads the helpers out of the page and runs them as they are there.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile(new URL("../pages/submissions.md", import.meta.url), "utf8");

// The source of a function: `opening` matches its first line up to the body's `{`.
function source(opening) {
  const match = page.match(opening);
  assert.ok(match, `submissions.md has no ${opening}`);
  let depth = 0;
  for (let i = match.index + match[0].length - 1; i < page.length; i += 1) {
    if (page[i] === "{") depth += 1;
    if (page[i] === "}") depth -= 1;
    if (depth === 0) return page.slice(match.index, i + 1);
  }
  throw new Error(`submissions.md: ${opening} never closes`);
}

const helpers = [/function escapeHtml\(text\) \{/, /function webUrl\(value\) \{/, /function cellTitle\(text\) \{/,
  /function renderContent\(content\) \{/, /function getSubmissionFileDownloadUrl\(content\) \{/]
  .filter((opening) => page.match(opening))
  .map(source)
  .join("\n");
// A browser serializes a text node's &, < and > but leaves quotes alone; this does the same.
const document = {
  createElement: () => ({
    textContent: "",
    get innerHTML() { return this.textContent.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); },
  }),
};
const { cellTitle, renderContent } = new Function("javaURI", "document",
  `${helpers}\nreturn { cellTitle, renderContent };`)("https://spring.test", document);

test("a comment cannot close the hover title and add a handler", () => {
  const attr = cellTitle('" style="position:fixed;inset:0" onmouseover="alert(1)');
  assert.ok(!/"\s*onmouseover=/.test(attr), attr);
  assert.equal(attr.match(/"/g).length, 2, "only the title's own quotes remain");
});

test("a link submission only becomes a link for http(s) addresses", () => {
  const scripted = renderContent({ type: "link", url: "javascript:alert(document.cookie)" });
  assert.ok(!scripted.includes("<a"), scripted);
  assert.ok(scripted.includes("javascript:alert(document.cookie)"), "the text is still shown");

  const quoted = renderContent({ type: "link", url: 'https://a.test/" onmouseover="alert(1)' });
  assert.ok(!/"\s*onmouseover=/.test(quoted), quoted);

  assert.match(renderContent({ type: "link", url: "https://github.com/a/b/issues/1" }),
    /^<a href="https:\/\/github\.com\/a\/b\/issues\/1" target="_blank"/);
});

test("markup in text submissions is shown as text", () => {
  assert.equal(renderContent("<img src=x onerror=alert(1)>"), "&lt;img src=x onerror=alert(1)&gt;");
});
