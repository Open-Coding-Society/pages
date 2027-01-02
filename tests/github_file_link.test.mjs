import assert from "node:assert/strict";
import test from "node:test";

import { GitHubFileLink } from "../_projects/systems/runners/js/core/GitHubFileLink.js";

const PAGE = "https://github.com/team/survey-app/blob/main/hacks/candy/votes.py";
const RAW = "https://raw.githubusercontent.com/team/survey-app/main/hacks/candy/votes.py";

test("the links students copy all read from raw.githubusercontent.com", () => {
  const expected = { pageUrl: PAGE, rawUrl: RAW, fileName: "votes.py" };
  [
    PAGE,
    `  ${PAGE}#L12  `,
    `${PAGE}?plain=1`,
    "github.com/team/survey-app/blob/main/hacks/candy/votes.py",
    "https://www.github.com/team/survey-app/blob/main/hacks/candy/votes.py",
    // github.com's raw link redirects without allowing other sites to read it, so it is rewritten.
    "https://github.com/team/survey-app/raw/main/hacks/candy/votes.py",
    RAW,
  ].forEach((link) => assert.deepEqual(GitHubFileLink.parse(link), expected, link));
});

test("encoded file names keep their encoding in the address and read normally", () => {
  const link = GitHubFileLink.parse("https://github.com/team/app/blob/main/hacks/my%20votes.py");
  assert.equal(link.rawUrl, "https://raw.githubusercontent.com/team/app/main/hacks/my%20votes.py");
  assert.equal(link.fileName, "my votes.py");
});

test("links that do not open one file say what to do instead", () => {
  assert.throws(() => GitHubFileLink.parse("   "), /Paste the GitHub link/);
  assert.throws(() => GitHubFileLink.parse("https://github.com/team/app/tree/main/hacks"), /opens a folder/);
  assert.throws(() => GitHubFileLink.parse("https://github.com/team/app"), /Open the file on GitHub/);
  assert.throws(() => GitHubFileLink.parse("https://github.com/team/app/blob/main"), /Open the file on GitHub/);
  assert.throws(() => GitHubFileLink.parse("https://gitlab.com/team/app/-/blob/main/votes.py"), /github\.com/);
  assert.throws(() => GitHubFileLink.parse("https://exa mple"), /not a link/);
});

function respond(status, body = "") {
  return async () => new Response(body, { status });
}

test("a box takes any file of its type, so sample and renamed files save", () => {
  assert.equal(GitHubFileLink.typeMismatch("vote.http", "joke.http"), null);
  assert.equal(GitHubFileLink.typeMismatch("votes.py", "Jokes.PY"), null);
  assert.equal(
    GitHubFileLink.typeMismatch("vote.http", "joke_api.py"),
    "This box takes a .http file. Your link opens joke_api.py."
  );
  assert.equal(GitHubFileLink.typeMismatch("Makefile", "votes.py"), "This box takes Makefile. Your link opens votes.py.");
});

test("the file is read past the browser cache", async () => {
  const calls = [];
  const text = await GitHubFileLink.fetchText(GitHubFileLink.parse(PAGE), async (url, init) => {
    calls.push([url, init.cache]);
    return new Response("def init_votes():\n    pass\n");
  });
  assert.equal(text, "def init_votes():\n    pass\n");
  assert.deepEqual(calls, [[RAW, "no-store"]]);
});

test("GitHub failures say the likely fix", async () => {
  const link = GitHubFileLink.parse(PAGE);
  const fails = (fetchImpl, message) => assert.rejects(GitHubFileLink.fetchText(link, fetchImpl), message);
  await fails(respond(404), /can't find this file.*pushed.*public/);
  await fails(respond(429), /busy/);
  await fails(respond(500), /answered 500/);
  await fails(async () => { throw new TypeError("Failed to fetch"); }, /Couldn't reach GitHub/);
  await fails(respond(200, "  \n"), /empty on GitHub/);
  await fails(respond(200, "x".repeat(GitHubFileLink.MAX_CHARACTERS + 1)), /too big/);
});
