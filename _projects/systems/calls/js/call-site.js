// Our site on the TV (data/call_panels/site.yml, docs/code-together.md). A site address goes to Spring (PUT
// /api/calls/{id}/site), which decides whether a TV may frame its host (SiteRules and calls.sites.extra-hosts); the
// page refuses a link with the wrong shape at once (SiteRules.shape). Moderators, the presenter on stage, and
// students when calls.sites.students is on may start one (Spring checks the same). While a site shows, its starter and moderators
// get the remote: Reload, Back to the start, a page on the same site, Stop. Everyone sees the top line and may watch
// along in a sandboxed frame of their own, off until they ask. The room's site section carries it all.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { CallState } from './call-state.js';
import { DisplaySite } from './display-site.js';
import { SiteRules } from './site-rules.js';
import { StageModel } from './stage-model.js';

const ROLES = new Set(['teacher', 'mentor', 'student']);

/** CallSite.mount(slot, context) -> {update(state), destroy()}. */
export class CallSite {
  static mount(slot, context) {
    return new CallSite(slot, context);
  }

  constructor(slot, context) {
    this.slot = slot;
    this.context = context;
    this.words = context.text ?? {};
    this.room = context.room ?? {};
    this.site = null;
    this.presenter = null; // who is on stage now
    this.drafts = { link: '', path: '' }; // what is typed, kept across redraws
    this.watching = false;
    this.frame = null;
    this.message = '';
    this.body = CallDom.el('div', 'ocs__stack');
    const header = CallDom.el('div', 'ocs__card-header');
    header.appendChild(CallDom.el('h3', 'ocs__section-title', { text: this.words.title }));
    slot.replaceChildren(header, this.body);
    this.draw();
  }

  update(state) {
    const site = CallState.sectionOf(state, 'site');
    const presenter = StageModel.onNow(CallState.sectionOf(state, 'stage'))?.identity ?? null;
    // Every room change reaches every panel: only the site or who is on stage redraws this one.
    const seen = JSON.stringify([site, presenter]);
    if (seen === this.seen) return;
    this.seen = seen;
    this.presenter = presenter;
    this.site = site && typeof site.url === 'string' ? site : null;
    if (!this.site) this.watching = false;
    this.draw();
  }

  get mayStart() {
    return Boolean(this.room.canModerate || (this.presenter && this.presenter === this.context.self?.identity)
      || this.context.settings?.value?.('sitesStudents') === true);
  }

  // A text box that keeps what was typed in drafts[name] when the panel redraws.
  box(name, attrs) {
    const input = CallDom.el('input', '', { attrs: { autocomplete: 'off', spellcheck: 'false', ...attrs } });
    input.value = this.drafts[name];
    input.addEventListener('input', () => { this.drafts[name] = input.value; });
    return input;
  }

  get mayWorkRemote() {
    return Boolean(this.site && (this.room.canModerate || this.site.by === this.context.self?.identity));
  }

  async send(method, body) {
    try {
      this.message = '';
      await this.context.api.request(method, `/${this.room.id}/site`, body);
    } catch (error) {
      this.message = this.context.reasonWords?.(error?.reason) ?? '';
    }
    this.draw();
  }

  refuse() {
    this.message = this.context.reasonWords?.('SITE_NOT_ALLOWED') ?? '';
    this.draw();
  }

  draw() {
    const parts = this.site ? this.showing() : this.idle();
    if (this.message) parts.push(CallDom.callout(this.message));
    this.body.replaceChildren(...parts);
  }

  idle() {
    this.frame = null;
    const intro = CallDom.el('p', 'ocs__text', { text: this.words.idle });
    if (!this.mayStart) return [intro, CallDom.el('p', 'ocs__text', { text: this.words.who_starts })];
    const field = CallDom.el('label', 'ocs__field');
    const box = this.box('link', { type: 'url', inputmode: 'url', 'data-call': 'site-link' });
    field.append(document.createTextNode(this.words.link_label ?? ''), box);
    const show = CallDom.button(this.words.show, 'ocs__btn small accent', { hook: 'site-show', icon: 'fa-tv' });
    show.addEventListener('click', () => {
      const site = SiteRules.shape(box.value);
      if (!site) this.refuse();
      else this.send('PUT', { url: site.url }).then(() => { if (!this.message) this.drafts.link = ''; });
    });
    return [intro, field, CallDom.links(show), CallDom.el('p', 'ocs__text', { text: this.words.hint })];
  }

  showing() {
    const site = this.site;
    const role = this.words.roles?.[ROLES.has(site.startedBy) ? site.startedBy : 'teacher'] ?? '';
    const parts = [CallDom.links(CallDom.pill(CallModel.format(this.words.showing ?? '', { host: String(site.host ?? ''), role }), 'live'))];
    if (this.mayWorkRemote) parts.push(...this.remote(site));
    const watch = CallDom.button(this.watching ? this.words.watch_stop : this.words.watch, 'ocs__btn small', { hook: 'site-watch', icon: 'fa-eye' });
    CallDom.setToggle(watch, this.watching);
    watch.addEventListener('click', () => { this.watching = !this.watching; this.draw(); });
    parts.push(CallDom.links(watch));
    if (this.watching) parts.push(this.watchFrame(site));
    else this.frame = null;
    return parts;
  }

  remote(site) {
    const reload = CallDom.button(this.words.reload, 'ocs__btn small', { hook: 'site-reload', icon: 'fa-rotate-right' });
    reload.addEventListener('click', () => this.send('PUT', { action: 'reload' }));
    const home = CallDom.button(this.words.home, 'ocs__btn small', { hook: 'site-home', icon: 'fa-house' });
    home.addEventListener('click', () => this.send('PUT', { action: 'home' }));
    const stop = CallDom.button(this.words.stop, 'ocs__btn small', { hook: 'site-stop', icon: 'fa-stop' });
    stop.addEventListener('click', () => this.send('DELETE'));
    const field = CallDom.el('label', 'ocs__field');
    const path = this.box('path', { type: 'text', placeholder: '/', 'data-call': 'site-path' });
    field.append(document.createTextNode(this.words.path_label ?? ''), path);
    const go = CallDom.button(this.words.go, 'ocs__btn small', { hook: 'site-go', icon: 'fa-arrow-right' });
    go.addEventListener('click', () => {
      const shown = SiteRules.shape(site.url);
      const next = shown && SiteRules.onSite(shown, path.value.trim(), [shown.host]);
      if (!next || path.value.trim().startsWith('//')) this.refuse();
      else this.send('PUT', { path: next.path });
    });
    // The TV says so itself when a site won't load in a frame; this reminds whoever works the remote what to do then.
    return [CallDom.links(reload, home, stop), field, CallDom.links(go), CallDom.el('p', 'ocs__text', { text: this.words.hint })];
  }

  // The same sandbox as the TV's frame; it follows the remote, and a Reload loads it again.
  watchFrame(site) {
    const key = `${site.url}\n${site.seq}`;
    if (this.frame?.dataset?.shown !== key) {
      const frame = CallDom.el('iframe', 'ocs__screen-frame', {
        attrs: { src: site.url, sandbox: DisplaySite.SANDBOX, referrerpolicy: 'no-referrer', allow: '', title: String(site.host ?? ''), loading: 'lazy' },
      });
      frame.dataset.shown = key;
      this.frame = frame;
    }
    return this.frame;
  }

  destroy() {
    this.slot.replaceChildren();
  }
}
