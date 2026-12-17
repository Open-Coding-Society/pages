// Open and save lessons in a student's fork on GitHub, through Spring's /api/lesson-files. Spring holds
// the student's GitHub token (saved in Profile), so the browser never sees it. Pure apart from the fetch
// passed in: the rules here (which paths are lessons, the pull request link) are tested on their own.

export const UPSTREAM_REPO = 'Open-Coding-Society/pages';
export const UPSTREAM_BRANCH = 'main';

/** The same rule as Spring's LessonFileRules: a notebook or Markdown file in a project's notebooks/ or docs/. */
const LESSON_PATH = /^_projects\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/(notebooks|docs)\/[A-Za-z0-9_-][A-Za-z0-9_.-]{0,150}\.(ipynb|md)$/;
const FILE_NAME = /^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,150}\.(ipynb|md)$/;

export function isLessonPath(path) {
  return LESSON_PATH.test(path ?? '') && !path.includes('..');
}

/** The folders that hold lessons on a branch, from its lesson paths, for choosing where a new lesson goes. */
export function lessonFolders(paths) {
  return [...new Set(paths.map((path) => path.slice(0, path.lastIndexOf('/'))))].sort();
}

/** A new lesson's path from a folder and a file name, or an error saying what to change. */
export function newLessonPath(folder, fileName) {
  const name = (fileName ?? '').trim();
  if (!FILE_NAME.test(name)) {
    return { error: 'Use a file name of letters, numbers, - and _ that ends in .ipynb, such as 2026-12-15-variables.ipynb.' };
  }
  const path = `${folder}/${name}`;
  if (!isLessonPath(path)) return { error: 'Choose a notebooks or docs folder in a project.' };
  return { path };
}

/** GitHub's page for opening a pull request from a branch of the fork into Open-Coding-Society/pages. */
export function pullRequestUrl({ owner, repo, branch }) {
  const head = [owner, repo, branch].map(encodeURIComponent).join(':');
  return `https://github.com/${UPSTREAM_REPO}/compare/${UPSTREAM_BRANCH}...${head}?expand=1`;
}

/** The file's page on GitHub. */
export function fileUrl({ owner, repo, branch, path }) {
  const parts = [owner, repo, 'blob', branch, ...path.split('/')].map(encodeURIComponent);
  return `https://github.com/${parts.join('/')}`;
}

/** A first commit message for the lesson, which the student can change. */
export function commitMessage(path, isNew) {
  const name = path.slice(path.lastIndexOf('/') + 1);
  return `${isNew ? 'Add' : 'Update'} ${name}`;
}

/** An error from Spring or GitHub, with Spring's code so the page can say what to do next. */
export class LessonGitHubError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'LessonGitHubError';
    this.status = status;
    this.code = code;
  }

  /** Spring's answer when the student has no GitHub token saved in Profile. */
  get needsConnection() { return this.code === 'GIST_CONNECTION_REQUIRED'; }

  /** No Spring login, or it expired. */
  get needsSignIn() { return this.status === 401 || this.code === 'UNAUTHENTICATED'; }

  /** The file changed on GitHub since it was opened. */
  get changedOnGitHub() { return this.code === 'LESSON_FILE_CHANGED'; }

  /** A new lesson's name is already taken. */
  get fileExists() { return this.code === 'LESSON_FILE_EXISTS'; }
}

/**
 * Calls Spring's lesson file endpoints for the signed-in student.
 * @param {{javaURI: string, fetchOptions: RequestInit, fetch?: typeof fetch}} options
 */
export function createLessonGitHub({ javaURI, fetchOptions, fetch: fetchImpl = globalThis.fetch.bind(globalThis) }) {
  const base = `${javaURI}/api/lesson-files`;

  async function call(path, params, init = {}) {
    const query = params ? `?${new URLSearchParams(params)}` : '';
    let response;
    try {
      response = await fetchImpl(`${base}${path}${query}`, { ...fetchOptions, cache: 'no-store', ...init });
    } catch {
      throw new LessonGitHubError(0, 'SPRING_UNREACHABLE', 'Could not reach the OCS server. Check your connection and try again.');
    }
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      const fallback = response.status === 401 || response.status === 403
        ? 'Sign in to save lessons to GitHub.'
        : `The OCS server answered ${response.status}.`;
      throw new LessonGitHubError(response.status, body?.code ?? '', body?.error ?? fallback);
    }
    return body;
  }

  return {
    /** {owner, repo, defaultBranch, branches} for the student's fork. */
    fork: (repo) => call('/fork', { repo }),
    /** Every lesson path on a branch of the fork. */
    lessons: (repo, branch) => call('/lessons', { repo, branch }),
    /** {path, sha, content}; sha is GitHub's revision, which a save sends back. */
    read: (repo, branch, path) => call('/file', { repo, branch, path }),
    /** Commits one lesson. With sha it replaces that revision; without one it only creates. Returns {sha, commitUrl}. */
    save: ({ repo, branch, path, content, sha, message }) => call('/file', null, {
      method: 'PUT',
      body: JSON.stringify({ repo, branch, path, content, sha: sha ?? '', message }),
    }),
  };
}
