// EditSession's part of Build with AI (mixed into its prototype by editor-edit.js): the "Finish
// your page" list over a page AI wrote, the Change with AI dialog, and the question before a page
// with blanks is published. A site without AI has none of it (app.ai is null).
import { AiChange } from './editor-ai-change.js';
import { AiFinishCard } from './editor-ai-finish.js';
import { defOf } from './registry.js';
import { findNode } from './page-model.js';

const LONGEST_NAME = 40;

export const aiActions = {
  // notes: {guesses, unproven} when AI just wrote this page. A page it wrote earlier has its notes
  // in this browser (ai-memory.js).
  startAi(notes) {
    const { ai, aiMemory } = this.app;
    this.shell.aiWrap.hidden = !ai;
    if (!ai) return;
    this.shell.ai.addEventListener('click', () => this.changeWithAi());
    const key = this.aiKey();
    const kept = !notes && key ? aiMemory.notes(key) : null;
    if (kept) this.showFinishCard(kept);
    if (!notes) return;
    this.showFinishCard().add(notes);
    // Below 1440px the settings pane starts closed, and the list is in it.
    if (!this.aiCard.element.hidden) this.shell.setPane('inspector', true);
  },

  aiKey() {
    return this.ref ? this.app.deps.draftStore.keyFor(this.ref) : null; // null until the page is saved
  },

  showFinishCard(kept = null) {
    if (this.aiCard) return this.aiCard;
    this.aiCard = new AiFinishCard({
      root: this.shell.inspectorPane, doc: this.doc, say: this.say, kept,
      save: (notes) => { const key = this.aiKey(); if (key) this.app.aiMemory.keepNotes(key, notes); },
      actions: {
        page: () => this.page,
        select: (id) => this.select(id),
        // A box picks its block to show where it is. Once filled, nothing is picked, so Change with
        // AI is about the whole page again and not the section of the last blank.
        fill: (page) => { this.commit(page, { announce: this.say('ai_filled') }); this.select(null); },
        edit: (id, field) => {
          this.select(id);
          if (field) this.inspector.focusField(field);
          else this.focusInspector();
        },
        // A picture or a link belongs at the top, where people see it first.
        add: (type) => this.addBlockAt(type, this.page.sections[0] ? { sectionId: this.page.sections[0].id, cellIndex: 0 } : null),
        done: () => this.notify(this.say('ai_finish_done')),
      },
    });
    return this.aiCard;
  },

  // What to call a section in the dialog: its first heading or title, else its kind.
  sectionName(section) {
    for (const { type, settings } of section.cells.flatMap((cell) => cell.blocks)) {
      const name = String(settings.title || (type === 'heading' && settings.text) || '').trim();
      if (name) return name.length > LONGEST_NAME ? `${name.slice(0, LONGEST_NAME - 1)}…` : name;
    }
    return (defOf(this.registry, 'frame', section.type) || {}).label || section.type;
  },

  async changeWithAi() {
    if (this.state.readOnly || this.closed) return;
    const before = this.page;
    const loc = findNode(before, this.state.selectedId);
    const section = loc ? (loc.kind === 'section' ? loc.node : loc.section) : null;
    const change = new AiChange({ doc: this.doc, registry: this.registry, say: this.say, dialogs: this.app.dialogs, ai: this.app.ai, options: this.app.aiOptions(), keyUrl: this.app.aiKeyUrl });
    const made = await change.ask(before, section && { id: section.id, label: this.sectionName(section) });
    if (!made || this.closed) return;
    // Somebody took over, or another version was loaded behind the dialog: don't write over it.
    if (this.state.readOnly) { this.notify(this.say('ai_change_taken'), { error: true }); return; }
    if (this.page !== before) { this.notify(this.say('ai_change_stale'), { error: true }); return; }
    const count = (page) => page.sections.reduce((sum, section) => sum + section.cells.reduce((all, cell) => all + cell.blocks.length, 0), 0);
    const gone = count(before) - count(made.page);
    if (!this.commit(made.page, { announce: gone > 0 ? this.say('ai_changed_less', { count: gone }) : this.say('ai_changed') })) { this.notify(this.say('ai_change_same')); return; }
    this.showFinishCard().add(made.notes);
  },

  // Whether to go on publishing a page AI wrote: blanks like "[room]" would show to everybody.
  async blanksAreFine() {
    const blanks = this.aiCard ? this.aiCard.blanks : [];
    if (!blanks.length) return true;
    const sure = await this.app.dialogs.confirm({
      title: this.say('ai_publish_title'), body: this.say('ai_publish_body', { blanks: blanks.map(({ text }) => `[${text}]`).join(', ') }),
      confirmLabel: this.say('ai_publish_anyway'), cancelLabel: this.say('ai_publish_back'),
    });
    if (!sure) this.select(blanks[0].nodeId);
    return sure;
  },
};
