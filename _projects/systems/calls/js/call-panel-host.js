// Mounts every system's call panels (data/call_panels/*.yml, through CallRegistry) in the call page's
// slots, for the people each is for. A panel gets its own element in its slot and a context whose
// subscriptions the host lets go of when the call ends, so a panel can't leave a listener behind. A
// panel that fails to load or mount shows one line and the call goes on.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';

// The places a panel can ask for (README.md, "Call panels").
const SLOTS = Object.freeze(['header', 'lobby', 'stage', 'aside', 'toolbar', 'overlay']);

/** const host = await CallPanelHost.mount({registry, slots, context}); host.update(state); host.destroy(). */
export class CallPanelHost {
  static SLOTS = SLOTS;

  constructor() {
    this.panels = []; // {entry, element, handle, cleanups}
    this.notes = [];
  }

  /**
   * context: {baseurl, room: {id, canModerate, media, purpose, contextType}, self: {identity, roles},
   * settings, state, relay, stage, strings, ...} (README.md, "Call panels", has the whole list).
   */
  static async mount({ registry, slots, context, importModule = (url) => import(url), warn = (message, error) => console.warn(message, error) }) {
    const host = new CallPanelHost();
    const who = CallPanelHost.who(context);
    for (const entry of registry.for('call_panels', who)) {
      // The lobby and the call each mount their own slots; a slot no page has is a mistake.
      if (!SLOTS.includes(entry.slot)) {
        warn(`Calls: ${entry.system}'s panel ${entry.id} wants a slot called ${entry.slot}, which the call page doesn't have`);
        continue;
      }
      const slot = slots[entry.slot];
      if (!slot) continue;
      // eslint-disable-next-line no-await-in-loop -- panels mount in their registry order
      await host.mountOne(entry, slot, context, importModule, warn);
    }
    const missing = registry.galeneOnly('call_panels', who).map((entry) => entry.mesh_note).filter((note) => typeof note === 'string' && note);
    if (missing.length && slots.aside) {
      const line = CallDom.el('p', 'ocs__callout', { text: CallModel.format(context.strings.text.not_in_call, { tools: missing.join(', ') }), attrs: { 'data-call': 'not-in-call' } });
      slots.aside.append(line);
      host.notes.push(line);
    }
    return host;
  }

  /** Who the page is for the registry: from the room's answer and the person's roles. */
  static who(context) {
    return {
      canModerate: context.room?.canModerate === true,
      roles: context.self?.roles ?? [],
      media: context.room?.media ?? 'mesh',
      settings: context.settings,
      purpose: context.room?.purpose ?? null,
      contextType: context.room?.contextType ?? null,
    };
  }

  /** Passes the room's newest state to every panel. */
  update(state) {
    this.panels.forEach(({ entry, handle }) => {
      try {
        handle?.update?.(state);
      } catch (error) {
        console.warn(`Calls: ${entry.system}'s panel ${entry.id} failed to update`, error);
      }
    });
  }

  /** What leaving now would lose: the first panel's question ({title, text, confirm}), or null. */
  beforeLeave() {
    for (const { entry, handle } of this.panels) {
      try {
        const question = handle?.beforeLeave?.() ?? null;
        if (question) return question;
      } catch (error) {
        console.warn(`Calls: ${entry.system}'s panel ${entry.id} failed to say what leaving loses`, error);
      }
    }
    return null;
  }

  /** The call ended: every panel destroyed, every subscription it made through its context released, its element gone. */
  destroy() {
    this.panels.splice(0).forEach(({ entry, element, handle, cleanups }) => {
      try {
        handle?.destroy?.();
      } catch (error) {
        console.warn(`Calls: ${entry.system}'s panel ${entry.id} failed to close`, error);
      }
      cleanups.splice(0).forEach((stop) => stop());
      element.remove();
    });
    this.notes.splice(0).forEach((note) => note.remove());
  }

  async mountOne(entry, slot, context, importModule, warn) {
    const element = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call-panel': `${entry.system}/${entry.id}` } });
    slot.append(element);
    const cleanups = [];
    const record = { entry, element, handle: null, cleanups };
    this.panels.push(record);
    try {
      const module = await importModule(`${CallPanelHost.base(context.baseurl)}/${entry.module}`);
      const Panel = module?.[entry.class];
      if (typeof Panel?.mount !== 'function') throw new TypeError(`${entry.module} has no class ${entry.class} with a mount()`);
      record.handle = Panel.mount(element, CallPanelHost.scoped(context, entry, cleanups)) ?? null;
    } catch (error) {
      warn(`Calls: ${entry.system}'s panel ${entry.id} didn't load`, error);
      cleanups.splice(0).forEach((stop) => stop());
      element.replaceChildren(CallDom.callout(context.strings.text.panel_failed));
    }
  }

  // The context a panel gets: the page's, with its own words, and subscriptions the host can release.
  static scoped(context, entry, cleanups) {
    const keep = (stop) => {
      if (typeof stop === 'function') cleanups.push(stop);
      return stop;
    };
    return {
      ...context,
      entry,
      text: entry.text ?? {},
      state: context.state && {
        get: () => context.state.get(),
        section: (name) => context.state.section(name),
        subscribe: (section, fn) => keep(context.state.subscribe(section, fn)),
        get hands() { return context.state.hands; },
        get destinations() { return context.state.destinations; },
        get serverOffset() { return context.state.serverOffset; },
      },
      relay: context.relay && {
        send: (...args) => context.relay.send(...args),
        fast: (...args) => context.relay.fast(...args),
        on: (channel, fn) => keep(context.relay.on(channel, fn)),
      },
      stage: context.stage && {
        paneFor: (identity) => context.stage.paneFor(identity),
        onPane: (fn) => keep(context.stage.onPane(fn)),
      },
      captions: context.captions && {
        on: (fn) => keep(context.captions.on(fn)),
      },
    };
  }

  static base(baseurl) {
    return String(baseurl ?? '').replace(/\/+$/, '');
  }
}

