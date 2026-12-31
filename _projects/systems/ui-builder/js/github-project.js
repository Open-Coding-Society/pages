// A public GitHub repository as material for a page: what it's about, its site, its README and
// the pictures in it. Reads GitHub's public API without a token (60 requests an hour per network,
// which a class shares), so a repository is read only when the person asks for it. Pure except for
// the fetch passed in.

import { AiText } from './ai-text.js';

const API = 'https://api.github.com';
const TIMEOUT_MS = 10000;
const README_CHARS = 60000;
const OWNER = /^[a-z0-9](?:[a-z0-9-]{0,38})$/i;
const REPO = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([a-z0-9](?:[a-z0-9-]{0,38}))\/([\w.-]{1,100}?)(?:\.git)?(?:[/?#].*)?$/i;
const PICTURE = /\.(?:png|jpe?g|gif|webp|svg)(?:[?#].*)?$/i;
// Build badges and star counters are images in a README, not pictures of the project.
const BADGE = /shields\.io|badge|\.github\/workflows|visitor|star-history|contrib\.rocks|skillicons|readme-stats/i;

const text = (value) => (typeof value === 'string' ? value.trim() : '');
// A comment that is never closed runs to the end, as it does on GitHub.
const withoutComments = (markdown) => markdown.split('<!--').map((piece, index) => {
  if (!index) return piece;
  const end = piece.indexOf('-->');
  return end < 0 ? '' : piece.slice(end + 3);
}).join('');

export class GitHubProject {
  constructor({ owner, name, about = '', site = '', languages = [], readme = '', pictures = [], hasIssues = false }) {
    this.owner = owner;
    this.name = name;
    this.url = `https://github.com/${owner}/${name}`;
    this.boardUrl = hasIssues ? `${this.url}/issues` : '';
    this.about = about;
    this.site = site;
    this.languages = languages;
    this.readme = readme;
    this.pictures = pictures;
  }

  // {owner, name} from a repository's address in any form people paste, or null.
  static parse(address) {
    const match = REPO.exec(text(address));
    return match ? { owner: match[1], name: match[2] } : null;
  }

  // Rejects with an Error whose `reason` is 'address', 'not_found', 'busy' or 'network'.
  static async read(address, { fetchImpl = (...args) => globalThis.fetch(...args), signal } = {}) {
    const at = GitHubProject.parse(address);
    if (!at) throw GitHubProject.#error('address');
    const ask = (path) => GitHubProject.#ask(`${API}/repos/${at.owner}/${at.name}${path}`, fetchImpl, signal);
    const [repo, readme] = await Promise.all([ask(''), ask('/readme').catch((error) => {
      if (error.reason === 'not_found') return null; // a repository without a README is still a project
      throw error;
    })]);
    const branch = text(repo.default_branch) || 'main';
    const markdown = GitHubProject.#decode(readme).slice(0, README_CHARS);
    const site = text(repo.homepage);
    return new GitHubProject({
      owner: at.owner,
      name: text(repo.name) || at.name,
      about: text(repo.description),
      site: /^https:\/\/[^\s]+$/i.test(site) ? site : '',
      languages: [text(repo.language), ...(Array.isArray(repo.topics) ? repo.topics.map(text) : [])].filter(Boolean).slice(0, 8),
      readme: GitHubProject.readable(markdown),
      pictures: GitHubProject.picturesIn(markdown, { ...at, branch }),
      hasIssues: repo.has_issues === true,
    });
  }

  // Somebody's own public repositories, the ones they worked on last first, as [{name, url}]. A fork is
  // listed too: a team's project is often one. Rejects as read() does.
  static async list(owner, { most = 6, fetchImpl = (...args) => globalThis.fetch(...args), signal } = {}) {
    if (!OWNER.test(text(owner))) throw GitHubProject.#error('address');
    const found = await GitHubProject.#ask(`${API}/users/${text(owner)}/repos?sort=pushed&per_page=${most}`, fetchImpl, signal);
    return (Array.isArray(found) ? found : []).map((repo) => ({ name: text(repo && repo.name), url: text(repo && repo.html_url) })).filter(({ url }) => GitHubProject.parse(url));
  }

  static #error(reason) {
    const error = new Error(`GitHub: ${reason}`);
    error.reason = reason;
    return error;
  }

  static async #ask(url, fetchImpl, signal) {
    const limit = AbortSignal.timeout(TIMEOUT_MS);
    let response;
    try {
      response = await fetchImpl(url, { headers: { Accept: 'application/vnd.github+json' }, credentials: 'omit', signal: signal ? AbortSignal.any([signal, limit]) : limit });
    } catch (error) {
      if (signal && signal.aborted) throw error;
      throw GitHubProject.#error('network');
    }
    if (response.status === 404) throw GitHubProject.#error('not_found');
    if (response.status === 403 || response.status === 429) throw GitHubProject.#error('busy');
    if (!response.ok) throw GitHubProject.#error('network');
    return response.json();
  }

  static #decode(readme) {
    if (!readme || readme.encoding !== 'base64' || typeof readme.content !== 'string') return '';
    const bytes = Uint8Array.from(atob(readme.content.replace(/\s/g, '')), (character) => character.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }

  // The README's words: pictures, badges, HTML tags and comments out, links kept as "text (address)".
  static readable(markdown) {
    const linked = withoutComments(String(markdown))
      .replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, '')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/<a\b[^>]*href="(https?:[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, '$2 ($1)');
    return AiText.withoutTags(linked)
      .replace(/\[([^\]]+)\]\((https?:[^)\s]+)[^)]*\)/g, '$1 ($2)')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[ \t]+$/gm, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  // The README's pictures as addresses a page can show: a path in the repository becomes its raw file.
  static picturesIn(markdown, { owner, name, branch }) {
    const found = [...String(markdown).matchAll(/!\[([^\]]*)\]\(\s*<?([^)\s>]+)[^)]*\)/g)].map((match) => ({ alt: match[1], src: match[2] }));
    for (const match of String(markdown).matchAll(/<img\b[^>]*>/gi)) {
      const read = (attribute) => (new RegExp(`\\b${attribute}\\s*=\\s*["']([^"']*)["']`, 'i').exec(match[0]) || [])[1] || '';
      found.push({ alt: read('alt'), src: read('src') });
    }
    const seen = new Set();
    const pictures = [];
    for (const { alt, src } of found) {
      const url = GitHubProject.#rawUrl(src, { owner, name, branch });
      if (!url || BADGE.test(url) || seen.has(url)) continue;
      seen.add(url);
      pictures.push({ url, alt: text(alt).slice(0, 200) });
    }
    return pictures;
  }

  static #rawUrl(src, { owner, name, branch }) {
    const raw = text(src);
    if (/^https:\/\//i.test(raw)) {
      const blob = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/(?:blob|raw)\/(.+)$/i.exec(raw);
      if (blob) return `https://raw.githubusercontent.com/${blob[1]}/${blob[2]}/${blob[3].replace(/\?raw=true$/i, '')}`;
      return PICTURE.test(raw) || /^https:\/\/(?:user-images\.githubusercontent\.com|github\.com\/user-attachments\/assets)\//i.test(raw) ? raw : '';
    }
    if (/^[a-z][a-z0-9+.-]*:|^\/\/|^#/i.test(raw) || !PICTURE.test(raw)) return '';
    const path = raw.replace(/^\.?\/+/, '');
    return path.split('/').includes('..') ? '' : `https://raw.githubusercontent.com/${owner}/${name}/${branch}/${path}`;
  }
}
