// Opening and saving lessons in a fork: the path rules (the same as Spring's), the pull request link,
// and the client's calls to Spring's /api/lesson-files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  commitMessage, createLessonGitHub, fileUrl, isLessonPath, lessonFolders, newLessonPath, pullRequestUrl,
} from '../js/lesson-github.js';

const lesson = '_projects/lessons/javascript/notebooks/2026-12-11-javascript-variables-2.ipynb';

test('only notebooks and Markdown in a project notebooks or docs folder are lessons, as in Spring', () => {
  assert.equal(isLessonPath(lesson), true);
  assert.equal(isLessonPath('_projects/lessons/flask/docs/api.md'), true);
  for (const path of ['_config.yml', '.github/workflows/deploy.yml', '_projects/lessons/javascript/js/app.js',
    '_projects/lessons/javascript/notebooks/../../../Makefile.md', '_projects/lessons/javascript/notebooks/.hidden.ipynb',
    '_projects/lessons/javascript/notebooks/sub/x.ipynb']) {
    assert.equal(isLessonPath(path), false, path);
  }
});

test('a new lesson goes in a lesson folder with a plain file name', () => {
  const folders = lessonFolders([lesson, '_projects/lessons/javascript/notebooks/b.ipynb', '_projects/lessons/flask/docs/api.md']);
  assert.deepEqual(folders, ['_projects/lessons/flask/docs', '_projects/lessons/javascript/notebooks']);
  assert.deepEqual(newLessonPath(folders[1], ' 2026-12-15-loops.ipynb '), { path: '_projects/lessons/javascript/notebooks/2026-12-15-loops.ipynb' });
  assert.match(newLessonPath(folders[1], '../x.ipynb').error, /file name/);
  assert.match(newLessonPath(folders[1], 'loops.txt').error, /\.ipynb/);
});

test('the pull request link opens GitHub compare from the fork branch into pages main', () => {
  assert.equal(pullRequestUrl({ owner: 'alice', repo: 'pages', branch: 'feat/loops' }),
    'https://github.com/Open-Coding-Society/pages/compare/main...alice:pages:feat%2Floops?expand=1');
  assert.equal(fileUrl({ owner: 'alice', repo: 'pages', branch: 'main', path: 'a/b c.md' }), 'https://github.com/alice/pages/blob/main/a/b%20c.md');
  assert.equal(commitMessage(lesson, true), 'Add 2026-12-11-javascript-variables-2.ipynb');
});

function fakeSpring(answers) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, init });
    const [status, body] = answers.shift();
    return { ok: status < 300, status, json: async () => body };
  };
  return { calls, github: createLessonGitHub({ javaURI: 'https://spring.test', fetchOptions: { credentials: 'include', headers: { 'X-Origin': 'client' } }, fetch }) };
}

test('the client calls Spring with the login cookie and never a token', async () => {
  const { calls, github } = fakeSpring([[200, { path: lesson, sha: 'a'.repeat(40), content: '{}' }], [200, { sha: 'b'.repeat(40) }]]);
  await github.read('pages', 'main', lesson);
  assert.equal(calls[0].url, `https://spring.test/api/lesson-files/file?repo=pages&branch=main&path=${encodeURIComponent(lesson)}`);
  assert.equal(calls[0].init.credentials, 'include');
  assert.equal(calls[0].init.cache, 'no-store');
  await github.save({ repo: 'pages', branch: 'main', path: lesson, content: '{}', sha: 'a'.repeat(40), message: 'Update' });
  assert.equal(calls[1].init.method, 'PUT');
  assert.equal(calls[1].init.headers['X-Origin'], 'client');
  assert.deepEqual(JSON.parse(calls[1].init.body), { repo: 'pages', branch: 'main', path: lesson, content: '{}', sha: 'a'.repeat(40), message: 'Update' });
  assert.doesNotMatch(JSON.stringify(calls), /token/i);
});

test('Spring errors keep their code so the page can say what to do', async () => {
  const { github } = fakeSpring([
    [409, { code: 'LESSON_FILE_CHANGED', error: 'This lesson changed on GitHub since you opened it.' }],
    [409, { code: 'GIST_CONNECTION_REQUIRED', error: 'Connect GitHub in Profile Settings.' }],
    [401, null],
  ]);
  const changed = await github.save({ repo: 'pages', branch: 'main', path: lesson, content: '{}', message: 'x' }).catch((error) => error);
  assert.equal(changed.changedOnGitHub, true);
  assert.equal((await github.fork('pages').catch((error) => error)).needsConnection, true);
  const signedOut = await github.fork('pages').catch((error) => error);
  assert.equal(signedOut.needsSignIn, true);
  assert.match(signedOut.message, /Sign in/);
});

test('an unreachable server is reported, not thrown raw', async () => {
  const github = createLessonGitHub({ javaURI: 'https://spring.test', fetchOptions: {}, fetch: async () => { throw new TypeError('Failed to fetch'); } });
  const error = await github.fork('pages').catch((caught) => caught);
  assert.equal(error.code, 'SPRING_UNREACHABLE');
});

test('every part of the GitHub card the panel looks for is on the edit page', () => {
  const panel = readFileSync(new URL('../js/lesson-github-panel.js', import.meta.url), 'utf8');
  const page = readFileSync(new URL('../pages/edit.html', import.meta.url), 'utf8');
  const names = [...new Set([...panel.matchAll(/find\('([a-z-]+)'\)/g)].map((match) => match[1]))];
  assert.ok(names.length > 10);
  for (const name of names) assert.match(page, new RegExp(`data-gh-${name}[\\s>]`), name);
  for (const action of [...panel.matchAll(/action === '([a-z-]+)'/g)].map((match) => match[1])) {
    assert.match(page, new RegExp(`data-gh-action="${action}"`), action);
  }
});
