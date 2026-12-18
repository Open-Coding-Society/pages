// The lesson editor's GitHub card, on the Messages system's fake DOM, built from the edit page's own markup.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDom, fakeEvent, settle } from '../../../systems/messages/tests/fake-dom.mjs';
import { LessonGitHubError } from '../js/lesson-github.js';
import { startGitHubPanel } from '../js/lesson-github-panel.js';

installFakeDom();
const page = readFileSync(new URL('../pages/edit.html', import.meta.url), 'utf8');
const cardHtml = page.slice(page.indexOf('<div data-github hidden>'), page.indexOf('aria-labelledby="le-details-title"'));
const folder = '_projects/lessons/javascript/notebooks';
const lessonPath = `${folder}/2026-12-11-javascript-variables-2.ipynb`;
const sha = (letter) => letter.repeat(40);

/** The card's elements that carry a data-gh-* attribute, flat under one root: the panel only looks them up. */
function buildCard() {
  const root = document.createElement('div');
  for (const [, tag, attributes] of cardHtml.matchAll(/<([a-z]+)([^>]*data-gh-[^>]*)>/g)) {
    const node = document.createElement(tag);
    for (const [, name, value] of attributes.matchAll(/([a-z-]+)(?:="([^"]*)")?/g)) node.setAttribute(name, value ?? '');
    root.append(node);
  }
  return root;
}

function setup({ place = null, lesson = { cells: [] }, answers = {} } = {}) {
  const card = buildCard();
  const calls = [];
  const answer = (name, args) => {
    calls.push([name, ...args]);
    const next = answers[name]?.shift();
    if (next instanceof Error) return Promise.reject(next);
    return Promise.resolve(next);
  };
  const github = Object.fromEntries(['fork', 'lessons', 'read', 'save'].map((name) => [name, (...args) => answer(name, args)]));
  const editor = {
    current: lesson, where: place, opened: [],
    lesson() { return this.current; },
    notebookText: () => '{"cells":[]}',
    fileName: () => '2026-12-15-my-lesson.ipynb',
    place() { return this.where; },
    setPlace(next) { this.where = next; panel.draw(); },
    openLesson(name, text, next) { this.opened.push(name); this.where = next; this.current = { cells: [] }; },
  };
  const panel = startGitHubPanel(card, { github, editor, confirm: () => true });
  const find = (name) => card.querySelector(`[data-gh-${name}]`);
  const click = async (action) => {
    card.dispatchEvent(fakeEvent('click', { target: card.querySelector(`[data-gh-action="${action}"]`) }));
    await settle();
  };
  return { card, calls, editor, find, click };
}

const fork = { owner: 'alice', repo: 'pages', defaultBranch: 'main', branches: ['main', 'feat/loops'] };

test('loading the fork lists its branches and lessons, and opening one remembers where it came from', async () => {
  const { calls, editor, find, click } = setup({
    lesson: null,
    answers: { fork: [fork], lessons: [[lessonPath]], read: [{ path: lessonPath, sha: sha('a'), content: '{}' }] },
  });
  await click('load');
  assert.equal(find('loaded').hidden, false);
  assert.equal(find('branch').value, 'main');
  assert.equal(find('lesson').value, lessonPath);
  assert.match(find('message').textContent, /1 lessons on main/);
  await click('open');
  assert.deepEqual(calls.at(-1), ['read', 'pages', 'main', lessonPath]);
  assert.deepEqual(editor.where, { owner: 'alice', repo: 'pages', branch: 'main', path: lessonPath, sha: sha('a') });
  assert.equal(find('save').hidden, false);
  assert.equal(find('pr').hidden, false);
  assert.match(find('pr-link').href, /compare\/main\.\.\.alice:pages:main/);
});

test('saving sends the revision it opened and keeps the new one', async () => {
  const place = { owner: 'alice', repo: 'pages', branch: 'main', path: lessonPath, sha: sha('a') };
  const { calls, editor, find, click } = setup({ place, answers: { read: [{ sha: sha('a') }], save: [{ sha: sha('b') }] } });
  await settle();
  find('commit').value = 'Fix the loop example';
  await click('save');
  const [, saved] = calls.find(([name]) => name === 'save');
  assert.equal(saved.sha, sha('a'));
  assert.equal(saved.message, 'Fix the loop example');
  assert.equal(saved.path, lessonPath);
  assert.equal(editor.where.sha, sha('b'));
  assert.match(find('message').textContent, /Saved to main/);
});

test('a lesson that changed on GitHub is never overwritten: the student picks what to do', async () => {
  const place = { owner: 'alice', repo: 'pages', branch: 'main', path: lessonPath, sha: sha('a') };
  const changed = new LessonGitHubError(409, 'LESSON_FILE_CHANGED', 'This lesson changed on GitHub since you opened it.');
  const { find, click } = setup({ place, answers: { read: [{ sha: sha('a') }], save: [changed] } });
  await settle();
  await click('save');
  assert.equal(find('conflict').hidden, false);
  assert.equal(find('save').hidden, true);
  assert.match(find('message').textContent, /changed on GitHub/);
});

test('a remembered lesson is checked against GitHub when the page opens', async () => {
  const place = { owner: 'alice', repo: 'pages', branch: 'main', path: lessonPath, sha: sha('a') };
  const { find } = setup({ place, answers: { read: [{ sha: sha('c') }] } });
  await settle();
  assert.equal(find('conflict').hidden, false);
  assert.match(find('message').textContent, /changed on GitHub since you opened it/);
});

test('a new lesson warns before using a name that is taken, and never sends a revision', async () => {
  const { calls, editor, find, click } = setup({
    answers: { fork: [fork], lessons: [[lessonPath]], save: [{ sha: sha('d') }] },
  });
  await click('load');
  assert.equal(find('new').hidden, false);
  assert.equal(find('folder').value, folder);
  find('name').value = '2026-12-11-javascript-variables-2.ipynb';
  find('name').dispatchEvent(fakeEvent('input'));
  assert.match(find('name-warning').textContent, /already in this folder/);
  assert.equal(find('new-button').disabled, true);
  find('name').value = '2026-12-15-loops.ipynb';
  find('name').dispatchEvent(fakeEvent('input'));
  assert.equal(find('new-button').disabled, false);
  await click('save-new');
  const [, saved] = calls.find(([name]) => name === 'save');
  assert.equal(saved.sha, '');
  assert.equal(saved.path, `${folder}/2026-12-15-loops.ipynb`);
  assert.equal(editor.where.path, `${folder}/2026-12-15-loops.ipynb`);
  assert.equal(find('save').hidden, false);
});

test('without a GitHub connection the card says where to connect', async () => {
  const missing = new LessonGitHubError(409, 'GIST_CONNECTION_REQUIRED', 'Connect GitHub in Profile Settings (GitHub Gist) to open and save lessons in your fork.');
  const { find, click } = setup({ answers: { fork: [missing] } });
  await click('load');
  assert.equal(find('help').hidden, false);
  assert.match(find('message').textContent, /Profile/);
  assert.equal(find('loaded').hidden, true);
});

test('a Markdown lesson from GitHub is saved as a new notebook, never over the .md', async () => {
  const mdPath = '_projects/lessons/flask/docs/api.md';
  const { editor, find, click } = setup({
    lesson: null,
    answers: { fork: [fork], lessons: [[mdPath]], read: [{ path: mdPath, sha: sha('e'), content: '## A' }] },
  });
  await click('load');
  await click('open');
  assert.equal(editor.where.path, mdPath);
  assert.equal(find('save').hidden, true);
  assert.equal(find('new').hidden, false);
  assert.equal(find('name').value, 'api.ipynb');
});
