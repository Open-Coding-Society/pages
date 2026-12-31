// Step 2 of Build with AI: what it is, in the person's words. The questions fit the kind of page, a
// linked project fills in what it can, and a bar shows how much the AI has to go on.
import { AiKinds } from './ai-kinds.js';
import { AiRepoField } from './editor-ai-repo.js';
import { el, icon } from './editor-fields.js';

const plain = (value) => value.toLowerCase().replace(/[^a-z0-9+#]/g, '');
// "creek-watch_app" as somebody would write it on a page.
const asTitle = (name) => name.replace(/[-_]+/g, ' ').replace(/\b[a-z]/g, (letter) => letter.toUpperCase()).trim();

export class AiAboutStep {
  #deps;
  #kind = '';
  #pills = new Map();
  #answers = new Map(); // the box of each question on screen
  key = 'about';

  // repo: {readProject, listProjects} for AiRepoField. github(): the person's GitHub name, or '' when it's switched off.
  constructor({ doc, registry, say, choices, github = () => '', repo = {} }) {
    const { limits } = registry.ai;
    this.#deps = { doc, registry, say, choices, github, limits };
    const on = (key) => ({ target }) => choices.set({ [key]: target.value });
    this.title = el(doc, 'input', { class: 'ocs__input', id: 'ui-ai-title-text', maxlength: 120, autocomplete: 'off', oninput: on('title') });
    this.about = el(doc, 'textarea', { class: 'ocs__input', id: 'ui-ai-about', rows: 3, maxlength: limits.prompt_max, 'aria-describedby': 'ui-ai-problem', oninput: (event) => { on('about')(event); this.problem(''); } });
    this.aboutLabel = el(doc, 'label', { class: 'ocs__label', for: 'ui-ai-about' });
    this.words = el(doc, 'small', { id: 'ui-ai-problem', role: 'alert' });
    this.aboutField = el(doc, 'div', { class: 'ocs__field' }, this.aboutLabel, this.about, this.words);
    this.questions = el(doc, 'div', { class: 'ocs__stack ui-builder-ai-questions' });
    this.repo = new AiRepoField({ doc, say, choices, onFound: (project) => this.#useProject(project), ...repo });
    this.tools = el(doc, 'div', { class: 'ocs__links ui-builder-ai-pills', role: 'group', 'aria-labelledby': 'ui-ai-tools' });
    this.notes = el(doc, 'textarea', { class: 'ocs__input', id: 'ui-ai-notes', rows: 5, maxlength: limits.notes_max, placeholder: say('ai_notes_example'), 'aria-label': say('ai_notes'), oninput: on('notes') });
    this.meter = el(doc, 'progress', { class: 'ocs__progress', max: 100, 'aria-labelledby': 'ui-ai-enough' });
    this.enough = el(doc, 'small', { class: 'ui-builder-note', id: 'ui-ai-enough' });
    this.element = el(doc, 'div', { class: 'ocs__stack' },
      el(doc, 'div', { class: 'ocs__field' }, el(doc, 'label', { class: 'ocs__label', for: 'ui-ai-title-text' }, say('ai_name')), this.title),
      this.aboutField, this.questions, this.repo.element,
      el(doc, 'div', { class: 'ocs__field' }, el(doc, 'strong', { class: 'ocs__label', id: 'ui-ai-tools' }, say('ai_tools')), this.tools),
      el(doc, 'details', { class: 'ocs__fold' }, el(doc, 'summary', null, say('ai_notes')), this.notes));
    // Under the page beside the steps, where it stays in view while they type.
    this.beside = el(doc, 'div', { class: 'ui-builder-ai-enough' }, this.meter, this.enough);
    this.#fill();
    choices.on(() => { this.#fill(); this.#measure(); });
  }

  shown() {
    const { choices, github } = this.#deps;
    if (this.#kind !== choices.kind.key) this.#ask(choices.kind);
    this.#drawTools();
    this.#measure();
    this.repo.offer(github()).catch(() => {});
    if (this.repo.input.value) this.repo.read().catch(() => {});
  }

  // What was kept from last time arrives once it is known who this is. A box that has it already is left
  // alone, so the caret stays where they type.
  #fill() {
    const { values } = this.#deps.choices;
    const boxes = [[this.title, values.title], [this.about, values.about], [this.notes, values.notes], [this.repo.input, values.repo], ...[...this.#answers].map(([key, box]) => [box, values.answers[key] || ''])];
    for (const [box, value] of boxes) if (box.value !== value) box.value = value;
  }

  problem(text) {
    this.words.textContent = text;
    if (text) this.aboutField.setAttribute('data-state', 'failed');
    else this.aboutField.removeAttribute('data-state');
  }

  // The questions of this kind of page. Answers stay under their own key, so going back keeps them.
  #ask(kind) {
    const { doc, choices, limits } = this.#deps;
    this.#kind = kind.key;
    this.title.setAttribute('placeholder', kind.title_example);
    this.aboutLabel.textContent = kind.about;
    this.about.setAttribute('placeholder', kind.about_example);
    this.#answers.clear();
    this.questions.replaceChildren(...kind.questions.map(({ key, label, example }) => {
      const id = `ui-ai-ask-${key}`;
      const answer = el(doc, 'textarea', { class: 'ocs__input', id, rows: 2, maxlength: limits.answer_max, placeholder: example, oninput: ({ target }) => choices.set({ answers: { ...choices.values.answers, [key]: target.value } }) });
      answer.value = choices.values.answers[key] || '';
      this.#answers.set(key, answer);
      return el(doc, 'div', { class: 'ocs__field' }, el(doc, 'label', { class: 'ocs__label', for: id }, label), answer);
    }));
  }

  // The tools of their class, and any the project uses, as pills.
  #drawTools() {
    const { doc, registry, choices } = this.#deps;
    const { course, tools } = choices.values;
    const { courses } = choices.kind;
    const offered = [...new Set([...AiKinds.tools(registry, course || (courses.length === 1 ? courses[0] : '')), ...tools])];
    this.#pills = new Map(offered.map((tool) => [tool, el(doc, 'button', { type: 'button', class: 'ocs__btn small pill ui-builder-ai-pill', 'aria-pressed': String(tools.includes(tool)), onclick: () => this.#toggle(tool) }, tool)]));
    this.tools.replaceChildren(...this.#pills.values());
  }

  #toggle(tool) {
    const { choices } = this.#deps;
    const { tools } = choices.values;
    choices.set({ tools: tools.includes(tool) ? tools.filter((one) => one !== tool) : [...tools, tool] });
    this.#pills.get(tool).setAttribute('aria-pressed', String(choices.values.tools.includes(tool)));
  }

  // What the project says about itself goes in where the person wrote nothing yet.
  #useProject(project) {
    const { registry, choices } = this.#deps;
    const { title, about, tools } = choices.values;
    if (!title.trim()) choices.set({ title: asTitle(project.name) });
    if (!about.trim() && project.about) { choices.set({ about: project.about }); this.problem(''); }
    const known = [...new Set([...this.#pills.keys(), ...(registry.ai.tools || [])])];
    const used = project.languages.map((language) => known.find((tool) => plain(tool) === plain(language))).filter(Boolean);
    const fresh = used.filter((tool) => !tools.includes(tool));
    if (!fresh.length) return;
    choices.set({ tools: [...tools, ...new Set(fresh)] });
    this.#drawTools();
  }

  #measure() {
    const { say, choices } = this.#deps;
    const { points, next } = choices.material;
    this.meter.value = points;
    this.meter.setAttribute('value', String(points));
    this.enough.replaceChildren(icon(this.#deps.doc, points >= 100 ? 'fa-circle-check' : 'fa-circle-half-stroke'), ' ', say(`ai_enough_${next}`));
  }
}
