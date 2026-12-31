// Reads the JSON object in an AI's answer. A model without a JSON mode wraps it in a code fence,
// forgets a bracket or a quote, or stops early, and one slip shouldn't cost the person their page:
// what can't be read is skipped up to the end of its own block. Pure and DOM-free.

const SPACE = /\s/;
const NUMBER = /-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const LITERAL = /true|false|null/y;
const LITERALS = { true: true, false: false, null: null };
const ESCAPES = { n: '\n', t: '\t', r: '\r', b: '', f: '' };
const NOTHING = Symbol('nothing');
const MAX_DEPTH = 40;

export class AiJson {
  #text;
  #at = 0;
  #open = []; // the brackets this position is inside, outermost first

  constructor(text) {
    this.#text = text;
  }

  // The object, or null when there is none to be read.
  static read(answer) {
    const text = String(answer ?? '');
    const from = text.indexOf('{');
    if (from < 0) return null;
    try {
      return JSON.parse(text.slice(from, text.lastIndexOf('}') + 1));
    } catch (_) {
      const value = new AiJson(text.slice(from)).#value();
      return value === NOTHING ? null : value;
    }
  }

  // Whether the object is all there, as it was meant: nothing skipped and nothing cut off.
  static whole(answer) {
    if (answer !== null && typeof answer === 'object') return true;
    const text = String(answer ?? '');
    try {
      JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
      return true;
    } catch (_) {
      return false;
    }
  }

  // Every object that starts with this key, each read on its own. A stray bracket ends the list
  // around them too early, and the ones after it are still in the answer.
  static all(answer, key) {
    const text = String(answer ?? '');
    const starts = [...text.matchAll(new RegExp(`\\{\\s*"${key}"\\s*:`, 'g'))].map((match) => match.index);
    return starts.map((from, index) => AiJson.read(text.slice(from, starts[index + 1]))).filter((value) => value !== null && typeof value === 'object');
  }

  #peek() {
    while (SPACE.test(this.#text[this.#at] ?? '')) this.#at += 1;
    return this.#text[this.#at];
  }

  #value() {
    const character = this.#peek();
    if (character === '{') return this.#object();
    if (character === '[') return this.#array();
    if (character === '"') return this.#string();
    for (const pattern of [NUMBER, LITERAL]) {
      pattern.lastIndex = this.#at;
      const match = pattern.exec(this.#text);
      if (match) {
        this.#at += match[0].length;
        return pattern === NUMBER ? Number(match[0]) : LITERALS[match[0]];
      }
    }
    return NOTHING;
  }

  // At a closing bracket: true when this value ends here. Another value's bracket means this one's
  // is missing, so it stays for that value; one that nothing opened is skipped.
  #ends(own) {
    const character = this.#peek();
    if (character === undefined) return true;
    if (character === own) { this.#at += 1; return true; }
    if (character !== '}' && character !== ']') return false;
    if (this.#open.slice(0, -1).includes(character)) return true;
    this.#at += 1;
    return this.#ends(own);
  }

  #inside(closer, read) {
    if (this.#open.length >= MAX_DEPTH) { this.#at = this.#text.length; return; }
    this.#at += 1;
    this.#open.push(closer);
    while (!this.#ends(closer)) {
      const before = this.#at;
      if (this.#peek() === ',') this.#at += 1;
      else read();
      if (this.#at === before) this.#at += 1; // a character that belongs nowhere
    }
    this.#open.pop();
  }

  #array() {
    const out = [];
    this.#inside(']', () => {
      const value = this.#value();
      if (value !== NOTHING) out.push(value);
    });
    return out;
  }

  #object() {
    const out = {};
    this.#inside('}', () => {
      if (this.#peek() !== '"') {
        // A list or an object with no name (its name ran into the value before it): read past it whole.
        if (this.#peek() === '[' || this.#peek() === '{') this.#value();
        return;
      }
      const key = this.#string();
      if (this.#peek() !== ':') return;
      this.#at += 1;
      const value = this.#value();
      if (value !== NOTHING && key !== '__proto__') out[key] = value;
    });
    return out;
  }

  #string() {
    let out = '';
    this.#at += 1;
    for (; this.#at < this.#text.length; this.#at += 1) {
      const character = this.#text[this.#at];
      if (character === '"') { this.#at += 1; return out; }
      if (character !== '\\') { out += character; continue; }
      this.#at += 1;
      const escaped = this.#text[this.#at] ?? '';
      if (escaped === 'u' && /^[0-9a-f]{4}$/i.test(this.#text.slice(this.#at + 1, this.#at + 5))) {
        out += String.fromCharCode(parseInt(this.#text.slice(this.#at + 1, this.#at + 5), 16));
        this.#at += 4;
      } else out += escaped in ESCAPES ? ESCAPES[escaped] : escaped;
    }
    return out;
  }
}
