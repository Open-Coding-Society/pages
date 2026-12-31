// What people make pages for here (data/ui_builder_kinds.yml): Night at the Museum, a capstone, a
// team teach... Each kind knows its questions, the parts such a page has and the look that suits it.
// Pure and DOM-free.
const listOf = (value) => (Array.isArray(value) ? value : []);
const plain = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9@]+/g, ' ').trim();

export class AiKinds {
  static OTHER = 'other';

  static #all(registry) { return listOf(registry.ai && registry.ai.kinds); }

  // The kinds to offer, with what the person's classes make first. "Something else" is not a tile:
  // it is what the search box makes of words no kind knows.
  static list(registry, courses = []) {
    const mine = new Set(courses);
    const kinds = AiKinds.#all(registry).filter(({ key }) => key !== AiKinds.OTHER);
    const theirs = (kind) => listOf(kind.courses).some((course) => mine.has(course));
    return [...kinds.filter(theirs), ...kinds.filter((kind) => !theirs(kind))];
  }

  static find(registry, key) {
    const kinds = AiKinds.#all(registry);
    return kinds.find((kind) => kind.key === key) || kinds.find((kind) => kind.key === AiKinds.OTHER);
  }

  // The kinds the words fit, best first; all of them for no words.
  static search(kinds, words) {
    const asked = plain(words);
    if (!asked) return kinds;
    const score = (kind) => {
      const label = plain(kind.label);
      if (label.startsWith(asked)) return 3;
      const names = [label, ...listOf(kind.words).map(plain)];
      if (names.some((name) => name.split(' ').some((word) => word.startsWith(asked)) || name.startsWith(asked))) return 2;
      const said = asked.split(' ').filter((word) => word.length > 2);
      return said.some((word) => names.some((name) => name.split(' ').includes(word))) ? 1 : 0;
    };
    return kinds.map((kind) => ({ kind, points: score(kind) })).filter(({ points }) => points).sort((a, b) => b.points - a.points).map(({ kind }) => kind);
  }

  // The parts a page can have on this site, as {key, label, icon, ask, sample}.
  static parts(registry, { capabilities = {} } = {}) {
    const disabled = new Set(listOf(registry.disabledBlocks));
    return listOf(registry.ai && registry.ai.parts).filter(({ sample }) => {
      const def = registry.blocks[sample.type];
      return def && !disabled.has(sample.type) && (def.needs !== 'spring' || capabilities.spring);
    });
  }

  // The tools to offer: what the class uses, or the ones every class does.
  static tools(registry, course) {
    const tools = (registry.ai && registry.ai.tools_by_course) || {};
    return listOf(tools[course] || tools.any);
  }
}
