// The page beside the steps of Build with AI, before the AI has written a word: the person's own
// title and sentence, and an example of every part they picked, in the look and color they picked.
// It is a real page document, so the real renderer draws it, and it can open in the editor when no AI
// can write one. Pure and DOM-free.
import { AiKinds } from './ai-kinds.js';
import { AiText } from './ai-text.js';
import { PageLooks } from './page-looks.js';
import { normalizePage, updatePageSettings } from './page-model.js';
import { defOf } from './registry.js';

const HEAD = 's-aihead';
// An id the page model keeps: a letter, then 6 to 12 small letters.
const idOf = (prefix, key) => `${prefix}-${`${key}aipart`.replace(/[^a-z0-9]/g, '').slice(0, 12)}`;

export class AiSample {
  // The block that stands for a part, to scroll it into view. Not its section: two small parts share one.
  static blockOf(key) { return idOf('b', key); }

  // choices: an AiChoices. signature: who signs it. ids: only for what the sample itself leaves out.
  // own: {heading, answers: [{label, answer}]} puts what they answered on the page too, for when no AI will.
  static page(registry, choices, { capabilities = {}, signature = '', ids, own = null } = {}) {
    const { title, about } = choices.values;
    const { kind } = choices;
    const known = new Map(AiKinds.parts(registry, { capabilities }).map((part) => [part.key, part]));
    const parts = choices.parts.map((key) => known.get(key)).filter(Boolean);
    const document = {
      schemaVersion: 1,
      kind: 'ocs-ui-page',
      page: { title: title.trim() || kind.title, byline: signature },
      sections: [
        AiSample.#section(HEAD, [[{ id: 'b-aihero', type: 'hero', settings: { badge: AiSample.#fit(registry, 'badge', choices.kindLabel), title: title.trim() || kind.title, lead: AiSample.#fit(registry, 'lead', about.trim() || kind.lead) } }]]),
        ...(own ? AiSample.#own(registry, about.trim(), own) : []),
        ...AiSample.#rows(parts),
      ],
    };
    const page = PageLooks.apply(normalizePage(document, registry, { ids }), registry, choices.look);
    return updatePageSettings(page, registry, { accent: choices.accent });
  }

  // The header's boxes hold less than the form's.
  static #fit(registry, id, text) {
    return AiText.clip(text, defOf(registry, 'block', 'hero').fields.find((field) => field.id === id).max);
  }

  // Everything they said that the header has no room for, in their own words.
  static #own(registry, about, { heading, answers }) {
    const said = [
      ...(AiSample.#fit(registry, 'lead', about) === about ? [] : [AiText.asRich(about)]),
      ...answers.filter(({ answer }) => answer.trim()).map(({ label, answer }) => `<b>${AiText.asRich(label)}</b><br>${AiText.asRich(answer.trim())}`),
    ];
    if (!said.length) return [];
    const texts = said.map((body, index) => ({ id: idOf('b', `own${index}`), type: 'text', settings: { body } }));
    return [AiSample.#section('s-aiownwords', [[{ id: 'b-aiownwords', type: 'heading', settings: { text: heading } }, ...texts]])];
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
