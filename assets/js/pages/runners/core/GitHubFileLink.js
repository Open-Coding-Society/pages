/**
 * A link to one file in a GitHub repository, for runners that submit a file the student pushed
 * (_includes/runners/github-file.html). The page saves only the link; a code submission fetches
 * the file through it, so the Gist holds the pushed file and localStorage holds a short string.
 *
 * The browser reads raw.githubusercontent.com, which allows any origin. A github.com/.../raw/...
 * link redirects there without that permission, so every link becomes a raw address first.
 * Reading without signing in means only public repositories work, and GitHub caches raw files
 * for about 5 minutes, so a fresh push can take that long to show.
 */
export class GitHubFileLink {
  /** Largest file accepted; a bigger one is almost always a link to the wrong file. */
  static MAX_CHARACTERS = 200000;

  static #GITHUB_HOSTS = ['github.com', 'www.github.com'];
  static #RAW_HOST = 'raw.githubusercontent.com';
  static #OPEN_THE_FILE = 'Open the file on GitHub, then copy its link.';

  /**
   * Read a link the student pasted.
   *
   * @param {string} text a github.com file link (blob or raw) or a raw.githubusercontent.com link
   * @returns {{ pageUrl: string, rawUrl: string, fileName: string }} the file's GitHub page,
   *   the address the browser can read it from, and its file name
   * @throws {Error} a message the student can act on
   */
  static parse(text) {
    const value = String(text ?? '').trim();
    if (!value) throw new Error('Paste the GitHub link to your file.');
    const url = GitHubFileLink.#toUrl(value);
    const host = url.hostname.toLowerCase();
    const parts = url.pathname.split('/').filter(Boolean);

    let rest;
    if (GitHubFileLink.#GITHUB_HOSTS.includes(host)) {
      if (parts[2] === 'tree') throw new Error('That link opens a folder. Open the file, then copy its link.');
      if (parts[2] !== 'blob' && parts[2] !== 'raw') throw new Error(GitHubFileLink.#OPEN_THE_FILE);
      rest = parts.slice(3);
    } else if (host === GitHubFileLink.#RAW_HOST) {
      rest = parts.slice(2);
    } else {
      throw new Error('Use the link to your file on github.com.');
    }
    // rest is the branch (or commit) followed by the file's path, so it needs at least two parts.
    if (rest.length < 2) throw new Error(GitHubFileLink.#OPEN_THE_FILE);

    const [owner, repo] = parts;
    const location = [owner, repo].join('/');
    const branchAndPath = rest.join('/');
    return {
      pageUrl: `https://github.com/${location}/blob/${branchAndPath}`,
      rawUrl: `https://${GitHubFileLink.#RAW_HOST}/${location}/${branchAndPath}`,
      fileName: GitHubFileLink.#decode(rest[rest.length - 1]),
    };
  }

  /**
   * The file's text as GitHub serves it now.
   *
   * @param {{ rawUrl: string }} link from parse()
   * @param {(url: string, init: Object) => Promise<Response>} [fetchImpl] for tests
   * @returns {Promise<string>}
   * @throws {Error} a message the student can act on; callers add which file it is about
   */
  static async fetchText(link, fetchImpl = (url, init) => fetch(url, init)) {
    let response;
    try {
      // no-store skips the browser's copy; GitHub's own cache can still be a few minutes behind.
      response = await fetchImpl(link.rawUrl, { cache: 'no-store' });
    } catch (error) {
      throw new Error("Couldn't reach GitHub. Check your connection and try again.", { cause: error });
    }
    if (response.status === 404) {
      throw new Error("GitHub can't find this file. Is it pushed, and is the repository public?");
    }
    if (response.status === 429) throw new Error('GitHub is busy. Try again in a minute.');
    if (!response.ok) throw new Error(`GitHub answered ${response.status}. Try again in a minute.`);

    const text = await response.text();
    if (!text.trim()) throw new Error('The file is empty on GitHub. Push your code, then try again.');
    if (text.length > GitHubFileLink.MAX_CHARACTERS) {
      throw new Error('The file is too big to submit. Check that the link opens your file.');
    }
    return text;
  }

  /**
   * Why a linked file can't fill a box for `expectedName`, or null when it can. Only the type
   * (.py, .http) must match, so a teacher's sample file or a student's own file name still saves.
   *
   * @param {string} expectedName the box's file name, such as vote.http
   * @param {string} fileName the linked file's name, from parse()
   * @returns {string|null}
   */
  static typeMismatch(expectedName, fileName) {
    const expected = GitHubFileLink.#extension(expectedName);
    if (expected === GitHubFileLink.#extension(fileName)) return null;
    return `This box takes ${expected ? `a ${expected} file` : expectedName}. Your link opens ${fileName}.`;
  }

  /** The name's last extension in lower case (".py"), or "" when it has none. */
  static #extension(name) {
    const dot = name.lastIndexOf('.');
    return dot > 0 ? name.slice(dot).toLowerCase() : '';
  }

  /** Accept links pasted without https://, which some browsers hide in the address bar. */
  static #toUrl(value) {
    const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`;
    try {
      return new URL(withScheme);
    } catch {
      throw new Error('That is not a link. Open your file on GitHub and copy the address.');
    }
  }

  /** File names in a link are percent-encoded (a space is %20); show them as the student typed them. */
  static #decode(segment) {
    try {
      return decodeURIComponent(segment);
    } catch {
      return segment;
    }
  }
}
