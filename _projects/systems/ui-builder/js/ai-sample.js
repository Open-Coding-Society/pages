// The page beside the steps of Build with AI, before the AI has written a word: the person's own
// title and sentence, and an example of every part they picked, in the look and color they picked.
// It is a real page document, so the real renderer draws it. Pure and DOM-free.
import { AiKinds } from './ai-kinds.js';
import { PageLooks } from './page-looks.js';
import { normalizePage, updatePageSettings } from './page-model.js';

const HEAD = 's-aihead';
// An id the page model keeps: a letter, then 6 to 12 small letters.
const idOf = (prefix, key) => `${prefix}-${`${key}aipart`.replace(/[^a-z0-9]/g, '').slice(0, 12)}`;

export class AiSample {
  // The block that stands for a part, to scroll it into view. Not its section: two small parts share one.
  static blockOf(key) { return idOf('b', key); }

  // choices: an AiChoices. signature: who signs it. ids: only for what the sample itself leaves out.
  static page(registry, choices, { capabilities = {}, signature = '', ids } = {}) {
    const { title, about } = choices.values;
    const { kind } = choices;
    const known = new Map(AiKinds.parts(registry, { capabilities }).map((part) => [part.key, part]));
    const parts = choices.parts.map((key) => known.get(key)).filter(Boolean);
    const document = {
      schemaVersion: 1,
      kind: 'ocs-ui-page',
      page: { title: title.trim() || kind.title, byline: signature },
      sections: [
        AiSample.#section(HEAD, [[{ id: 'b-aihero', type: 'hero', settings: { badge: choices.kindLabel, title: title.trim() || kind.title, lead: about.trim() || kind.lead } }]]),
        ...AiSample.#rows(parts),
      ],
    };
    const page = PageLooks.apply(normalizePage(document, registry, { ids }), registry, choices.look);
    // Drawn small and still: the page's own motion follows a scroll, and this one has none.
    return updatePageSettings(page, registry, { accent: choices.accent, motion: 'still' });
  }

  // Two small parts in a row share one.
  static #rows(parts) {
    const rows = [];
    for (let at = 0; at < parts.length; at += 1) {
      const pair = parts[at].small && parts[at + 1] && parts[at + 1].small;
      const cells = (pair ? [parts[at], parts[at + 1]] : [parts[at]]).map((part) => [
        { id: idOf('b', `${part.key}h`), type: 'heading', settings: { text: part.label } },
        { id: idOf('b', part.key), type: part.sample.type, settings: part.sample.settings || {} },
      ]);
      rows.push(AiSample.#section(idOf('s', parts[at].key), cells));
      if (pair) at += 1;
    }
    return rows;
  }

  static #section(id, cells) {
    const wide = cells.length > 1;
    return { id, type: wide ? 'columns' : 'stack', settings: wide ? { layout: 'halves' } : {}, cells: cells.map((blocks) => ({ blocks })) };
  }
}
