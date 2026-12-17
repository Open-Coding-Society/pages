// The room TV's modules (data/display_modules/*.yml, through CallRegistry), in one ocs__screen-layer
// per layer. Exactly one layer shows at a time, the highest that has a module wanting to show (alert
// over takeover over stage over scheduled over signage); overlay always shows. Every feed reaches every
// module; a module times a moment every TV starts together with context.beat; a feed's pollAgainAt asks
// the source for one more poll. The source is room-tv's: {subscribe(fn), refusal(), pollAt(iso)}.
// context.relay is the TV's end of the call's relay: modules listen with relay.on(channel, fn); the
// shown screens' watch-only connection (display-shown.js) emits Spring's copies into it; relay.wanted
// says whether any module's wantsRelay(feed) asks for them, so the TV joins the screen group to hear
// them even with no screen shown.
import { CallDom } from './call-dom.js';
import { CallPanelHost } from './call-panel-host.js';

// Highest first. alert is kept for emergencies: no module in this build may use it.
const LAYERS = Object.freeze(['alert', 'takeover', 'stage', 'scheduled', 'signage']);
const ALWAYS = 'overlay';

/** const host = await CallDisplayHost.mount({registry, root, source, motion, context}); host.destroy(). */
export class CallDisplayHost {
  constructor({ root, source, motion }) {
    this.root = root;
    this.source = source;
    this.motion = motion;
    this.layers = new Map(); // layer name -> its section
    this.modules = []; // {entry, handle}
    this.showing = null;
    this.offset = 0;
    this.lastFeed = null;
    this.stop = null;
    this.relay = CallDisplayHost.relayHub();
  }

  /** The TV's end of the relay: on(channel, fn) -> stop, emit({channel, from, data, sentAt}), wanted. */
  static relayHub() {
    const listeners = new Map(); // channel -> Set of fn
    return {
      wanted: false,
      on(channel, fn) {
        if (!listeners.has(channel)) listeners.set(channel, new Set());
        listeners.get(channel).add(fn);
        return () => listeners.get(channel)?.delete(fn);
      },
      emit(message) {
        listeners.get(message?.channel)?.forEach((fn) => {
          try {
            fn(message);
          } catch (error) {
            console.warn(`Calls: a TV module failed on relay channel ${message.channel}`, error);
          }
        });
      },
    };
  }

  static async mount({ registry, root, source, motion, context = {}, importModule = (url) => import(url), warn = (message, error) => console.warn(message, error) }) {
    const host = new CallDisplayHost({ root, source, motion });
    const who = { canModerate: false, roles: [], media: context.media ?? 'mesh', settings: context.settings, purpose: null, contextType: null };
    const entries = registry.entries('display_modules').filter((entry) => CallDisplayHost.allowed(entry, who));
    // Built lowest first: a later layer paints over an earlier one, the order the grammar stacks them in.
    [...[...LAYERS].reverse(), ALWAYS].filter((layer) => entries.some((entry) => entry.layer === layer)).forEach((layer) => {
      const section = CallDom.el('section', `ocs__screen-layer${layer === 'takeover' ? ' ocs__screen-layer--takeover' : ''}`, { attrs: { 'data-layer': layer } });
      if (layer === 'takeover') section.dataset.state = 'closed';
      else if (layer !== ALWAYS) section.hidden = true;
      root.append(section);
      host.layers.set(layer, section);
    });
    for (const entry of entries) {
      try {
        // eslint-disable-next-line no-await-in-loop -- modules mount in registry order
        const module = await importModule(`${CallPanelHost.base(context.baseurl)}/${entry.module}`);
        const Layer = module?.[entry.class];
        if (typeof Layer?.mount !== 'function') throw new TypeError(`${entry.module} has no class ${entry.class} with a mount()`);
        const handle = Layer.mount(host.layers.get(entry.layer), { ...context, entry, text: entry.text ?? {}, motion, relay: host.relay, beat: (startsAt, fn) => host.beat(startsAt, fn) });
        host.modules.push({ entry, handle: handle ?? {} });
      } catch (error) {
        warn(`Calls: ${entry.system}'s TV module ${entry.id} didn't load`, error);
      }
    }
    host.stop = source.subscribe((feed) => host.update(feed));
    return host;
  }

  /** A module on the TV: right media and setting; audience doesn't apply (nobody signs in to a TV). */
  static allowed(entry, who) {
    if (![...LAYERS, ALWAYS].includes(entry.layer)) return false;
    if (entry.media === 'galene' && who.media !== 'galene') return false;
    return !entry.setting || Boolean(who.settings?.value(entry.setting));
  }

  /** A feed from room-tv's source. */
  update(feed) {
    if (feed === null || typeof feed !== 'object') return;
    const server = Date.parse(feed.serverTime);
    if (Number.isFinite(server)) this.offset = this.motion.SyncedBeat.offset(feed.serverTime, Date.now());
    this.lastFeed = feed;
    this.choose(feed);
    this.relay.wanted = this.modules.some(({ handle }) => {
      try {
        return handle.wantsRelay?.(feed) === true;
      } catch {
        return false;
      }
    });
    this.modules.forEach(({ entry, handle }) => {
      try {
        handle.update?.(feed);
      } catch (error) {
        console.warn(`Calls: ${entry.system}'s TV module ${entry.id} failed to update`, error);
      }
    });
    if (typeof feed.pollAgainAt === 'string') this.source.pollAt(feed.pollAgainAt);
  }

  // Shows the highest layer a module wants. Asked on every feed and again on every beat: a module
  // whose moment starts on a beat (a takeover) changes its answer then, before any new feed.
  choose(feed) {
    const wanting = new Set();
    this.modules.forEach(({ entry, handle }) => {
      try {
        if (handle.wants?.(feed)) wanting.add(entry.layer);
      } catch (error) {
        console.warn(`Calls: ${entry.system}'s TV module ${entry.id} failed to answer`, error);
      }
    });
    const next = LAYERS.find((layer) => wanting.has(layer)) ?? null;
    if (next !== this.showing) this.show(next);
  }

  /** Runs fn when a moment every TV shares starts (SyncedBeat), from the feed's server time, then
   * asks the layers again with the last feed. */
  beat(startsAt, fn) {
    return this.motion.SyncedBeat.at(startsAt, this.offset, (when) => {
      fn(when);
      if (this.lastFeed) this.choose(this.lastFeed);
    });
  }

  destroy() {
    this.stop?.();
    this.stop = null;
    this.lastFeed = null;
    this.modules.splice(0).forEach(({ entry, handle }) => {
      try {
        handle.destroy?.();
      } catch (error) {
        console.warn(`Calls: ${entry.system}'s TV module ${entry.id} failed to close`, error);
      }
    });
    this.layers.forEach((section) => section.remove());
    this.layers.clear();
  }

  // One layer at a time. A takeover wipes down over the layer showing, which goes once the wipe
  // covers it; leaving, the next layer is put underneath first, so the wipe back up shows it. The
  // other layers swap in one step.
  show(next) {
    const before = this.showing;
    this.showing = next;
    const takeover = this.layers.get('takeover');
    if (next === 'takeover' && takeover) {
      this.open(takeover).then(() => {
        if (this.showing === 'takeover') this.only('takeover');
      });
      return;
    }
    if (before === 'takeover' && takeover) {
      this.only(next);
      this.close(takeover);
      return;
    }
    this.motion.Motion.transition(() => this.only(next));
  }

  // Shows one of the layers that swap (not the takeover, which wipes, nor the overlay, always shown).
  only(next) {
    this.layers.forEach((section, layer) => {
      if (layer !== ALWAYS && layer !== 'takeover') section.hidden = layer !== next;
    });
  }

  // The grammar's takeover: opening, then open once its wipe has finished.
  open(section) {
    section.dataset.state = 'opening';
    const animations = section.getAnimations?.({ subtree: true }) ?? [];
    return Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (section.dataset.state === 'opening') section.dataset.state = 'open';
    });
  }

  close(section) {
    section.dataset.state = 'closing';
    const animations = section.getAnimations?.({ subtree: true }) ?? [];
    Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (section.dataset.state === 'closing') section.dataset.state = 'closed';
    });
  }
}
