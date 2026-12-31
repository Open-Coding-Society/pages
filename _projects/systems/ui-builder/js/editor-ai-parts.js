// Step 5 of Build with AI: what goes on the page and who signs it. The parts that suit the kind of page
// are on already; turning one on or off adds it to the page beside the steps or takes it away.
import { AiKinds } from './ai-kinds.js';
import { el, icon } from './editor-fields.js';

export class AiPartsStep {
  #deps;
  #teams = [];
  key = 'parts';

  // capabilities: {spring}. onLook(part): the part the mouse or the last click is on, or ''.
  constructor({ doc, registry, say, choices, capabilities, onLook }) {
    this.#deps = { doc, registry, say, choices, capabilities, onLook };
    this.fits = el(doc, 'div', { class: 'ocs__links ui-builder-ai-pills', role: 'group', 'aria-label': say('ai_parts') });
    this.more = el(doc, 'div', { class: 'ocs__links ui-builder-ai-pills', role: 'group', 'aria-labelledby': 'ui-ai-more' });
    this.pills = el(doc, 'div', { class: 'ocs__stack ui-builder-ai-parts' }, this.fits, el(doc, 'strong', { class: 'ocs__label', id: 'ui-ai-more' }, say('ai_parts_more')), this.more);
    this.name = this.#toggle('name');
    this.github = this.#toggle('github');
    this.course = this.#select('ui-ai-course', registry.courses, (value) => choices.set({ course: value }));
    this.team = this.#select('ui-ai-team', [], (value) => choices.set({ team: value }));
    this.teamField = this.#field(this.team, say('ai_team'), el(doc, 'small', { class: 'ui-builder-note' }, say('ai_team_help')));
    this.teamField.hidden = true;
    this.element = el(doc, 'div', { class: 'ocs__stack' }, this.pills,
      el(doc, 'div', { class: 'ocs__stack ui-builder-ai-signs', role: 'group', 'aria-labelledby': 'ui-ai-uses' },
        el(doc, 'strong', { class: 'ocs__label', id: 'ui-ai-uses' }, say('ai_uses')),
        this.name.element, this.github.element,
        el(doc, 'div', { class: 'ui-builder-ai-two' }, this.#field(this.course, say('ai_course')), this.teamField),
        el(doc, 'small', { class: 'ui-builder-note' }, say('ai_privacy'))));
  }

  #field(control, label, ...rest) {
    const { doc } = this.#deps;
    return el(doc, 'div', { class: 'ocs__field' }, el(doc, 'label', { class: 'ocs__label', for: control.id }, label), control, ...rest);
  }

  #options(list) {
    const { doc, say } = this.#deps;
    return [el(doc, 'option', { value: '' }, say('ai_none')), ...list.map(({ value, label }) => el(doc, 'option', { value }, label))];
  }

  #select(id, options, onChange) {
    const { doc } = this.#deps;
    const select = el(doc, 'select', { class: 'ocs__input', id }, this.#options(options));
    select.addEventListener('change', () => onChange(select.value));
    return select;
  }

  #toggle(key) {
    const { doc, choices } = this.#deps;
    const input = el(doc, 'input', { type: 'checkbox', class: 'ocs__toggle-input', id: `ui-ai-${key}` });
    input.checked = choices.values[key];
    input.addEventListener('change', () => choices.set({ [key]: input.checked }));
    const label = el(doc, 'span', { class: 'ocs__toggle-label' });
    const element = el(doc, 'label', { class: 'ocs__toggle', hidden: true }, input, el(doc, 'span', { class: 'ocs__toggle-track', 'aria-hidden': 'true' }), label);
    return { element, input, show(text) { label.textContent = text; element.hidden = false; } };
  }

  // person: an AiPerson. What is switched off isn't sent.
  showPerson(person) {
    const { say, choices } = this.#deps;
    if (person.name) this.name.show(say('ai_uses_name', { name: person.name }));
    if (person.github) this.github.show(say('ai_uses_github', { name: person.github }));
    if (choices.values.course === null && person.courses.length) choices.set({ course: person.courses[0].value });
    this.shown();
  }

  // Never picked for them: a team's members can edit the page.
  showTeams(teams) {
    this.#teams = teams;
    this.team.replaceChildren(...this.#options(teams.map(({ id, name }) => ({ value: String(id), label: name }))));
    this.teamField.hidden = !teams.length;
    this.shown();
  }

  get pickedTeam() { return this.#teams.find((group) => String(group.id) === this.#deps.choices.values.team) || null; }

  // What the kind of page has comes first, in its order; the rest follows.
  #order() {
    const { registry, choices, capabilities } = this.#deps;
    const all = AiKinds.parts(registry, { capabilities });
    const first = choices.kind.parts.map((key) => all.find((part) => part.key === key)).filter(Boolean);
    return [...first, ...all.filter((part) => !first.includes(part))];
  }

  #flip(key) {
    const { choices, onLook } = this.#deps;
    const on = new Set(choices.parts);
    if (!on.delete(key)) on.add(key);
    choices.set({ parts: this.#order().map((part) => part.key).filter((one) => on.has(one)) });
    this.#mark();
    onLook(on.has(key) ? key : '');
  }

  #mark() {
    const on = new Set(this.#deps.choices.parts);
    for (const pill of [...this.fits.children, ...this.more.children]) pill.setAttribute('aria-pressed', String(on.has(pill.getAttribute('data-part'))));
  }

  shown() {
    const { doc, choices, onLook } = this.#deps;
    const look = (key) => () => { if (choices.parts.includes(key)) onLook(key); };
    const pill = ({ key, label, icon: name }) => el(doc, 'button', {
      type: 'button', class: 'ocs__btn ocs__btn--icon small pill ui-builder-ai-pill', 'data-part': key, onclick: () => this.#flip(key), onmouseenter: look(key), onfocus: look(key),
    }, icon(doc, name), label);
    const order = this.#order();
    this.fits.replaceChildren(...order.filter(({ key }) => choices.kind.parts.includes(key)).map(pill));
    this.more.replaceChildren(...order.filter(({ key }) => !choices.kind.parts.includes(key)).map(pill));
    this.#mark();
    this.course.value = choices.values.course || '';
    this.team.value = choices.values.team;
    this.name.input.checked = choices.values.name;
    this.github.input.checked = choices.values.github;
  }
}
