// Turns a lesson into a VR game "recipe": which games fit what the lesson teaches, its language, and a
// few of its own code lines. The recipe goes in the play page's link (so in the QR code), and the play
// page (js/lesson-vr-games.js) makes a new random round from it every time. Pure: no DOM, no network.
import { classifyCell, frontMatterFields } from './lesson-cells.js';

/** Every game, and the words in a lesson that make it a fit. */
export const GAMES = {
  sort: { name: 'Crate Sort', teaches: 'sorting', words: /\bsort(s|ed|ing)?\b|bubble|insertion|selection sort|merge ?sort|quick ?sort|\bswap/i },
  loop: { name: 'Loop Launcher', teaches: 'loops', words: /\bloops?\b|\bfor ?\(|\bfor \w+ in\b|\bwhile ?\(|\bwhile \w|iterat|repetition|range\(/i },
  array: { name: 'Index Lockers', teaches: 'arrays and indexes', words: /\barrays?\b|arraylist|\bindex(es|ing)?\b|\[\d*\]|\.length\b|len\(|\b2d\b/i },
  logic: { name: 'Logic Gate', teaches: 'conditions and booleans', words: /boolean|conditional|condition\b|\bif ?\(|\belif\b|\belse\b|\bif \w+.*:|&&|\|\||\blogic(al)? operator|comparison/i },
  binary: { name: 'Bit Lights', teaches: 'binary numbers', words: /binary|\bbits?\b|\bbytes?\b|base[ -]?2|hexadecimal|data representation/i },
  code: { name: 'Code Builder', teaches: "this lesson's code", words: null },
};
export const LANGUAGES = ['java', 'python', 'javascript'];
export const MAX_CODE_LINES = 6;
export const MAX_LINE = 48;

/**
 * The games that fit some lesson text, best fit first. Code Builder joins whenever there are code
 * lines to rebuild; a lesson that matches nothing gets Code Builder and the general games.
 */
export function gamesFor(text, hasCode) {
  const scored = Object.entries(GAMES)
    .filter(([, game]) => game.words)
    .map(([key, game]) => [key, (String(text).match(new RegExp(game.words.source, 'gi')) || []).length])
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([key]) => key)
    .slice(0, 3);
  if (hasCode) scored.push('code');
  return scored.length ? scored : ['loop', 'logic', 'array'];
}

/** A few of the lesson's own lines for Code Builder: real statements, short enough for VR. */
export function codeLinesFrom(code) {
  const lines = String(code ?? '').split('\n')
    .map((line) => line.replace(/\s+$/, ''))
    .filter((line) => line.trim() && !/^\s*(\/\/|#|\/\*|\*)/.test(line) && !/TODO|✏️/.test(line) && !/^%%/.test(line.trim()))
    .filter((line) => line.length <= MAX_LINE);
  if (lines.length < 3) return [];
  return lines.slice(0, MAX_CODE_LINES).map((line) => line.replace(/\t/g, '    '));
}

function firstCode(codes) {
  for (const code of codes) {
    const lines = codeLinesFrom(code);
    if (lines.length) return lines;
  }
  return [];
}

function recipe({ title, language, text, code, course }) {
  const lines = firstCode(code);
  return cleanRecipe({ title, language, games: gamesFor(text, lines.length > 0), code: lines, course });
}

/** The recipe for a lesson in the New lesson form (its spec, from the form's draft). */
export function recipeFromSpec(spec = {}) {
  const words = [
    spec.title, spec.topic, spec.description, spec.objective, spec.hook, spec.techTalk, spec.categories,
    ...(spec.reference || []).flatMap((row) => [row.term, row.meaning, row.example]),
    ...(spec.examples || []).flatMap((example) => [example.title, example.code]),
    ...(spec.popcorn || []).flatMap((hack) => [hack.challenge, hack.code]),
    ...(spec.mcq || []).flatMap((question) => [question.q, ...(question.choices || [])]),
  ];
  return recipe({
    title: spec.title,
    language: spec.language,
    text: words.filter(Boolean).join('\n'),
    code: [...(spec.examples || []).map((example) => example.code), ...(spec.popcorn || []).map((hack) => hack.code)],
    course: spec.course,
  });
}

/** The recipe for a lesson open in the editor (cells from js/lesson-cells.js). */
export function recipeFromNotebook(lesson) {
  const fields = frontMatterFields(lesson);
  const runners = lesson.cells.map((cell, index) => ({ cell, info: classifyCell(cell, index) })).filter(({ info }) => info.kind === 'code' || info.kind === 'plain-code');
  const language = runners.map(({ info }) => info.language).find((name) => LANGUAGES.includes(name));
  const course = (fields.permalink || '').split('/').filter(Boolean)[0];
  return recipe({
    title: fields.title,
    language,
    text: lesson.cells.map((cell) => cell.source).join('\n'),
    code: runners.map(({ cell }) => cell.source),
    course,
  });
}

/** A recipe from a few typed words, when there is no lesson to read. */
export function recipeFromTopic(topic, language) {
  return cleanRecipe({ title: topic, language, games: gamesFor(topic, false), code: [] });
}

/** Any recipe, cleaned: only known games and languages, a short title and short code lines. */
export function cleanRecipe(raw = {}) {
  const games = [...new Set((raw.games || []).filter((key) => Object.hasOwn(GAMES, key)))];
  const code = (raw.code || []).map(String).filter((line) => line.trim() && line.length <= MAX_LINE).slice(0, MAX_CODE_LINES);
  const usable = games.filter((key) => key !== 'code' || code.length >= 3);
  const course = String(raw.course ?? '').toLowerCase();
  return {
    title: String(raw.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 50) || 'Lesson Game',
    language: LANGUAGES.includes(raw.language) ? raw.language : 'java',
    games: usable.length ? usable : ['loop', 'logic', 'array'],
    code: usable.includes('code') ? code : [],
    course: ['csa', 'csp', 'csse'].includes(course) ? course : '',
  };
}

/** The play page's link for a recipe; short keys keep the QR code small. */
export function recipeLink(origin, baseurl, recipe) {
  const clean = cleanRecipe(recipe);
  const query = new URLSearchParams({ t: clean.title, g: clean.games.join('.'), l: clean.language });
  if (clean.code.length) query.set('c', clean.code.join('\n'));
  if (clean.course) query.set('course', clean.course);
  return `${origin}${baseurl}/lesson-builder/vr/play/?${query}`;
}

/** The recipe in a play page's query string. */
export function readRecipe(search) {
  const query = new URLSearchParams(search);
  return cleanRecipe({
    title: query.get('t'),
    games: (query.get('g') || '').split('.'),
    language: query.get('l'),
    code: (query.get('c') || '').split('\n'),
    course: query.get('course'),
  });
}

// ---- Shorter links: the code lines deflated and base64url-encoded, in `z` instead of `c` ----
// URL-encoding code (brackets, spaces, semicolons) roughly triples it; deflate + base64url keeps the
// QR code small enough for a headset camera. CompressionStream is in every current browser and Node.

async function through(stream, bytes) {
  const writer = stream.writable.getWriter();
  // A bad input rejects these too; the read below reports it once.
  writer.write(bytes).catch(() => {});
  writer.close().catch(() => {});
  return new Uint8Array(await new Response(stream.readable).arrayBuffer());
}

function toBase64Url(bytes) {
  let binary = '';
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text) {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

/** The play page's link with the code compressed. */
export async function packedRecipeLink(origin, baseurl, recipe) {
  const clean = cleanRecipe(recipe);
  if (!clean.code.length) return recipeLink(origin, baseurl, clean);
  const link = new URL(recipeLink(origin, baseurl, { ...clean, code: [] }));
  // recipeLink drops Code Builder without code; put it back, and the code beside it.
  link.searchParams.set('g', clean.games.join('.'));
  link.searchParams.set('z', toBase64Url(await through(new CompressionStream('deflate-raw'), new TextEncoder().encode(clean.code.join('\n')))));
  return link.toString();
}

/** The recipe in a play page's query string, with compressed code read back. */
export async function readPackedRecipe(search) {
  const query = new URLSearchParams(search);
  const packed = query.get('z');
  if (packed) {
    try {
      const text = new TextDecoder().decode(await through(new DecompressionStream('deflate-raw'), fromBase64Url(packed)));
      query.set('c', text.slice(0, MAX_CODE_LINES * (MAX_LINE + 1)));
    } catch {
      query.delete('c');
    }
  }
  return readRecipe(query.toString());
}
