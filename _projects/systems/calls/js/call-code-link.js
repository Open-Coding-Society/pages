// Code by link (docs/code-together.md): a GitHub file link, pasted in Share code or opened anywhere in the call
// (CallGitHub.register('blob')), is read by Spring at its commit (GET /api/github/file, at most
// calls.github.file-window-lines around the linked lines) and shared on the code channel as text with its real
// first line and its source. Spring checks the source and rebuilds its permalink; the chip names the repo without
// its owner (an owner can be a person's login), the path, the lines and a short sha.
import { CallGitHub } from './call-github.js';
import { CallModel } from './call-model.js';

const SHA = /^[0-9a-f]{40}$/;
const LANGUAGES = new Set(['java', 'python', 'javascript', 'text']);

/** CallCodeLink.read(url, context); snapshot(file); chip(source, words); permalink(source); register(open). */
export class CallCodeLink {
  static read(url, context) {
    return CallGitHub.get('/file', { call: context.room?.id, url }, context);
  }

  /** The code channel's payload for a file Spring read: {language, title, line, first, text, source}. */
  static snapshot(file) {
    const first = Math.max(1, Number(file.firstLine) || 1);
    const start = Number.isInteger(file.startLine) ? file.startLine : null;
    const end = start !== null && Number.isInteger(file.endLine) ? file.endLine : null;
    return {
      language: LANGUAGES.has(file.language) ? file.language : 'text',
      title: String(file.path ?? '').split('/').pop(),
      line: start ?? first,
      first,
      text: (Array.isArray(file.lines) ? file.lines : []).join('\n'),
      source: { repo: file.repo, path: file.path, sha: file.sha, startLine: start, endLine: end },
    };
  }

  /** "comm-and-cap · src/Login.java · L10–40 · 4f1c2d3": words has chip, lines_one and lines_range. */
  static chip(source, words) {
    const repo = String(source?.repo ?? '').split('/').pop();
    const start = Number.isInteger(source?.startLine) ? source.startLine : null;
    const end = Number.isInteger(source?.endLine) ? source.endLine : start;
    let lines = '';
    if (start !== null) lines = end !== null && end !== start ? CallModel.format(words.lines_range ?? '', { start, end }) : CallModel.format(words.lines_one ?? '', { start });
    const parts = CallModel.format(words.chip ?? '', { repo, path: String(source?.path ?? ''), lines, sha: String(source?.sha ?? '').slice(0, 7) });
    return parts.split(' · ').filter((part) => part.trim()).join(' · ');
  }

  /** The file at its commit on github.com, with the linked lines; null unless the source names a full sha. */
  static permalink(source) {
    if (!source || !SHA.test(String(source.sha)) || !/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(String(source.repo))) return null;
    const path = String(source.path ?? '').split('/').map((part) => encodeURIComponent(part)).join('/');
    const start = Number.isInteger(source.startLine) ? source.startLine : null;
    const end = Number.isInteger(source.endLine) ? source.endLine : start;
    const lines = start === null ? '' : end !== null && end !== start ? `#L${start}-L${end}` : `#L${start}`;
    return `https://github.com/${source.repo}/blob/${source.sha}/${path}${lines}`;
  }

  /** Makes file links opened anywhere in the call share here; gives back the function that lets go. */
  static register(open) {
    return CallGitHub.register('blob', (link) => open(link.url));
  }
}
