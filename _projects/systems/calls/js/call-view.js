// The call page's frame: the room's name (an h2: a site-wide Calendar rule hides h1s), its pills
// and the actions in the header row, a line of banners, then the stage beside the aside. The aside
// is Chat | People | Tools once you are in (chat first); in the lobby it is the chat alone. The page
// root carries data-call, the grammar's press scope for calls.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { CallTabs } from './call-tabs.js';

/** new CallView({root, strings}); build({room, purpose, event, baseurl, hasChat}); banner(...). */
export class CallView {
  constructor({ root, strings, document: page = globalThis.document }) {
    this.root = root;
    this.strings = strings;
    this.t = strings.text;
    this.document = page;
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
    const page = CallDom.el('section', 'ocs__stack');
    page.append(header, this.notices, this.split, this.sink);
    this.root.replaceChildren(page);
    return this;
  }

  /** The aside's panel for chat, people or tools (the chat panel shows in the lobby too). */
  panel(id) {
    return this.tabs.panel(id);
  }

  /** In the call the aside becomes tabs, chat first; back in the lobby, the chat alone again. */
  inCall(on) {
    if (!this.tabs) return;
    this.tabs.element.hidden = !on;
    // A course call has no chat, so its lobby has no aside at all.
    this.showAside(on || this.hasChat);
    const first = this.tabs.buttons.keys().next().value;
    this.tabs.select(on ? (this.tabs.selected ?? first) : first);
    if (!on) this.tabs.panels.forEach((panel, id) => { panel.hidden = id !== 'chat'; });
  }

  /** The status pill: 'live', 'waiting', 'teacher' or null. */
  setStatus(kind) {
    if (!this.pill) return;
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
      if (motion && options === null) motion.Motion.leave(old).then(() => old.remove(), () => old.remove());
      else old.remove();
    }
    if (!options) return null;
    const banner = CallDom.banner(options.text, { tone: options.tone ?? null, action: options.action ?? null, close: options.close ?? null, hook: `banner-${kind}` });
    this.banners.set(kind, banner);
    this.notices.appendChild(banner);
    return banner;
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
