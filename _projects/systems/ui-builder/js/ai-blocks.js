// The blocks the AI may use for one page, and how each is described to it. Both come from the
// registry, so a block added to ui_builder.yml is one the AI knows. Pure and DOM-free.
// ui_builder_ai.yml says which blocks need something from the person first (a team, a picture):
// a block is only offered when the brief has it, so the AI is never asked to make one up.

const listOf = (value) => (Array.isArray(value) ? value : []);
const own = (value, key) => (value && Object.prototype.hasOwnProperty.call(value, key) ? value[key] : undefined);

// Field types the AI doesn't write: ai-page.js fills them from what the person picked.
const FILLED = new Set(['group', 'course', 'api']);
const LINK_LABEL_MAX = 60;

export class AiBlocks {
  // The block types to offer. has: {team, repo, picture, video, app, course}, each true when the
  // person gave one. keep: types already on the page being changed, which stay allowed.
  static offered(registry, { capabilities = {}, has = {}, keep = [] } = {}) {
    const settings = registry.ai || {};
    const never = new Set(listOf(settings.never));
    const disabled = new Set(listOf(registry.disabledBlocks));
    return Object.keys(registry.blocks).filter((type) => {
      const def = registry.blocks[type];
      if (keep.includes(type)) return true;
      if (never.has(type) || disabled.has(type)) return false;
      if (def.needs === 'spring' && !capabilities.spring) return false;
      const need = own(settings.needs, type);
      return !need || has[need] === true;
    });
  }

  // One line per block: "timeline: Dated steps in order. items* [12] {when 30, title* 80, text 300}".
  static describe(registry, types) {
    return types.map((type) => {
      const def = registry.blocks[type];
      const fields = listOf(def.fields).filter((field) => !FILLED.has(field.type)).map((field) => AiBlocks.#field(field, registry));
      return `${type}: ${String(def.help || def.label)}${fields.length ? ` Fields: ${fields.join(', ')}` : ''}`;
    }).join('\n');
  }

  static #field(field, registry) {
    const name = `${field.id}${field.required ? '*' : ''}`;
    const limits = registry.limits || {};
    switch (field.type) {
      case 'text': return `${name} ${field.max || limits.text_max}`;
      case 'textarea': return `${name} ${field.max || limits.textarea_max}`;
      case 'richtext': return `${name} (HTML with only b, i, ul, ol, li, br)`;
      case 'choice': return `${name} (${listOf(field.options).map((option) => option.value).join(' | ')})`;
      case 'toggle': return `${name} (true | false)`;
      case 'number': return `${name} (number)`;
      case 'table': return `${name} (a list of rows, each a list of cells; the first row is the header)`;
      case 'links': return `${name} [${field.max_items || limits.list_max}] {label* ${LINK_LABEL_MAX}, url*}`;
      case 'items': return `${name} [${field.max_items || limits.list_max}] {${listOf(field.item_fields).map((item) => AiBlocks.#field(item, registry)).join(', ')}}`;
      default: return `${name} (link)`; // url, image
    }
  }
}
