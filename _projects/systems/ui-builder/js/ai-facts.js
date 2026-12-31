// Checks what the AI wrote against what the person gave it. The AI is told not to make up links,
// numbers, names or quotes; this is what makes sure. Built from the brief's text (and, for a
// change, the words already on the page). Pure and DOM-free.

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
// An address in running text: with its scheme or www, or a bare domain on an ending people write that
// way. The endings are those the site's rich text turns into links (rich-text.js URL_RE), so
// nothing it would link gets past this. "java.io.File" is a name, not an address.
const ADDRESS = /(?:https?:\/\/|www\.)[^\s<>"'`\]]+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|org|net|edu|gov|io|dev|app|ai|co|us|me|info|ly|gl|gg)(?![\w-]|\.\w)(?:[/?#][^\s<>"'`\]]*)?/gi;
const EMAIL = /[\w.+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi;
const EMAIL_OR_ADDRESS = new RegExp(`(${EMAIL.source})|${ADDRESS.source}`, 'gi');
const MARKDOWN_LINK = /\[([^\]\n]+)\]\(([^)\s]+)\)/g;
const SITE_PATH = /(?:^|[\s("'])(\/[a-z0-9][\w./#?=&%-]*)/gi;

const plain = (text) => String(text ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// The end of a sentence isn't part of the address, nor is a bracket that opened before it.
function trimEnd(address) {
  let out = address.replace(/[.,;:!?*]+$/, '');
  while (out.endsWith(')') && !out.includes('(')) out = out.slice(0, -1).replace(/[.,;:!?*]+$/, '');
  return out;
}

export class AiFacts {
  #words;
  #flat;
  #numbers;
  #links = new Map();

  // links: more addresses the page may use (the person's GitHub, their repository's board).
  constructor(text, { links = [] } = {}) {
    const source = String(text ?? '');
    this.#flat = ` ${plain(source)} `;
    this.#words = new Set(this.#flat.trim().split(' '));
    this.#numbers = new Set(AiFacts.numbersIn(source));
    WORDS.forEach((word, value) => { if (this.#words.has(word)) this.#numbers.add(String(value)); });
    for (const address of [...links, ...AiFacts.linksIn(source)]) {
      const key = AiFacts.keyOf(address);
      if (key && !this.#links.has(key)) this.#links.set(key, address);
    }
  }

  // Every address in a text, in the form a page can use: https:// added to a bare domain.
  static linksIn(text) {
    const source = String(text ?? '');
    const emails = source.match(EMAIL) || [];
    const web = (source.replace(EMAIL, ' ').match(ADDRESS) || []).map(trimEnd).map((address) => (/^https?:/i.test(address) ? address : `https://${address}`));
    const paths = [...source.replace(ADDRESS, ' ').matchAll(SITE_PATH)].map((match) => trimEnd(match[1])).filter((path) => path.length > 2);
    return [...web, ...paths, ...emails.map((address) => `mailto:${address}`)];
  }

  static keyOf(address) {
    const raw = String(address ?? '').trim();
    if (/^(?:\/|mailto:)/i.test(raw)) return raw.toLowerCase().replace(/\/+$/, '');
    try {
      const url = new URL(raw);
      return `${url.hostname.replace(/^www\./, '')}${decodeURI(url.pathname).replace(/\/+$/, '')}${url.search}`.toLowerCase();
    } catch (_) {
      return '';
    }
  }

  static numbersIn(text) {
    return (String(text ?? '').match(/\d[\d,]*(?:\.\d+)?/g) || []).map((number) => number.replace(/,/g, '').replace(/^0+(?=\d)/, ''));
  }

  get links() { return [...this.#links.values()]; }

  // The address as the person wrote it, or '' when they never gave it.
  link(address) {
    return this.#links.get(AiFacts.keyOf(address)) || '';
  }

  // Numbers in `text` that nobody gave.
  unknownNumbers(text) {
    return AiFacts.numbersIn(text).filter((number) => !this.#numbers.has(number));
  }

  // A short claim (a stat, a date): its numbers were given, and so were its words if it has none.
  said(text) {
    const numbers = AiFacts.numbersIn(text);
    if (numbers.length) return numbers.every((number) => this.#numbers.has(number));
    const words = plain(text).split(' ').filter(Boolean);
    return words.length > 0 && words.every((word) => this.#words.has(word));
  }

  // Somebody's words, exactly: a quote may differ only in case and punctuation.
  quoted(text) {
    const words = plain(text);
    return words.split(' ').length > 2 && this.#flat.includes(` ${words} `);
  }

  // Whether the notes say that something is finished; if not, nothing on the page is ticked off.
  get saysDone() {
    return ['done', 'finished', 'completed', 'complete', 'x'].some((word) => this.#words.has(word));
  }

  named(name) {
    const words = plain(name).split(' ').filter(Boolean);
    return words.length > 0 && words.every((word) => this.#words.has(word));
  }

  // The address in a form link() can look up.
  #gave(address) {
    return Boolean(this.link(address) || this.link(`https://${address}`));
  }

  // Running text with the addresses nobody gave taken out. An email becomes a blank to fill in. A
  // bare name such as socket.io is as likely a tool as an address, so it stays, except in text the
  // page turns into links (linked): there it is a blank too.
  withoutUnknownLinks(text, { linked = false } = {}) {
    const gone = String.fromCharCode(0);
    const named = String(text ?? '').replace(MARKDOWN_LINK, (match, label, address) => (this.#gave(address) ? match : label));
    const kept = named.replace(EMAIL_OR_ADDRESS, (match, email) => {
      if (email) return this.link(`mailto:${email}`) ? match : '[email]';
      const address = trimEnd(match);
      if (this.#gave(address)) return match;
      const rest = match.slice(address.length);
      if (/^https?:|^www\.|[/?#]/i.test(address)) return gone + rest;
      return linked ? `[link]${rest}` : match;
    });
    // The brackets and the space around an address that went go with it; the rest stays as written.
    return kept.replaceAll(`(${gone})`, gone).replace(new RegExp(`[ \\t]*${gone}`, 'g'), '').trimStart();
  }
}
