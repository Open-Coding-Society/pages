// The call page's frame: the room's name (an h2: a site-wide Calendar rule hides h1s), its pills
// and the actions in the header row, a line of banners, then the stage beside the aside. The aside
// is Chat | People | Tools once you are in (chat first); in the lobby it is the chat alone. The page
// root carries data-call, the grammar's press scope for calls.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { CallTabs } from './call-tabs.js';

/**
 * new CallView({root, strings, motion}); build({room, purpose, event, baseurl, hasChat}); banner(...);
 * addNotice(node) and dropNotice(node); placeChat(card); inCall(on).
 */
export class CallView {
  constructor({ root, strings, document: page = globalThis.document, motion = null }) {
    this.root = root;
    this.strings = strings;
    this.t = strings.text;
    this.document = page;
    this.motion = motion;
    this.chatCard = null;
    this.calling = false;
    this.banners = new Map(); // kind -> its banner
    this.title = null;
    this.savedTitle = null;
    this.tabs = null;
  }

  /** A page with only a heading and what to say (signed out, calls off, refused). */
  static plain(strings, ...nodes) {
    const page = CallDom.el('section', 'ocs__stack');
    page.append(CallDom.el('h2', 'ocs__section-title ocs__section-title--page', { text: strings.text.page_title }), ...nodes);
    return page;
  }

  build({ room, purpose, event = null, baseurl = '', hasChat }) {
    this.root.setAttribute('data-call', 'page');
    this.hasChat = hasChat;
    this.roomName = CallModel.title(room, this.strings);
    const header = CallDom.el('div', 'ocs__card-header', { attrs: { 'data-call': 'header' } });
    header.appendChild(CallDom.el('h2', 'ocs__section-title ocs__section-title--page', { text: this.roomName }));
    this.actions = CallDom.el('div', 'ocs__links', { attrs: { 'data-call': 'header-actions' } });
    if (purpose.key !== 'meeting') this.actions.appendChild(CallDom.pill(purpose.label));
    // The status pill goes on the page when there is a status and comes off when there isn't: a
    // grammar pill sets its own display, which beats `hidden`, and its dot fills in as it arrives.
    this.pill = CallDom.el('b', 'ocs__status-pill', { attrs: { 'data-call': 'status-pill' } });
    const eventLink = event ? CallDom.crossLink(this.t.back_to_event, `${String(baseurl).replace(/\/+$/, '')}${event}`, 'ocs__btn small', 'event') : null;
    if (eventLink) this.actions.appendChild(eventLink);
    // Other systems' header panels, the view switch, then Join or Leave, last.
    this.headerSlot = CallDom.el('div', 'ocs__links', { attrs: { 'data-call-slot': 'header' } });
    this.switchSlot = CallDom.el('div', 'ocs__links', { attrs: { 'data-call': 'view-switch' } });
    this.joinSlot = CallDom.el('div', 'ocs__links', { attrs: { 'data-call': 'primary' } });
    this.actions.append(this.headerSlot, this.switchSlot, this.joinSlot);
    this.pillBefore = eventLink ?? this.headerSlot;
    header.appendChild(this.actions);
    // The notices line is on the page only while it holds a banner or a callout (addNotice).
    this.notices = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call': 'notices' } });
    this.main = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call': 'main' } });
    // A plain wrapper, so `hidden` holds (a class call's lobby has no aside).
    this.aside = CallDom.el('div', '', { attrs: { 'data-call': 'aside' } });
    const tabs = [
      ...(hasChat ? [{ id: 'chat', label: this.t.chat, hook: 'tab-chat' }] : []),
      { id: 'people', label: this.t.people, hook: 'tab-people' },
      { id: 'tools', label: this.t.tools, hook: 'tab-tools' },
    ];
    this.tabs = new CallTabs({ label: this.t.call_panels, tabs, panels: true, onSelect: (id) => this.onTab?.(id) });
    this.tabs.element.hidden = true; // the lobby shows the chat alone
    this.aside.append(this.tabs.element, this.tabs.panelArea);
    this.split = CallDom.el('div', 'ocs__split ocs__split--aside-end');
    this.split.append(this.main, this.aside);
    this.showAside(hasChat);
    // Everyone else's sound plays from here; it is a plain wrapper, so `hidden` holds.
    this.sink = CallDom.el('div', '', { attrs: { hidden: '', 'data-call': 'sound' } });
    // A plain section, not a stack: the header's margin and the split's collapse into one gap.
    this.page = CallDom.el('section', '');
    this.page.append(header, this.split, this.sink);
    this.root.replaceChildren(this.page);
    return this;
  }

  /** The aside's panel for chat, people or tools (the chat panel shows in the lobby too). */
  panel(id) {
    return this.tabs.panel(id);
  }

  /**
   * The chat beside the call (null when it couldn't open): at the top of the lobby's aside, level
   * with the lobby card, and in the Chat tab once in the call.
   */
  placeChat(card) {
    this.chatCard = card;
    this.homeChat();
  }

  homeChat() {
    if (!this.chatCard || !this.tabs) return;
    const [parent, before] = this.calling ? [this.panel('chat'), null] : [this.aside, this.aside.firstChild];
    if (this.chatCard.parentNode === parent) return;
    // The kit keeps Messages' chat as it was (its scroll, a half-written line) where it can.
    if (this.motion) this.motion.Motion.move(parent, this.chatCard, before);
    else parent.insertBefore(this.chatCard, before);
  }

  /** In the call the aside becomes tabs, chat first; back in the lobby, the chat alone again. */
  inCall(on) {
    if (!this.tabs) return;
    this.calling = on;
    this.tabs.element.hidden = !on;
    this.tabs.panelArea.hidden = !on;
    this.homeChat();
    // A course call has no chat, so its lobby has no aside at all.
    this.showAside(on || this.hasChat);
    const first = this.tabs.buttons.keys().next().value;
    this.tabs.select(on ? (this.tabs.selected ?? first) : first);
    if (!on) this.tabs.panels.forEach((panel, id) => { panel.hidden = id !== 'chat'; });
  }

  /**
   * The status pill: 'live', 'waiting', 'teacher' or null. A header panel that names the teacher
   * (marked data-call-supervision, Mentor Hour's badge) owns that news, so beside it 'teacher' reads
   * as Live; refreshStatus() redraws it once the header's panels are in.
   */
  setStatus(kind) {
    if (!this.pill) return;
    this.statusKind = kind;
    if (kind === 'teacher' && this.headerSlot.querySelector('[data-call-supervision]')) kind = 'live';
    const look = {
      live: ['ocs__status-pill ocs__status-pill--good ocs__status-pill--live', this.t.live],
      waiting: ['ocs__status-pill ocs__status-pill--warn ocs__status-pill--waiting', this.t.waiting_pill],
      teacher: ['ocs__status-pill ocs__status-pill--good ocs__status-pill--live', this.t.teacher_in],
    }[kind];
    if (!look) {
      this.pill.remove();
      return;
    }
    this.pill.className = look[0];
    this.pill.textContent = look[1];
    if (this.pill.parentNode !== this.actions) this.actions.insertBefore(this.pill, this.pillBefore);
  }

  refreshStatus() {
    this.setStatus(this.statusKind ?? null);
  }

  // With no aside the stage takes the whole width, rather than leaving the aside's column empty.
  showAside(on) {
    this.aside.hidden = !on;
    this.split.className = on ? 'ocs__split ocs__split--aside-end' : 'ocs__stack';
  }

  /** "Chat 3": new chat lines while another tab is open. */
  setUnread(count) {
    this.tabs?.setCount('chat', count, CallModel.format(this.t.unread, { count }));
  }

  /**
   * One banner per kind (reconnecting, muted, paused, captions): text, tone, an action and a close.
   * null takes it away; it fades out (Motion.leave) when motion is given.
   */
  banner(kind, options = null, motion = null) {
    if (!this.notices) return null;
    const old = this.banners.get(kind);
    if (old) {
      this.banners.delete(kind);
      old.release();
      if (motion && options === null) motion.Motion.leave(old).then(() => this.dropNotice(old), () => this.dropNotice(old));
      else this.dropNotice(old);
    }
    if (!options) return null;
    const banner = CallDom.banner(options.text, { tone: options.tone ?? null, action: options.action ?? null, close: options.close ?? null, hook: `banner-${kind}` });
    this.banners.set(kind, banner);
    this.addNotice(banner);
    return banner;
  }

  /** Puts a banner or callout in the notices line, which joins the page under the header. */
  addNotice(node) {
    if (!this.notices) return;
    this.notices.appendChild(node);
    if (this.notices.parentNode !== this.page) this.page.insertBefore(this.notices, this.split);
  }

  /** Takes a notice away; the line leaves the page with its last one. */
  dropNotice(node) {
    node.remove();
    if (this.notices && !this.notices.children.length) this.notices.remove();
  }

  /** A background tab's title says you are in a call ("● In a call: CSA"); on return it goes back. */
  liveTitle(on) {
    if (!this.document) return;
    if (on && this.savedTitle === null) {
      this.savedTitle = this.document.title ?? '';
      this.document.title = CallModel.format(this.t.in_call_title, { room: this.roomName });
    } else if (!on && this.savedTitle !== null) {
      this.document.title = this.savedTitle;
      this.savedTitle = null;
    }
  }

  destroy() {
    this.liveTitle(false);
    this.banners.forEach((banner) => banner.release());
    this.banners.clear();
    this.tabs?.destroy();
  }
}
