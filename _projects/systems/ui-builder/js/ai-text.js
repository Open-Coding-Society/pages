// Tidies the words an AI writes so they fit a block's field: Markdown it slipped in becomes plain
// text (or the few tags rich text allows), and long text ends at a sentence or a word instead of
// mid-letter. Pure and DOM-free.

const ELLIPSIS = String.fromCharCode(0x2026);
const TAGS = { b: 'b', strong: 'b', i: 'i', em: 'i', u: 'u', ul: 'ul', ol: 'ol', li: 'li', br: 'br' };
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

const asText = (value) => {
  if (typeof value === 'string') return value;
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
};

const decode = (text) => text.replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, name) => ENTITIES[name]).replace(/&#0?39;/g, "'");
const escape = (text) => text.replace(/&(?!(?:amp|lt|gt|quot|nbsp|#\d+);)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const unmark = (text) => text
  .replace(/\*\*([^*\n]+)\*\*/g, '$1').replace(/__([^_\n]+)__/g, '$1')
  .replace(/(^|[\s(])\*([^\s*](?:[^*\n]*[^\s*])?)\*(?=[\s).,;:!?]|$)/g, '$1$2')
  .replace(/`([^`\n]+)`/g, '$1').replace(/^#{1,6}\s+/gm, '')
  .replace(/\[([^\]\n]+)\]\((?:https?:|\/|mailto:)[^)\s]*\)/g, '$1');

export class AiText {
  // One line: titles, labels.
  static line(value, max) {
    return AiText.clip(decode(unmark(asText(value)).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim(), max);
  }

  // Plain text that may have line breaks: intros, key points, answers.
  static paragraph(value, max) {
    const text = decode(unmark(asText(value)).replace(/<br\s*\/?>|<\/(?:p|li|div)>/gi, '\n').replace(/<[^>]*>/g, ''));
    return AiText.clip(text.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim(), max);
  }

  // Code keeps every space; a fence around it goes.
  static code(value, max) {
    const text = asText(value).replace(/\r\n?/g, '\n').replace(/^\s*```[\w-]*\n/, '').replace(/\n```\s*$/, '');
    return text.replace(/\s+$/, '').slice(0, max);
  }

  // Rich text: only the tags the builder's rich text keeps, with Markdown lists and bold turned into them.
  static rich(value, max) {
    const source = asText(value).replace(/\r\n?/g, '\n')
      .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/`([^`\n]+)`/g, '$1').replace(/^#{1,6}\s+(.+)$/gm, '<b>$1</b>')
      .replace(/\[([^\]\n]+)\]\((https?:[^)\s]+)\)/g, '$1 ($2)');
    const html = AiText.#keepTags(AiText.#lists(source).replace(/<\/p>\s*<p[^>]*>/gi, '<br><br>').replace(/\n{2,}/g, '<br><br>').replace(/\n/g, ' '))
      .replace(/(?:<br>\s*){3,}/g, '<br><br>').replace(/^(?:\s|<br>)+|(?:\s|<br>)+$/g, '').replace(/<br>\s*(<\/?(?:ul|ol|li)>)/g, '$1').replace(/(<\/(?:ul|ol)>)\s*<br>(?:<br>)?/g, '$1');
    if (html.length <= max) return html;
    return escape(AiText.paragraph(html, max - 200)).replace(/\n/g, '<br>');
  }

  static #lists(text) {
    const out = [];
    let open = '';
    for (const line of text.split('\n')) {
      const item = /^\s*(?:([-*•])|(\d+)[.)])\s+(.+)$/.exec(line);
      const kind = item ? (item[1] ? 'ul' : 'ol') : '';
      if (open && kind !== open) { out.push(`</${open}>`); open = ''; }
      if (item) {
        if (!open) { out.push(`<${kind}>`); open = kind; }
        out.push(`<li>${item[3].trim()}</li>`);
      } else out.push(line);
    }
    if (open) out.push(`</${open}>`);
    return out.join('\n').replace(/\n?(<\/?(?:ul|ol|li)>)\n?/g, '$1');
  }

  // Known tags without attributes, in balance; anything else is dropped or shown as text.
  static #keepTags(html) {
    const stack = [];
    const out = html.split(/(<\/?[a-z][^<>]*>)/i).map((piece) => {
      const tag = /^<(\/?)([a-z][a-z0-9]*)\b[^<>]*>$/i.exec(piece);
      if (!tag) return escape(piece);
      const name = Object.prototype.hasOwnProperty.call(TAGS, tag[2].toLowerCase()) ? TAGS[tag[2].toLowerCase()] : '';
      if (!name) return '';
      if (name === 'br') return '<br>';
      if (!tag[1]) { stack.push(name); return `<${name}>`; }
      if (!stack.includes(name)) return '';
      let closed = '';
      while (stack.length) {
        const last = stack.pop();
        closed += `</${last}>`;
        if (last === name) break;
      }
      return closed;
    }).join('');
    return out + stack.reverse().map((name) => `</${name}>`).join('');
  }

  // At most max characters: whole sentences when enough of them fit, else whole words and "…".
  static clip(text, max) {
    if (text.length <= max) return text;
    const cut = text.slice(0, max);
    const sentence = Math.max(...['. ', '! ', '? ', '.\n'].map((end) => cut.lastIndexOf(end)));
    if (sentence > max * 0.4) return cut.slice(0, sentence + 1);
    const room = cut.slice(0, max - 1);
    const space = room.lastIndexOf(' ');
    return `${room.slice(0, space > max * 0.5 ? space : room.length).replace(/[\s,;:.-]+$/, '')}${ELLIPSIS}`;
  }
}
