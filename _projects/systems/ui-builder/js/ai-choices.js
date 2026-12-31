// What a person has picked and typed so far in Build with AI, in one place: every step writes here,
// and the page beside the steps is drawn from it. A peek is what the mouse is over: it shows on the
// page and is gone when the mouse leaves. Pure and DOM-free.
import { AiKinds } from './ai-kinds.js';
import { PageLooks } from './page-looks.js';

const text = (value) => (typeof value === 'string' ? value : '');
const words = (value) => (Array.isArray(value) ? value.filter((one) => typeof one === 'string') : null);

export class AiChoices {
  #listeners = new Set();
  #registry;
  #values;
  #peek = {};

  constructor(registry, values = {}) {
    this.#registry = registry;
    this.#values = AiChoices.clean(values);
  }

  // Every field there is, whatever an older or broken copy holds.
  static clean(values = {}) {
    const answers = values.answers && typeof values.answers === 'object' ? values.answers : {};
    return {
      kind: text(values.kind), other: text(values.other), title: text(values.title), about: text(values.about),
      answers: Object.fromEntries(Object.entries(answers).filter(([, answer]) => typeof answer === 'string')),
      notes: text(values.notes), repo: text(values.repo), tools: words(values.tools) || [],
      look: text(values.look), accent: text(values.accent), parts: words(values.parts),
      course: typeof values.course === 'string' ? values.course : null, team: text(values.team),
      name: values.name !== false, github: values.github !== false,
    };
  }

  get values() { return { ...this.#values }; }

  on(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  // The keys that really changed go to the listeners, so a step redraws only what it must.
  set(patch) {
    const changed = Object.keys(patch).filter((key) => this.#values[key] !== patch[key]);
    if (!changed.length) return;
    this.#values = { ...this.#values, ...patch };
    this.#tell(changed);
  }

  // patch: {kind, look, accent} under the mouse, or nothing when it left.
  peek(patch = {}) {
    const changed = [...new Set([...Object.keys(this.#peek), ...Object.keys(patch)])].filter((key) => this.#peek[key] !== patch[key]);
    if (!changed.length) return;
    this.#peek = patch;
    this.#tell(['peek']);
  }

  #tell(changed) {
    for (const listener of this.#listeners) listener(new Set(changed));
  }

  #shown(key) { return this.#peek[key] || this.#values[key]; }

  get kind() { return AiKinds.find(this.#registry, this.#shown('kind')); }

  // The parts of the page: the person's own list, or the ones that go with what they're making.
  get parts() { return this.#values.parts && !this.#peek.kind ? this.#values.parts : this.kind.parts; }

  get look() { return this.#shown('look') || this.kind.look; }

  // Under the mouse, a look or a kind shows in its own color even when another was picked before.
  get accent() {
    if (!this.#shown('kind')) return 'theme';
    const own = this.#peek.accent || (this.#peek.look || this.#peek.kind ? '' : this.#values.accent);
    if (own) return own;
    const look = PageLooks.list(this.#registry).find(({ key }) => key === this.look);
    return look ? look.accent : 'theme';
  }

  // How much the AI has to go on, as {points, next}: next is what would help most now.
  get material() {
    const { title, about, answers, repo, notes, tools } = this.#values;
    const count = (value) => value.trim().split(/\s+/).filter(Boolean).length;
    const said = this.kind.questions.map(({ key }) => count(answers[key] || ''));
    const extra = repo.trim() || count(notes) > 40;
    const points = (title.trim() ? 10 : 0) + Math.min(35, count(about) * 2) + said.reduce((sum, words) => sum + Math.min(30, words * 5), 0) / said.length + (extra ? 20 : 0) + (tools.length ? 5 : 0);
    const next = count(about) < 8 ? 'about' : said.some((words) => words < 3) ? 'answers' : extra ? 'plenty' : 'repo';
    return { points: Math.min(100, Math.round(points)), next };
  }

  // What the page is called: the person's words for it, else what it is.
  get kindLabel() { return this.#shown('kind') === AiKinds.OTHER && this.#values.other ? this.#values.other : this.kind.label; }
}
