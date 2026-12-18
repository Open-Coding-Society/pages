// Our site on the TV (data/display_modules/site.yml): the team's site full-bleed in a sandboxed frame (scripts and
// forms, its own origin unless that is the TV's, no referrer, no camera, microphone or other features) under one top
// line, "Live site · nova.github.io · shown by the teacher", the starter as a role. Spring checked the link
// (SiteRules); the TV still frames only http(s) addresses made of safe characters. A frame that hasn't loaded after
// the feed's loadSeconds shows SITE_CANT_FRAME's line for ten seconds and gives the room screen back until Reload
// (a new seq).
import { CallModel } from './call-model.js';

const ROLES = new Set(['teacher', 'mentor', 'student']);
const WEB = /^https?:\/\/[A-Za-z0-9._~:/?#[\]@!$&'()*+,;=%-]+$/;
const NOTICE_MS = 10000;

/** DisplaySite.mount(layer, context) -> {wants(feed), update(feed), destroy()}. */
export class DisplaySite {
  static SANDBOX = 'allow-scripts allow-same-origin allow-forms';
  // A page on the TV's own origin keeps no origin: with it, its scripts could read the TV's display key from
  // storage and reach into the TV page (a same-origin frame can lift its own sandbox).
  static OWN_ORIGIN_SANDBOX = 'allow-scripts allow-forms';

  /** The frame's sandbox for a site, given the TV page's origin. */
  static sandboxFor(url, origin) {
    let own = true;
    try {
      own = Boolean(origin) && new URL(url).origin === origin;
    } catch {
      own = true;
    }
    return own ? DisplaySite.OWN_ORIGIN_SANDBOX : DisplaySite.SANDBOX;
  }

  static siteOf(feed) {
    const site = feed?.sections?.site;
    return site && typeof site.url === 'string' && WEB.test(site.url) ? site : null;
  }

  static mount(layer, context) {
    return new DisplaySite(layer, context);
  }

  constructor(layer, context) {
    this.layer = layer;
    this.words = context.text ?? {};
    this.document = context.document ?? globalThis.document;
    this.timers = context.timers ?? globalThis;
    this.origin = context.origin ?? this.document?.location?.origin ?? null;
    this.root = this.el('div', 'ocs__screen-layer ocs__screen-layer--site');
    this.line = this.el('p', 'ocs__screen-line');
    this.line.setAttribute('data-call', 'site-line');
    this.frame = null;
    this.shown = null; // {url, seq} in the frame
    this.failed = null; // the seq that didn't load
    this.notice = false;
    this.wait = null;
  }

  wants(feed) {
    const site = DisplaySite.siteOf(feed);
    if (!site) return false;
    return this.failed !== site.seq || this.notice;
  }

  update(feed) {
    const site = DisplaySite.siteOf(feed);
    if (!site) {
      this.clear();
      return;
    }
    const role = this.words.roles?.[ROLES.has(site.startedBy) ? site.startedBy : 'teacher'] ?? '';
    this.line.textContent = CallModel.format(this.words.top_line ?? '', { host: String(site.host ?? ''), role });
    if (this.failed === site.seq) {
      this.show([this.line, this.el('p', 'ocs__callout', this.words.cant_frame ?? '')]);
      return;
    }
    this.failed = null;
    if (!this.frame || this.shown?.url !== site.url || this.shown?.seq !== site.seq) this.load(site);
    this.show([this.line, this.frame]);
  }

  load(site) {
    if (this.wait) this.timers.clearTimeout(this.wait);
    const frame = this.el('iframe', 'ocs__screen-frame');
    frame.setAttribute('src', site.url);
    frame.setAttribute('sandbox', DisplaySite.sandboxFor(site.url, this.origin));
    frame.setAttribute('referrerpolicy', 'no-referrer');
    frame.setAttribute('allow', '');
    frame.setAttribute('title', String(site.host ?? ''));
    frame.setAttribute('data-fresh', 'landing');
    let loaded = false;
    frame.addEventListener('load', () => { loaded = true; });
    const seconds = Math.max(1, Number(site.loadSeconds) || 8);
    this.wait = this.timers.setTimeout(() => {
      this.wait = null;
      if (loaded || this.frame !== frame) return;
      this.failed = site.seq;
      this.notice = true;
      this.frame.remove();
      this.frame = null;
      this.shown = null;
      this.show([this.line, this.el('p', 'ocs__callout', this.words.cant_frame ?? '')]);
      this.timers.setTimeout(() => { this.notice = false; }, NOTICE_MS);
    }, seconds * 1000);
    this.frame?.remove();
    this.frame = frame;
    this.shown = { url: site.url, seq: site.seq };
  }

  // Only when what shows changes: the TV gets a feed every few seconds, and a frame taken out and put back
  // loads its site again.
  show(parts) {
    const children = [...this.root.childNodes];
    const same = children.length === parts.length && parts.every((part, index) => children[index] === part);
    if (!same) this.root.replaceChildren(...parts);
    if (this.root.parentNode !== this.layer) this.layer.appendChild(this.root);
  }

  clear() {
    if (this.wait) this.timers.clearTimeout(this.wait);
    this.wait = null;
    this.frame?.remove();
    this.frame = null;
    this.shown = null;
    this.failed = null;
    this.notice = false;
    this.root.remove();
  }

  destroy() {
    this.clear();
  }

  el(tag, className, text = null) {
    const element = this.document.createElement(tag);
    if (className) element.className = className;
    if (text !== null) element.textContent = text;
    return element;
  }
}
