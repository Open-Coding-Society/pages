// The part of the call page that lives while you are in the call: the stage and its toolbar, the
// aside's People and Tools, hands, reactions, the connection cue, the muted nudge, the keyboard
// shortcuts, and every other system's panels, person actions and badges. CallPage makes one after
// a join works and destroys it when the call ends for this page, which takes back every listener,
// timer and track it started.
import { CallControls } from './call-controls.js';
import { CallDom } from './call-dom.js';
import { CallHands } from './call-hands.js';
import { CallNudges } from './call-nudges.js';
import { CallPanelHost } from './call-panel-host.js';
import { CallPeople } from './call-people.js';
import { CallPersonHost } from './call-person-host.js';
import { CallReactions } from './call-reactions.js';
import { CallRelay } from './call-relay.js';
import { CallShortcutSheet } from './call-shortcut-sheet.js';
import { CallShortcuts } from './call-shortcuts.js';
import { CallStage } from './call-stage.js';
import { CallState } from './call-state.js';
import { CallStats } from './call-stats.js';
import { CallTabs } from './call-tabs.js';
import { CallTools } from './call-tools.js';
import { CallConsent } from './call-consent.js';
import { CallDevices } from './call-devices.js';

const PHONE_WIDTH = 768;
const NUDGE_EVERY_MS = 100;
// How long the panels wait for the room to list this person before they mount with what is known.
const PANELS_WAIT_MS = 5000;

/**
 * new CallSession({...}).start(); redraw() after every change the room reports; destroy().
 * actions: {toggle(device), leave(), moderate(action, person), endForAll()}.
 */
export class CallSession {
  constructor({
    view, call, api, room, token, media, strings, motion = null, registry, settings, baseurl = '', canShare,
    voice = null, importModule, actions, context = {}, enterTiles = false, AudioContext = globalThis.AudioContext ?? null,
    timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) },
    every = { start: (fn, ms) => setInterval(fn, ms), stop: (id) => clearInterval(id) }, now = () => Date.now(),
    document: page = globalThis.document,
  }) {
    Object.assign(this, { view, call, api, room, token, media, strings, motion, registry, settings, baseurl, canShare, voice, importModule, actions, AudioContext, timers, every, now });
    this.context = context;
    this.enterTiles = enterTiles;
    this.page = page;
    this.t = strings.text;
    this.canModerate = Boolean(token.canModerate);
    this.destroyed = false;
    this.reactionsShown = new Map();
    this.names = {};
    this.unsubscribers = [];
    this.nudgeTimer = null;
    this.panelsStarted = false;
    this.panelsWait = null;
  }

  start() {
    const { t } = this;
    this.state = new CallState();
    this.unsubscribers.push(this.state.follow(this.call));
    this.relay = new CallRelay({ api: this.api, callId: this.room.id });
    this.relay.attach(this.call);
    this.hands = new CallHands({ relay: this.relay, self: null, strings: this.strings, announce: (words) => this.people?.announce(words) });
    this.controls = new CallControls({
      root: this.view.main,
      strings: this.strings,
      canShare: this.canShare,
      reactions: CallReactions.LIST,
      onMic: () => this.actions.toggle('microphone'),
      onCamera: () => this.actions.toggle('camera'),
      onShare: () => this.actions.toggle('screen'),
      onHand: () => this.raiseOrLower(),
      onReact: (id) => this.react(id),
      onLeave: () => this.actions.leave(),
    });
    const phone = (this.page?.documentElement?.clientWidth ?? 1024) <= PHONE_WIDTH;
    this.stage = new CallStage({
      root: this.view.main,
      strings: this.strings,
      motion: this.motion,
      view: phone ? 'speaker' : 'gallery',
      enterFirst: this.enterTiles,
      onVisibility: this.call.pauseVideoFrom ? (identity, visible) => this.call.pauseVideoFrom(identity, !visible) : null,
    });
    // The stage goes above its toolbar; panels for the stage go above both, and the overlay's after
    // the toolbar. Those two slots join the page once a panel is in them (placeSlots).
    this.stageSlot = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call-slot': 'stage' } });
    this.overlaySlot = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call-slot': 'overlay' } });
    this.view.main.appendChild(this.controls.bar);
    this.viewSwitch = new CallTabs({
      label: t.view,
      tabs: [{ id: 'gallery', label: t.gallery, hook: 'view-gallery' }, { id: 'speaker', label: t.speaker_view, hook: 'view-speaker' }],
      selected: this.stage.view,
      onSelect: (id) => this.stage.setView(id),
    });
    this.view.switchSlot.appendChild(this.viewSwitch.element);
    this.people = new CallPeople({
      root: this.view.panel('people'),
      strings: this.strings,
      canModerate: this.canModerate,
      motion: this.motion,
      onAction: (action, person) => (action === 'lower-hand' ? this.relayed(this.hands.lowerFor(person.identity)) : this.actions.moderate(action, person)),
      onLowerAll: () => this.relayed(this.hands.lowerAll()),
    });
    this.sheet = new CallShortcutSheet({ root: this.view.root, strings: this.strings });
    this.tools = new CallTools({
      root: this.view.panel('tools'),
      strings: this.strings,
      canModerate: this.canModerate,
      onIncomingVideo: this.call.setIncomingVideo ? (off) => this.call.setIncomingVideo(!off) : null,
      onShortcuts: () => this.sheet.open(),
      onEnd: () => this.actions.endForAll(),
    });
    this.reactions = new CallReactions({
      relay: this.relay,
      self: null,
      strings: this.strings,
      show: (identity, reaction) => this.showReaction(identity, reaction),
      hide: (identity) => this.showReaction(identity, null),
      announce: (words) => this.people.announce(words),
      nameOf: (identity) => this.names[identity] ?? '',
    });
    this.stats = new CallStats({ room: this.call, timers: this.timers, onChange: (weak) => this.stage.setCues({ weak: new Set(weak) }) });
    if (typeof this.call.connections === 'function') this.stats.start();
    this.nudges = new CallNudges({ onNudge: () => this.nudge() });
    this.listenToVoice();
    this.shortcuts = new CallShortcuts({
      document: this.page,
      actions: {
        mic: () => this.actions.toggle('microphone'),
        camera: () => this.actions.toggle('camera'),
        hand: () => this.raiseOrLower(),
        help: () => this.sheet.open(),
      },
    });
    this.unsubscribers.push(this.state.subscribe('hands', (hands) => {
      this.hands.update(hands, this.names);
      this.redraw();
    }));
    this.stage.setCues({ handFor: (identity) => this.hands.labelFor(identity) });
    // A panel for students, mentors or members is picked by this person's roles, which come with the
    // room's people: on Galène a moment after joining. So the panels mount once the room lists this
    // person, or after PANELS_WAIT_MS with what is known.
    if (this.selfListed()) this.startPanels();
    else this.panelsWait = this.timers.set(() => this.startPanels(), PANELS_WAIT_MS);
    return this;
  }

  // Raise or lower your hand; a refusal (too fast, no relay) says why without breaking the call.
  raiseOrLower() {
    this.relayed(this.hands.toggle());
  }

  react(id) {
    this.reactions.send(id).catch((error) => console.warn('Calls: the reaction did not go out', error));
  }

  relayed(promise) {
    Promise.resolve(promise).catch((error) => {
      console.warn('Calls: the room did not take that', error);
      this.actions.refused?.(error);
    });
  }

  showReaction(identity, reaction) {
    if (reaction) this.reactionsShown.set(identity, reaction);
    else this.reactionsShown.delete(identity);
    this.stage.setCues({ reactions: new Map(this.reactionsShown) });
  }

  /** After every change the room reports. */
  redraw() {
    if (this.destroyed) return;
    const snapshot = this.call.snapshot();
    const self = snapshot.people.find((person) => person.isSelf);
    if (!self) return;
    if (!this.panelsStarted && this.selfListed()) this.startPanels();
    this.hands.self = self.identity;
    this.reactions.self = self.identity;
    this.names = Object.fromEntries([...snapshot.people, ...snapshot.paused].map((person) => [person.identity, person.name]));
    this.selfMuted = !self.micOn;
    if (self.micOn) this.view.banner('muted', null, this.motion);
    this.controls.render({ count: snapshot.people.length, micOn: self.micOn, cameraOn: self.cameraOn, sharing: Boolean(self.screen), handUp: this.hands.raised });
    this.stage.render(snapshot);
    this.people.render(snapshot, { hands: this.hands });
    this.panels?.update(this.state.get());
  }

  // "You're muted": a clone of your microphone stays on for the level while the call's copy is off.
  listenToVoice() {
    if (!this.voice || !this.AudioContext) return;
    try {
      this.audio = new this.AudioContext();
      this.analyser = this.audio.createAnalyser();
      this.analyser.fftSize = 512;
      this.audio.createMediaStreamSource(new globalThis.MediaStream([this.voice])).connect(this.analyser);
      this.audio.resume?.().catch(() => {});
    } catch (error) {
      console.warn('Calls: the muted nudge could not listen', error);
      return;
    }
    this.nudgeTimer = this.every.start(() => {
      if (this.page?.hidden || !this.selfMuted) return;
      this.nudges.level(CallDevices.levelOf(this.analyser), { muted: true }, this.now());
    }, NUDGE_EVERY_MS);
  }

  nudge() {
    this.view.banner('muted', {
      text: this.t.muted_nudge,
      tone: 'warn',
      action: { label: this.t.unmute, hook: 'unmute', run: () => this.actions.toggle('microphone') },
      close: { label: this.t.dismiss, run: () => { this.nudges.dismiss(this.now()); this.view.banner('muted', null, this.motion); } },
    });
  }

  // Whether the room has listed this person (with their roles) yet; a room that can't say counts as listed.
  selfListed() {
    if (typeof this.call.entry !== 'function') return true;
    const self = this.call.snapshot().people.find((person) => person.isSelf);
    return Boolean(self && this.call.entry(self.identity));
  }

  // The panels mount once: when the room lists this person, or when PANELS_WAIT_MS runs out.
  startPanels() {
    if (this.panelsStarted || this.destroyed) return;
    this.panelsStarted = true;
    if (this.panelsWait !== null) this.timers.clear(this.panelsWait);
    this.panelsWait = null;
    this.mountPanels();
  }

  // Every system's panels (in the background: Join never waits for them), actions and badges.
  async mountPanels() {
    const context = this.panelContext();
    try {
      const panels = await CallPanelHost.mount({
        registry: this.registry,
        slots: { header: this.view.headerSlot, stage: this.stageSlot, aside: this.tools.slot, toolbar: this.controls.slot, overlay: this.overlaySlot },
        context,
        importModule: this.importModule,
      });
      const persons = new CallPersonHost({ registry: this.registry, context, importModule: this.importModule });
      await persons.load(CallPanelHost.who(context));
      if (this.destroyed) {
        panels.destroy();
        return;
      }
      this.panels = panels;
      this.placeSlots();
      this.people.personHost = persons;
      this.people.shown = null;
      this.redraw();
      this.view.refreshStatus();
    } catch (error) {
      console.warn('Calls: the call\'s tools did not load', error);
    }
  }

  // The stage's and the overlay's slots join the page when a panel is in them, so an empty one
  // never adds a gap: the stage's above the call, the overlay's after the toolbar.
  placeSlots() {
    const main = this.view.main;
    if (this.stageSlot.children.length && this.stageSlot.parentNode !== main) main.insertBefore(this.stageSlot, main.firstChild);
    if (this.overlaySlot.children.length && this.overlaySlot.parentNode !== main) main.appendChild(this.overlaySlot);
  }

  selfRoles() {
    return this.call.snapshot().people.find((person) => person.isSelf)?.roles ?? [];
  }

  // What a panel gets (README.md, "Call panels"): the page's context with the call's own parts.
  panelContext() {
    const session = this;
    const base = this.context;
    return {
      ...base,
      room: { ...(base.room ?? {}), id: this.room.id, canModerate: this.canModerate, media: this.media },
      self: {
        get identity() { return session.call.snapshot().people.find((person) => person.isSelf)?.identity ?? null; },
        get roles() { return session.selfRoles(); },
      },
      settings: this.settings,
      strings: this.strings,
      motion: this.motion,
      api: this.api,
      state: this.state,
      relay: this.relay,
      // Caption lines from the caption service (Galène only): {from, text, time, history}.
      captions: { on: (fn) => this.call.on('caption', fn) },
      consent: new CallConsent({ api: this.api, callId: this.room.id }),
      stage: { paneFor: (identity) => this.stage.paneFor(identity), onPane: (fn) => this.stage.onPane(fn) },
      people: { snapshot: () => this.call.snapshot() },
      // A second connection that sends only a screen (room TV's "Show it"): Galène needs a pass.
      openShareOnly: (stream, pass = null) => (this.media === 'galene' ? this.call.openShareOnly(pass, stream) : this.call.openShareOnly(stream)),
    };
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.unsubscribers.forEach((stop) => stop());
    this.unsubscribers = [];
    if (this.panelsWait !== null) this.timers.clear(this.panelsWait);
    if (this.nudgeTimer !== null) this.every.stop(this.nudgeTimer);
    this.audio?.close?.().catch?.(() => {});
    this.voice?.stop();
    this.stats?.stop();
    this.shortcuts?.destroy();
    this.reactions?.destroy();
    this.relay?.destroy();
    this.panels?.destroy();
    this.sheet?.destroy();
    this.view.banner('muted', null);
    this.viewSwitch?.destroy();
    this.controls?.destroy();
    this.stage?.destroy();
    this.people?.destroy();
    this.tools?.destroy();
    this.stageSlot?.remove();
    this.overlaySlot?.remove();
    this.state?.reset();
  }
}
