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
    this.busy = new Set(); // hooks of the buttons whose request is out
    this.notice = ''; // "The site is off the TV." after a site stops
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
    const shown = site && typeof site.url === 'string' ? site : null;
    // A site that was showing and isn't now was stopped (here, from another page, or the call's end).
    this.notice = this.site && !shown ? (this.words.stopped ?? '') : shown ? '' : this.notice;
    this.site = shown;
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

  // hook names the button that sent it: it says so (disabled, aria-busy) until Spring answers.
  async send(method, body, hook = null) {
    if (hook && this.busy.has(hook)) return;
    this.message = '';
    if (hook) {
      this.busy.add(hook);
      this.draw();
    }
    try {
      await this.context.api.request(method, `/${this.room.id}/site`, body);
    } catch (error) {
      this.message = this.context.reasonWords?.(error?.reason) ?? '';
    } finally {
      if (hook) this.busy.delete(hook);
    }
    this.draw();
  }

  button(label, hook, icon, { accent = false, busyLabel = null } = {}) {
    const busy = this.busy.has(hook);
    const button = CallDom.button(busy && busyLabel ? busyLabel : label, accent ? 'ocs__btn small accent' : 'ocs__btn small', { hook, icon });
    if (busy) {
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
    }
    return button;
  }

  refuse() {
    this.message = this.context.reasonWords?.('SITE_NOT_ALLOWED') ?? '';
    this.draw();
  }

  draw() {
    const parts = this.site ? this.showing() : this.idle();
    if (this.message) parts.push(CallDom.callout(this.message));
    const at = this.frame ? parts.indexOf(this.frame) : -1;
    if (at < 0 || this.frame.parentNode !== this.body) {
      this.body.replaceChildren(...parts);
      return;
    }
    // A frame taken out and put back loads its site again: the watch frame stays, and the rest goes around it.
    [...this.body.childNodes].forEach((child) => { if (child !== this.frame) child.remove(); });
    parts.slice(0, at).forEach((part) => this.body.insertBefore(part, this.frame));
    parts.slice(at + 1).forEach((part) => this.body.appendChild(part));
  }

  idle() {
    this.frame = null;
    const intro = CallDom.el('p', 'ocs__text', { text: this.words.idle });
    if (!this.mayStart) return [intro, CallDom.el('p', 'ocs__text', { text: this.words.who_starts })];
    const field = CallDom.el('label', 'ocs__field');
    const box = this.box('link', { type: 'url', inputmode: 'url', 'data-call': 'site-link' });
    field.append(document.createTextNode(this.words.link_label ?? ''), box);
    const show = this.button(this.words.show, 'site-show', 'fa-tv', { accent: true, busyLabel: this.words.starting });
    show.addEventListener('click', () => {
      this.drafts.link = box.value;
      const site = SiteRules.shape(box.value);
      if (!site) this.refuse();
      else this.send('PUT', { url: site.url }, 'site-show').then(() => { if (!this.message) this.drafts.link = ''; });
    });
    const parts = [intro, field, CallDom.links(show), CallDom.el('p', 'ocs__text', { text: this.words.hint })];
    if (this.notice) parts.unshift(CallDom.el('p', 'ocs__text', { text: this.notice, attrs: { role: 'status' } }));
    return parts;
  }

  showing() {
    const site = this.site;
    const role = this.words.roles?.[ROLES.has(site.startedBy) ? site.startedBy : 'teacher'] ?? '';
    // A short pill and the site's host on its own line: a pill doesn't wrap, and the aside is narrow.
    const parts = [CallDom.links(CallDom.pill(this.words.live ?? '', 'live')),
      CallDom.el('p', 'ocs__text', { text: CallModel.format(this.words.showing ?? '', { host: String(site.host ?? ''), role }) })];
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
    const reload = this.button(this.words.reload, 'site-reload', 'fa-rotate-right');
    reload.addEventListener('click', () => this.send('PUT', { action: 'reload' }, 'site-reload'));
    const home = this.button(this.words.home, 'site-home', 'fa-house');
    home.addEventListener('click', () => this.send('PUT', { action: 'home' }, 'site-home'));
    const stop = this.button(this.words.stop, 'site-stop', 'fa-stop');
    stop.addEventListener('click', () => this.send('DELETE', undefined, 'site-stop'));
    const field = CallDom.el('label', 'ocs__field');
    const path = this.box('path', { type: 'text', placeholder: '/', 'data-call': 'site-path' });
    field.append(document.createTextNode(this.words.path_label ?? ''), path);
    const go = this.button(this.words.go, 'site-go', 'fa-arrow-right');
    go.addEventListener('click', () => {
      const shown = SiteRules.shape(site.url);
      const next = shown && SiteRules.onSite(shown, path.value.trim(), [shown.host]);
      if (!next || path.value.trim().startsWith('//')) this.refuse();
      else this.send('PUT', { path: next.path }, 'site-go');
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
