// The AI's answer → a page document, and a page → what the AI reads to change it. The answer is
// untrusted JSON: only the registry's blocks and fields are read, words are cut to their limits,
// and anything the person never gave (a link, a picture, a number in a stat, a quote, a teammate)
// is taken out by ai-facts.js. The page then goes through normalizePage and validatePage like an
// imported one, and what still doesn't pass is dropped, so a page made here always saves.
// Pure and DOM-free.
import { AiCraft } from './ai-craft.js';
import { AiJson } from './ai-json.js';
import { AiText } from './ai-text.js';
import { findNode, normalizePage, removeNode, validatePage } from './page-model.js';
import { PAGE_KIND, SCHEMA_VERSION } from './page-rules.js';
import { embedPolicy, videoEmbedOf } from './url-rules.js';

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const listOf = (value) => (Array.isArray(value) ? value : []);
const own = (value, key) => (isObject(value) && Object.prototype.hasOwnProperty.call(value, key) ? value[key] : undefined);
const CODE_FIELDS = new Set(['code']);
const MAX_REPAIRS = 200;
// What models call a block's words when they forget the field's own name.
const WORD_KEYS = ['text', 'body', 'content', 'value'];
const WORD_FIELDS = ['richtext', 'textarea', 'text'];

export class AiAnswerError extends Error {
  constructor() {
    super('UI Builder: the AI did not answer with a page');
    this.name = 'AiAnswerError';
  }
}

export class AiPage {
  // The answer as an object with sections, or an AiAnswerError.
  static parse(answer) {
    const value = isObject(answer) ? { ...answer } : AiJson.read(answer) || {};
    const pieces = isObject(answer) ? [] : AiJson.all(answer, 'layout'); // each section starts with it
    if (isObject(value) && pieces.length > listOf(value.sections).length) value.sections = pieces;
    if (!isObject(value) || !Array.isArray(value.sections) || !value.sections.length) throw new AiAnswerError();
    return value;
  }

  // A new page from an answer. AiNotes lists what is left for the person: blanks and things to check.
  static create(answer, brief, { ids, types, validators, baseurl, pageOrigin }) {
    const reader = new AiPage(brief, { types });
    const raw = AiPage.parse(answer);
    const { settings, sections } = AiCraft.finish({ settings: reader.#settings(raw), sections: reader.#sections(raw) }, brief);
    const page = AiPage.#valid(AiPage.#document(settings, sections), brief.registry, { ids, validators, baseurl, pageOrigin });
    if (!page.sections.length) throw new AiAnswerError();
    return page;
  }

  // A page changed by an answer. sectionId: only that section was asked about.
  static change(answer, current, brief, { ids, types, validators, baseurl, pageOrigin, sectionId = null }) {
    const reader = new AiPage(brief, { types, current });
    const raw = AiPage.parse(answer);
    const sections = AiCraft.tidy(reader.#sections(raw), brief.registry);
    const at = sectionId ? current.sections.findIndex((section) => section.id === sectionId) : -1;
    const made = AiPage.#document({}, sections).sections;
    // An answer with nothing usable in it is asked for again, not taken as "delete all this".
    if (!made.some((section) => section.cells.some((cell) => cell.blocks.length))) throw new AiAnswerError();
    const document = {
      ...current,
      page: sectionId ? current.page : { ...current.page, ...AiPage.#filled(reader.#settings(raw)) },
      sections: at === -1 ? made : [...current.sections.slice(0, at), ...made, ...current.sections.slice(at + 1)],
    };
    const page = AiPage.#valid(document, brief.registry, { ids, validators, baseurl, pageOrigin });
    if (!page.sections.length) throw new AiAnswerError();
    return page;
  }

  // The page as the AI reads and writes it: block names, their fields and ids, nothing else.
  static outline(page, registry, { sectionId = null } = {}) {
    const block = (node) => {
      const out = { id: node.id, block: node.type };
      for (const field of listOf((registry.blocks[node.type] || {}).fields)) {
        if (['group', 'course', 'api'].includes(field.type)) continue;
        const value = own(node.settings, field.id);
        if (value === '' || value === undefined || value === null || value === field.default || (Array.isArray(value) && !value.length)) continue;
        out[field.id] = value;
      }
      return out;
    };
    const sections = page.sections.filter((section) => !sectionId || section.id === sectionId).map((section) => ({
      layout: section.type === 'columns' ? section.settings.layout : 'one',
      style: section.settings.style || 'plain',
      columns: section.cells.map((cell) => cell.blocks.map(block)),
    }));
    return sectionId ? { sections } : { title: page.page.title, description: page.page.description, sections };
  }

  static #filled(settings) {
    return Object.fromEntries(Object.entries(settings).filter(([, value]) => value));
  }

  static #document(settings, sections) {
    return {
      schemaVersion: SCHEMA_VERSION,
      kind: PAGE_KIND,
      page: settings,
      sections: sections.map((section) => ({
        id: section.id,
        type: section.layout === 'one' ? 'stack' : 'columns',
        settings: section.layout === 'one' ? { style: section.style } : { layout: section.layout, style: section.style },
        cells: section.columns.map((blocks) => ({ blocks: blocks.map((block) => block.node || { id: block.id, type: block.type, settings: block.settings }) })),
      })),
    };
  }

  // Normalized, then every block a rule still refuses is dropped: one bad field never costs the page.
  static #valid(document, registry, { ids, validators, baseurl, pageOrigin }) {
    let page = normalizePage(document, registry, { ids });
    for (let round = 0; round < MAX_REPAIRS; round += 1) {
      const issue = validatePage(page, registry, { validators, baseurl, pageOrigin }).find((item) => item.nodeId && findNode(page, item.nodeId));
      if (!issue) break;
      page = removeNode(page, issue.nodeId);
    }
    return { ...page, sections: page.sections.filter((section) => section.cells.some((cell) => cell.blocks.length)) };
  }

  // ---- reading one answer

  constructor(brief, { types, current = null }) {
    this.brief = brief;
    this.registry = brief.registry;
    this.facts = brief.facts;
    this.types = new Set(types);
    this.current = current;
    this.blocks = new Map(); // id → the block on the page being changed
    this.home = new Map(); // id → its section's id
    for (const section of current ? current.sections : []) {
      for (const cell of section.cells) {
        for (const block of cell.blocks) { this.blocks.set(block.id, block); this.home.set(block.id, section.id); }
      }
    }
    const layout = this.registry.frames.columns.fields.find((field) => field.id === 'layout');
    const style = this.registry.frames.columns.fields.find((field) => field.id === 'style');
    this.layouts = new Set(layout.options.map((option) => option.value));
    this.styles = new Set(style.options.map((option) => option.value));
  }

  #settings(raw) {
    const from = isObject(raw.page) ? { ...raw, ...raw.page } : raw;
    const field = (id) => this.registry.page_fields.find((item) => item.id === id) || {};
    return {
      title: AiText.line(own(from, 'title'), field('title').max || 120),
      description: AiText.line(own(from, 'description'), field('description').max || 300),
      byline: AiText.line(own(from, 'byline'), field('byline').max || 120),
    };
  }

  #sections(raw) {
    const usedIds = new Set();
    return listOf(raw.sections).filter(isObject).map((section) => {
      const layout = this.layouts.has(own(section, 'layout')) ? section.layout : 'one';
      const columns = this.#columns(section, layout);
      const home = columns.flat().map((block) => this.home.get(block.id)).find((id) => id && !usedIds.has(id));
      if (home) usedIds.add(home);
      const style = own(section, 'style');
      return { id: home, layout, style: this.styles.has(style) ? style : 'plain', columns };
    });
  }

  // A section's columns. Models also write one plain list of blocks for them: with several columns a
  // heading starts the next one, and when that doesn't add up everything goes in one.
  #columns(section, layout) {
    const given = Array.isArray(section.columns) ? section.columns : [listOf(section.blocks)];
    if (given.some(Array.isArray)) {
      return given.map((column) => (Array.isArray(column) ? column.flat(Infinity) : [column]).map((block) => this.#block(block)).filter(Boolean));
    }
    const blocks = given.map((block) => this.#block(block)).filter(Boolean);
    const wanted = layout === 'one' ? 1 : this.registry.layouts[layout].cells;
    const columns = [];
    for (const block of blocks) {
      if (!columns.length || block.type === 'heading') columns.push([]);
      columns[columns.length - 1].push(block);
    }
    if (columns.length === wanted) return columns;
    return blocks.length === wanted && columns.length === 1 ? blocks.map((block) => [block]) : [blocks];
  }

  // A block as it was asked for. Models also write {"faq": [...]} for {"block": "faq", "items": [...]},
  // and "text" for a field with another name.
  #shape(raw) {
    if (own(raw, 'keep')) return raw;
    const named = own(this.registry.blocks, own(raw, 'block') || own(raw, 'type'));
    if (named) {
      const fields = listOf(named.fields);
      const missing = fields.find((field) => field.required && WORD_FIELDS.includes(field.type) && own(raw, field.id) === undefined && !isObject(raw.settings));
      const word = missing && WORD_KEYS.find((key) => typeof own(raw, key) === 'string' && !fields.some((field) => field.id === key));
      return word ? { ...raw, [missing.id]: raw[word] } : raw;
    }
    const key = Object.keys(raw).find((name) => own(this.registry.blocks, name));
    if (!key) return raw;
    const { [key]: value, ...rest } = raw;
    if (isObject(value)) return { ...rest, ...value, block: key };
    const fields = listOf(this.registry.blocks[key].fields);
    const main = fields.find((field) => (Array.isArray(value) ? ['items', 'links', 'table'].includes(field.type) : field.required) && own(raw, field.id) === undefined)
      || fields.find((field) => WORD_FIELDS.includes(field.type));
    return main ? { ...rest, [main.id]: value, block: key } : raw;
  }

  // One block of the answer → {id, type, settings}, {id, type, node} for one kept as it is, or null.
  #block(answer) {
    if (!isObject(answer)) return null;
    const raw = this.#shape(answer);
    const kept = this.blocks.get(own(raw, 'keep'));
    if (kept) return { id: kept.id, type: kept.type, node: kept, settings: kept.settings };
    const type = own(raw, 'block') || own(raw, 'type');
    const def = own(this.registry.blocks, type);
    if (!def || !this.types.has(type)) return null;
    const values = isObject(raw.settings) ? { ...raw, ...raw.settings } : raw;
    const before = this.blocks.get(own(raw, 'id'));
    const old = before && before.type === type ? before : null;
    const settings = this.#sure(type, this.#fields(listOf(def.fields), values, { type, old }));
    const ok = listOf(def.fields).every((field) => !field.required || AiPage.#given(settings[field.id]))
      && (!listOf(def.fields).some((field) => field.type === 'items') || listOf(def.fields).some((field) => field.type === 'items' && listOf(settings[field.id]).length));
    if (!ok) return this.#insteadOf(type, def, values);
    return { id: old ? old.id : undefined, type, settings };
  }

  // Claims a whole block makes: a quote must be in the notes word for word, and a picture is
  // described in the person's words when the AI left that out.
  #sure(type, settings) {
    if (type === 'quote') return { ...settings, quote: this.facts.quoted(settings.quote) ? settings.quote : '', name: this.facts.named(settings.name) ? settings.name : '' };
    if (type === 'image' && !settings.alt) {
      const known = this.brief.pictures.find((picture) => picture.url === settings.src);
      return { ...settings, alt: (known && known.alt) || settings.caption || '' };
    }
    return settings;
  }

  static #given(value) {
    if (Array.isArray(value)) return value.length > 0;
    return typeof value === 'string' ? value.trim() !== '' : value !== null && value !== undefined;
  }

  // Cards whose links nobody gave still say something: they become key points.
  #insteadOf(type, def, values) {
    if (type !== 'link_cards') return null;
    const items = listOf(own(values, 'items')).filter(isObject).map((item) => ({ title: AiText.line(item.title, 80), text: AiText.paragraph(item.text, 300) })).filter((item) => item.title);
    return items.length ? { type: 'keypoints', settings: { items } } : null;
  }

  #fields(fields, values, { type, old }) {
    const out = {};
    for (const field of fields) {
      const value = own(values, field.id);
      if (['group', 'course', 'api'].includes(field.type)) out[field.id] = this.#picked(field, old);
      else if (value === undefined && old) out[field.id] = old.settings[field.id];
      else if (value !== undefined || field.required) out[field.id] = this.#value(field, value, type);
    }
    return out;
  }

  // What the AI never writes: the team and the class the person picked, or what the block had.
  #picked(field, old) {
    if (old && AiPage.#given(old.settings[field.id])) return old.settings[field.id];
    if (field.type === 'group') return this.brief.team ? { id: this.brief.team.id, name: this.brief.team.name } : null;
    return field.type === 'course' && this.brief.course ? this.brief.course.value : undefined;
  }

  #value(field, value, type) {
    const limits = this.registry.limits;
    // A blank is for something the person must add; "[5:00] pm" is something they said.
    const words = (text) => this.facts.withoutUnknownLinks(text).replace(/\[(\d[^\]\n]{0,20})\]/g, '$1');
    switch (field.type) {
      case 'text': return AiText.line(words(value), field.max || limits.text_max);
      case 'textarea': return CODE_FIELDS.has(field.id) ? AiText.code(value, field.max || limits.textarea_max) : AiText.paragraph(words(value), field.max || limits.textarea_max);
      case 'richtext': return AiText.rich(words(value), field.max || limits.richtext_max);
      case 'image': return this.#picture(value);
      case 'url': return this.#address(value, type);
      case 'links': return this.#links(value, field);
      case 'items': return this.#items(value, field, type);
      case 'table': return this.#table(value);
      case 'number': return Number.isFinite(value) ? Math.round(value) : undefined;
      case 'toggle': return value === true || value === 'true';
      default: return typeof value === 'number' ? String(value) : value; // choice: normalizePage picks a valid one
    }
  }

  #picture(value) {
    const known = this.brief.pictures.find((picture) => picture.url === String(value ?? '').trim());
    return known ? known.url : this.facts.link(value);
  }

  #address(value, type) {
    if (type === 'kanban') return this.brief.repo ? this.brief.repo.boardUrl : this.facts.link(value);
    const link = this.facts.link(value);
    if (type === 'video') return link && videoEmbedOf(link) ? link : '';
    if (type === 'embed') return link && embedPolicy(link).ok ? link : '';
    return link;
  }

  #links(value, field) {
    const max = field.max_items || this.registry.limits.list_max;
    const seen = new Set();
    return listOf(value).filter(isObject).map((item) => ({ label: AiText.line(own(item, 'label') || own(item, 'title'), 60), url: this.facts.link(own(item, 'url')) }))
      .filter((item) => item.label && item.url && !seen.has(item.url) && seen.add(item.url)).slice(0, max);
  }

  #items(value, field, type) {
    const fields = listOf(field.item_fields);
    const max = field.max_items || this.registry.limits.list_max;
    const items = listOf(value).map((item) => (typeof item === 'string' ? { [fields[0].id]: item } : item)).filter(isObject)
      .map((item) => this.#fields(fields, item, { type }))
      .filter((item) => fields.every((one) => !one.required || AiPage.#given(item[one.id])));
    return items.map((item) => this.#proven(item, type)).filter(Boolean).slice(0, max);
  }

  // Items that claim something: a number for the page's stats, a person on the team, a date.
  #proven(item, type) {
    if (type === 'stats') return this.facts.said(item.value) ? item : null;
    if (type === 'team') return this.facts.named(item.name) ? { ...item, name: item.name.split(/\s+/)[0] } : null;
    if (type === 'checklist' && item.done && !this.facts.saysDone) return { ...item, done: false };
    if (type === 'timeline' && item.when && !this.facts.said(item.when)) return { ...item, when: '' };
    return item;
  }

  #table(value) {
    const { table_rows: maxRows, table_cols: maxCols } = this.registry.limits;
    const rows = Array.isArray(value)
      ? value.map((row) => (Array.isArray(row) ? row : isObject(row) ? Object.values(row) : [row]))
      : String(value ?? '').split('\n').filter((line) => line.trim() && !/^[\s|:-]+$/.test(line)).map((line) => line.replace(/^\s*\||\|\s*$/g, '').split('|'));
    return rows.slice(0, maxRows)
      .map((row) => row.slice(0, maxCols).map((cell) => this.facts.withoutUnknownLinks(AiText.line(cell, 200)).replace(/\|/g, '/')).join(' | '))
      .filter((row) => row.replace(/[\s|]/g, '')).join('\n');
  }
}
