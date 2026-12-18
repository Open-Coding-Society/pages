// Pull request walkthrough (data/call_panels/walkthrough.yml, docs/code-together.md). A pull request link (typed
// here, or opened anywhere in the call through CallGitHub.open) starts it: PUT /api/calls/{id}/walk, and the room's
// walk section is the presenter's place, so everyone (and a late joiner) reads the same hunk at their own size.
// A viewer follows the presenter (Follow is a toggle; their selected line Settles to the presenter's next one),
// can look around with the keys or the buttons, then Back to the presenter. Picking a line keeps the view there, so
// a note being written never moves away. The presenter's place goes to Spring at most once per
// calls.walk.min-interval-ms, the latest one only. Keys never act while someone types, and nothing animates on the
// page whose keys moved it.
// A note on a line goes to the relay's review channel: Spring writes it into the chat as its author and keeps it
// in the room's review section, so every laptop marks the line. Everything from GitHub is text, never HTML.
import { CallDom } from './call-dom.js';
import { CallGitHub } from './call-github.js';
import { CallModel } from './call-model.js';
import { CallState } from './call-state.js';
import { WalkthroughDiff } from './walkthrough-diff.js';
import { WalkthroughModel } from './walkthrough-model.js';
import { WalkthroughReview } from './walkthrough-review.js';

const ROLES = new Set(['teacher', 'mentor', 'student']);
const CHECK_TONES = { success: 'good', failure: 'bad', pending: 'warn' };
const STATE_TONES = { open: 'good', merged: 'good' };
const GITHUB = /^https:\/\/github\.com\//;

/** CallWalkthrough.mount(slot, context) -> {update(state), destroy()}. */
export class CallWalkthrough {
  static mount(slot, context) {
    return new CallWalkthrough(slot, context);
  }

  constructor(slot, context) {
    this.slot = slot;
    this.context = context;
    this.words = context.text ?? {};
    this.room = context.room ?? {};
    this.timers = context.timers ?? globalThis;
    this.now = context.now ?? (() => Date.now());
    this.walk = null; // the room's walk section
    this.walkSha = null; // the walk's headSha when this page last read the pull request
    this.roomNotes = null; // the room's review section
    this.heardNotes = new Map(); // notes the relay brought before the next envelope, by id
    this.pull = null;
    this.model = null;
    this.error = null;
    this.ended = false;
    this.view = null; // a viewer's own place: null while following the presenter
    this.mine = null; // a viewer's selected line
    this.composing = false;
    this.draft = '';
    this.noteState = null; // null | 'posting' | 'posted' | 'failed'
    this.copyBox = null;
    this.copiedText = '';
    this.pending = null;
    this.timer = null;
    this.lastSent = -Infinity;
    this.opening = false; // idle: the link field is open under its button
    this.notice = null; // the new-commits banner, kept over the body so a redraw never drops it in again
    this.noticeLeads = null; // whether the shown banner has Reload in it
    this.body = CallDom.el('div', 'ocs__stack');
    this.header = CallDom.el('div', 'ocs__card-header');
    this.header.appendChild(CallDom.el('h3', 'ocs__section-title', { text: this.words.title }));
    slot.replaceChildren(this.header, this.body);
    this.onKey = (event) => this.key(event);
    globalThis.window?.addEventListener?.('keydown', this.onKey);
    this.stopRelay = context.relay?.on?.('review', (message) => this.heard(message?.data)) ?? null;
    this.unregister = CallGitHub.register('pull', (link) => this.present({ url: link.url }));
    this.draw();
  }

  get identity() {
    return this.context.self?.identity ?? null;
  }

  get presenting() {
    return WalkthroughModel.presenting(this.walk, this.identity);
  }

  update(state) {
    const walk = CallState.sectionOf(state, 'walk');
    const roomNotes = CallState.sectionOf(state, 'review');
    // Every room change reaches every panel: only a change to the walk or its notes redraws this one.
    const seen = JSON.stringify([walk, roomNotes]);
    if (seen === this.seen) return;
    this.seen = seen;
    this.roomNotes = roomNotes;
    this.apply(walk);
  }

  apply(walk) {
    if (!walk || typeof walk.url !== 'string') {
      if (this.walk) this.ended = true;
      this.walk = null;
      this.draw();
      return;
    }
    const fresh = !WalkthroughModel.sameWalk(this.walk, walk);
    const before = !fresh && this.view === null && !this.presenting ? this.selectedBox() : null;
    // A reload moved the walk to newer commits: read the pull request again (a move never changes headSha).
    const reloaded = !fresh && typeof walk.headSha === 'string' && walk.headSha !== this.walkSha;
    this.walk = walk;
    this.walkSha = walk.headSha ?? null;
    this.ended = false;
    if (fresh) {
      Object.assign(this, { pull: null, model: null, error: null, view: null, mine: null, composing: false, copyBox: null, copiedText: '' });
      this.heardNotes.clear();
      this.load(walk.url);
    } else if (reloaded) this.load(walk.url);
    if (this.mine && !this.shownLine(this.mine)) this.mine = null;
    this.draw();
    if (before !== null) this.settle(before);
  }

  // ---- the follower's Settle (MOTION-DIRECTION: 300ms, $ease-settle, translate and scale only) ----
  // The highlight travels, never the code: a selected line's accent edge and tint are its ::before (diffs grammar),
  // so only that layer moves, from the last line's place and height to this one's. A browser that can't animate a
  // ::before shows the new line at once.

  selectedBox() {
    const row = this.body.querySelector('.ocs__diff-line--selected');
    if (!row) return null;
    const { top, height } = row.getBoundingClientRect();
    return { top, height };
  }

  static canMoveHighlight() {
    const Effect = globalThis.KeyframeEffect;
    return typeof Effect === 'function' && 'pseudoElement' in Effect.prototype;
  }

  settle(before) {
    const Motion = this.context.motion?.Motion;
    if (Motion?.reduced || Motion?.tier === 'lite' || !CallWalkthrough.canMoveHighlight()) return;
    const row = this.body.querySelector('.ocs__diff-line--selected');
    if (!row || typeof row.animate !== 'function') return;
    const now = row.getBoundingClientRect();
    const moved = Math.round(before.top - now.top);
    if (!moved) return;
    const scale = before.height > 0 && now.height > 0 ? Math.round((before.height / now.height) * 1000) / 1000 : 1;
    row.animate([{ translate: `0px ${moved}px`, scale: `1 ${scale}` }, { translate: '0px 0px', scale: '1 1' }],
      { duration: 300, easing: Motion?.easing?.('settle') ?? 'ease-out', pseudoElement: '::before' });
  }

  async load(url) {
    try {
      const pull = await CallGitHub.get('/pull', { call: this.room.id, url }, this.context);
      if (this.walk?.url !== url) return;
      this.pull = pull;
      this.model = new WalkthroughModel(pull);
    } catch (error) {
      if (this.walk?.url !== url) return;
      this.error = error;
    }
    this.draw();
  }

  // ---- moving ----

  place() {
    if (!this.model) return null;
    if (this.view) return this.model.place(this.view);
    return this.model.place(this.walk ?? {});
  }

  selectedLine() {
    const place = this.place();
    if (!place) return null;
    if (this.presenting) return place.line;
    return this.mine ?? place.line;
  }

  shownLine(key) {
    const place = this.place();
    const hunk = place && this.model?.file(place.file)?.hunks[place.hunk];
    return Boolean(hunk?.lines.some((line) => line.key === key));
  }

  key(event) {
    if (!this.model || !this.walk) return;
    const action = WalkthroughModel.keyAction(event);
    if (!action) return;
    event.preventDefault?.();
    this.go(this.model.step(this.place(), ...action));
  }

  go(place) {
    this.composing = false;
    if (this.presenting) {
      this.walk = { ...this.walk, file: place.file, hunk: place.hunk, line: place.line };
      this.queue(place);
    } else {
      this.view = place;
      this.mine = null;
    }
    this.draw();
  }

  select(key) {
    const place = this.place();
    this.composing = false;
    this.noteState = null;
    if (this.presenting) this.go({ ...place, line: key });
    else {
      this.view = { file: place.file, hunk: place.hunk, line: null };
      this.mine = key;
      this.draw();
    }
  }

  back() {
    this.view = null;
    this.mine = null;
    this.draw();
  }

  // Follow off keeps the view (and its line) where it is; on goes back to the presenter.
  toggleFollow() {
    if (this.view) {
      this.back();
      return;
    }
    const place = this.place();
    this.view = { file: place.file, hunk: place.hunk, line: null };
    this.mine = place.line ?? null;
    this.draw();
  }

  interval() {
    return Number(this.context.settings?.value?.('walk.min-interval-ms')) || 300;
  }

  // The latest place goes as soon as the interval allows; places in between are dropped.
  queue(place) {
    this.pending = place;
    if (this.timer) return;
    const wait = this.lastSent + this.interval() - this.now();
    if (wait <= 0) this.send();
    else this.timer = this.timers.setTimeout(() => { this.timer = null; this.send(); }, wait);
  }

  send() {
    const place = this.pending;
    this.pending = null;
    if (!place || !this.walk) return;
    this.lastSent = this.now();
    const body = { url: this.walk.url, file: place.file, hunk: place.hunk, ...(place.line ? { line: place.line } : {}) };
    this.request('PUT', body).then((walk) => { if (walk && this.walk && walk.url === this.walk.url) this.walk = { ...this.walk, seq: walk.seq, presenter: walk.presenter, role: walk.role }; });
  }

  /** Starts or takes over the walkthrough: this page presents. */
  async present(body) {
    const walk = await this.request('PUT', body);
    if (walk) this.apply(walk);
  }

  async request(method, body) {
    try {
      this.error = null;
      return await this.context.api.request(method, `/${this.room.id}/walk`, body);
    } catch (error) {
      this.error = { text: this.context.reasonWords?.(error?.reason) ?? '' };
      this.draw();
      return null;
    }
  }

  // ---- notes ----

  heard(note) {
    if (!note || !Number.isInteger(note.id) || typeof note.path !== 'string' || !WalkthroughDiff.notable(note.line) || typeof note.text !== 'string') return;
    this.heardNotes.set(note.id, note);
    this.draw();
  }

  notes() {
    if (!this.pull) return [];
    const byId = new Map(WalkthroughModel.notesOf(this.roomNotes, this.pull.url).map((note) => [note.id, note]));
    this.heardNotes.forEach((note, id) => { if (!byId.has(id)) byId.set(id, note); });
    return [...byId.values()].sort((a, b) => a.id - b.id);
  }

  async post(text) {
    const place = this.place();
    const line = this.selectedLine();
    const words = text.trim();
    if (!words || !place || !WalkthroughDiff.notable(line)) return;
    this.noteState = 'posting';
    this.draw();
    try {
      await this.context.relay.send('review', { path: place.file, line, text: words });
      this.noteState = 'posted';
      this.draft = '';
      this.composing = false;
    } catch (error) {
      this.noteState = 'failed';
    }
    this.draw();
  }

  async copy() {
    const notes = this.notes();
    const markdown = WalkthroughReview.markdown(this.pull, notes);
    if (!markdown) return;
    try {
      await (this.context.clipboard ?? globalThis.navigator?.clipboard).writeText(markdown);
      this.copyBox = null;
      this.copiedText = notes.length === 1 ? this.words.copied_one : CallModel.format(this.words.copied ?? '', { count: notes.length });
    } catch (error) {
      this.copyBox = markdown;
      this.copiedText = '';
    }
    this.draw();
  }

  // ---- drawing ----

  // Redraws keep the focused control (and a note's caret) where it was, so a move from the presenter never takes
  // the keyboard or the typing away.
  draw() {
    const active = this.body.ownerDocument?.activeElement;
    const hook = active && active !== this.body && this.body.contains?.(active) ? active.getAttribute?.('data-call') : null;
    const range = hook && typeof active.selectionStart === 'number' ? [active.selectionStart, active.selectionEnd] : null;
    this.render();
    if (hook) this.refocus(hook, active, range);
  }

  refocus(hook, before, range) {
    const line = before.closest?.('[data-line]')?.getAttribute('data-line') ?? null;
    const same = [...this.body.querySelectorAll(`[data-call="${hook}"]`)];
    const target = same.find((each) => (each.closest?.('[data-line]')?.getAttribute('data-line') ?? null) === line) ?? (same.length === 1 ? same[0] : null);
    if (!target) return;
    target.focus?.({ preventScroll: true });
    if (range && typeof target.setSelectionRange === 'function') target.setSelectionRange(...range);
  }

  render() {
    // Idle, the panel is one button over the stage: a section heading over it would take more room than it does.
    // Out of the page rather than hidden, since the grammar's display rules beat the hidden attribute.
    const heading = Boolean(this.walk) || Boolean(this.ended && this.pull);
    if (!heading) this.header.remove();
    else if (this.header.parentNode !== this.slot && this.body.parentNode === this.slot) this.slot.insertBefore(this.header, this.body);
    if (this.walk) this.opening = false;
    this.showNotice();
    if (this.walk && this.error && !this.pull) this.body.replaceChildren(...this.failed());
    else if (this.walk && !this.model) this.body.replaceChildren(CallDom.el('p', 'ocs__text', { text: this.words.loading, attrs: { 'aria-busy': 'true' } }));
    else if (this.walk) this.body.replaceChildren(...this.live());
    else if (this.ended && this.pull) this.body.replaceChildren(...this.endedView());
    else this.body.replaceChildren(...this.idle());
  }

  // Idle: one button that opens the link field (aria-expanded); a pull request link opened anywhere in the call
  // starts a walkthrough without it (CallGitHub's opener).
  idle() {
    const open = CallDom.button(this.words.open, 'ocs__btn small', { hook: 'walk-open', icon: 'fa-code-pull-request' });
    open.setAttribute('aria-expanded', String(this.opening));
    open.addEventListener('click', () => {
      this.opening = !this.opening;
      this.error = null;
      this.draw();
    });
    if (!this.opening) return [CallDom.links(open)];
    const help = `walk-link-help-${this.room.id ?? 'call'}`;
    const field = CallDom.el('label', 'ocs__field');
    const box = CallDom.el('input', 'ocs__input', {
      attrs: { type: 'url', inputmode: 'url', autocomplete: 'off', spellcheck: 'false', 'aria-describedby': help, 'data-call': 'walk-link' },
    });
    field.append(document.createTextNode(this.words.link_label ?? ''), box, CallDom.el('small', '', { text: this.words.idle, attrs: { id: help } }));
    const start = CallDom.button(this.words.start, 'ocs__btn small accent', { hook: 'walk-start', icon: 'fa-play' });
    start.addEventListener('click', () => this.start(box.value));
    const cancel = CallDom.button(this.words.cancel, 'ocs__btn small', { hook: 'walk-cancel', icon: 'fa-xmark' });
    cancel.addEventListener('click', () => {
      this.opening = false;
      this.error = null;
      this.draw();
    });
    const parts = [CallDom.links(open), field, CallDom.links(start, cancel)];
    if (this.error?.text) parts.push(CallDom.callout(this.error.text));
    return parts;
  }

  start(raw) {
    const link = this.context.records?.GitHubLinks?.parse?.(String(raw ?? '').trim()) ?? null;
    if (!link || link.kind !== 'pull') {
      this.error = { text: this.context.reasonWords?.('GITHUB_LINK_NOT_ALLOWED') ?? '' };
      this.draw();
      return;
    }
    this.present({ url: link.url });
  }

  failed() {
    const retry = CallDom.button(this.words.retry, 'ocs__btn small', { hook: 'walk-retry', icon: 'fa-rotate-right' });
    retry.addEventListener('click', () => { this.error = null; this.draw(); this.load(this.walk.url); });
    return [CallDom.callout(this.error.text ?? ''), CallDom.links(retry, ...this.leaveButtons())];
  }

  // The pull request this page read has commits the room's walk doesn't (GitHub moved since it was opened).
  newCommits() {
    const [read, walked] = [this.pull?.headSha, this.walk?.headSha];
    return typeof read === 'string' && typeof walked === 'string' && read !== walked;
  }

  // News about now, so one ocs__banner line: Reload in it for whoever leads the walkthrough, words only for everyone
  // else. It sits over the body, which redraws on every step: a banner put back in would drop in again each time.
  showNotice() {
    const shown = Boolean(this.walk && this.model && this.newCommits());
    const leads = this.presenting || Boolean(this.room.canModerate);
    if (this.notice && (!shown || leads !== this.noticeLeads)) {
      this.notice.release?.();
      this.notice.remove();
      this.notice = null;
    }
    if (!shown) return;
    if (!this.notice) {
      this.notice = CallDom.banner(leads ? this.words.new_commits ?? '' : this.words.new_commits_follower ?? '', {
        action: leads ? { label: this.words.reload, hook: 'walk-reload', run: () => this.reload() } : null,
      });
      this.noticeLeads = leads;
    }
    if (this.notice.parentNode !== this.slot || this.notice.nextSibling !== this.body) this.slot.insertBefore(this.notice, this.body);
  }

  // From wherever the room is now.
  reload() {
    const place = this.place();
    this.present({ url: this.walk.url, file: place.file, hunk: place.hunk, reload: true });
  }

  live() {
    const place = this.place();
    const file = this.model.file(place.file);
    const parts = [this.controls(place)];
    // The grammar lays the parts out by the walkthrough's own width (a container), not the window's.
    const box = CallDom.el('div', 'ocs__walk');
    const grid = CallDom.el('div', 'ocs__walk-layout');
    grid.append(this.summary(), this.fileList(place), this.diff(file, place), this.notesColumn(place));
    box.appendChild(grid);
    parts.push(box);
    if (this.error?.text) parts.push(CallDom.callout(this.error.text));
    return parts;
  }

  summary() {
    const pull = this.pull;
    const box = CallDom.el('div', 'ocs__walk-summary ocs__stack');
    box.appendChild(CallDom.el('p', 'ocs__walk-title', { text: `#${pull.number} ${pull.title}` }));
    const state = pull.merged ? 'merged' : pull.draft ? 'draft' : pull.state;
    const checks = pull.checks ?? {};
    const failing = Array.isArray(checks.failing) ? checks.failing : [];
    const checkWords = CallModel.format(this.words.checks?.[checks.state] ?? this.words.checks?.unknown ?? '', { count: failing.length });
    const pills = CallDom.links(CallDom.pill(this.words.state?.[state] ?? '', STATE_TONES[state] ?? 'neutral'),
      CallDom.pill(checkWords, CHECK_TONES[checks.state] ?? 'neutral'));
    box.appendChild(pills);
    if (failing.length) box.appendChild(CallDom.el('p', 'ocs__text', { text: CallModel.format(this.words.failing ?? '', { names: failing.join(', ') }) }));
    const role = ROLES.has(this.walk.role) ? this.walk.role : 'student';
    box.appendChild(CallDom.el('p', 'ocs__text', {
      text: this.presenting ? this.words.presenting : CallModel.format(this.words.presented_by ?? '', { role: this.words.roles?.[role] ?? '' }),
    }));
    return box;
  }

  controls(place) {
    const at = this.model.files.findIndex((each) => each.path === place.file);
    const hunks = Math.max(1, this.model.file(place.file)?.hunks.length ?? 0);
    const step = (label, icon, hook, kind, delta) => {
      const button = CallDom.button(label, 'ocs__btn small', { hook, icon });
      button.addEventListener('click', () => this.go(this.model.step(this.place(), kind, delta)));
      return button;
    };
    const row = CallDom.links(
      step(this.words.previous_file, 'fa-angles-left', 'walk-previous-file', 'file', -1),
      step(this.words.previous_hunk, 'fa-angle-left', 'walk-previous-hunk', 'hunk', -1),
      CallDom.el('b', 'ocs__readout-item', { text: CallModel.format(this.words.hunk_of ?? '', { hunk: place.hunk + 1, hunks }) }),
      step(this.words.next_hunk, 'fa-angle-right', 'walk-next-hunk', 'hunk', 1),
      step(this.words.next_file, 'fa-angles-right', 'walk-next-file', 'file', 1),
    );
    if (at < 0) return row;
    if (!this.presenting) {
      const follow = CallDom.button(this.words.follow, 'ocs__btn small', { hook: 'walk-follow', icon: 'fa-person-walking-arrow-right' });
      CallDom.setToggle(follow, this.view === null);
      follow.addEventListener('click', () => this.toggleFollow());
      row.appendChild(follow);
    }
    if (!this.presenting && this.view) {
      const back = CallDom.button(this.words.back, 'ocs__btn small accent', { hook: 'walk-back', icon: 'fa-person-chalkboard' });
      back.addEventListener('click', () => this.back());
      row.appendChild(back);
    }
    if (!this.presenting && this.room.canModerate) {
      const take = CallDom.button(this.words.take_over, 'ocs__btn small', { hook: 'walk-take-over', icon: 'fa-hand' });
      take.addEventListener('click', () => this.present({ url: this.walk.url, file: place.file, hunk: place.hunk }));
      row.appendChild(take);
    }
    row.append(...this.leaveButtons());
    return row;
  }

  leaveButtons() {
    if (!this.walk || (!this.presenting && !this.room.canModerate)) return [];
    const end = CallDom.button(this.words.end, 'ocs__btn small', { hook: 'walk-end', icon: 'fa-stop' });
    end.addEventListener('click', async () => {
      if (this.timer) this.timers.clearTimeout(this.timer);
      this.timer = null;
      this.pending = null;
      await this.request('DELETE');
    });
    return [end];
  }

  fileList(place) {
    const nav = CallDom.el('nav', 'ocs__walk-files', { attrs: { 'aria-label': this.words.file_picker ?? '' } });
    const picker = CallDom.el('select', 'ocs__input ocs__walk-picker', { attrs: { 'data-call': 'walk-file-picker', 'aria-label': this.words.file_picker ?? '' } });
    const tree = CallDom.el('ul', '');
    this.model.files.forEach((file) => {
      const figures = `+${Number(file.additions) || 0} −${Number(file.deletions) || 0}`;
      picker.appendChild(CallDom.el('option', '', { text: `${file.path} ${figures}`, attrs: { value: file.path } }));
      const item = CallDom.el('li', '');
      const button = CallDom.el('button', 'ocs__walk-file', { attrs: { type: 'button', 'data-call': 'walk-file', ...(file.path === place.file ? { 'aria-current': 'true' } : {}) } });
      button.append(CallDom.el('code', '', { text: file.path }), CallDom.el('small', '', { text: ` ${this.words.status?.[file.status] ?? ''} ${figures}` }));
      button.addEventListener('click', () => this.go({ file: file.path, hunk: 0, line: null }));
      item.appendChild(button);
      tree.appendChild(item);
    });
    picker.value = place.file;
    picker.addEventListener('change', () => this.go({ file: picker.value, hunk: 0, line: null }));
    nav.append(picker, tree);
    if (Number(this.pull.moreFiles) > 0) nav.appendChild(CallDom.el('p', 'ocs__text', { text: CallModel.format(this.words.more_files ?? '', { count: this.pull.moreFiles }) }));
    return nav;
  }

  diff(file, place) {
    const box = CallDom.el('div', 'ocs__walk-diff');
    box.appendChild(CallDom.el('p', 'ocs__walk-path', { text: file?.path ?? '' }));
    if (file?.previousPath) box.appendChild(CallDom.el('p', 'ocs__text', { text: CallModel.format(this.words.renamed_from ?? '', { path: file.previousPath }) }));
    const why = WalkthroughDiff.why(file);
    const hunk = file?.hunks[place.hunk];
    if (hunk) {
      const notes = this.notes();
      const selected = this.selectedLine();
      const list = CallDom.el('ol', 'ocs__diff', { attrs: { 'aria-label': file.path } });
      list.appendChild(CallDom.el('li', 'ocs__diff-hunk', { text: hunk.header }));
      hunk.lines.forEach((line) => {
        list.appendChild(this.row(file.path, line, selected, notes));
        list.append(...this.notesUnder(file.path, line, notes));
      });
      box.appendChild(list);
      box.append(...this.noteArea(place, selected));
    }
    if (why) box.appendChild(CallDom.callout(this.words[why] ?? ''));
    return box;
  }

  row(path, line, selected, notes) {
    const item = CallDom.el('li', `ocs__diff-line ocs__diff-line--${line.kind}${line.key === selected ? ' ocs__diff-line--selected' : ''}`, { attrs: { 'data-line': line.key } });
    const label = CallModel.format(line.kind === 'removed' ? this.words.select_removed ?? '' : this.words.select_line ?? '', { line: line.kind === 'removed' ? line.old : line.new });
    // Both numbers are one button, so an added line (no old number) is as easy to pick as any other.
    const pick = CallDom.el('button', 'ocs__diff-numbers', { attrs: { type: 'button', 'data-call': 'walk-line', 'aria-label': label, 'aria-pressed': line.key === selected ? 'true' : 'false' } });
    pick.append(CallDom.el('small', 'ocs__diff-number', { text: line.old === null ? '' : String(line.old) }),
      CallDom.el('small', 'ocs__diff-number', { text: line.new === null ? '' : String(line.new) }));
    pick.addEventListener('click', () => this.select(line.key));
    item.append(pick, CallDom.el('b', 'ocs__diff-sign', { text: line.kind === 'removed' ? '−' : line.sign, attrs: { 'aria-hidden': 'true' } }));
    const here = WalkthroughModel.notesAt(notes, path, line.key);
    if (here.length) item.appendChild(CallDom.el('small', 'ocs__diff-note', { text: String(here.length), attrs: { title: here.map((note) => note.text).join('\n') } }));
    // The indent is padding, so a long first word starts on its line when a narrow walkthrough wraps it.
    const { indent, code } = WalkthroughDiff.split(line.text);
    if (indent > 0) item.style.setProperty('--ocs-diff-indent', String(Math.min(indent, WalkthroughDiff.MAX_INDENT)));
    item.appendChild(CallDom.el('code', 'ocs__diff-code', { text: code }));
    return item;
  }

  // A line's notes under it, for the narrow layout (the grammar shows them where the notes column doesn't fit).
  notesUnder(path, line, notes) {
    return WalkthroughModel.notesAt(notes, path, line.key).map((note) => {
      const role = ROLES.has(note.role) ? note.role : 'student';
      const item = CallDom.el('li', 'ocs__diff-line ocs__diff-line--note', { attrs: { 'data-note-for': line.key } });
      item.append(CallDom.el('small', '', { text: CallModel.format(this.words.note_by ?? '', { role: this.words.roles?.[role] ?? '' }) }),
        document.createTextNode(` ${note.text}`));
      return item;
    });
  }

  noteArea(place, selected) {
    if (!selected) return [];
    if (!WalkthroughDiff.notable(selected)) return [CallDom.el('p', 'ocs__text', { text: this.words.removed_no_note })];
    const number = Number(selected.slice(1));
    if (!this.composing) {
      const note = CallDom.button(this.words.note, 'ocs__btn small', { hook: 'walk-note', icon: 'fa-comment' });
      note.addEventListener('click', () => { this.composing = true; this.noteState = null; this.draw(); });
      const parts = [CallDom.links(note)];
      if (this.noteState === 'posted') parts.push(CallDom.el('p', 'ocs__text', { text: this.words.posted, attrs: { role: 'status' } }));
      return parts;
    }
    const field = CallDom.el('label', 'ocs__field');
    const box = CallDom.el('textarea', 'ocs__input', { attrs: { rows: '3', maxlength: '280', 'data-call': 'walk-note-text' } });
    box.value = this.draft;
    box.addEventListener('input', () => { this.draft = box.value; });
    field.append(document.createTextNode(CallModel.format(this.words.note_label ?? '', { line: number })), box);
    const post = CallDom.button(this.noteState === 'posting' ? this.words.posting : this.words.post, 'ocs__btn small accent', { hook: 'walk-note-post', icon: 'fa-paper-plane' });
    post.disabled = this.noteState === 'posting';
    post.addEventListener('click', () => this.post(box.value));
    const cancel = CallDom.button(this.words.cancel, 'ocs__btn small', { hook: 'walk-note-cancel' });
    cancel.addEventListener('click', () => { this.composing = false; this.draw(); });
    const parts = [field, CallDom.links(post, cancel)];
    if (this.noteState === 'failed') parts.push(CallDom.callout(this.words.post_failed));
    return parts;
  }

  notesColumn() {
    const column = CallDom.el('div', 'ocs__walk-notes', { attrs: { 'data-call': 'walk-notes' } });
    column.appendChild(CallDom.el('h4', 'ocs__section-title', { text: this.words.notes }));
    column.append(...this.notesList(), ...this.copyParts());
    return column;
  }

  notesList() {
    const notes = this.notes();
    if (!notes.length) return [CallDom.el('p', 'ocs__text', { text: this.words.no_notes })];
    const list = CallDom.el('ul', '');
    notes.forEach((note) => {
      const item = CallDom.el('li', '');
      const role = ROLES.has(note.role) ? note.role : 'student';
      const go = CallDom.el('button', 'ocs__walk-file', { attrs: { type: 'button', 'data-call': 'walk-note-line' } });
      go.append(CallDom.el('code', '', { text: CallModel.format(this.words.note_on ?? '', { path: note.path, line: note.line.slice(1) }) }),
        CallDom.el('small', '', { text: ` ${CallModel.format(this.words.note_by ?? '', { role: this.words.roles?.[role] ?? '' })}` }));
      go.addEventListener('click', () => this.jump(note));
      item.append(go, CallDom.el('p', 'ocs__text', { text: note.text }));
      list.appendChild(item);
    });
    return [list];
  }

  jump(note) {
    const located = WalkthroughDiff.locate(this.model?.file(note.path)?.hunks ?? [], note.line);
    if (!located) return;
    if (this.presenting) this.go({ file: note.path, hunk: located.hunk, line: note.line });
    else {
      this.view = { file: note.path, hunk: located.hunk, line: null };
      this.mine = note.line;
      this.draw();
    }
  }

  copyParts() {
    const parts = [];
    const links = [];
    if (this.notes().length) {
      const copy = CallDom.button(this.words.copy, 'ocs__btn small', { hook: 'walk-copy', icon: 'fa-copy' });
      copy.addEventListener('click', () => this.copy());
      links.push(copy);
    }
    if (this.pull && GITHUB.test(this.pull.url)) {
      const open = CallDom.el('a', 'ocs__btn small', { text: this.words.open_pr, attrs: { href: `${this.pull.url}/files`, target: '_blank', rel: 'noopener noreferrer', 'data-call': 'walk-open' } });
      links.push(open);
    }
    if (links.length) parts.push(CallDom.links(...links));
    parts.push(CallDom.el('p', 'ocs__text', { text: this.copiedText, attrs: { 'aria-live': 'polite', 'data-call': 'walk-copied' } }));
    if (this.copyBox) {
      const field = CallDom.el('label', 'ocs__field');
      const box = CallDom.el('textarea', '', { attrs: { rows: '8', readonly: '', 'data-call': 'walk-copy-box' } });
      box.value = this.copyBox;
      field.append(document.createTextNode(this.words.copy_fallback ?? ''), box);
      parts.push(field);
      this.timers.setTimeout?.(() => box.select?.(), 0);
    }
    return parts;
  }

  endedView() {
    const again = CallDom.button(this.words.start_another, 'ocs__btn small', { hook: 'walk-again', icon: 'fa-code-pull-request' });
    again.addEventListener('click', () => { this.ended = false; this.pull = null; this.model = null; this.draw(); });
    return [CallDom.el('p', 'ocs__walk-title', { text: `#${this.pull.number} ${this.pull.title}` }),
      CallDom.el('p', 'ocs__text', { text: this.words.ended, attrs: { role: 'status' } }), ...this.copyParts(), CallDom.links(again)];
  }

  destroy() {
    if (this.timer) this.timers.clearTimeout(this.timer);
    globalThis.window?.removeEventListener?.('keydown', this.onKey);
    this.stopRelay?.();
    this.unregister?.();
    this.notice?.release?.();
    this.slot.replaceChildren();
  }
}
