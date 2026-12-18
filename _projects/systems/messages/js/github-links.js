// GitHub links: reading one (for a card or a call), finding them in a message, and building one
// from what follows a slash command ("owner/repo#12"). Pure: no DOM, no fetch.

const NAME = '[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})';
const REPO = '[A-Za-z0-9._-]{1,100}';
const OWNER_NAME = new RegExp(`^${NAME}$`);
const REPO_NAME = new RegExp(`^${REPO}$`);
// Account pages that look like owner/repo but aren't repositories.
const NOT_OWNERS = new Set(['orgs', 'settings', 'marketplace', 'features', 'topics', 'collections', 'sponsors', 'notifications', 'explore', 'login']);
const MAX_LINK = 2048;
const HEAD = /^https:\/\/([^/?#]*)(.*)$/is;
const PAGES_HOST = /^([a-z0-9](?:[a-z0-9-]{0,38}))\.github\.io$/;
const NUMBER = /^[0-9]{1,9}$/;
const SHA = /^[0-9a-f]{7,40}$/;
const BLOB_REF = /^[A-Za-z0-9._-]{1,200}$/;
const LINES = /^L([0-9]{1,7})(?:-L([0-9]{1,7}))?$/;
const GIST = /^\/(?:([A-Za-z0-9-]{1,39})\/)?([0-9a-f]{6,64})(?:[/?#].*)?$/s;
// The kinds a card under a message can show.
const CARD_KINDS = new Set(['issue', 'pull', 'commit', 'repo', 'gist']);
// A link ends at whitespace, a tag, a quote or a closing bracket, and at "&": in a message's
// HTML a space typed after a link is "&nbsp;", and what follows the item (a query) isn't needed.
const URL_PATTERN = /https:\/\/(?:gist\.)?github\.com\/[^\s<>"')\]&]+/g;
const trimUrl = url => url.replace(/[.,;:!?]+$/, '');
const OWNER_REPO = new RegExp(`^(${NAME})/(${REPO})$`);

// Spaces and control characters off the ends, and nothing else (String.trim also takes Unicode spaces,
// which Spring's GitHubLinkRules keeps).
function trimEnds(raw) {
  const text = String(raw ?? '');
  let start = 0;
  let end = text.length;
  while (start < end && text.charCodeAt(start) <= 0x20) start += 1;
  while (end > start && text.charCodeAt(end - 1) <= 0x20) end -= 1;
  return text.slice(start, end);
}

// A space, a control character or a backslash anywhere refuses the whole link.
const hasForbiddenCharacter = text => [...text].some(c => c.charCodeAt(0) <= 0x20 || c.charCodeAt(0) === 0x7f || c === '\\');

const isName = name => REPO_NAME.test(name) && name !== '.' && !name.includes('..');

function decodeOrNull(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return null;
  }
}

// One name of a file's path: not empty, not . or .., no slash, backslash or control character, and
// no half of a character (a lone surrogate, which encodeURIComponent would throw on).
function isFileName(name) {
  if (!name || name.length > 255 || name === '.' || name === '..') return false;
  if (/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(name)) return false;
  return ![...name].some(c => c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f || c === '/' || c === '\\');
}

// A link's path, query (after ?) and fragment (after #); query and fragment are null when absent.
function partsOf(rest) {
  const question = rest.indexOf('?');
  const hash = rest.indexOf('#');
  const pathEnd = question < 0 ? (hash < 0 ? rest.length : hash) : (hash < 0 ? question : Math.min(question, hash));
  const hasQuery = question >= 0 && (hash < 0 || question < hash);
  return {
    path: rest.slice(0, pathEnd),
    query: hasQuery ? rest.slice(question + 1, hash < 0 ? rest.length : hash) : null,
    fragment: hash < 0 ? null : rest.slice(hash + 1),
  };
}

function blobLink(owner, repo, names, parts) {
  if (names.length < 5) return null;
  const ref = names[3];
  if (!BLOB_REF.test(ref) || ref === '.' || ref.includes('..')) return null;
  const path = [];
  const encoded = [];
  for (const raw of names.slice(4)) {
    const name = decodeOrNull(raw);
    if (name === null || !isFileName(name)) return null;
    path.push(name);
    encoded.push(encodeURIComponent(name));
  }
  if (parts.query !== null && parts.query !== 'plain=1') return null;
  let startLine = null;
  let endLine = null;
  if (parts.fragment !== null) {
    const lines = parts.fragment.match(LINES);
    if (!lines) return null;
    const first = Number(lines[1]);
    const last = lines[2] === undefined ? first : Number(lines[2]);
    if (first < 1 || last < 1) return null;
    startLine = Math.min(first, last);
    endLine = Math.max(first, last);
  }
  const plain = parts.query !== null;
  const lineMark = startLine === null ? '' : `#L${startLine}${endLine === startLine ? '' : `-L${endLine}`}`;
  const url = `https://github.com/${owner}/${repo}/blob/${ref}/${encoded.join('/')}${plain ? '?plain=1' : ''}${lineMark}`;
  return { kind: 'blob', owner, repo, ref, path: path.join('/'), startLine, endLine, plain, url };
}

function onGitHub(parts) {
  if (!parts.path.startsWith('/')) return null;
  const names = parts.path.slice(1).split('/');
  if (names.length < 2) return null;
  const [owner, repo] = names;
  if (!OWNER_NAME.test(owner) || NOT_OWNERS.has(owner.toLowerCase()) || !isName(repo) || repo.endsWith('.git')) return null;
  const base = `https://github.com/${owner}/${repo}`;
  if (names.length === 2 || (names.length === 3 && names[2] === '')) {
    return parts.query === null && parts.fragment === null ? { kind: 'repo', owner, repo, url: base } : null;
  }
  const [, , what, id = ''] = names;
  if (what === 'issues' || what === 'pull') {
    if (!NUMBER.test(id) || Number(id) < 1) return null;
    const number = Number(id);
    // A pull request's files and commits pages, and a file in its diff, read as the pull request.
    return { kind: what === 'pull' ? 'pull' : 'issue', owner, repo, number, url: `${base}/${what}/${number}` };
  }
  if (what === 'commit') return SHA.test(id) ? { kind: 'commit', owner, repo, sha: id, url: `${base}/commit/${id}` } : null;
  return what === 'blob' ? blobLink(owner, repo, names, parts) : null;
}

// A GitHub Pages site: https://<owner>.github.io/<repo>/..., or the owner's own site at /.
function pagesLink(owner, parts) {
  const path = parts.path === '' ? '/' : parts.path;
  if (!path.startsWith('/')) return null;
  const names = path.slice(1).split('/');
  const bad = names.some((raw, index) => {
    const name = decodeOrNull(raw);
    return name === null || (raw === '' && index !== names.length - 1) || name === '.' || name === '..';
  });
  if (bad) return null;
  const repo = names[0] === '' ? `${owner}.github.io` : names[0];
  if (names[0] !== '' && !isName(repo)) return null;
  const url = `https://${owner}.github.io${path}${parts.query === null ? '' : `?${parts.query}`}${parts.fragment === null ? '' : `#${parts.fragment}`}`;
  return { kind: 'pages', owner, repo, path, url };
}

function gistLink(rest) {
  const gist = rest.match(GIST);
  if (!gist) return null;
  const owner = gist[1] || null;
  return { kind: 'gist', owner, gistId: gist[2], url: `https://gist.github.com/${owner ? `${owner}/` : ''}${gist[2]}` };
}

/**
 * GitHub links: issues, pull requests, commits, repositories, files (blob), GitHub Pages sites and
 * gists. parse reads a link exactly as Spring's GitHubLinkRules does (tests/fixtures/github-links.json).
 */
export class GitHubLinks {
  /**
   * Reads a GitHub link: https only, on github.com (or www.), <owner>.github.io or gist.github.com,
   * with no user name, port, space, control character or backslash. `url` in the result is the link
   * rebuilt from its parts alone.
   * @param {string} raw
   * @returns {object|null} { kind, owner, repo, url } plus number (issue, pull), sha (commit),
   *   ref, path, startLine, endLine and plain (blob) or path (pages); { kind: 'gist', owner,
   *   gistId, url }; or null for anything else
   */
  static parse(raw) {
    const text = trimEnds(raw);
    if (!text || text.length > MAX_LINK || hasForbiddenCharacter(text)) return null;
    const head = text.match(HEAD);
    if (!head) return null;
    const host = head[1].toLowerCase();
    if (host === 'github.com' || host === 'www.github.com') return onGitHub(partsOf(head[2]));
    if (host === 'gist.github.com') return gistLink(head[2]);
    const pages = host.match(PAGES_HOST);
    return pages ? pagesLink(pages[1], partsOf(head[2])) : null;
  }

  /**
   * The first `max` different GitHub items linked in a body, as cards show them: a link to a
   * file stands for its repository.
   * @param {string} body HTML or text
   * @param {number} max
   * @returns {Array} parse results of the kinds a card shows
   */
  static find(body, max = 3) {
    const found = [];
    const seen = new Set();
    for (const raw of String(body ?? '').match(URL_PATTERN) || []) {
      let link = GitHubLinks.parse(trimUrl(raw));
      if (link?.kind === 'blob') link = { kind: 'repo', owner: link.owner, repo: link.repo, url: `https://github.com/${link.owner}/${link.repo}` };
      if (!link || !CARD_KINDS.has(link.kind) || seen.has(link.url)) continue;
      seen.add(link.url);
      found.push(link);
      if (found.length === max) break;
    }
    return found;
  }

  /**
   * The link for what follows /issue, /pr, /commit or /repo: "owner/repo#12", "#12" or
   * "12" with a repository already known, "owner/repo@sha", "owner/repo", or a full link.
   * @param {string} command 'issue', 'pr', 'commit' or 'repo'
   * @param {string} args what was typed after it
   * @param {string|null} knownRepo the conversation's last "owner/repo"
   * @returns {string|null}
   */
  static urlFor(command, args, knownRepo = null) {
    const text = String(args ?? '').trim();
    if (/^https:\/\/github\.com\//.test(text)) return GitHubLinks.parse(text)?.url ?? null;
    if (command === 'repo') return OWNER_REPO.test(text) ? `https://github.com/${text}` : null;
    if (command === 'commit') {
      const match = text.match(new RegExp(`^(?:(${NAME}/${REPO})@)?([0-9a-f]{7,40})$`));
      const repo = match?.[1] || knownRepo;
      return match && repo ? `https://github.com/${repo}/commit/${match[2]}` : null;
    }
    const match = text.match(new RegExp(`^(?:(${NAME}/${REPO}))?#?(\\d+)$`));
    const repo = match?.[1] || knownRepo;
    if (!match || !repo || !OWNER_REPO.test(repo)) return null;
    return `https://github.com/${repo}/${command === 'pr' ? 'pull' : 'issues'}/${match[2]}`;
  }

  /**
   * GitHub's own new-issue form with a title and body filled in: the student reviews and
   * submits it on GitHub as themselves, so no token is needed.
   * @param {string} repo "owner/repo"
   * @param {{title?: string, body?: string}} fields
   * @returns {string|null}
   */
  static newIssueUrl(repo, { title = '', body = '' } = {}) {
    if (!OWNER_REPO.test(String(repo ?? ''))) return null;
    const url = new URL(`https://github.com/${repo}/issues/new`);
    if (title) url.searchParams.set('title', title.slice(0, 250));
    if (body) url.searchParams.set('body', body.slice(0, 4000));
    return url.toString();
  }

  /**
   * @param {object|null} link a parse result
   * @returns {string|null} its "owner/repo"
   */
  static repoOf(link) {
    return link?.owner && link?.repo ? `${link.owner}/${link.repo}` : null;
  }
}
