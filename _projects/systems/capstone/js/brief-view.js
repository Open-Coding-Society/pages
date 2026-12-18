// A team's GitHub brief drawn the one way (docs/github-loop.md), for the lobby's Previously on and the team
// room's Repo tab: the four chapters (BriefModel) as a readout of figures, each with what it counts and its
// links; nothing new in a line (with a nudge for students); a stale copy under GitHub's reason; no repo
// with the Repo tab's link; who has been on what for mentors and staff on a laptop. Everything GitHub
// or the team wrote goes in as text, and only https://github.com/ links are made.
//
// play() runs MOTION 5.11: the chapters land in order, a scene step (60ms) apart, each figure turns over
// once to its value 120ms after its chapter starts (never a count-up), the first chapter with something
// new grows its edge (the grammar's data-edge), and the tint settles. The grammar draws all of it; this
// only sets the hooks. With reduced motion nothing moves.
import { BriefModel } from './brief-model.js';
import { GitHubBrief } from './github-brief.js';
import { LoopDom } from './loop-dom.js';

const STEP_MS = 60; // $motion-stagger-scene
const FIGURE_AT_MS = 120;
const SETTLE_AT_MS = 700; // the last chapter has landed (180 + 320ms) and its figure turned

/** BriefView.draw(outcome, options) gives { element, play() }, or null when the brief isn't this person's to see. */
export class BriefView {
  /**
   * @param {object} outcome BriefModel.outcome(...)
   * @param {object} options words (the registration's brief words), audience ({student, mentor, staff}),
   *   phone, repoHref (the Repo tab), reasonFor(code) (a reason's sentence template), retry, motion,
   *   timers, now (ms or a Date), locale, timeZone
   */
  static draw(outcome, options = {}) {
    if (!outcome || outcome.state === 'hidden') return null;
    const view = new BriefView(options);
    view.element = view.body(outcome);
    return { element: view.element, play: () => view.play() };
  }

  constructor({ words = {}, audience = {}, phone = false, repoHref = null, reasonFor = null, retry = null, motion = null, timers = globalThis, now = () => Date.now(), locale, timeZone }) {
    Object.assign(this, { words, audience, phone, repoHref, retry, motion, timers, locale, timeZone });
    this.reasonFor = typeof reasonFor === 'function' ? reasonFor : code => words.reasons?.[code] ?? null;
    this.nowMs = () => {
      const value = now();
      return value instanceof Date ? value.getTime() : Number(value);
    };
    this.items = [];
  }

  body(outcome) {
    const stack = LoopDom.el('div', 'ocs__stack', { attrs: { 'data-loop': 'brief', 'data-state': outcome.state } });
    switch (outcome.state) {
      case 'filled':
      case 'quiet':
        stack.append(...this.brief(outcome.brief));
        break;
      case 'stale':
        stack.append(LoopDom.banner(this.sentence(outcome.reason, outcome) || this.words.failed, 'warn', { hook: 'brief-stale' }), ...this.brief(outcome.brief));
        break;
      case 'no-repo': {
        stack.append(LoopDom.el('p', 'ocs__text', { text: this.sentence('GITHUB_NO_REPO', outcome) }));
        if (this.repoHref) stack.append(LoopDom.links(LoopDom.link(this.words.open_repo_tab, this.repoHref, 'ocs__btn small', { icon: 'fa-code-branch', hook: 'brief-repo-tab' })));
        break;
      }
      case 'private':
      case 'not-found':
      case 'off':
        stack.append(LoopDom.el('p', 'ocs__text', { text: this.sentence(outcome.reason, outcome) || this.words.failed }));
        break;
      default: {
        const action = typeof this.retry === 'function' ? { label: this.words.try_again, run: () => this.retry() } : null;
        stack.append(LoopDom.banner(this.sentence(outcome.reason, outcome) || this.words.failed, 'warn', { alert: true, action, hook: 'brief-failed' }));
      }
    }
    return stack;
  }

  // A brief (or its stale copy): nothing new in a line, else the chapters, then who has been on what.
  brief(brief) {
    const since = BriefModel.sinceWords(brief?.since, { now: () => new Date(this.nowMs()), locale: this.locale, timeZone: this.timeZone });
    if (BriefModel.isEmpty(brief)) {
      const parts = [LoopDom.el('p', 'ocs__text', { text: LoopDom.fill(this.words.nothing_new, { since }), attrs: { 'data-loop': 'brief-nothing-new' } })];
      if (this.audience.student) parts.push(LoopDom.el('p', 'ocs__text', { text: this.words.push_hint }));
      return parts;
    }
    const parts = [];
    if (BriefModel.isQuiet(brief)) parts.push(LoopDom.el('p', 'ocs__text', { text: LoopDom.fill(this.words.quiet, { since }) }));
    parts.push(this.chapters(brief));
    if ((this.audience.mentor || this.audience.staff) && !this.phone) {
      const people = this.people(brief);
      if (people) parts.push(people);
    }
    return parts;
  }

  chapters(brief) {
    const chapters = BriefModel.chapters(brief, this.words);
    const edge = BriefModel.edge(chapters);
    const list = LoopDom.el('dl', 'ocs__readout ocs__readout--chapters', { attrs: { 'data-loop': 'chapters' } });
    this.items = chapters.map(chapter => BriefView.chapter(chapter, chapter.id === edge));
    list.append(...this.items);
    return list;
  }

  static chapter(chapter, edge) {
    const item = LoopDom.el('div', 'ocs__readout-item', { attrs: { 'data-chapter': chapter.id, 'data-edge': edge, 'data-tone': chapter.tone } });
    item.append(LoopDom.el('dt', '', { text: chapter.term }), LoopDom.el('dd', '', { text: chapter.figure, attrs: { 'data-loop': 'figure' } }));
    if (chapter.note || chapter.items.length) {
      const note = LoopDom.el('dd', 'ocs__readout-note');
      if (chapter.note) note.append(document.createTextNode(chapter.note));
      if (chapter.items.length) {
        const list = LoopDom.el('ul');
        list.append(...chapter.items.map(entry => BriefView.entry(entry, chapter.id)));
        note.append(list);
      }
      item.append(note);
    }
    return item;
  }

  // One link in a chapter: a failing check is a pill with its name; an action item carries its state's
  // pill; a waiting pull request its age.
  static entry({ text, url, meta, tone }, chapter) {
    const item = LoopDom.el('li');
    if (chapter === 'checks') {
      item.append(LoopDom.pill(text, 'bad'));
      return item;
    }
    const href = LoopDom.githubUrl(url);
    item.append(href
      ? LoopDom.el('a', '', { text, attrs: { href, target: '_blank', rel: 'noopener noreferrer' } })
      : LoopDom.el('b', '', { text }));
    if (chapter === 'actions') item.append(document.createTextNode(' '), LoopDom.pill(meta, tone ?? 'neutral'));
    else if (meta) item.append(document.createTextNode(` · ${meta}`));
    return item;
  }

  // Who has been on what: each login with its commits and their first lines, busiest first.
  people(brief) {
    const people = BriefModel.people(brief);
    if (!people.length) return null;
    const list = LoopDom.el('ul', 'ocs__tree ocs__tree--timeline');
    people.forEach(({ login, count, recent }) => {
      const item = LoopDom.el('li', 'ocs__tree-item');
      const head = LoopDom.el('div');
      head.append(LoopDom.el('strong', '', { text: login }), document.createTextNode(` · ${count === 1 ? this.words.person_one : LoopDom.fill(this.words.person, { count })}`));
      item.append(head);
      if (recent.length) {
        const lines = LoopDom.el('div');
        lines.append(LoopDom.el('small', '', { text: recent.join(' · ') }));
        item.append(lines);
      }
      list.append(item);
    });
    const group = LoopDom.group(LoopDom.el('h4', 'ocs__section-title', { text: this.words.people_title }), list);
    group.setAttribute('data-loop', 'people');
    return group;
  }

  // A reason's sentence with its time and the copy's time filled in; null when there is no such reason.
  sentence(code, { retryAfter = null, asOf = null } = {}) {
    const template = code ? this.reasonFor(code) : null;
    if (!template) return null;
    return GitHubBrief.sentence(template, { retryAfter, asOf }, { now: this.nowMs, locale: this.locale, timeZone: this.timeZone });
  }

  play() {
    if (!this.items.length || !this.motion || this.motion.Motion?.reduced === true) return;
    this.items.forEach((item, index) => {
      item.dataset.fresh = 'landing';
      item.style.setProperty('--ocs-stagger-index', String(index));
      const figure = item.querySelector('[data-loop="figure"]');
      const value = figure.textContent;
      figure.style.setProperty('--ocs-delay', `${FIGURE_AT_MS + index * STEP_MS}ms`);
      this.motion.Flap?.set(figure, value, { unit: 'word', label: value });
    });
    this.timers.setTimeout(() => this.items.forEach(item => { delete item.dataset.fresh; }), SETTLE_AT_MS);
  }
}
