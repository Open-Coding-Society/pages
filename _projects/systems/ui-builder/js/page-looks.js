// A look styles the whole page in one click: its color, what is behind it, its motion and a style for
// each section (the registry's `looks`). It changes only how the page looks, never its words, so one
// undo brings the old look back. Pure: takes a page and returns a new one.
import { updatePageSettings, updateSettings } from './page-model.js';
import { SectionStyle } from './section-style.js';

const listOf = (value) => (Array.isArray(value) ? value : []);
const typesOf = (section) => listOf(section.cells).flatMap((cell) => listOf(cell.blocks)).map((block) => block.type);

export class PageLooks {
  static list(registry) {
    return listOf(registry.looks);
  }

  // header: the first section when the page header is in it. ending: the last one of a page long
  // enough to have one. parts: the sections between, in turn.
  static apply(page, registry, key) {
    const look = PageLooks.list(registry).find((one) => one.key === key);
    if (!look) return page;
    const { accent, backdrop, motion } = look;
    let next = updatePageSettings(page, registry, { accent, backdrop, motion });
    const last = page.sections.length - 1;
    let part = 0;
    page.sections.forEach((section, index) => {
      const types = typesOf(section);
      let style;
      if (index === 0 && types.includes('hero')) style = look.header;
      else if (index === last && last >= 2) style = look.ending;
      else { style = look.parts[part % look.parts.length]; part += 1; }
      next = updateSettings(next, registry, section.id, { style: SectionStyle.fitting(style, types) });
    });
    return next;
  }

  // The look the page has now, or null once something was changed by hand.
  static current(page, registry) {
    const look = PageLooks.list(registry).find((one) => PageLooks.apply(page, registry, one.key) === page);
    return look ? look.key : null;
  }
}
