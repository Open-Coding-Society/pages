// The project behind a page: a link to its GitHub repository, with the person's own newest ones to
// pick from. It is read once, when it is picked, and says what was found. Used by step 2 of Build with AI.
import { el, icon } from './editor-fields.js';
import { GitHubProject } from './github-project.js';

const MOST = 6;

export class AiRepoField {
  #deps;
  #found = null; // the GitHubProject read for #foundFor
  #foundFor = '';
  #foundSaid = '';
  #reading = null;
  #listedFor = '';

  // choices: an AiChoices. onFound(project) once a project was read.
  constructor({ doc, say, choices, onFound = () => {}, readProject = (address, options) => GitHubProject.read(address, options), listProjects = (owner, options) => GitHubProject.list(owner, options) }) {
    this.#deps = { doc, say, choices, onFound, readProject, listProjects };
    this.input = el(doc, 'input', { class: 'ocs__input', id: 'ui-ai-repo', type: 'url', inputmode: 'url', autocomplete: 'off', placeholder: say('ai_repo_example'), 'aria-describedby': 'ui-ai-repo-status' });
    this.input.value = choices.values.repo;
    this.status = el(doc, 'small', { id: 'ui-ai-repo-status', role: 'status' });
    this.own = el(doc, 'div', { class: 'ocs__links ui-builder-ai-pills', role: 'group', 'aria-label': say('ai_repo_yours'), hidden: true });
    this.element = el(doc, 'div', { class: 'ocs__field' }, el(doc, 'label', { class: 'ocs__label', for: 'ui-ai-repo' }, say('ai_repo')), this.own, this.input, this.status);
    this.input.addEventListener('input', () => { choices.set({ repo: this.input.value }); this.#mark(); });
    this.input.addEventListener('change', () => { this.read().catch(() => {}); });
  }

  // The person's own repositories as buttons; one request, the first time this step is seen.
  async offer(owner) {
    const { doc, listProjects } = this.#deps;
    if (!owner || this.#listedFor === owner) return;
    this.#listedFor = owner;
    const projects = await listProjects(owner, { most: MOST }).catch(() => []); // GitHub is busy or has nobody by that name: the link still works
    if (!projects.length) return;
    this.own.replaceChildren(...projects.map(({ name, url }) => el(doc, 'button', { type: 'button', class: 'ocs__btn ocs__btn--icon small pill ui-builder-ai-pill', 'data-repo': url, 'aria-pressed': 'false', onclick: () => this.#pick(url) }, icon(doc, 'fa-code-branch'), name)));
    this.own.hidden = false;
    this.#mark();
  }

  #pick(url) {
    const { choices } = this.#deps;
    this.input.value = choices.values.repo === url ? '' : url;
    choices.set({ repo: this.input.value });
    this.#mark();
    this.read().catch(() => {});
  }

  #mark() {
    for (const button of this.own.children) button.setAttribute('aria-pressed', String(button.getAttribute('data-repo') === this.input.value.trim()));
  }

  #say(text, failed = false) {
    this.status.textContent = text;
    if (failed) this.element.setAttribute('data-state', 'failed');
    else this.element.removeAttribute('data-state');
  }

  // The project behind the link, or null without one. A link that isn't a repository, or one GitHub
  // can't find, stops with words under the field; when GitHub can't answer now, the link alone still helps.
  read(signal) {
    const address = this.input.value.trim();
    if (!address) { this.#found = null; this.#foundFor = ''; this.#say(''); return Promise.resolve(null); }
    if (this.#found && this.#foundFor === address) { this.#say(this.#foundSaid); return Promise.resolve(this.#found); }
    if (this.#reading && this.#reading.address === address && !signal) return this.#reading.promise;
    const promise = this.#ask(address, signal).finally(() => { if (this.#reading && this.#reading.promise === promise) this.#reading = null; });
    this.#reading = { address, promise };
    return promise;
  }

  async #ask(address, signal) {
    const { say, readProject, onFound } = this.#deps;
    // Another link may be in the box by the time GitHub answers about this one.
    const asked = () => this.input.value.trim() === address;
    this.#say(say('ai_repo_reading'));
    try {
      const project = await readProject(address, { signal });
      if (asked()) {
        this.#found = project;
        this.#foundFor = address;
        this.#foundSaid = say(project.readme ? 'ai_repo_read' : 'ai_repo_read_no_readme', { name: project.name, count: project.pictures.length });
        this.#say(this.#foundSaid);
        onFound(project);
      }
      return project;
    } catch (error) {
      if (signal && signal.aborted) throw error;
      const at = GitHubProject.parse(address);
      if (at && (error.reason === 'busy' || error.reason === 'network')) {
        if (asked()) this.#say(say('ai_repo_busy'));
        return new GitHubProject(at);
      }
      if (asked()) this.#say(say(error.reason === 'not_found' ? 'ai_repo_missing' : 'ai_repo_bad'), true);
      throw error;
    }
  }
}
