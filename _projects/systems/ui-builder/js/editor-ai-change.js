// Change with AI: a dialog that takes what should change, for the whole page or for the section
// that is selected, and hands back the changed page. It goes in as one step, so Undo brings back
// what was there.
import { AiBrief } from './ai-brief.js';
import { AiPage } from './ai-page.js';
import { AiWriters } from './ai-writers.js';
import { AiOffNote } from './editor-ai-off.js';
import { AiProgress } from './editor-ai-progress.js';
import { el } from './editor-fields.js';

const IDEAS = ['shorter', 'questions', 'simpler', 'friendlier'];

export class AiChange {
  // dialogs: createDialogs. options: {capabilities, page} for PageAi.change. keyUrl: where a person saves their own AI key.
  constructor({ doc, registry, say, dialogs, ai, options, keyUrl }) {
    Object.assign(this, { doc, registry, say, dialogs, ai, options, keyUrl });
  }

  // section: {id, label} of the selected section, or null. Resolves {page, notes}, or null when
  // the person closes the dialog.
  ask(page, section = null) {
    const { doc, say } = this;
    const controller = new AbortController();
    let wait = say('ai_wait_house');
    let shown = null; // who the dialog says will write it
    const off = new AiOffNote({ doc, say, keyUrl: this.keyUrl });
    const writer = el(doc, 'small', { class: 'ui-builder-note', id: 'ui-ai-change-writer', role: 'status', hidden: true });
    const showWriter = async () => {
      const writers = await this.ai.writers();
      if (writers) wait = say(writers.waitKey);
      off.show(writers);
      const key = writers ? writers.changeKey : '';
      writer.textContent = key && say(key);
      writer.hidden = !key;
      shown = writers;
    };
    showWriter();
    const prompt = el(doc, 'textarea', { class: 'ocs__input', id: 'ui-ai-change', rows: 4, maxlength: this.registry.ai.limits.prompt_max, placeholder: say('ai_change_example'), 'aria-describedby': 'ui-ai-change-problem' });
    const problem = el(doc, 'small', { id: 'ui-ai-change-problem', role: 'alert' });
    const field = el(doc, 'div', { class: 'ocs__field' }, el(doc, 'label', { class: 'ocs__label', for: prompt.id }, say('ai_change_prompt')), prompt, problem);
    const scope = el(doc, 'select', { class: 'ocs__input', id: 'ui-ai-scope' }, el(doc, 'option', { value: '' }, say('ai_change_page')), section ? el(doc, 'option', { value: section.id }, say('ai_change_section', { label: section.label })) : null);
    if (section) scope.value = section.id;
    const ideas = el(doc, 'div', { class: 'ocs__links', role: 'group', 'aria-label': say('ai_change_ideas') }, IDEAS.map((key) => el(doc, 'button', { type: 'button', class: 'ocs__btn small pill', onclick: () => { prompt.value = say(`ai_ask_${key}_text`); prompt.focus(); } }, say(`ai_ask_${key}`))));
    const form = el(doc, 'div', { class: 'ocs__stack' }, off.element, section ? el(doc, 'div', { class: 'ocs__field' }, el(doc, 'label', { class: 'ocs__label', for: scope.id }, say('ai_change_scope')), scope) : null, field, ideas, writer);
    const working = el(doc, 'div', { hidden: true });
    const show = (text) => { problem.textContent = text; if (text) field.setAttribute('data-state', 'failed'); else field.removeAttribute('data-state'); };
    prompt.addEventListener('input', () => show(''));
    let busy = false;
    let dialog = null;
    // While the AI writes, its own Cancel is the only button.
    const showWorking = (on) => { form.hidden = on; working.hidden = !on; dialog.buttons[0].parentNode.hidden = on; };
    const run = async (finish) => {
      if (busy) return;
      if (!prompt.value.trim()) { show(say('ai_change_empty')); prompt.focus(); return; }
      busy = true;
      show('');
      const progress = new AiProgress({ doc, say, wait, onCancel: () => finish(null), steps: [{ key: 'writing', label: say('ai_step_changing') }, { key: 'checking', label: say('ai_step_checking') }] });
      working.replaceChildren(progress.element);
      showWorking(true);
      progress.cancel.focus();
      try {
        const sectionId = scope.value || null;
        const brief = new AiBrief(this.registry, { prompt: prompt.value, outline: AiPage.outline(page, this.registry, { sectionId }) });
        finish(await this.ai.change(page, brief, { ...this.options, sectionId, writers: shown, signal: controller.signal, onStep: (step) => progress.step(step) }));
      } catch (error) {
        if (controller.signal.aborted) return;
        if (!error || error.name !== 'AiError') console.error('UI Builder: the AI could not change the page', error);
        busy = false;
        showWorking(false);
        const reason = error && error.name === 'AiError' ? error.reason : 'unavailable';
        show(say(`ai_failed_${reason}`));
        if (AiWriters.CHANGED.has(reason)) showWriter();
        prompt.focus();
      }
    };
    // Closing the dialog in any way stops the answer.
    dialog = this.dialogs.open({
      title: say('ai_change_title'), body: [form, working], focus: () => prompt,
      buttons: [{ label: say('cancel'), value: null }, { label: say('ai_change_go'), primary: true, onClick: run }],
    });
    return dialog.result.then((made) => { controller.abort(); return made; });
  }
}
