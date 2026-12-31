// What a page the AI wrote still needs from the person: the blanks it left in square brackets, the
// numbers and tools it named that nobody gave it, and the things a page is better with. Read from
// the page itself each time, so a note goes away when it is dealt with. fill() puts the person's
// words where the blanks are. Pure and DOM-free.

const BLANK = /(?<![\w\])])\[([^\][<>\n]{2,60})\]/g; // not "scores[index]"
// Not words to check: addresses, code, and values picked from a list.
const SKIP_FIELDS = new Set(['url', 'src', 'image', 'link', 'code', 'level', 'layout', 'style', 'tone', 'height', 'language']);
const SKIP_BLOCKS = new Set(['code', 'code_runner']);
const SHORTEST_CLAIM = 5;
const MOST_SENTENCES = 90;
const MOST_GUESSES = 8;
const LONGEST_LINE = 160;
const NUMBER_WORDS = new Set(['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'twelve', 'free']);
const RICH_FIELD = 'body'; // the one field that holds HTML (page-rules.js)
const SMALLEST_NUMBER = 4; // "two columns", "3 steps": counting what is on the page isn't a claim

function wordsIn(value, key = '') {
  if (typeof value === 'string') return SKIP_FIELDS.has(key) ? '' : value.replace(/<[^>]*>|https?:\S+|&#?\w+;/g, ' ');
  if (Array.isArray(value)) return value.map((item) => wordsIn(item, key)).join('\n');
  return value && typeof value === 'object' ? Object.entries(value).map(([name, item]) => wordsIn(item, name)).join('\n') : '';
}

const blocksOf = (page) => page.sections.flatMap((section) => section.cells.flatMap((cell) => cell.blocks)).filter((block) => !SKIP_BLOCKS.has(block.type));
const tidy = (text) => text.replace(/\s+/g, ' ').trim();
const escapeHtml = (text) => text.replace(/[&<>]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char]);
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export class AiNotes {
  // [{nodeId, text}] for each blank, in page order: "[room]" → "room".
  static blanks(page) {
    const seen = new Set();
    const found = [];
    for (const block of blocksOf(page)) {
      for (const match of wordsIn(block.settings).matchAll(BLANK)) {
        const text = match[1].trim();
        if (!text || seen.has(text.toLowerCase())) continue;
        seen.add(text.toLowerCase());
        found.push({ nodeId: block.id, text });
      }
    }
    return found;
  }

  // Whether a blank holds a value the AI thought up ("[$15]", "[two]") instead of naming one.
  static isGuess(text) {
    return /[\d$€£%]/.test(text) || NUMBER_WORDS.has(text.toLowerCase());
  }

  // The page with each blank in `values` ({room: 'B12'}, as blanks() names them) filled in. The
  // same page when nothing was filled, so an empty form is no undo step.
  static fill(page, values) {
    const given = new Map(Object.entries(values).map(([name, value]) => [name.toLowerCase(), tidy(String(value))]).filter(([, value]) => value));
    if (!given.size) return page;
    let filled = false;
    const put = (value, key = '') => {
      if (typeof value === 'string') {
        if (SKIP_FIELDS.has(key)) return value;
        return value.replace(BLANK, (blank, name) => {
          const text = given.get(name.trim().toLowerCase());
          if (text === undefined) return blank;
          filled = true;
          return key === RICH_FIELD ? escapeHtml(text) : text;
        });
      }
      if (Array.isArray(value)) return value.map((item) => put(item, key));
      return value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([name, item]) => [name, put(item, name)])) : value;
    };
    const sections = page.sections.map((section) => ({ ...section, cells: section.cells.map((cell) => ({ ...cell,
      blocks: cell.blocks.map((block) => (SKIP_BLOCKS.has(block.type) ? block : { ...block, settings: put(block.settings) })) })) }));
    return filled ? { ...page, sections } : page;
  }

  // What to look at, one line each: the guesses, then the sentence or table cell each unproven
  // number or tool stands in. [{nodeId, text}]
  static lines(page, { guesses = [], unproven = [] }) {
    const lines = guesses.map(({ nodeId, text }) => ({ nodeId, text }));
    const blocks = new Map(blocksOf(page).map((block) => [block.id, block]));
    for (const { nodeId, text } of unproven) {
      if (lines.some((line) => line.nodeId === nodeId && line.text.includes(text))) continue;
      const block = blocks.get(nodeId);
      const line = block ? wordsIn(block.settings).split(/\n|\s\|\s|(?<=[.!?])\s+/).map(tidy).find((one) => one.includes(text)) : '';
      if (line) lines.push({ nodeId, text: line.length > LONGEST_LINE ? text : line });
    }
    return lines;
  }

  // The field of its block a line stands in, for the settings pane to open at.
  static fieldOf(page, { nodeId, text }) {
    const block = blocksOf(page).find((one) => one.id === nodeId);
    const found = block && Object.entries(block.settings).find(([name, value]) => tidy(wordsIn(value, name)).includes(text));
    return found ? found[0] : '';
  }

  // The page with only the blocks a change wrote or rewrote: the rest is the person's own.
  static changed(before, after) {
    const was = new Map(before.sections.flatMap((section) => section.cells.flatMap((cell) => cell.blocks)).map((block) => [block.id, JSON.stringify(block.settings)]));
    const fresh = (block) => was.get(block.id) !== JSON.stringify(block.settings);
    return { ...after, sections: after.sections.map((section) => ({ ...section, cells: section.cells.map((cell) => ({ ...cell, blocks: cell.blocks.filter(fresh) })) })) };
  }

  // The lines still on the page as they were: one that was rewritten or removed is dealt with.
  static remaining(page, lines) {
    const words = new Map(blocksOf(page).map((block) => [block.id, tidy(wordsIn(block.settings))]));
    return lines.filter(({ nodeId, text }) => (words.get(nodeId) || '').includes(text));
  }

  // [{nodeId, text}]: numbers, and tools from the list in ui_builder_ai.yml, that nobody gave.
  static unproven(page, facts, tools = []) {
    const seen = new Set();
    const found = [];
    const add = (nodeId, text) => { if (!seen.has(text)) { seen.add(text); found.push({ nodeId, text }); } };
    for (const block of blocksOf(page)) {
      const words = wordsIn(block.settings).replace(BLANK, ' ');
      facts.unknownNumbers(words).filter((number) => Number(number) >= SMALLEST_NUMBER).forEach((number) => add(block.id, number));
      tools.filter((tool) => new RegExp(`(^|[^\\w])${escapeRegExp(tool)}(?![\\w+#])`).test(words) && !facts.named(tool)).forEach((tool) => add(block.id, tool));
    }
    return found;
  }

  // The page's sentences, for the second question ("which of these did you make up?"):
  // [{nodeId, text}] without headings, labels and lines that have a blank in them.
  static sentences(page) {
    const found = [];
    for (const block of blocksOf(page)) {
      if (block.type === 'heading') continue;
      // A table's first row is its column names.
      const lines = wordsIn(block.type === 'table' ? { ...block.settings, data: String(block.settings.data ?? '').split('\n').slice(1) } : block.settings).split('\n');
      for (const line of lines) {
        for (const sentence of line.split(/(?<=[.!?])\s+/)) {
          const text = sentence.replace(/\s+/g, ' ').trim();
          if (text.split(' ').length >= SHORTEST_CLAIM && !/\[[^\]]+\]/.test(text)) found.push({ nodeId: block.id, text });
        }
      }
    }
    return found.slice(0, MOST_SENTENCES);
  }

  // The sentences the AI answered with, by number, as the person is shown them.
  static guesses(sentences, answer) {
    const numbers = answer && Array.isArray(answer.made_up) ? answer.made_up : [];
    return [...new Set(numbers.map(Number))].filter((number) => sentences[number - 1]).slice(0, MOST_GUESSES).map((number) => sentences[number - 1]);
  }

  // Which of 'picture' and 'link' the page has none of.
  static ideas(page) {
    const text = JSON.stringify(page.sections);
    return [!/"type":"(?:image|video)"/.test(text) && 'picture', !/"url":"[^"]+"/.test(text) && 'link'].filter(Boolean);
  }
}
