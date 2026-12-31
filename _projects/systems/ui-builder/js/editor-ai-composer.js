// Build with AI on the start screen: say what the page is for, see everything the AI may use
// about you with a switch on each, and build. The words stay in the form when something fails or is
// cancelled. onBuild gets the finished page with its notes; opening it is the app's.
import { AiBrief } from './ai-brief.js';
import { AiProgress } from './editor-ai-progress.js';
import { el, icon } from './editor-fields.js';
import { GitHubProject } from './github-project.js';

const STARTS = ['project', 'me', 'booth', 'event', 'guide'];
const SHORTEST = 3;

export class AiComposer {
  #deps;
  #controller = null;
  #repo = null; // the GitHubProject read for #repoFor
  #repoFor = '';
  #teams = [];

  // ai: a PageAi. person: a promise of an AiPerson. groups: {available, list()} (editor-app.js).
  // given(): what the form held last time (values()), so going back keeps it; onChange gets it to
  // keep. mayBuild(): false when an unsaved page is in the way and the person wants to keep it. signedIn: false when nobody can build or save here before signing in at signInUrl.
  // makeOptions(): {capabilities, page} for PageAi.build. keyUrl: where a person saves their own AI key.
  constructor({ doc, registry, say, ai, person, groups, given = () => ({}), mayBuild = async () => true, signInUrl, keyUrl, signedIn = true, makeOptions, onBuild, onChange = () => {}, readProject = (address, options) => GitHubProject.read(address, options) }) {
    this.#deps = { doc, registry, say, ai, given, mayBuild, makeOptions, onBuild, onChange, readProject, signInUrl, keyUrl, signedIn };
    const { limits } = registry.ai;
    this.prompt = el(doc, 'textarea', { class: 'ocs__input', id: 'ui-ai-prompt', rows: 5, maxlength: limits.prompt_max, placeholder: say('ai_prompt_example'), 'aria-describedby': 'ui-ai-problem' });
    this.notes = el(doc, 'textarea', { class: 'ocs__input', id: 'ui-ai-notes', rows: 5, maxlength: limits.notes_max, placeholder: say('ai_notes_example') });
    this.repo = el(doc, 'input', { class: 'ocs__input', id: 'ui-ai-repo', type: 'url', inputmode: 'url', autocomplete: 'off', placeholder: say('ai_repo_example'), 'aria-describedby': 'ui-ai-repo-status' });
    this.repoStatus = el(doc, 'small', { id: 'ui-ai-repo-status', role: 'status' });
    this.name = el(doc, 'input', { type: 'checkbox', class: 'ocs__toggle-input', id: 'ui-ai-name', checked: true });
    this.github = el(doc, 'input', { type: 'checkbox', class: 'ocs__toggle-input', id: 'ui-ai-github', checked: true });
    this.course = el(doc, 'select', { class: 'ocs__input', id: 'ui-ai-course' }, this.#options(registry.courses.map(({ value, label }) => ({ value, label }))));
    this.team = el(doc, 'select', { class: 'ocs__input', id: 'ui-ai-team' }, this.#options([]));
    this.problem = el(doc, 'small', { id: 'ui-ai-problem', role: 'alert' });
    this.writer = el(doc, 'small', { class: 'ui-builder-note', hidden: true });
    this.wait = say('ai_wait_house');
    this.#build();
    this.fill(given());
    this.ready = Promise.all([this.#showPerson(person), this.#showTeams(groups), this.#showWriter()]);
  }

  // ---- the form

  #options(list) {
    const { doc, say } = this.#deps;
    return [el(doc, 'option', { value: '' }, say('ai_none')), ...list.map(({ value, label }) => el(doc, 'option', { value }, label))];
  }

  #field(control, label, ...rest) {
    const { doc } = this.#deps;
    return el(doc, 'div', { class: 'ocs__field' }, el(doc, 'label', { class: 'ocs__label', for: control.id }, label), control, ...rest);
  }

  #toggle(input) {
    const { doc } = this.#deps;
    const label = el(doc, 'span', { class: 'ocs__toggle-label' });
    const element = el(doc, 'label', { class: 'ocs__toggle', hidden: true }, input, el(doc, 'span', { class: 'ocs__toggle-track', 'aria-hidden': 'true' }), label);
    return { element, show(text) { label.textContent = text; element.hidden = false; } };
  }

  #build() {
    const { doc, say, signInUrl, signedIn, onChange } = this.#deps;
    this.nameToggle = this.#toggle(this.name);
    this.githubToggle = this.#toggle(this.github);
    const starts = STARTS.map((key) => el(doc, 'button', { type: 'button', class: 'ocs__btn small pill', onclick: () => this.#start(say(`ai_start_${key}_text`)) }, say(`ai_start_${key}`)));
    this.promptField = this.#field(this.prompt, say('ai_prompt'), this.problem);
    this.repoField = this.#field(this.repo, say('ai_repo'), this.repoStatus);
    this.teamField = this.#field(this.team, say('ai_team'), el(doc, 'small', { class: 'ui-builder-note' }, say('ai_team_help')));
    this.teamField.hidden = true;
    const words = el(doc, 'div', { class: 'ocs__stack' }, this.promptField,
      el(doc, 'div', { class: 'ocs__links', role: 'group', 'aria-labelledby': 'ui-ai-starts' }, el(doc, 'small', { class: 'ui-builder-note', id: 'ui-ai-starts' }, say('ai_starts')), starts),
      this.#field(this.notes, say('ai_notes')));
    const about = el(doc, 'div', { class: 'ocs__stack', role: 'group', 'aria-labelledby': 'ui-ai-uses' },
      el(doc, 'strong', { class: 'ocs__label', id: 'ui-ai-uses' }, say('ai_uses')),
      this.nameToggle.element, this.githubToggle.element, this.#field(this.course, say('ai_course')), this.teamField, this.repoField,
      el(doc, 'small', { class: 'ui-builder-note' }, say('ai_privacy')));
    // Signed out, the form shows what it does and the button signs in.
    this.go = signedIn
      ? el(doc, 'button', { type: 'submit', class: 'ocs__btn ocs__btn--icon accent fill' }, icon(doc, 'fa-wand-magic-sparkles'), say('ai_build'))
      : el(doc, 'a', { class: 'ocs__btn ocs__btn--icon accent fill', href: signInUrl }, icon(doc, 'fa-right-to-bracket'), say('ai_sign_in'));
    this.form = el(doc, 'form', { class: 'ocs__stack', novalidate: true }, el(doc, 'p', { class: 'ocs__text' }, say('ai_lead')), el(doc, 'div', { class: 'ocs__split ocs__split--aside-end ui-builder-ai-split' }, words, about), el(doc, 'div', { class: 'ocs__links' }, this.go, this.writer));
    this.form.addEventListener('submit', (event) => { event.preventDefault(); this.build(); });
    for (const name of ['input', 'change']) this.form.addEventListener(name, () => onChange(this.values()));
    // Ctrl or Cmd with Enter builds, as it sends in the chats.
    this.prompt.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); this.build(); }
    });
    this.prompt.addEventListener('input', () => this.#say(this.promptField, this.problem, ''));
    this.repo.addEventListener('change', () => { this.#readRepo().catch(() => {}); });
    this.working = el(doc, 'div', { hidden: true });
    this.element = el(doc, 'section', { class: 'ocs__card ocs__stack ui-builder-ai', 'aria-labelledby': 'ui-ai-title' },
      el(doc, 'h2', { id: 'ui-ai-title', tabindex: '-1' }, icon(doc, 'fa-wand-magic-sparkles'), ' ', say('ai_title')),
      this.form, this.working);
  }

  // A starter goes in with its first blank selected, ready to be typed over.
  #start(text) {
    this.prompt.value = text;
    this.#deps.onChange(this.values());
    this.#say(this.promptField, this.problem, '');
    this.prompt.focus();
    const blank = /\[[^\]]+\]/.exec(text);
    if (blank && this.prompt.setSelectionRange) this.prompt.setSelectionRange(blank.index, blank.index + blank[0].length);
  }

  async #showPerson(person) {
    const { say, given, onChange } = this.#deps;
    this.person = await person;
    // Now it is known whose form this is: theirs from last time, or what they typed meanwhile.
    if (this.prompt.value || this.notes.value) onChange(this.values());
    else this.fill(given());
    if (this.person.name) this.nameToggle.show(say('ai_uses_name', { name: this.person.name }));
    if (this.person.github) this.githubToggle.show(say('ai_uses_github', { name: this.person.github }));
    if (given().course === undefined && !this.course.value && this.person.courses.length) this.course.value = this.person.courses[0].value;
  }

  async #showTeams(groups) {
    if (!groups || !groups.available) return;
    try {
      this.#teams = await groups.list();
    } catch (_) {
      return; // the page is built without a team; the editor's own team picker says why
    }
    if (!this.#teams.length) return;
    this.team.replaceChildren(...this.#options(this.#teams.map(({ id, name }) => ({ value: String(id), label: name }))));
    this.team.value = this.#deps.given().team || ''; // never picked for them: its members can edit the page
    this.teamField.hidden = false;
  }

  // Who writes the page and how long that takes, before Build is pressed. Without a key of their
  // own, a link to where they can save one.
  async #showWriter() {
    const { doc, say, ai, keyUrl, signedIn } = this.#deps;
    const writers = signedIn ? await ai.writers() : null;
    if (!writers) return;
    this.wait = say(writers.waitKey);
    this.writer.replaceChildren(say(writers.noteKey), ...(writers.ownKey ? [] : [' ', el(doc, 'a', { href: keyUrl }, say('ai_key_link'))]));
    this.writer.hidden = false;
  }

  values() {
    return { prompt: this.prompt.value, notes: this.notes.value, repo: this.repo.value, course: this.course.value, team: this.team.value, name: this.name.checked, github: this.github.checked };
  }

  fill({ prompt = '', notes = '', repo = '', course = '', name = true, github = true } = {}) {
    Object.assign(this.prompt, { value: prompt });
    Object.assign(this.notes, { value: notes });
    Object.assign(this.repo, { value: repo });
    Object.assign(this.course, { value: course });
    this.name.checked = name;
    this.github.checked = github;
  }

  #say(field, place, text) {
    place.textContent = text;
    if (text) field.setAttribute('data-state', 'failed');
    else field.removeAttribute('data-state');
  }

  // ---- the project on GitHub

  // The project behind the link, read once. A link that isn't a repository, or one GitHub can't
  // find, stops with words under the field; when GitHub can't answer now, the link alone still helps.
  async #readRepo(signal) {
    const { say, readProject } = this.#deps;
    const address = this.repo.value.trim();
    if (!address) { this.#repo = null; this.#repoFor = ''; this.#say(this.repoField, this.repoStatus, ''); return null; }
    if (this.#repo && this.#repoFor === address) return this.#repo;
    this.repoField.removeAttribute('data-state');
    this.repoStatus.textContent = say('ai_repo_reading');
    try {
      const project = await readProject(address, { signal });
      if (this.repo.value.trim() === address) {
        this.#repo = project;
        this.#repoFor = address;
        this.repoStatus.textContent = say(project.readme ? 'ai_repo_read' : 'ai_repo_read_no_readme', { name: project.name, count: project.pictures.length });
      }
      return project;
    } catch (error) {
      if (signal && signal.aborted) throw error;
      const at = GitHubProject.parse(address);
      if (at && (error.reason === 'busy' || error.reason === 'network')) {
        this.repoStatus.textContent = say('ai_repo_busy');
        return new GitHubProject(at);
      }
      this.#say(this.repoField, this.repoStatus, say(error.reason === 'not_found' ? 'ai_repo_missing' : 'ai_repo_bad'));
      throw error;
    }
  }

  // ---- building

  #brief(repo) {
    const { registry } = this.#deps;
    const person = this.person || {};
    return new AiBrief(registry, {
      prompt: this.prompt.value, notes: this.notes.value, repo,
      name: this.name.checked ? person.name : '',
      github: this.github.checked ? person.github : '',
      course: registry.courses.find((course) => course.value === this.course.value) || null,
      team: this.#teams.find((group) => String(group.id) === this.team.value) || null,
    });
  }

  async build() {
    const { doc, say, ai, makeOptions, onBuild, signInUrl, signedIn } = this.#deps;
    if (this.#controller || !signedIn) return;
    if (this.prompt.value.trim().length < SHORTEST) {
      this.#say(this.promptField, this.problem, say('ai_prompt_empty'));
      this.prompt.focus();
      return;
    }
    this.#say(this.promptField, this.problem, '');
    if (!(await this.#deps.mayBuild()) || this.#controller) return;
    const controller = new AbortController();
    this.#controller = controller;
    const { signal } = controller;
    const hasRepo = Boolean(this.repo.value.trim());
    const progress = new AiProgress({ doc, say, wait: this.wait, onCancel: () => controller.abort(), steps: [
      ...(hasRepo ? [{ key: 'reading', label: say('ai_step_reading') }] : []),
      { key: 'writing', label: say('ai_step_writing') }, { key: 'checking', label: say('ai_step_checking') }, { key: 'opening', label: say('ai_step_opening') },
    ] });
    this.working.replaceChildren(progress.element);
    this.form.hidden = true;
    this.working.hidden = false;
    progress.cancel.focus();
    let failed = '';
    let signIn = false;
    let focus = this.go;
    try {
      await this.ready;
      const repo = await this.#readRepo(signal).catch((error) => { focus = this.repo; throw error; });
      const brief = this.#brief(repo);
      const made = await ai.build(brief, { ...makeOptions(), signal, onStep: (step) => progress.step(step) });
      progress.step('opening');
      await onBuild({ ...made, team: brief.team });
    } catch (error) {
      if (!signal.aborted && focus === this.go) {
        const reason = error && error.name === 'AiError' ? error.reason : 'unavailable';
        failed = say(`ai_failed_${reason}`);
        signIn = reason === 'signed_out';
        if (!error || error.name !== 'AiError') console.error('UI Builder: the AI page could not be made', error);
      }
    }
    this.#controller = null;
    this.working.hidden = true;
    this.form.hidden = false;
    this.#say(this.promptField, this.problem, failed);
    if (signIn) this.problem.append(' ', el(doc, 'a', { href: signInUrl }, say('ai_sign_in')));
    if (doc.contains(this.element)) focus.focus();
  }

  // Leaving the start screen stops what nobody will see.
  destroy() {
    if (this.#controller) this.#controller.abort();
  }
}
