import { LazySection } from './lazy-section.js';
import { SharedReads } from './shared-reads.js';
import { CapstoneTeamChat } from './team-chat.js';
import { TeamRecords } from './team-records.js';
import { TeamRoomSections } from './team-room-sections.js';
import { TeamTimeline } from './team-timeline.js';

// The capstone Team Room (_includes/team-room.html): one place for a team's call, plans and records,
// above the team chat on the project page. It shows only when the team chat does (its rules, in
// team-chat-access.js, decide; CapstoneTeamChat.shown says what they decided), so it asks Spring
// nothing for anyone else.
//
// The sections come from every system's data/team_room_sections/<id>.yml (team-room-sections.js).
// On a laptop each one is a band, in order; below 768px the band sections stay bands and the tab
// sections (Chat first) are ocs__tabs. A section is a class with static mount(slot, context) that
// gives { update(state), destroy() }; the room hands every section the same state:
//   records  null while loading, false when the read failed, else a TeamRecords
//   live     undefined until Spring answers, false when it couldn't (until it does), null when no
//            call is live, else { roomId, startedAt, count, people, purpose }
//   seen     the time of the last visit (TeamTimeline's key), moved by Got it
//   phone    whether the phone layout is showing; tab: the open tab there
//
// Records are the team chat's (GET /api/groups/chat/{id}/messages), read once and again when the
// chat draws a record the room hasn't read. Live state is GET /api/calls/live, polled by the motion
// kit's Poller every 30s (paused while the page is hidden, backing off when Spring is busy) only
// where calls are on; a call line arriving on the chat's socket asks again at once.

const PHONE = '(max-width: 767px)';
const POLL_MS = 30000;
const POLL_JITTER_MS = 5000;
const REFRESH_AFTER_MS = 250; // a burst of lines (a call's end and its minutes) is one read
const LOOKUPS = 3; // group calls asked about while the team's room isn't known yet

function make(tag, className = '', text = null) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== null) element.textContent = text;
  return element;
}

/** new TeamRoom(root, options).start() answers the team chat's view ('chat' when the room shows). */
export class TeamRoom {
  static ID = 'team-room'; // the room's id, so a link can land on it

  #root;
  #options;
  #body;
  #warn;
  #timers;
  #now;
  #entries = []; // the sections for this person, mounted or not
  #sections = []; // the mounted ones: { entry, slot, instance, wrapper }
  #hidden = new Map(); // section id → hidden by its own wish
  #headerSlots = [];
  #tabSections = []; // on a phone, the sections in tabs, in tab order
  #tabs = null; // { box, list, panels, panelFor } once a phone has shown tabs
  #state = { records: null, live: undefined, seen: null, phone: false, tab: null };
  #group = null;
  #viewer = null;
  #chat = null; // { card, mentors }
  #media = null;
  #onMedia = event => this.#layout(Boolean(event.matches));
  #onPageShow = event => { if (event.persisted) this.refresh(); };
  #chatWatch = null;
  #poller = null;
  #foundRoom = null; // the team's room found among live calls, when no record names it
  #notOurs = new Set(); // live calls found to be another place's
  #refreshTimer = null;
  #reading = null;
  #sharedApi = null;
  #destroyed = false;

  /**
   * @param {HTMLElement} root The include's [data-team-room] section; hidden until the room shows.
   * @param {object} options config (config.js), texts (data/team_room.yml), sections (the registry
   *   array), chatRoot (the team chat's [data-team-chat]), api (TeamGroupApi), RecordMarkers,
   *   motion ({ Feedback, Flap, Motion, Poller, Toasts }), callLink (CallLink, or null with calls
   *   off), calendarUrl, upcomingUrl (null without the events system) and load(module) for a
   *   section's module. storage, matchMedia, MutationObserver, IntersectionObserver, timers, now,
   *   random, location, locale, timeZone and warn default to the browser's; tests pass their own.
   */
  constructor(root, options) {
    this.#root = root;
    this.#options = options;
    this.#warn = options.warn ?? (message => console.warn(message));
    this.#timers = options.timers ?? globalThis;
    this.#now = options.now ?? (() => new Date());
    this.#body = root.querySelector('[data-team-room-body]') ?? root;
  }

  /** The browser's localStorage, or null where it is refused (Safari's private windows, blocked cookies). */
  static storage() {
    try {
      return globalThis.localStorage ?? null;
    } catch {
      return null;
    }
  }

  async start() {
    const outcome = await CapstoneTeamChat.shown(this.#options.chatRoot);
    if (this.#destroyed || outcome?.view !== 'chat') return outcome?.view ?? 'unavailable';
    this.#group = outcome.group;
    this.#viewer = outcome.viewer;
    const card = this.#options.chatRoot.closest('.ocs__card') ?? this.#options.chatRoot;
    this.#chat = { card, mentors: outcome.mentors ?? null };

    this.#entries = TeamRoomSections.from(this.#options.sections, { warn: this.#warn }).for(this.#viewer, this.#group).entries;
    const loaded = await Promise.all(this.#entries.map(entry => this.#loadSection(entry)));
    if (this.#destroyed) return 'chat';

    this.#media = this.#options.matchMedia?.(PHONE) ?? globalThis.matchMedia?.(PHONE) ?? null;
    this.#state = {
      records: null,
      live: this.#options.callLink ? undefined : null,
      seen: TeamTimeline.seen(this.#storage(), this.#group.id),
      phone: Boolean(this.#media?.matches),
      tab: null,
    };
    this.#root.hidden = false;
    // A link to the room (#team-room: Messages' Team room link, a team call's ended page) can't
    // scroll to it while it is hidden, so the room scrolls itself into view once it shows.
    const location = this.#options.location === undefined ? globalThis.location : this.#options.location;
    if (location?.hash === `#${TeamRoom.ID}`) this.#root.scrollIntoView?.({ block: 'start' });
    const calendar = globalThis.document?.documentElement?.querySelector('[data-team-calendar]')?.closest('.ocs__card');
    if (calendar) calendar.hidden = true; // Up next lists the same calendar

    loaded.filter(Boolean).forEach(({ entry, Section }) => this.#mount(entry, Section));
    this.#layout(this.#state.phone);
    this.#media?.addEventListener?.('change', this.#onMedia);
    globalThis.window?.addEventListener?.('pageshow', this.#onPageShow);
    this.#watchChat();

    await this.#readRecords();
    if (!this.#destroyed && this.#options.callLink) this.#startPolling();
    return 'chat';
  }

  /** Reads the records again (the timeline's Try again, a page back from the cache) and asks about the call. */
  async refresh() {
    await this.#readRecords();
    this.#pollNow();
  }

  destroy() {
    this.#destroyed = true;
    this.#poller?.stop();
    this.#poller = null;
    this.#chatWatch?.disconnect();
    this.#chatWatch = null;
    if (this.#refreshTimer !== null) this.#timers.clearTimeout(this.#refreshTimer);
    this.#media?.removeEventListener?.('change', this.#onMedia);
    globalThis.window?.removeEventListener?.('pageshow', this.#onPageShow);
    this.#sections.forEach(section => {
      try {
        section.instance.destroy?.();
      } catch (error) {
        this.#warn(`Team room: the ${section.entry.id} section could not be taken down: ${error}`);
      }
    });
    this.#sections = [];
  }

  // ── Sections ───────────────────────────────────────────────────────────────────────

  async #loadSection(entry) {
    try {
      const module = await this.#options.load(entry.module);
      const Section = module?.[entry.class];
      if (typeof Section?.mount !== 'function') throw new TypeError(`${entry.class} has no static mount(slot, context)`);
      return { entry, Section };
    } catch (error) {
      this.#warn(`Team room: the ${entry.system} section ${entry.id} could not load, so it is left out: ${error}`);
      return null;
    }
  }

  #mount(entry, Section) {
    const header = entry.placement === 'timeline-header';
    // A section's parts sit in a stack, so they're spaced alike in a band or a tab panel.
    const slot = header ? make('span') : make('div', 'ocs__stack');
    slot.dataset.teamRoomSlot = entry.id;
    if (header) this.#headerSlots.push(slot);
    try {
      const context = this.#contextFor(entry);
      const mountIt = () => {
        const mounted = Section.mount(slot, context);
        if (typeof mounted?.update !== 'function') throw new TypeError('mount() gave no update(state)');
        return mounted;
      };
      // A lazy section (below the first screen) asks Spring for its data once it nears the screen,
      // or by itself a few seconds after the first screen, one section after another.
      const order = this.#sections.filter(section => section.entry.lazy).length;
      const instance = entry.lazy
        ? LazySection.mount(slot, mountIt, context.IntersectionObserver, this.#timers, order)
        : mountIt();
      this.#sections.push({ entry, slot, instance, wrapper: null });
    } catch (error) {
      this.#warn(`Team room: the ${entry.system} section ${entry.id} could not start, so it is left out: ${error}`);
      if (header) this.#headerSlots.splice(this.#headerSlots.indexOf(slot), 1);
    }
  }

  #contextFor(entry) {
    const options = this.#options;
    return {
      entry,
      texts: entry.text,
      textsFor: id => this.#entries.find(other => other.id === id)?.text ?? {},
      words: options.texts ?? {},
      group: this.#group,
      viewer: this.#viewer,
      groupName: this.#group.name,
      baseurl: options.config?.baseurl ?? '',
      api: this.#shared(),
      RecordMarkers: options.RecordMarkers,
      callLink: options.callLink ?? null,
      calendarUrl: options.calendarUrl,
      upcomingUrl: options.upcomingUrl ?? null,
      motion: options.motion,
      storage: this.#storage(),
      now: this.#now,
      locale: options.locale,
      timeZone: options.timeZone,
      timers: this.#timers,
      IntersectionObserver: options.IntersectionObserver === undefined ? (globalThis.IntersectionObserver ?? null) : options.IntersectionObserver,
      headerSlots: this.#headerSlots,
      chat: this.#chat,
      hide: hidden => this.#hide(entry.id, hidden),
      refresh: () => this.refresh(),
      markSeen: time => {
        this.#state.seen = time;
        this.#broadcast();
      },
    };
  }

  // Every section hears the same state; the timeline's header sections first, so the timeline knows
  // whether they show. A section that throws is skipped, never the rest.
  #broadcast() {
    if (this.#destroyed) return;
    const state = { ...this.#state };
    const ordered = [...this.#sections].sort((a, b) => Number(b.entry.placement === 'timeline-header') - Number(a.entry.placement === 'timeline-header'));
    ordered.forEach(section => {
      try {
        section.instance.update(state);
      } catch (error) {
        this.#warn(`Team room: the ${section.entry.id} section could not update: ${error}`);
      }
    });
  }

  #hide(id, hidden) {
    const want = Boolean(hidden);
    if (this.#hidden.get(id) === want) return;
    this.#hidden.set(id, want);
    const section = this.#sections.find(candidate => candidate.entry.id === id);
    if (!section) return;
    if (section.entry.placement === 'timeline-header') section.slot.hidden = want;
    else if (section.wrapper) section.wrapper.hidden = want;
    else if (this.#tabSections.includes(section)) this.#drawTabs();
  }

  // ── Layout ─────────────────────────────────────────────────────────────────────────

  // Moves the sections' slots into bands, or bands and tabs. Slots keep their content and state;
  // nothing is mounted again, and nothing moves except when the layout changes.
  #layout(phone) {
    if (this.#destroyed) return;
    this.#state.phone = phone;
    const placed = this.#sections.filter(section => section.entry.placement !== 'timeline-header');
    const tabbed = phone ? placed.filter(section => section.entry.placement === 'tab')
      .sort((a, b) => a.entry.tabOrder - b.entry.tabOrder || TeamRoomSections.order(a.entry, b.entry)) : [];
    const banded = placed.filter(section => !tabbed.includes(section));
    tabbed.forEach(section => { section.wrapper = null; });
    this.#body.replaceChildren(...banded.map(section => this.#band(section)));
    this.#tabSections = tabbed;
    if (tabbed.length) {
      this.#placeTabs();
      this.#drawTabs();
    } else {
      this.#state.tab = null;
    }
    this.#broadcast();
  }

  // A band: a plain section the room can hide, holding the grammar's stack with the look.
  #band(section) {
    const { entry, slot } = section;
    const wrapper = make('section');
    wrapper.dataset.teamRoomSection = entry.id;
    const stack = make('div', entry.look === 'plain' ? 'ocs__stack' : `ocs__stack ocs__band ocs__band--${entry.look}`);
    if (entry.text.title) {
      const title = make('h3', 'ocs__section-title', entry.text.title);
      title.setAttribute('id', `team-room-${entry.id}-title`);
      wrapper.setAttribute('aria-labelledby', title.getAttribute('id'));
      stack.appendChild(title);
    }
    wrapper.appendChild(stack);
    this.#options.motion.Motion.move(stack, slot, null);
    wrapper.hidden = this.#hidden.get(entry.id) === true;
    section.wrapper = wrapper;
    return wrapper;
  }

  // The phone's tabs (ARIA tabs, automatic activation): a tab list, and a panel for each tab
  // section, made the first time a phone shows them and kept.
  #placeTabs() {
    if (!this.#tabs) {
      const box = make('div', 'ocs__tabs');
      const list = make('div', 'ocs__tabs-list');
      list.setAttribute('role', 'tablist');
      list.setAttribute('aria-label', this.#options.texts?.tabs ?? '');
      box.appendChild(list);
      this.#tabs = { box, list, panels: make('div', 'ocs__tabs-panels'), panelFor: new Map() };
    }
    const { box, panels, panelFor } = this.#tabs;
    this.#tabSections.forEach(section => {
      const { id } = section.entry;
      if (!panelFor.has(id)) {
        const panel = make('div', 'ocs__tabs-panel');
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('id', `team-room-panel-${id}`);
        panel.setAttribute('aria-labelledby', `team-room-tab-${id}`);
        panel.setAttribute('tabindex', '0');
        panel.dataset.teamRoomSection = id;
        panelFor.set(id, panel);
        panels.appendChild(panel);
      }
      const panel = panelFor.get(id);
      if (section.slot.parentNode !== panel) this.#options.motion.Motion.move(panel, section.slot, null);
    });
    this.#body.append(box, panels);
  }

  // The tab for each tab section that isn't hiding. The open tab stays open; with none, the first
  // (Chat) opens. Redrawing the tabs never moves a panel's content.
  #drawTabs() {
    const shown = this.#tabSections.filter(section => this.#hidden.get(section.entry.id) !== true);
    if (!shown.some(section => section.entry.id === this.#state.tab)) this.#state.tab = shown[0]?.entry.id ?? null;
    this.#tabs.list.replaceChildren(...shown.map((section, index) => this.#tab(section, shown, index)));
    this.#tabs.panelFor.forEach((panel, id) => { panel.hidden = id !== this.#state.tab; });
  }

  #tab(section, shown, index) {
    const { id, text } = section.entry;
    const tab = make('button', 'ocs__tabs-btn', text.tab ?? text.title ?? id);
    tab.setAttribute('type', 'button');
    tab.setAttribute('role', 'tab');
    tab.setAttribute('id', `team-room-tab-${id}`);
    tab.setAttribute('aria-controls', `team-room-panel-${id}`);
    const selected = id === this.#state.tab;
    tab.setAttribute('aria-selected', String(selected));
    tab.setAttribute('tabindex', selected ? '0' : '-1');
    tab.addEventListener('click', () => this.#select(id));
    tab.addEventListener('keydown', event => {
      const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: shown.length - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      const target = shown[(next + shown.length) % shown.length];
      this.#select(target.entry.id);
      [...this.#tabs.list.querySelectorAll('[role="tab"]')].find(button => button.getAttribute('aria-controls') === `team-room-panel-${target.entry.id}`)?.focus();
    });
    return tab;
  }

  #select(id) {
    this.#state.tab = id;
    this.#tabs.list.querySelectorAll('[role="tab"]').forEach(tab => {
      const selected = tab.getAttribute('aria-controls') === `team-room-panel-${id}`;
      tab.setAttribute('aria-selected', String(selected));
      tab.setAttribute('tabindex', selected ? '0' : '-1');
    });
    this.#tabs.panelFor.forEach((panel, panelId) => { panel.hidden = panelId !== id; });
    this.#broadcast();
  }

  // ── Records ────────────────────────────────────────────────────────────────────────

  #readRecords() {
    if (this.#reading) return this.#reading;
    const { api, RecordMarkers } = this.#options;
    this.#reading = TeamRecords.read(api, { groupId: this.#group.id, RecordMarkers })
      .then(records => {
        this.#state.records = records;
      })
      .catch(error => {
        this.#warn(`Team room: the team chat's records could not be read: ${error.message}`);
        if (!(this.#state.records instanceof TeamRecords)) this.#state.records = false;
      })
      .then(() => {
        this.#reading = null;
        this.#broadcast();
      });
    return this.#reading;
  }

  #refreshSoon() {
    if (this.#refreshTimer !== null) return;
    this.#refreshTimer = this.#timers.setTimeout(() => {
      this.#refreshTimer = null;
      this.#readRecords();
    }, REFRESH_AFTER_MS);
  }

  // The chat draws each record as a row with data-record and data-key; one that arrives live is
  // marked data-fresh (records-in-chat). A call line that arrives live changes Now at once.
  #watchChat() {
    const Observer = this.#options.MutationObserver === undefined ? globalThis.MutationObserver : this.#options.MutationObserver;
    if (!Observer) return;
    this.#chatWatch = new Observer(mutations => this.#chatChanged(mutations));
    this.#chatWatch.observe(this.#chat.card, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-record'] });
  }

  #chatChanged(mutations) {
    if (!(this.#state.records instanceof TeamRecords)) return; // the first read is still out; it will see them
    const rows = new Set();
    mutations.forEach(mutation => {
      if (mutation.type === 'attributes') rows.add(mutation.target);
      (mutation.addedNodes ?? []).forEach(node => {
        if (node.nodeType !== 1) return;
        rows.add(node);
        node.querySelectorAll('[data-record]').forEach(row => rows.add(row));
      });
    });
    let call = null;
    let unread = false;
    rows.forEach(row => {
      const kind = row.getAttribute?.('data-record');
      const key = row.getAttribute?.('data-key');
      if (!kind || !key || this.#state.records.keys.has(key)) return;
      unread = true;
      if (kind.startsWith('call:') && row.hasAttribute('data-fresh')) call = kind;
    });
    if (call === 'call:ended' && this.#state.live) {
      this.#state.live = null;
      this.#broadcast();
    }
    if (call) this.#pollNow();
    if (unread) this.#refreshSoon();
  }

  // One extra poll now, outside the beat; the Poller's clock is the timers' own when they have one.
  #pollNow() {
    const now = typeof this.#timers.now === 'function' ? this.#timers.now() : Date.now();
    this.#poller?.at(new Date(now).toISOString());
  }

  // ── Live ───────────────────────────────────────────────────────────────────────────

  #startPolling() {
    const { Poller } = this.#options.motion;
    this.#poller = new Poller(() => this.#readLive(), {
      intervalMs: POLL_MS,
      jitterMs: POLL_JITTER_MS,
      timers: this.#timers,
      document: this.#options.document ?? globalThis.document,
      random: this.#options.random ?? Math.random,
    });
    this.#poller.start();
  }

  // One poll: whether the team's room is among the calls Spring lists as live for this person, and
  // if so who is in it. Throws with Spring's status so the Poller backs off when it is busy.
  async #readLive() {
    const { api } = this.#options;
    const answer = await api.request('GET', '/api/calls/live');
    if (!answer.ok) {
      if (this.#state.live === undefined && !this.#destroyed) {
        this.#state.live = false; // couldn't check; a later answer replaces it, a known state stays
        this.#broadcast();
      }
      const error = new Error(`Team room: the live calls answered HTTP ${answer.status}`);
      error.status = answer.status;
      throw error;
    }
    const calls = Array.isArray(answer.data) ? answer.data : [];
    const found = await this.#teamRoom(calls);
    let live = null;
    if (found) {
      const view = found.view ?? (await api.request('GET', `/api/calls/${encodeURIComponent(found.roomId)}`)).data;
      live = this.#liveFrom(found.roomId, found.listed, view);
    }
    if (!this.#destroyed) {
      this.#state.live = live;
      this.#broadcast();
    }
    return { status: answer.status };
  }

  // The team's room: named by its newest call record (Spring keeps one room per group), or found
  // among the live group calls when the team has no record yet. Answers { roomId, listed, view? }
  // when it is live, else null.
  async #teamRoom(calls) {
    const records = this.#state.records instanceof TeamRecords ? this.#state.records : null;
    const roomId = records?.roomId() ?? this.#foundRoom;
    if (roomId !== null && roomId !== undefined) {
      const listed = calls.find(call => call.id === roomId);
      return listed ? { roomId, listed } : null;
    }
    const groupCalls = calls.filter(call => call.contextType === 'GROUP' && !this.#notOurs.has(call.id)).slice(0, LOOKUPS);
    for (const call of groupCalls) {
      const room = await this.#options.api.request('GET', `/api/calls/${encodeURIComponent(call.id)}`);
      if (!room.ok) continue;
      if (String(room.data?.contextKey) === String(this.#group.id)) {
        this.#foundRoom = call.id;
        return { roomId: call.id, listed: call, view: room.data };
      }
      this.#notOurs.add(call.id);
    }
    return null;
  }

  #liveFrom(roomId, listed, view) {
    const records = this.#state.records instanceof TeamRecords ? this.#state.records : null;
    const open = records?.openCall();
    const started = open && open.roomId === roomId ? open : null;
    const count = Number.isFinite(view?.participantCount) ? view.participantCount : (Number.isFinite(listed?.count) ? listed.count : null);
    return {
      roomId,
      startedAt: started?.startedAt ?? null,
      count,
      people: Array.isArray(view?.people) ? view.people : null,
      purpose: view?.purpose ?? started?.purpose ?? null,
    };
  }

  // One read per route for the sections; the room's own polling and records use the api as it is.
  #shared() {
    this.#sharedApi ??= SharedReads.wrap(this.#options.api, { now: () => this.#now().getTime() });
    return this.#sharedApi;
  }

  #storage() {
    return this.#options.storage === undefined ? TeamRoom.storage() : this.#options.storage;
  }
}

/** Chat: moves the team chat's card (Mort's capture) into the room, as it is. */
export class TeamRoomChat {
  static mount(slot, context) {
    const card = context.chat?.card;
    if (card) context.motion.Motion.move(slot, card, null);
    else context.hide(true);
    return { update() {}, destroy() {} };
  }
}

/**
 * Mentors: on a phone the team chat's mentors panel (team-mentors.js) gets a tab of its own, so the
 * Chat tab is the conversation. On a laptop the chat card shows whole, so the panel stays under the
 * chat, where the team chat put it, and this section hides.
 */
export class TeamRoomMentors {
  static mount(slot, context) {
    const mentors = context.chat?.mentors;
    if (!mentors) {
      context.hide(true);
      return { update() {}, destroy() {} };
    }
    const home = mentors.parentNode;
    const after = mentors.nextSibling;
    return {
      update(state) {
        const phone = state.phone === true;
        const parent = phone ? slot : home;
        const before = phone || after?.parentNode !== home ? null : after;
        if (mentors.parentNode !== parent) context.motion.Motion.move(parent, mentors, before);
        context.hide(!phone);
      },
      destroy() {},
    };
  }
}
