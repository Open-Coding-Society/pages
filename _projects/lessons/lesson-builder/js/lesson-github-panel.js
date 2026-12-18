// The lesson editor's GitHub card (pages/edit.html, [data-github]): load the student's fork, open a
// lesson from a branch, save the open lesson back, or save it as a new file, then open a pull request.
// Where the open lesson lives on GitHub (`place`: owner, repo, branch, path and the revision it was
// opened at) is kept by the editor with the draft, so it is remembered across visits.
import {
  commitMessage, fileUrl, isLessonPath, lessonFolders, newLessonPath, pullRequestUrl,
} from './lesson-github.js';

function option(value, text = value) {
  const node = document.createElement('option');
  node.value = value;
  node.textContent = text;
  return node;
}

/** Only an opened notebook is saved back in place: a Markdown lesson becomes a new .ipynb. */
function savesInPlace(place) {
  return Boolean(place && isLessonPath(place.path) && place.path.endsWith('.ipynb'));
}

/**
 * Starts the GitHub card.
 * @param {HTMLElement} section the page's [data-github] card
 * @param {{github: object, editor: object, confirm?: Function}} options `github` from createLessonGitHub;
 *   `editor` gives lesson(), notebookText(), fileName(), place(), setPlace(place) and openLesson(name, text, place).
 */
export function startGitHubPanel(section, { github, editor, confirm = (text) => window.confirm(text) }) {
  const find = (name) => section.querySelector(`[data-gh-${name}]`);
  const repoInput = find('repo-input');
  const branchSelect = find('branch');
  const lessonSelect = find('lesson');
  const folderSelect = find('folder');
  const nameInput = find('name');
  const messageInput = find('commit');
  let fork = null;
  let lessonPaths = [];
  let mode = 'place';
  let busy = false;
  let conflict = false;

  function say(text, { help = false } = {}) {
    find('message').textContent = text;
    find('help').hidden = !help;
  }

  function fail(error) {
    if (error.needsConnection || error.needsSignIn) {
      say(error.needsSignIn ? 'Sign in to open and save lessons on GitHub.' : error.message, { help: true });
      return;
    }
    say(error.message);
  }

  /** Runs one GitHub step with the card's buttons off, so a second click can't send it twice. */
  async function step(work) {
    if (busy) return;
    busy = true;
    draw();
    try {
      await work();
    } catch (error) {
      fail(error);
    } finally {
      busy = false;
      draw();
    }
  }

  function draw() {
    const lesson = editor.lesson();
    const place = editor.place();
    const inPlace = savesInPlace(place);
    if (!inPlace) mode = 'new';
    find('loaded').hidden = !fork;
    find('place').hidden = !inPlace;
    if (inPlace) {
      const link = find('file-link');
      link.href = fileUrl(place);
      const slash = place.path.lastIndexOf('/');
      find('path').textContent = place.path.slice(slash + 1);
      find('where').textContent = `in ${place.path.slice(0, slash).replace(/^_projects\//, '')}, on ${place.branch} in ${place.owner}/${place.repo}`;
    }
    find('save').hidden = !lesson || !inPlace || mode !== 'place' || conflict;
    find('new').hidden = !lesson || !fork || mode !== 'new';
    find('new-needs-fork').hidden = !lesson || Boolean(fork) || mode !== 'new';
    find('conflict').hidden = !conflict;
    const pr = find('pr');
    pr.hidden = !place?.owner;
    if (place?.owner) find('pr-link').href = pullRequestUrl(place);
    drawNewName();
    section.querySelectorAll('button').forEach((button) => { button.disabled = busy; });
    find('open-button').disabled = busy || !lessonSelect.value;
    if (!find('new').hidden) find('new-button').disabled = busy || Boolean(newPathProblem());
  }

  function newPathProblem() {
    const result = newLessonPath(folderSelect.value, nameInput.value);
    if (result.error) return result.error;
    if (lessonPaths.includes(result.path)) return `${nameInput.value.trim()} is already in this folder on ${branchSelect.value}. Choose another name, or open that lesson.`;
    return '';
  }

  function drawNewName() {
    find('name-warning').textContent = find('new').hidden ? '' : newPathProblem();
  }

  // Every lesson path starts with _projects/, so the labels leave it off to fit the narrow column.
  function fillSelect(select, values, selected, empty) {
    select.replaceChildren(...(values.length ? values.map((value) => option(value, value.replace(/^_projects\//, ''))) : [option('', empty)]));
    select.value = values.includes(selected) ? selected : (values[0] ?? '');
  }

  /** Lists the lessons on the chosen branch and the folders a new lesson can go in. */
  async function loadBranch() {
    lessonPaths = await github.lessons(fork.repo, branchSelect.value);
    const place = editor.place();
    fillSelect(lessonSelect, lessonPaths, place?.path, 'No lessons on this branch');
    const folders = lessonFolders(lessonPaths);
    const wanted = place?.path ? place.path.slice(0, place.path.lastIndexOf('/')) : folderSelect.value;
    fillSelect(folderSelect, folders, wanted, 'No lesson folders on this branch');
    if (!nameInput.value) nameInput.value = suggestedName();
  }

  function suggestedName() {
    const place = editor.place();
    if (place?.path?.endsWith('.md')) return place.path.slice(place.path.lastIndexOf('/') + 1).replace(/\.md$/, '.ipynb');
    return editor.lesson() ? editor.fileName() : '';
  }

  function loadFork() {
    return step(async () => {
      say('Loading your fork...');
      fork = await github.fork(repoInput.value.trim() || 'pages');
      const place = editor.place();
      const branch = place?.repo === fork.repo ? place.branch : fork.defaultBranch;
      fillSelect(branchSelect, fork.branches, fork.branches.includes(branch) ? branch : fork.defaultBranch, 'No branches');
      await loadBranch();
      say(`Loaded ${fork.owner}/${fork.repo}: ${lessonPaths.length} lessons on ${branchSelect.value}.`);
    });
  }

  function openFromGitHub(path = lessonSelect.value, { branch = branchSelect.value, repo = fork?.repo } = {}) {
    if (editor.lesson() && !confirm(`Replace the lesson you have open with ${path.slice(path.lastIndexOf('/') + 1)} from GitHub?`)) return;
    return step(async () => {
      say('Opening from GitHub...');
      const file = await github.read(repo, branch, path);
      const owner = fork?.owner ?? editor.place()?.owner;
      const place = { owner, repo, branch, path: file.path, sha: file.sha };
      editor.openLesson(file.path.slice(file.path.lastIndexOf('/') + 1), file.content, place);
      conflict = false;
      mode = savesInPlace(place) ? 'place' : 'new';
      nameInput.value = suggestedName();
      messageInput.value = commitMessage(file.path, false);
      say(mode === 'place'
        ? `Opened ${file.path} from ${branch}. Save sends your changes back to it.`
        : `Opened ${file.path}. Markdown lessons are saved as a new notebook: pick its folder and name below.`);
    });
  }

  function saveInPlace() {
    const place = editor.place();
    return step(async () => {
      say('Saving to GitHub...');
      try {
        const saved = await github.save({
          repo: place.repo, branch: place.branch, path: place.path, content: editor.notebookText(), sha: place.sha,
          message: messageInput.value.trim() || commitMessage(place.path, false),
        });
        editor.setPlace({ ...place, sha: saved.sha });
        say(`Saved to ${place.branch}. Open a pull request when the lesson is ready for review.`);
      } catch (error) {
        if (!error.changedOnGitHub) throw error;
        conflict = true;
        say(error.message);
      }
    });
  }

  function saveAsNew() {
    const { path } = newLessonPath(folderSelect.value, nameInput.value);
    if (!path) return;
    return step(async () => {
      say('Saving a new lesson to GitHub...');
      const saved = await github.save({
        repo: fork.repo, branch: branchSelect.value, path, content: editor.notebookText(), sha: '',
        message: messageInput.value.trim() && mode === 'place' ? messageInput.value.trim() : commitMessage(path, true),
      });
      editor.setPlace({ owner: fork.owner, repo: fork.repo, branch: branchSelect.value, path, sha: saved.sha });
      lessonPaths = [...lessonPaths, path].sort();
      fillSelect(lessonSelect, lessonPaths, path, '');
      conflict = false;
      mode = 'place';
      messageInput.value = commitMessage(path, false);
      say(`Saved ${path} to ${branchSelect.value}. Later saves update this file.`);
    });
  }

  section.addEventListener('click', (event) => {
    const button = event.target.closest('[data-gh-action]');
    if (!button) return;
    const action = button.dataset.ghAction;
    if (action === 'load') loadFork();
    else if (action === 'open') openFromGitHub();
    else if (action === 'save') saveInPlace();
    else if (action === 'save-new') saveAsNew();
    else if (action === 'as-new') {
      mode = 'new';
      conflict = false;
      nameInput.value = suggestedName().replace(/(\.ipynb)$/, '-copy$1');
      if (!fork) loadFork(); else draw();
    } else if (action === 'reopen') {
      const place = editor.place();
      openFromGitHub(place.path, { branch: place.branch, repo: place.repo });
    }
  });

  branchSelect.addEventListener('change', () => step(async () => {
    await loadBranch();
    say(`${lessonPaths.length} lessons on ${branchSelect.value}.`);
  }));
  lessonSelect.addEventListener('change', draw);
  folderSelect.addEventListener('change', draw);
  nameInput.addEventListener('input', draw);

  /** Called by the editor when the lesson changes from outside the card: a local file, the starter, a draft. */
  function lessonReplaced() {
    conflict = false;
    mode = savesInPlace(editor.place()) ? 'place' : 'new';
    nameInput.value = suggestedName();
    const place = editor.place();
    if (place) messageInput.value = commitMessage(place.path, false);
    draw();
  }

  /** On a visit with a remembered GitHub lesson, says whether it changed on GitHub since it was opened. */
  async function checkRemembered() {
    const place = editor.place();
    if (!savesInPlace(place)) return;
    repoInput.value = place.repo;
    try {
      const file = await github.read(place.repo, place.branch, place.path);
      if (file.sha !== place.sha) {
        conflict = true;
        say(`${place.path} changed on GitHub since you opened it. Open GitHub's version, or save yours as a new file.`);
        draw();
      }
    } catch (error) {
      fail(error);
    }
  }

  section.hidden = false;
  repoInput.value = editor.place()?.repo ?? 'pages';
  lessonReplaced();
  checkRemembered();
  return { lessonReplaced, draw };
}
