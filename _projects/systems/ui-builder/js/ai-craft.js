// The finish on a page the AI wrote: one header at the top with its buttons, a heading before
// every part, columns that end at about the same height, wide things given the full width, and
// section styles that alternate. The AI is asked for all of this; doing it here too means a small
// model's page looks as finished as a large one's. Works on ai-page.js's sections
// ({id, layout, style, columns: [[{type, settings}]]}). Pure and DOM-free.
import { AiText } from './ai-text.js';

const WIDE = new Set(['table', 'code', 'code_runner', 'kanban', 'calendar', 'embed', 'chat', 'announcements', 'image', 'video']);
// Blocks that draw boxes on the panel color: a card-style section behind them would hide the boxes.
const BOXES = new Set(['card', 'link_cards', 'stats', 'team', 'faq', 'video', 'embed', 'chat', 'members', 'message_me', 'kanban', 'feedback', 'calendar', 'announcements', 'callout', 'quote']);
// Blocks whose own title is an h3, which needs an h2 before it.
const TITLED = new Set(['card', 'team', 'video', 'embed', 'chat', 'members', 'message_me', 'kanban', 'feedback', 'calendar', 'announcements']);
// Blocks whose title may be left empty, which they are under a heading.
const OWN_TITLE = new Set(['team', 'chat', 'members', 'kanban', 'feedback', 'calendar', 'announcements']);
const SMALL = new Set(['callout', 'stats', 'buttons', 'quote', 'message_me', 'team', 'members', 'card', 'link_cards']);
const CHARS_PER_LINE = 62;

const flat = (columns) => columns.flat();
const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
const isHeading = (block) => Boolean(block) && block.type === 'heading';
const listOf = (value) => (Array.isArray(value) ? value : []);
const lines = (text, width = CHARS_PER_LINE) => Math.max(1, Math.ceil(String(text || '').replace(/<[^>]*>/g, '').length / width));

export class AiCraft {
  // The whole finish, for a new page.
  static finish({ settings, sections }, brief) {
    const { registry } = brief;
    const words = (registry.ai && registry.ai.words) || {};
    let made = AiCraft.#hero(AiCraft.#alone(AiCraft.#each(sections, (block) => AiCraft.#noLoneCard(block, words))), settings, brief, words);
    made = AiCraft.#noEchoes(AiCraft.tidy(made, registry));
    made = AiCraft.tidy(made.flatMap((section) => AiCraft.#fit(section)), registry);
    made = AiCraft.#headings(made, words.headings || {});
    made = AiCraft.#styles(made.slice(0, registry.limits.sections));
    return { settings: AiCraft.#settings(settings, made, brief), sections: AiCraft.#liveLimit(made, registry) };
  }

  // What any answer needs, a change to a page too: columns that match their layout, nothing empty,
  // no heading left with nothing under it.
  static tidy(sections, registry) {
    return sections.map((section) => {
      const columns = section.columns.map((column) => column.filter((block, index) => !(isHeading(block) && !block.bare && (index === column.length - 1 || AiCraft.#sameLevel(block, column[index + 1])))));
      return AiCraft.#layout(section, columns.filter((column) => column.length), registry);
    }).filter((section) => section.columns.length);
  }

  static #each(sections, change) {
    return sections.map((section) => ({ ...section, columns: section.columns.map((column) => column.map(change)) }));
  }

  static #sameLevel(a, b) {
    return isHeading(b) && String(a.settings.level || '2') === String(b.settings.level || '2');
  }

  static #layout(section, columns, registry) {
    const wanted = section.layout === 'one' ? 1 : registry.layouts[section.layout].cells;
    if (columns.length === wanted || !columns.length) return { ...section, columns };
    if (columns.length === 1) return { ...section, layout: 'one', columns };
    if (section.layout === 'one') return { ...section, columns: [flat(columns)] };
    if (columns.length === 2) return { ...section, layout: 'halves', columns };
    return columns.length === 3 ? { ...section, layout: 'thirds', columns } : { ...section, layout: 'one', columns: [flat(columns)] };
  }

  // A page header inside columns, or with company, gets the section to itself.
  static #alone(sections) {
    return sections.map((section) => ({ ...section, columns: section.columns.map((column) => column.filter((block) => block.type !== 'hero')), heroes: flat(section.columns).filter((block) => block.type === 'hero') }));
  }

  // Exactly one header, first, with buttons: the person's own site and repository when the AI gave none.
  static #hero(sections, settings, brief, words) {
    const found = sections.flatMap((section) => section.heroes)[0];
    const hero = { type: 'hero', settings: { badge: '', title: settings.title, lead: settings.description, links: [], ...(found ? found.settings : {}) } };
    if (!String(hero.settings.title || '').trim()) hero.settings.title = settings.title || (brief.repo && brief.repo.name) || brief.name || brief.registry.text.blocks.untitled;
    if (!listOf(hero.settings.links).length) {
      const { repo } = brief;
      hero.settings.links = [repo && repo.site && { label: words.try_it, url: repo.site }, repo && { label: words.see_code, url: repo.url }].filter((link) => link && link.label);
    }
    const rest = sections.map(({ heroes, ...section }) => section);
    return [{ layout: 'one', style: 'plain', columns: [[hero]] }, ...rest];
  }

  // The same words twice: a repeated heading goes, and so does a block that says what one before it said.
  static #noEchoes(sections) {
    const seen = new Set();
    const said = (block) => {
      const { settings } = block;
      const main = settings.body || settings.text || settings.quote || listOf(settings.items).map((item) => item.title || item.text || item.question || item.name || item.label).join('|') || listOf(settings.links).map((link) => link.url).join('|');
      return main ? `${block.type}:${String(main).replace(/<[^>]*>/g, '').toLowerCase().trim()}` : '';
    };
    return sections.map((section) => ({ ...section, columns: section.columns.map((column) => column.filter((block) => {
      const key = said(block);
      if (!key) return true;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).map((block, index, list) => AiCraft.#noDoubleTitle(block, list[index - 1]))) }));
  }

  // "Who made this" over a card titled "Our team": the heading says it, so the card's own title goes.
  static #noDoubleTitle(block, before) {
    if (!isHeading(before) || !(OWN_TITLE.has(block.type) || (block.type !== 'card' && same(before.settings.text, block.settings.title)))) return block;
    return { ...block, settings: { ...block.settings, title: '' } };
  }

  // One link card alone leaves half the row empty: it reads better as a card with a button.
  static #noLoneCard(block, words) {
    const items = listOf(block.settings.items);
    if (block.type !== 'link_cards' || items.length !== 1 || !words.open) return block;
    const [{ title, text, url }] = items;
    return { type: 'card', settings: { title, body: AiText.asRich(text), links: [{ label: words.open, url }] } };
  }

  // About how many lines of text a block is tall, to compare columns.
  static height(block) {
    const { settings } = block;
    const items = listOf(settings.items);
    switch (block.type) {
      case 'heading': return 2 + (settings.subtitle ? 1 : 0);
      case 'text': return lines(settings.body) + (String(settings.body).match(/<li>|<br>/g) || []).length * 0.7;
      case 'keypoints':
      case 'timeline': return items.reduce((sum, item) => sum + 2 + lines(item.text), 0);
      case 'checklist': return items.length * 1.7;
      case 'stats': return Math.ceil(items.length / 3) * 4;
      case 'team': return 2 + items.length * 2.5;
      case 'faq': return items.length * 3;
      case 'link_cards': return items.reduce((sum, item) => sum + 4 + lines(item.text, 40), 0);
      case 'card': return 4 + lines(settings.body) + (listOf(settings.links).length ? 2 : 0);
      case 'callout':
      case 'quote': return 2 + lines(settings.body || settings.quote, 50);
      case 'buttons': return 2;
      case 'divider': return 1;
      default: return 10;
    }
  }

  // Columns that hold what fits in them: something wide moves to a row of its own, a short column
  // beside a long one becomes the narrow one, and columns that can't match are stacked.
  static #fit(section) {
    if (section.layout === 'one') return [section];
    const out = [];
    const columns = section.columns.map((column) => {
      const kept = [];
      column.forEach((block) => {
        if (!WIDE.has(block.type)) { kept.push(block); return; }
        const title = isHeading(kept[kept.length - 1]) ? [kept.pop()] : [];
        out.push({ layout: 'one', style: 'plain', columns: [[...title, block]] });
      });
      return kept;
    });
    const filled = columns.filter((column) => column.length);
    if (!filled.length) return out;
    if (filled.length === 1) return [{ ...section, layout: 'one', columns: filled }, ...out];
    return [AiCraft.#balance({ ...section, columns: filled }), ...out];
  }

  static #balance(section) {
    const tall = section.columns.map((column) => column.reduce((sum, block) => sum + AiCraft.height(block), 0));
    if (section.columns.length === 3) {
      const layout = Math.max(...tall) > Math.min(...tall) * 2.4 ? 'one' : 'thirds';
      return layout === 'one' ? { ...section, layout, columns: [flat(section.columns)] } : { ...section, layout };
    }
    const short = tall[0] < tall[1] ? 0 : 1;
    const ratio = tall[1 - short] / Math.max(1, tall[short]);
    if (ratio <= 1.9) return { ...section, layout: section.layout === 'thirds' ? 'halves' : section.layout };
    // In a narrow column the short one's words wrap to about twice the height.
    const small = section.columns[short].every((block) => isHeading(block) || SMALL.has(block.type));
    if (small && ratio <= 5) return { ...section, layout: short === 0 ? 'sidebar_left' : 'sidebar_right' };
    return { ...section, layout: 'one', columns: [flat(section.columns)] };
  }

  // Every section opens with a heading, so the page can be skimmed and screen readers find each
  // part. A block that brings its own title (a team, a chat) needs one only before the page has any.
  static #headings(sections, words) {
    let seen = false;
    return sections.map((section, index) => {
      const all = flat(section.columns);
      if (index === 0) return section;
      const first = section.columns[0][0];
      if (isHeading(first)) { seen = true; return section; }
      const needs = !all.some(isHeading) && (!seen || !TITLED.has(first.type)) && first.type !== 'callout' && first.type !== 'divider' && first.type !== 'buttons';
      const text = words[first.type] || words.other;
      if (!needs || !text) return section;
      seen = true;
      const heading = { type: 'heading', settings: { text, level: '2', subtitle: '' } };
      return { ...section, columns: [[heading, AiCraft.#noDoubleTitle(first, heading), ...section.columns[0].slice(1)], ...section.columns.slice(1)] };
    });
  }

  // Backgrounds with rhythm: never two in a row, never most of the page, and never none.
  static #styles(sections) {
    let before = 'plain';
    let left = Math.max(1, Math.floor((sections.length - 1) / 2));
    const styled = sections.map((section, index) => {
      let { style } = section;
      if (index === 0 || before !== 'plain' || left <= 0) style = 'plain';
      if (style === 'card' && flat(section.columns).some((block) => BOXES.has(block.type))) style = 'tint';
      if (style !== 'plain') left -= 1;
      before = style;
      return { ...section, style };
    });
    if (styled.length < 3 || styled.some((section) => section.style !== 'plain')) return styled;
    // The first section with columns is where the page says the most; else the one after the first.
    const at = styled.findIndex((section, index) => index > 0 && section.layout !== 'one');
    const pick = at > 0 ? at : Math.min(2, styled.length - 1);
    return styled.map((section, index) => (index === pick ? { ...section, style: 'tint' } : section));
  }

  static #settings(settings, sections, brief) {
    const hero = sections[0].columns[0][0].settings;
    const picture = sections.flatMap((section) => flat(section.columns)).find((block) => block.type === 'image');
    const byline = brief.team ? brief.team.name : (brief.facts.named(settings.byline) ? settings.byline : brief.name);
    return {
      title: settings.title || hero.title,
      description: settings.description || String(hero.lead || '').slice(0, 300),
      byline: byline || '',
      course: brief.course ? brief.course.value : '',
      image: picture ? picture.settings.src : (brief.pictures[0] ? brief.pictures[0].url : ''),
    };
  }

  static #liveLimit(sections, registry) {
    let left = registry.limits.live_blocks;
    const live = (block) => registry.blocks[block.type].live === true;
    return sections.map((section) => ({ ...section, columns: section.columns.map((column) => column.filter((block) => !live(block) || (left -= 1) >= 0)) }));
  }
}
