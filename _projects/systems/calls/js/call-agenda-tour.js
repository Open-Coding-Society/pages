// The agenda as a code tour (docs/mentor-hour.md, "The agenda as a code tour"). When this page moves
// the agenda to a section whose notes or open questions hold a GitHub file or pull request link, the
// person who moved it gets one button: "Open src/Login.java for everyone" or "Walk through #7", which
// opens it through CallGitHub.open (the opener code-together registered; without one, its toast with
// Open on GitHub). Nothing opens by itself, and only a file or a pull request is offered. Not now puts
// it away for that section. A lounge link's ?walk=<pull request> (help-desk's Waiting on you) is
// offered the same way once the agenda is on the stage. Messages' GitHubLinks parser comes in through
// the page's context (context.records.GitHubLinks), as for every calls module.
import { CallDom } from './call-dom.js';
import { CallGitHub } from './call-github.js';
import { CallModel } from './call-model.js';

const STATES = Object.freeze({ NONE: 'none', OFFERED: 'offered', DISMISSED: 'dismissed' });
const URLS = /https:\/\/[^\s<>"'`]+/g;
const TRAILING = /[.,;:!?)\]}]+$/;
const KINDS = new Set(['blob', 'pull']);

/** const tour = new CallAgendaTour({context, words, search}); tour.offer(key, texts); tour.moved(key). */
export class CallAgendaTour {
  static STATES = STATES;

  /** The first GitHub file or pull request link in some texts, parsed, or null. */
  static first(texts, GitHubLinks) {
    if (typeof GitHubLinks?.parse !== 'function') return null;
    for (const text of Array.isArray(texts) ? texts : []) {
      for (const raw of String(text ?? '').match(URLS) ?? []) {
        const link = GitHubLinks.parse(raw.replace(TRAILING, ''));
        if (link && KINDS.has(link.kind)) return link;
      }
    }
    return null;
  }

  /** The pull request a lounge link asked to walk through (?walk=), or null. */
  static walk(search, GitHubLinks) {
    let wanted = null;
    try {
      wanted = new URLSearchParams(String(search ?? '')).get('walk');
    } catch {
      return null;
    }
    const link = wanted && typeof GitHubLinks?.parse === 'function' ? GitHubLinks.parse(wanted) : null;
    return link?.kind === 'pull' ? link : null;
  }

  constructor({ context, words = {}, search = globalThis.location?.search ?? '' }) {
    this.context = context;
    this.words = words;
    this.key = null; // the section the offer is for
    this.dismissed = new Set();
    this.element = CallDom.el('div', 'ocs__links', { attrs: { 'data-call': 'agenda-tour', 'data-state': STATES.NONE } });
    this.wrap = CallDom.el('div', '', { attrs: { 'data-call': 'agenda-tour-wrap' } });
    this.wrap.hidden = true;
    this.wrap.append(this.element);
    const walk = this.on() ? CallAgendaTour.walk(search, context.records?.GitHubLinks) : null;
    if (walk) this.show(null, walk);
  }

  on() {
    return CallGitHub.on(this.context.settings) && typeof this.context.records?.GitHubLinks?.parse === 'function';
  }

  /** This page moved the agenda to `key`: offer the first file or pull request in its texts. */
  offer(key, texts) {
    if (this.key !== key) this.clear();
    if (!this.on() || this.dismissed.has(key)) return;
    const link = CallAgendaTour.first(texts, this.context.records.GitHubLinks);
    if (link) this.show(key, link);
  }

  /** The agenda is now at `key` (on any page): an offer for another section is gone. */
  moved(key) {
    if (this.key !== null && this.key !== key) this.clear();
  }

  show(key, link) {
    this.key = key;
    const label = link.kind === 'pull'
      ? CallModel.format(this.words.tour_pull, { number: link.number })
      : CallModel.format(this.words.tour_file, { path: link.path });
    const open = CallDom.button(label, 'ocs__btn small accent', { hook: 'agenda-tour-open', icon: link.kind === 'pull' ? 'fa-code-pull-request' : 'fa-file-code' });
    const dismiss = CallDom.button(this.words.tour_dismiss, 'ocs__btn small', { hook: 'agenda-tour-dismiss' });
    open.addEventListener('click', async () => {
      this.clear();
      await CallGitHub.open(link.url, this.context);
    });
    dismiss.addEventListener('click', () => {
      if (this.key !== null) this.dismissed.add(this.key);
      this.clear(STATES.DISMISSED);
    });
    this.element.replaceChildren(open, dismiss);
    this.element.dataset.state = STATES.OFFERED;
    this.wrap.hidden = false;
  }

  clear(state = STATES.NONE) {
    this.key = state === STATES.DISMISSED ? this.key : null;
    this.element.replaceChildren();
    this.element.dataset.state = state;
    this.wrap.hidden = true;
  }

  destroy() {
    this.clear();
    this.wrap.remove();
  }
}
