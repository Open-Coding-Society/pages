// Enough Markdown for the editor's preview of a lesson's text cells: headings, paragraphs, lists,
// tables, quotes, fenced code, and bold, italic, code and links inside them. It returns plain data,
// and the editor builds the page from it with text nodes only, so text from an opened file can never
// run as HTML. HTML wrappers (such as an ocs__callout div) and Liquid lines are not drawn: the preview
// shows the words, and the built page shows the rest.

const FENCE = /^\s*(`{3,}|~{3,})\s*([\w+-]*)/;
const HEADING = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
const LIST_ITEM = /^\s*([-*+]|\d+[.)])\s+(.*)$/;
const TABLE_RULE = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;
const HTML_LINE = /^\s*<\/?[A-Za-z!][^>]*>\s*$/;
const LIQUID_LINE = /^\s*(\{%.*%\}|\{\{.*\}\})\s*$/;
const KRAMDOWN_ATTRIBUTES = /^\s*\{:.*\}\s*$/;

function tableCells(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, '|'));
}

/**
 * Splits Markdown into blocks.
 * @returns {Array<{type: string}>} heading {level, text}, paragraph {text}, list {ordered, items},
 *   table {head, rows}, quote {text}, code {language, text}, liquid {text}
 */
export function markdownBlocks(text) {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  let index = 0;
  const isBlockStart = (line) => !line.trim() || FENCE.test(line) || HEADING.test(line) || LIST_ITEM.test(line)
    || line.trim().startsWith('>') || line.trim().startsWith('|') || HTML_LINE.test(line) || LIQUID_LINE.test(line);

  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim() || HTML_LINE.test(line) || KRAMDOWN_ATTRIBUTES.test(line)) {
      index += 1;
      continue;
    }
    const fence = line.match(FENCE);
    if (fence) {
      const close = lines.findIndex((next, at) => at > index && next.trim().startsWith(fence[1]));
      const end = close === -1 ? lines.length : close;
      blocks.push({ type: 'code', language: fence[2], text: lines.slice(index + 1, end).join('\n') });
      index = end + 1;
      continue;
    }
    if (LIQUID_LINE.test(line)) {
      blocks.push({ type: 'liquid', text: line.trim() });
      index += 1;
      continue;
    }
    const heading = line.match(HEADING);
    if (heading) {
      blocks.push({ type: 'heading', level: heading[1].length, text: heading[2] });
      index += 1;
      continue;
    }
    if (line.trim().startsWith('|') && TABLE_RULE.test(lines[index + 1] ?? '')) {
      const head = tableCells(line);
      const rows = [];
      index += 2;
      while (index < lines.length && lines[index].trim().startsWith('|')) {
        rows.push(tableCells(lines[index]));
        index += 1;
      }
      blocks.push({ type: 'table', head, rows });
      continue;
    }
    if (LIST_ITEM.test(line)) {
      const ordered = /^\d/.test(line.match(LIST_ITEM)[1]);
      const items = [];
      while (index < lines.length && lines[index].trim()) {
        const item = lines[index].match(LIST_ITEM);
        if (item) items.push(item[2]);
        else if (FENCE.test(lines[index]) || HEADING.test(lines[index])) break;
        else items[items.length - 1] += ` ${lines[index].trim()}`;
        index += 1;
      }
      blocks.push({ type: 'list', ordered, items });
      continue;
    }
    if (line.trim().startsWith('>')) {
      const quote = [];
      while (index < lines.length && lines[index].trim().startsWith('>')) {
        quote.push(lines[index].trim().replace(/^>\s?/, ''));
        index += 1;
      }
      blocks.push({ type: 'quote', text: quote.join(' ') });
      continue;
    }
    const paragraph = [line.trim()];
    index += 1;
    while (index < lines.length && !isBlockStart(lines[index])) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    blocks.push({ type: 'paragraph', text: paragraph.join(' ') });
  }
  return blocks;
}

/** A link target the preview will follow: web, site-relative and in-page links only. */
export function safeHref(href) {
  const target = href.replace(/\{\{\s*site\.baseurl\s*\}\}/g, '').trim();
  return /^(https?:\/\/|\/(?!\/)|#)/i.test(target) ? target : null;
}

/**
 * Splits a line of Markdown into spans.
 * @returns {Array<{type: 'text'|'strong'|'em'|'code'|'link', text: string, href?: string}>}
 */
export function inlineSpans(text) {
  const source = String(text ?? '')
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<code>(.*?)<\/code>/gi, '`$1`')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/?[A-Za-z][^>]*>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  const pattern = /`([^`]+)`|\*\*(.+?)\*\*|__(.+?)__|\*([^*\s][^*]*?)\*|(?<![\w])_([^_\s][^_]*?)_(?![\w])|\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  const spans = [];
  let last = 0;
  for (const match of source.matchAll(pattern)) {
    if (match.index > last) spans.push({ type: 'text', text: source.slice(last, match.index) });
    const [, code, strong, strongUnderscore, em, emUnderscore, linkText, href] = match;
    if (code !== undefined) spans.push({ type: 'code', text: code });
    else if (strong !== undefined || strongUnderscore !== undefined) spans.push({ type: 'strong', text: strong ?? strongUnderscore });
    else if (em !== undefined || emUnderscore !== undefined) spans.push({ type: 'em', text: em ?? emUnderscore });
    else {
      const safe = safeHref(href);
      spans.push(safe ? { type: 'link', text: linkText, href: safe } : { type: 'text', text: linkText });
    }
    last = match.index + match[0].length;
  }
  if (last < source.length) spans.push({ type: 'text', text: source.slice(last) });
  return spans;
}
