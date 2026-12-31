// Build with AI on the start screen, a step at a time: what it is, what it's about, a look, a color and
// the parts. The person's own page stands beside the steps, drawn with the real blocks and example
// words, and changes with the name, the look, the color and the parts. What was picked and typed stays when something fails or is cancelled. onBuild gets the
// finished page with its notes; opening it is the app's.
import { AiBrief } from './ai-brief.js';
import { AiChoices } from './ai-choices.js';
import { AiKinds } from './ai-kinds.js';
import { AiSample } from './ai-sample.js';
import { AiAboutStep } from './editor-ai-about.js';
import { AiColorStep } from './editor-ai-color.js';
import { AiKindStep } from './editor-ai-kind.js';
import { AiLookStep } from './editor-ai-look.js';
import { AiPartsStep } from './editor-ai-parts.js';
import { AiPreview } from './editor-ai-preview.js';
import { AiProgress } from './editor-ai-progress.js';
import { AiThemes } from './editor-ai-themes.js';
import { AiWash } from './editor-ai-wash.js';
import { el, icon } from './editor-fields.js';
import { PageLooks } from './page-looks.js';

const SHORTEST = 3;
const BUILDS_FROM = 2; // the first step (from 0) with a button that builds

export class AiComposer {
  #deps;
  #controller = null;
  #at = 0;
  #sampleIds;

  // ai: a PageAi. person: a promise of an AiPerson. groups: {available, list()} (editor-app.js).
  // given(): the choices kept from last time (choices.values), so going back keeps them; onChange gets them to
  // keep. mayBuild(): false when an unsaved page is in the way and the person wants to keep it.
  // signedIn: false when nobody can build or save here before signing in at signInUrl. makeOptions():
  // {capabilities, page} for PageAi.build. keyUrl: where a person saves their own AI key. onStage(open): the
  // steps after the first take the whole screen. themes: {names, colors(name)}, to see the page in others' themes.
  constructor({ doc, registry, say, ai, person, groups, given = () => ({}), mayBuild = async () => true, signInUrl, keyUrl, signedIn = true, makeOptions, onBuild, onChange = () => {}, onStage = () => {}, renderRich, repo = {}, themes = { names: [], colors: () => ({}) } }) {
    this.#deps = { doc, registry, say, ai, given, mayBuild, makeOptions, onBuild, onChange, signInUrl, keyUrl, signedIn, themes };
    this.onStage = onStage;
    this.choices = new AiChoices(registry, given());
    this.wait = say('ai_wait_house');
    const { capabilities, page } = makeOptions();
    this.#sampleIds = page.ids;
    const { choices } = this;
    const draw = { doc, registry, renderRich, baseurl: page.baseurl, pageOrigin: page.pageOrigin };
    const common = { doc, registry, say, choices };
    this.preview = new AiPreview(draw);
    this.themes = new AiThemes({ doc, say, target: this.preview.element, themes });
    this.kindStep = new AiKindStep({ ...common, onPick: () => this.go(1) });
    this.aboutStep = new AiAboutStep({ ...common, repo, github: () => (choices.values.github && this.person ? this.person.github : '') });
    this.lookStep = new AiLookStep({ ...common, draw, sample: (one) => this.#sample(one), onSay: (words) => { if (this.step === this.lookStep) this.help.textContent = words || say('ai_look_help'); } });
    this.colorStep = new AiColorStep(common);
    this.partsStep = new AiPartsStep({ ...common, capabilities, onLook: (key) => this.preview.look(key ? AiSample.blockOf(key) : '') });
    this.steps = [this.kindStep, this.aboutStep, this.lookStep, this.colorStep, this.partsStep];
    this.#build();
    choices.on((changed) => { this.#show(changed); if (!changed.has('peek')) onChange(choices.values); });
    this.go(0, { focus: false });
    this.ready = Promise.all([this.#showPerson(person), this.#showTeams(groups), this.#showWriter()]);
  }

  // ---- the frame around the steps

  #build() {
    const { doc, say, signInUrl, signedIn } = this.#deps;
    this.back = el(doc, 'button', { type: 'button', class: 'ocs__btn ocs__btn--icon small', 'aria-label': say('ai_back'), title: say('ai_back'), onclick: () => this.go(this.#at - 1) }, icon(doc, 'fa-arrow-left'));
    this.progress = el(doc, 'progress', { class: 'ocs__progress', max: this.steps.length, 'aria-label': say('ai_progress') });
    this.count = el(doc, 'small', { class: 'ui-builder-note' });
    this.bar = el(doc, 'div', { class: 'ui-builder-ai-bar' }, this.back, this.progress, this.count);
    this.heading = el(doc, 'h2', { id: 'ui-ai-title', tabindex: '-1' });
    this.help = el(doc, 'p', { class: 'ocs__text' });
    this.next = el(doc, 'button', { type: 'submit', class: 'ocs__btn ocs__btn--icon ocs__btn--press accent fill' });
    this.now = signedIn
      ? el(doc, 'button', { type: 'button', class: 'ocs__btn ocs__btn--press', onclick: () => this.build() }, say('ai_build_now'))
      : el(doc, 'a', { class: 'ocs__btn', href: signInUrl }, say('ai_sign_in'));
    this.signIn = el(doc, 'a', { class: 'ocs__btn ocs__btn--icon accent fill', href: signInUrl }, icon(doc, 'fa-right-to-bracket'), say('ai_sign_in'));
    // Under every step that has a button to build: what is sent, and who writes the page.
    this.sends = el(doc, 'small', { class: 'ui-builder-note' });
    this.writer = el(doc, 'small', { class: 'ui-builder-note' });
    this.foot = el(doc, 'div', { class: 'ui-builder-ai-foot', hidden: true }, this.sends, this.writer);
    this.problem = el(doc, 'strong', { class: 'ui-builder-issue', role: 'alert', hidden: true });
    this.holders = this.steps.map((step) => el(doc, 'div', { class: 'ui-builder-ai-step', 'data-ai-step': step.key, hidden: true }, step.element));
    this.form = el(doc, 'form', { class: 'ui-builder-ai-form', novalidate: true }, this.holders);
    this.form.addEventListener('submit', (event) => { event.preventDefault(); this.forward(); });
    this.next.setAttribute('form', 'ui-ai-form');
    this.form.id = 'ui-ai-form';
    // Ctrl or Cmd with Enter goes on from a box of words, as it sends in the chats.
    this.form.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !event.defaultPrevented) { event.preventDefault(); this.forward(); }
    });
    this.working = el(doc, 'div', { class: 'ui-builder-ai-step', hidden: true });
    this.aside = el(doc, 'div', { class: 'ui-builder-ai-aside' }, el(doc, 'small', { class: 'ui-builder-note' }, say('ai_preview')), this.preview.element, this.themes.element, this.aboutStep.beside);
    this.goes = el(doc, 'div', { class: 'ocs__links' }, this.now, this.next, this.signIn);
    this.top = el(doc, 'div', { class: 'ui-builder-ai-top' }, el(doc, 'div', null, this.heading, this.help), this.goes);
    this.element = el(doc, 'section', { class: 'ocs__card ui-builder-ai', 'aria-labelledby': 'ui-ai-title' });
    this.wash = new AiWash(doc, this.element);
    this.element.append(this.wash.element, el(doc, 'div', { class: 'ui-builder-ai-head-bar' }, this.bar, this.top, this.problem), el(doc, 'div', { class: 'ui-builder-ai-body' }, el(doc, 'div', { class: 'ui-builder-ai-main' }, this.form, this.working), this.aside), this.foot);
  }

  get step() { return this.steps[this.#at]; }

  // To a step; each keeps what was picked and typed in it.
  go(at, { focus = true } = {}) {
    if (at < 0 || at >= this.steps.length || this.#controller) return;
    const { say, signedIn, themes } = this.#deps;
    this.element.setAttribute('data-way', at < this.#at ? 'back' : 'on');
    this.#at = at;
    this.choices.peek();
    this.holders.forEach((holder, index) => { holder.hidden = index !== at; });
    const { key } = this.step;
    this.element.setAttribute('data-step', key);
    this.heading.replaceChildren(...(at ? [] : [icon(this.#deps.doc, 'fa-wand-magic-sparkles'), ' ']), say(`ai_${key}`));
    this.help.textContent = say(`ai_${key}_help`);
    this.progress.value = at + 1;
    this.progress.setAttribute('value', String(at + 1));
    this.count.textContent = say('ai_step', { step: at + 1, steps: this.steps.length });
    const last = at === this.steps.length - 1;
    this.bar.hidden = at === 0;
    this.aside.hidden = at === 0;
    this.aboutStep.beside.hidden = this.step !== this.aboutStep;
    this.themes.element.hidden = !themes.names.length || at < BUILDS_FROM;
    this.now.hidden = at < BUILDS_FROM || last;
    this.next.hidden = at === 0 || (last && !signedIn);
    this.signIn.hidden = !last || signedIn;
    this.foot.hidden = at < BUILDS_FROM;
    this.#say('');
    this.#label();
    this.step.shown();
    this.preview.look();
    this.#show(new Set());
    this.onStage(at > 0);
    if (focus) this.heading.focus({ preventScroll: true });
    if (focus && this.element.scrollIntoView) this.element.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  forward() {
    if (this.step === this.aboutStep && !this.#hasWords()) return;
    if (this.#at < this.steps.length - 1) this.go(this.#at + 1);
    else this.build();
  }

  // "Skip" while nothing was picked in a step that can do without.
  #label() {
    const { doc, say } = this.#deps;
    const { values } = this.choices;
    const last = this.#at === this.steps.length - 1;
    const skips = (this.step === this.lookStep && !values.look) || (this.step === this.colorStep && !values.accent);
    this.next.replaceChildren(...(last ? [icon(doc, 'fa-wand-magic-sparkles'), say('ai_build')] : [say(skips ? 'ai_skip' : 'ai_continue'), icon(doc, 'fa-arrow-right')]));
  }

  #hasWords() {
    if (this.choices.values.about.trim().length >= SHORTEST) return true;
    if (this.step !== this.aboutStep) this.go(1);
    this.aboutStep.problem(this.#deps.say('ai_prompt_empty'));
    this.aboutStep.about.focus();
    return false;
  }

  #say(text) {
    this.problem.textContent = text;
    this.problem.hidden = !text;
  }

  // ---- the page beside the steps

  #sample(choices) {
    const { registry, makeOptions } = this.#deps;
    const team = this.partsStep.pickedTeam;
    const signature = team ? team.name : (this.choices.values.name && this.person ? this.person.name : '');
    return AiSample.page(registry, choices, { capabilities: makeOptions().capabilities, signature, ids: this.#sampleIds });
  }

  #show(changed) {
    const { accent } = this.choices;
    this.wash.spread(accent);
    this.element.className = `ocs__card ui-builder-ai ocs__accent--${accent}`;
    if (this.#at > 0) this.preview.show(this.#sample(this.choices));
    this.sends.textContent = this.#sent();
    if (changed.has('look') || changed.has('accent')) this.#label();
  }

  // Everything #brief() takes from what the site knows, by name, and where to switch it off.
  #sent() {
    const { say } = this.#deps;
    const { values } = this.choices;
    const { name = '', github = '' } = this.person || {};
    const known = { name: values.name && name, github: values.github && github, course: values.course, team: this.partsStep.pickedTeam };
    const things = Object.keys(known).filter((key) => known[key]).map((key) => say(`ai_sends_${key}`));
    if (!things.length) return say('ai_sends');
    return say(this.step === this.partsStep ? 'ai_sends_with' : 'ai_sends_early', { things: new Intl.ListFormat('en').format(things), step: this.steps.length });
  }

  // ---- what the site knows

  async #showPerson(person) {
    const { given } = this.#deps;
    this.person = await person;
    // Now it is known whose choices these are: theirs from last time, unless they already started.
    const { kind, about } = this.choices.values;
    if (!kind && !about) this.choices.set(AiChoices.clean(given()));
    this.kindStep.order(this.person.courses.map(({ value }) => value));
    this.kindStep.shown();
    this.partsStep.showPerson(this.person);
    this.sends.textContent = this.#sent();
  }

  async #showTeams(groups) {
    if (!groups || !groups.available) return;
    const teams = await groups.list().catch(() => []); // built without a team then; the editor's own team picker says why
    if (teams.length) this.partsStep.showTeams(teams);
  }

  // Who writes the page and how long that takes, before Build is pressed. Without a key of their
  // own, a link to where they can save one.
  async #showWriter() {
    const { doc, say, ai, keyUrl, signedIn } = this.#deps;
    const writers = signedIn ? await ai.writers() : null;
    if (!writers) return;
    this.wait = say(writers.waitKey);
    this.writer.replaceChildren(say(writers.noteKey), ...(writers.ownKey ? [] : [' ', el(doc, 'a', { href: keyUrl }, say('ai_key_link'))]));
  }

  // ---- building

  #brief(repo) {
    const { registry, makeOptions } = this.#deps;
    const { choices } = this;
    const { values, kind } = choices;
    const person = this.person || {};
    const parts = AiKinds.parts(registry, makeOptions());
    return new AiBrief(registry, {
      kind, kindLabel: choices.kindLabel, title: values.title, prompt: values.about, notes: values.notes, repo, tools: values.tools,
      answers: kind.questions.map(({ key, label }) => ({ label, answer: values.answers[key] || '' })),
      parts: choices.parts.map((key) => parts.find((part) => part.key === key)).filter(Boolean),
      look: choices.look, accent: values.accent,
      name: values.name ? person.name : '', github: values.github ? person.github : '',
      course: registry.courses.find((course) => course.value === values.course) || null,
      team: this.partsStep.pickedTeam,
    });
  }

  async build() {
    const { doc, say, ai, makeOptions, onBuild, signInUrl, signedIn } = this.#deps;
    if (this.#controller || !signedIn || !this.#hasWords()) return;
    this.#say('');
    if (!(await this.#deps.mayBuild()) || this.#controller) return;
    const controller = new AbortController();
    this.#controller = controller;
    const { signal } = controller;
    const progress = new AiProgress({ doc, say, wait: this.wait, onCancel: () => controller.abort(), steps: [
      ...(this.choices.values.repo.trim() ? [{ key: 'reading', label: say('ai_step_reading') }] : []),
      { key: 'writing', label: say('ai_step_writing') }, { key: 'checking', label: say('ai_step_checking') }, { key: 'opening', label: say('ai_step_opening') },
    ] });
    this.#stage(progress);
    let failed = '';
    let signIn = false;
    let badLink = false;
    try {
      await this.ready;
      const repo = await this.aboutStep.repo.read(signal).catch((error) => { badLink = true; throw error; });
      const brief = this.#brief(repo);
      const made = await ai.build(brief, { ...makeOptions(), signal, onStep: (step, page) => { progress.step(step); if (page) this.#arrive(page); } });
      progress.step('opening');
      await onBuild({ ...made, team: brief.team });
    } catch (error) {
      if (!signal.aborted && !badLink) {
        const reason = error && error.name === 'AiError' ? error.reason : 'unavailable';
        failed = say(`ai_failed_${reason}`);
        signIn = reason === 'signed_out';
        if (!error || error.name !== 'AiError') console.error('UI Builder: the AI page could not be made', error);
      }
    }
    this.#controller = null;
    this.#stage(null);
    if (badLink && !signal.aborted) { this.go(1); this.aboutStep.repo.input.focus(); return; }
    this.#say(failed);
    if (signIn) this.problem.append(' ', el(doc, 'a', { href: signInUrl }, say('ai_sign_in')));
    if (doc.contains(this.element)) (this.next.hidden ? this.heading : this.next).focus();
  }

  // While the AI writes, the steps make room for what it is doing, and the page beside it waits for words.
  #stage(progress) {
    const { say } = this.#deps;
    this.form.hidden = Boolean(progress);
    this.working.hidden = !progress;
    this.bar.hidden = Boolean(progress) || this.#at === 0;
    this.element.toggleAttribute('data-writing', Boolean(progress));
    this.element.toggleAttribute('data-arrived', false);
    this.goes.hidden = Boolean(progress);
    this.foot.hidden = Boolean(progress) || this.#at < BUILDS_FROM;
    this.heading.textContent = say(progress ? 'ai_writing' : `ai_${this.step.key}`);
    this.help.textContent = say(progress ? 'ai_writing_help' : `ai_${this.step.key}_help`);
    this.preview.look();
    if (!progress) { this.#show(new Set()); return; }
    this.working.replaceChildren(progress.element, this.#madeFrom());
    progress.cancel.focus();
  }

  // What the page is being made from, in a glance.
  #madeFrom() {
    const { doc, registry, say, makeOptions } = this.#deps;
    const { choices } = this;
    const labels = new Map(AiKinds.parts(registry, makeOptions()).map(({ key, label }) => [key, label]));
    const look = PageLooks.list(registry).find(({ key }) => key === choices.look);
    const color = registry.page_fields.find(({ id }) => id === 'accent').options.find(({ value }) => value === choices.accent);
    const names = [choices.kindLabel, look && look.label, color && color.label, ...choices.parts.map((key) => labels.get(key))];
    return el(doc, 'div', { class: 'ocs__stack ui-builder-ai-from' }, el(doc, 'strong', { class: 'ocs__label' }, say('ai_made_from')),
      el(doc, 'div', { class: 'ocs__links' }, names.filter(Boolean).map((name) => el(doc, 'span', { class: 'ocs__badge' }, name))));
  }

  // The AI's own words are in: they take the example's place, and the page scrolls by while it is checked.
  #arrive(page) {
    this.element.toggleAttribute('data-arrived', true);
    this.preview.show(page);
    this.preview.tour();
  }

  // Leaving the start screen stops what nobody will see.
  destroy() {
    if (this.#controller) this.#controller.abort();
    this.preview.destroy();
    this.lookStep.destroy();
  }
}
