// Everything a person gives Build with AI for one page, or for a change to one: what they want, what they let it know
// about them, their project on GitHub and what they pasted. It writes that down as the notes the
// AI reads, and remembers which links and pictures are really theirs. Nothing is in the notes
// that the screen doesn't show. Pure and DOM-free.
import { AiBlocks } from './ai-blocks.js';
import { AiFacts } from './ai-facts.js';
import { embedPolicy, videoEmbedOf } from './url-rules.js';

const clean = (value) => (typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : '');

// The first `max` characters, ending at a line or a word.
export function clipText(value, max) {
  const text = clean(value);
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const at = Math.max(cut.lastIndexOf('\n'), cut.lastIndexOf(' '));
  return cut.slice(0, at > max * 0.6 ? at : max).trimEnd();
}

export class AiBrief {
  #given;

  // name: a first name. course: {value, label}. team: {id, name}. repo: a GitHubProject.
  // outline: the page as it is now (AiPage.outline), when this is a change to it.
  // For a new page also what the steps picked (editor-ai-composer.js): kind, parts (ui_builder_kinds.yml),
  // title, answers [{label, answer}], tools, and the look and accent the page gets.
  constructor(registry, given = {}) {
    const { kind = null, kindLabel = '', parts = [], title = '', answers = [], tools = [], look = '', accent = '', prompt = '', name = '', course = null, team = null, github = '', repo = null, notes = '', outline = null } = given;
    this.#given = given;
    const limits = (registry.ai && registry.ai.limits) || {};
    this.registry = registry;
    this.prompt = clipText(prompt, limits.prompt_max || 2000);
    this.kind = kind;
    this.parts = parts;
    this.look = look;
    this.accent = accent;
    this.title = clean(title);
    this.wanted = [
      kindLabel && `Kind of page: ${kindLabel}`,
      this.title && `Name: ${this.title}`,
      this.prompt,
      ...answers.filter(({ answer }) => clean(answer)).map(({ label, answer }) => `${label}\n${clipText(answer, limits.answer_max || 600)}`),
      tools.length && `Built with: ${tools.join(', ')}`,
    ];
    this.name = clean(name).split(/\s+/)[0] || '';
    this.course = course && course.value ? course : null;
    this.team = team && team.id ? team : null;
    this.github = /^[a-z0-9](?:[a-z0-9-]{0,38})$/i.test(github) ? `https://github.com/${github}` : '';
    this.repo = repo;
    this.outline = outline ? JSON.stringify(outline) : '';
    this.notes = clipText(notes, limits.notes_max || 6000);
    this.readme = repo ? clipText(repo.readme, limits.readme_max || 5000) : '';
    this.pictures = (repo ? repo.pictures : []).slice(0, limits.pictures_max || 6);
    this.facts = new AiFacts(this.text(), { links: [this.github, repo && repo.url, repo && repo.boardUrl, repo && repo.site].filter(Boolean) });
  }

  // This brief for an AI that takes only `most` characters at once: the README gives way, and what
  // somebody typed never does. Null when that isn't enough.
  within(most, capabilities) {
    const over = this.instructions(capabilities).length + this.text().length - most;
    if (over <= 0) return this;
    if (over > this.readme.length) return null;
    const readme = clipText(this.readme, this.readme.length - over);
    return new AiBrief(this.registry, { ...this.#given, repo: { ...this.repo, readme } });
  }

  // What the AI reads. Every line is something the person typed or left switched on.
  text() {
    const { repo } = this;
    const part = (title, lines) => {
      const kept = lines.filter(Boolean);
      return kept.length ? `${title}\n${kept.join('\n')}` : '';
    };
    return [
      part(this.outline ? 'WHAT THEY WANT CHANGED' : 'THE PAGE THEY WANT', this.wanted),
      part('THE PAGE NOW', [this.outline]),
      part('ABOUT THEM', [
        this.name && `First name: ${this.name}`,
        this.course && `Class: ${this.course.label}`,
        this.team && `Team: ${this.team.name}`,
        this.github && `GitHub: ${this.github}`,
      ]),
      repo ? part('THEIR PROJECT ON GITHUB', [
        `Repository: ${repo.url}`,
        repo.about && `About: ${repo.about}`,
        repo.site && `Site: ${repo.site}`,
        repo.languages.length ? `Made with: ${repo.languages.map((name) => this.#toolName(name)).join(', ')}` : '',
        this.readme && `README:\n${this.readme}`,
      ]) : '',
      part('PICTURES THEY HAVE (copy the link exactly)', this.pictures.map((picture) => `${picture.url} ${picture.alt ? `(${picture.alt})` : ''}`.trim())),
      part('NOTES THEY PASTED', [this.notes]),
    ].filter(Boolean).join('\n\n');
  }

  // GitHub topics are lowercase with hyphens: "raspberry-pi" → "Raspberry Pi".
  #toolName(topic) {
    const plain = (text) => text.toLowerCase().replace(/[-\s]/g, '');
    return ((this.registry.ai && this.registry.ai.tools) || []).find((tool) => plain(tool) === plain(topic)) || topic;
  }

  // What the page has material for; AiBlocks.offered reads it.
  get has() {
    const links = this.facts.links;
    return {
      team: Boolean(this.team),
      course: Boolean(this.course),
      repo: Boolean(this.repo),
      picture: this.pictures.length > 0,
      video: links.some((link) => videoEmbedOf(link) !== null),
      app: Boolean(this.repo && this.repo.site) || links.some((link) => embedPolicy(link).ok && !/^https:\/\/(?:www\.)?(?:github\.com|youtu|docs\.google|drive\.google)/i.test(link) && videoEmbedOf(link) === null),
    };
  }

  blocks(capabilities, keep = []) {
    return AiBlocks.offered(this.registry, { capabilities, has: this.has, keep });
  }

  // What to change on a page that exists: the same instructions, then how to change one.
  // section: only one section was sent. keep: the block types it has, which it may go on using.
  changeInstructions(capabilities, { keep = [], section = false } = {}) {
    const { ai } = this.registry;
    return `${this.instructions(capabilities, keep)}\n\n${ai.change.replace('{scope}', section ? ai.scope_section : ai.scope_page).trim()}`;
  }

  // The instructions for a new page: ui_builder_ai.yml with the blocks this page may use.
  instructions(capabilities, keep = []) {
    const { ai, frames, page_fields: pageFields } = this.registry;
    const colors = pageFields.find((field) => field.id === 'accent').options.filter((option) => option.value !== 'theme');
    const options = (id) => (frames.columns.fields.find((field) => field.id === id).options || []);
    const layouts = [{ value: 'one', label: frames.stack.label }, ...options('layout')];
    const fill = {
      blocks: AiBlocks.describe(this.registry, this.blocks(capabilities, keep)),
      layouts: layouts.map((option) => `${option.value} (${option.label.toLowerCase()})`).join(', '),
      styles: options('style').map((option) => option.value).join(', '),
      colors: colors.map((option) => option.value).join(', '),
      example: JSON.stringify(ai.example),
    };
    const said = ai.instructions.replace(/\{(blocks|layouts|styles|colors|example)\}/g, (_, key) => fill[key]).trim();
    if (!this.kind) return said;
    const list = this.parts.map((part) => `- ${part.label}: ${part.ask}`).join('\n');
    return `${said}\n\n${ai.this_page.replace('{kind}', this.kind.ask).replace('{parts}', list || ai.any_parts).trim()}`;
  }
}
