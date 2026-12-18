// Share code, not pixels (data/call_panels/code.yml, aside, both transports). Instead of a screen of
// tiny pixels, a student pastes their code (or picks one of their runners on this site, from the
// runners' own storage) and it goes to the call as text: relay channel code, a second after the last
// keystroke and at most once a second, never past calls.code.max-bytes. Everyone sees it with line
// numbers and the sharer's line marked; a late joiner reads the latest (GET /api/calls/{id}/code);
// the sharer or a moderator stops it. The room TV shows it large (js/display-code.js). Code is text:
// every line goes in with textContent, and nothing ever runs it.
import { CallCodeLink } from './call-code-link.js';
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';

const LANGUAGES = Object.freeze(['java', 'python', 'javascript', 'text']);

/** The Code panel: CallCode.mount(slot, context); CallCode.listing(...) draws code anywhere. */
export class CallCode {
  static MAX_INDENT = 12;
  static QUIET_MS = 1000; // after the last keystroke
  static MIN_GAP_MS = 1000; // between two snapshots (calls.relay.code-per-second)

  /** UTF-8 bytes, as Spring counts calls.code.max-bytes. */
  static bytes(text) {
    return new TextEncoder().encode(String(text)).length;
  }

  /** The line a caret is on (1-based). */
  static lineAt(text, caret) {
    const at = Number.isFinite(caret) ? Math.max(0, Math.min(caret, text.length)) : 0;
    return text.slice(0, at).split('\n').length;
  }

  /**
   * The runners this browser saved on this site: localStorage keys the runners write
   * (<permalink with / as _>_<runner id>), with their code; never the "Add to submission" flags.
   */
  static savedRunners(storage, maxBytes = Infinity) {
    const out = [];
    if (!storage) return out;
    const keys = storage.values instanceof Map ? [...storage.values.keys()] : Array.from({ length: storage.length ?? 0 }, (_, index) => storage.key(index));
    keys.filter((key) => typeof key === 'string' && key.startsWith('_') && key.includes('__') && !/__(submit|dependency[\w-]*)$/.test(key)).sort().forEach((key) => {
      const text = storage.getItem(key);
      if (typeof text !== 'string' || !text.trim() || CallCode.bytes(text) > maxBytes) return;
      const [page, runner] = key.replace(/^_+/, '').split('__');
      out.push({ key, title: `${page.replace(/_+$/, '').split('_').filter(Boolean).join(' ')} · ${runner}`, text });
    });
    return out;
  }

  /**
   * Code as an ordered list from line `first`, the line `now` marked: <ol class="ocs__listing"> of
   * <li><code>, every line as text.
   */
  static listing(lines, { first = 1, now = null, label = '' } = {}) {
    const list = CallDom.el('ol', 'ocs__listing', { attrs: { start: String(first), 'aria-label': label } });
    lines.forEach((text, index) => {
      const item = CallDom.el('li', first + index === now ? 'ocs__listing-line--now' : '');
      if (first + index === now) item.setAttribute('aria-current', 'true');
      CallCode.indent(item, text);
      item.appendChild(CallDom.el('code', '', { text: String(text) }));
      list.appendChild(item);
    });
    return list;
  }

  /**
   * A wrapped line hangs under its own code, not under the line number: the grammar's ocs__listing
   * reads how far the code is indented (tabs count two, as its tab-size, at most twelve).
   */
  static indent(item, text) {
    const width = /^[ \t]*/.exec(String(text))[0].replace(/\t/g, '  ').length;
    if (width) item.style.setProperty('--ocs-listing-indent', String(Math.min(width, CallCode.MAX_INDENT)));
  }

  constructor(slot, context) {
    this.slot = slot;
    this.context = context;
    this.words = context.text ?? {};
    this.room = context.room ?? {};
    this.timers = context.timers ?? globalThis;
    this.now = context.now ?? (() => Date.now());
    this.storage = context.storage ?? globalThis.localStorage;
    this.snapshot = null; // the latest shared code, from anyone
    this.sharing = false; // this page is the sharer
    this.composing = false;
    this.draft = { text: '', language: LANGUAGES[0], title: '', line: 1 };
    this.timer = null;
    this.lastSent = -Infinity;
    this.body = CallDom.el('div', 'ocs__stack');
    this.message = CallDom.el('div', 'ocs__stack');
    const header = CallDom.el('div', 'ocs__card-header');
    header.appendChild(CallDom.el('h3', 'ocs__section-title', { text: this.words.title }));
    slot.replaceChildren(header, this.body, this.message);
    this.stopRelay = context.relay?.on?.('code', (message) => this.heard(message?.data)) ?? null;
    this.linkProblem = null; // code by link: {text, url} when a GitHub file couldn't be shared
    this.unregister = CallCodeLink.register((url) => this.shareLink(url));
    this.draw();
    this.load();
  }

  static mount(slot, context) {
    const panel = new CallCode(slot, context);
    if (context.state?.get) panel.update(context.state);
    return panel;
  }

  maxBytes() {
    return Number(this.context.settings?.value?.('code.max-bytes')) || 16384;
  }

  async load() {
    try {
      this.heard(await this.context.api.request('GET', `/${this.room.id}/code`));
    } catch (error) {
      console.warn('Calls: the shared code could not be read', error);
    }
  }

  // The envelope's code key goes when the share stops or the call ends.
  update(state) {
    if (!state?.section) return;
    if (!state.section('code') && this.snapshot && !this.sharing && this.loaded) this.heard({ stopped: true });
    this.loaded = true;
  }

  heard(data) {
    if (!data) return;
    if (data.stopped) {
      this.snapshot = null;
      this.sharing = false;
    } else if (typeof data.text === 'string') {
      this.snapshot = data;
      if (data.from !== this.context.self?.identity) this.sharing = false;
    }
    this.draw();
  }

  draw() {
    if (this.sharing) this.body.replaceChildren(...this.sharerView());
    else if (this.snapshot) this.body.replaceChildren(...this.viewerView());
    else if (this.composing) this.body.replaceChildren(...this.form());
    else {
      const share = CallDom.button(this.words.share, 'ocs__btn small', { hook: 'code-share', icon: 'fa-code' });
      share.addEventListener('click', () => { this.composing = true; this.draw(); });
      this.body.replaceChildren(CallDom.el('p', 'ocs__text', { text: this.words.idle }), CallDom.links(share));
    }
  }

  // ---- sharing ----

  form() {
    const box = this.editor();
    const runners = CallCode.savedRunners(this.storage, this.maxBytes());
    const parts = [];
    if (runners.length) {
      const field = CallDom.el('label', 'ocs__field');
      field.appendChild(document.createTextNode(this.words.runner_label ?? ''));
      const pick = CallDom.el('select', '', { attrs: { 'data-call': 'code-runner' } });
      pick.appendChild(CallDom.el('option', '', { text: this.words.runner_none, attrs: { value: '' } }));
      runners.forEach((runner) => pick.appendChild(CallDom.el('option', '', { text: runner.title, attrs: { value: runner.key } })));
      pick.addEventListener('change', () => {
        const runner = runners.find((each) => each.key === pick.value);
        if (!runner) return;
        box.value = runner.text;
        this.draft = { ...this.draft, text: runner.text, title: runner.title, line: 1 };
      });
      field.appendChild(pick);
      parts.push(field);
    }
    const language = CallDom.el('label', 'ocs__field');
    language.appendChild(document.createTextNode(this.words.language_label ?? ''));
    const select = CallDom.el('select', '', { attrs: { 'data-call': 'code-language' } });
    LANGUAGES.forEach((key) => select.appendChild(CallDom.el('option', '', { text: this.words.languages?.[key] ?? key, attrs: { value: key } })));
    select.value = this.draft.language;
    select.addEventListener('change', () => { this.draft.language = LANGUAGES.includes(select.value) ? select.value : 'text'; });
    language.appendChild(select);
    const start = CallDom.button(this.words.start, 'ocs__btn small accent', { hook: 'code-start', icon: 'fa-share' });
    start.addEventListener('click', () => this.start());
    return [this.editorField(box), ...parts, language, CallDom.links(start), ...this.linkSource()];
  }

  // ---- code by link (docs/code-together.md) ----

  linkSource() {
    if (this.words.link_label === undefined) return [];
    const field = CallDom.el('label', 'ocs__field');
    const box = CallDom.el('input', 'ocs__input', { attrs: { type: 'url', inputmode: 'url', autocomplete: 'off', spellcheck: 'false', 'data-call': 'code-link' } });
    // The link is kept across redraws (while Spring reads it, and when it can't be shared).
    box.value = this.linkDraft ?? '';
    box.addEventListener('input', () => { this.linkDraft = box.value; });
    field.append(document.createTextNode(this.words.link_label), box);
    const reading = this.linkReading === true;
    const share = CallDom.button(reading ? this.words.link_reading : this.words.link_share, 'ocs__btn small', { hook: 'code-link-share', icon: 'fa-brands fa-github' });
    share.disabled = reading;
    if (reading) share.setAttribute('aria-busy', 'true');
    share.addEventListener('click', () => this.shareLink(box.value));
    const parts = [field, CallDom.links(share)];
    if (this.linkProblem) parts.push(...this.linkProblemParts());
    return parts;
  }

  linkProblemParts() {
    const parts = [CallDom.callout(this.linkProblem.text)];
    if (this.linkProblem.url) {
      parts.push(CallDom.links(CallDom.el('a', 'ocs__btn small', { text: this.words.open_github, attrs: { href: this.linkProblem.url, target: '_blank', rel: 'noopener noreferrer', 'data-call': 'code-open-github' } })));
    }
    return parts;
  }

  async shareLink(raw) {
    if (this.linkReading) return;
    this.linkDraft = String(raw ?? '');
    const link = this.context.records?.GitHubLinks?.parse?.(String(raw ?? '').trim()) ?? null;
    if (!link || link.kind !== 'blob') {
      this.linkProblem = { text: this.context.reasonWords?.('GITHUB_LINK_NOT_ALLOWED') ?? '', url: null };
      this.composing = true;
      this.draw();
      return;
    }
    this.linkProblem = null;
    this.linkReading = true;
    this.draw();
    try {
      const snapshot = CallCodeLink.snapshot(await CallCodeLink.read(link.url, this.context));
      await this.context.relay.send('code', snapshot);
      this.linkReading = false;
      this.linkDraft = '';
      this.composing = false;
      this.sharing = false;
      this.heard({ ...snapshot, from: this.context.self?.identity });
    } catch (error) {
      this.linkReading = false;
      const open = this.context.reason?.(error?.reason)?.action?.id === 'open-on-github';
      this.linkProblem = { text: error?.text ?? this.context.reasonWords?.(error?.reason) ?? '', url: open || /^GITHUB_FILE_/.test(error?.reason ?? '') ? link.url : null };
      this.composing = true;
      this.draw();
    }
  }

  editor() {
    const box = CallDom.el('textarea', '', { attrs: { rows: '10', spellcheck: 'false', autocapitalize: 'off', 'data-call': 'code-text' } });
    box.value = this.draft.text;
    const changed = () => {
      this.draft = { ...this.draft, text: box.value, line: CallCode.lineAt(box.value, box.selectionStart) };
      if (this.sharing) this.later();
    };
    box.addEventListener('input', changed);
    ['keyup', 'click', 'select'].forEach((type) => box.addEventListener(type, () => {
      const line = CallCode.lineAt(box.value, box.selectionStart);
      if (line !== this.draft.line) changed();
    }));
    return box;
  }

  editorField(box) {
    const field = CallDom.el('label', 'ocs__field');
    field.append(document.createTextNode(this.words.paste_label ?? ''), box);
    return field;
  }

  start() {
    if (!this.draft.text.trim()) return;
    if (!this.fits()) return;
    this.sharing = true;
    this.composing = false;
    this.draw();
    this.send();
  }

  fits() {
    if (CallCode.bytes(this.draft.text) <= this.maxBytes()) {
      this.message.replaceChildren();
      return true;
    }
    this.message.replaceChildren(CallDom.callout(CallModel.format(this.words.too_large ?? '', { kb: Math.floor(this.maxBytes() / 1024) })));
    return false;
  }

  // A second after the last keystroke, and never sooner than a second after the last snapshot.
  later() {
    if (this.timer) this.timers.clearTimeout(this.timer);
    const quiet = this.now() + CallCode.QUIET_MS;
    const wait = Math.max(quiet, this.lastSent + CallCode.MIN_GAP_MS) - this.now();
    this.timer = this.timers.setTimeout(() => { this.timer = null; this.send(); }, wait);
  }

  async send() {
    if (!this.sharing || !this.fits()) return;
    this.lastSent = this.now();
    const { language, title, line, text } = this.draft;
    try {
      await this.context.relay.send('code', { language, title, line, text });
    } catch (error) {
      this.message.replaceChildren(CallDom.callout(this.context.reasonWords?.(error?.reason) ?? ''));
    }
  }

  sharerView() {
    const box = this.editor();
    const stop = this.stopButton();
    return [CallDom.el('p', 'ocs__text', { text: this.words.sharing }), this.editorField(box), CallDom.links(stop)];
  }

  // ---- watching ----

  viewerView() {
    const snapshot = this.snapshot;
    const names = new Map((this.context.people?.snapshot?.().people ?? []).map((person) => [person.identity, person.name]));
    const name = names.get(snapshot.from) ?? this.words.someone;
    const lines = snapshot.text.split('\n');
    const first = Math.max(1, Number(snapshot.first) || 1);
    const parts = [
      CallDom.links(CallDom.pill(CallModel.format(this.words.viewing ?? '', { name }), 'good'), ...(snapshot.title ? [CallDom.el('b', '', { text: snapshot.title })] : [])),
      ...this.sourceParts(snapshot.source),
      CallCode.listing(lines, { first, now: Number(snapshot.line) || null, label: snapshot.title || this.words.title || '' }),
      CallDom.el('p', 'ocs__text', { text: this.words.not_run }),
    ];
    if (this.room.canModerate || snapshot.from === this.context.self?.identity) parts.push(CallDom.links(this.stopButton()));
    return parts;
  }

  // Code by link's chip and Open on GitHub at the commit it was read from.
  sourceParts(source) {
    if (!source || this.words.chip === undefined) return [];
    const chip = CallDom.el('p', 'ocs__readout', { attrs: { 'data-call': 'code-source' } });
    chip.appendChild(CallDom.el('code', 'ocs__readout-item', { text: CallCodeLink.chip(source, this.words) }));
    const href = source.permalink ?? CallCodeLink.permalink(source);
    const parts = [chip];
    if (href && /^https:\/\/github\.com\//.test(href)) {
      parts.push(CallDom.links(CallDom.el('a', 'ocs__btn small', { text: this.words.open_github, attrs: { href, target: '_blank', rel: 'noopener noreferrer', 'data-call': 'code-open-github' } })));
    }
    return parts;
  }

  stopButton() {
    const stop = CallDom.button(this.words.stop, 'ocs__btn small', { hook: 'code-stop', icon: 'fa-stop' });
    stop.addEventListener('click', async () => {
      if (this.timer) this.timers.clearTimeout(this.timer);
      this.timer = null;
      try {
        await this.context.api.request('DELETE', `/${this.room.id}/code`);
        this.heard({ stopped: true });
      } catch (error) {
        this.message.replaceChildren(CallDom.callout(this.context.reasonWords?.(error?.reason) ?? ''));
      }
    });
    return stop;
  }

  destroy() {
    if (this.timer) this.timers.clearTimeout(this.timer);
    this.stopRelay?.();
    this.unregister?.();
    this.slot.replaceChildren();
  }
}
