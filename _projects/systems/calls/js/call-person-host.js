// Every system's actions and badges for a person in the call (data/person_actions and
// data/person_badges, through CallRegistry): room-tv's "Show on the room TV", guests' "Guest". The
// People row menu and the tile menu list the actions; the badges sit beside the name.
import { CallPanelHost } from './call-panel-host.js';

/** const host = new CallPersonHost({registry, context}); await host.load(who); host.actionsFor(person). */
export class CallPersonHost {
  constructor({ registry, context, importModule = (url) => import(url), warn = (message, error) => console.warn(message, error) }) {
    this.registry = registry;
    this.context = context;
    this.importModule = importModule;
    this.warn = warn;
    this.actions = []; // {entry, Class}
    this.badges = [];
  }

  /** Imports the modules this person may use (who as CallPanelHost.who gives it). */
  async load(who) {
    this.actions = await this.classes('person_actions', who, 'actionsFor');
    this.badges = await this.classes('person_badges', who, 'badgeFor');
  }

  /** [{id, label, run()}] for a person, from every allowed module in order. */
  actionsFor(person) {
    return this.actions.flatMap(({ entry, Class }) => {
      try {
        const actions = Class.actionsFor(person, { ...this.context, entry, text: entry.text ?? {} });
        return (Array.isArray(actions) ? actions : [])
          .filter((action) => typeof action?.id === 'string' && typeof action.label === 'string' && typeof action.run === 'function')
          .map((action) => ({ ...action, system: entry.system }));
      } catch (error) {
        this.warn(`Calls: ${entry.system}'s actions for a person failed`, error);
        return [];
      }
    });
  }

  /** [{text, tone}] for a person. */
  badgesFor(person) {
    return this.badges.flatMap(({ entry, Class }) => {
      try {
        const badge = Class.badgeFor(person, { ...this.context, entry, text: entry.text ?? {} });
        return badge && typeof badge.text === 'string' ? [{ text: badge.text, tone: typeof badge.tone === 'string' ? badge.tone : 'neutral' }] : [];
      } catch (error) {
        this.warn(`Calls: ${entry.system}'s badge for a person failed`, error);
        return [];
      }
    });
  }

  async classes(kind, who, method) {
    const loaded = [];
    for (const entry of this.registry.for(kind, who)) {
      try {
        // eslint-disable-next-line no-await-in-loop -- kept in registry order
        const module = await this.importModule(`${CallPanelHost.base(this.context.baseurl)}/${entry.module}`);
        const Class = module?.[entry.class];
        if (typeof Class?.[method] !== 'function') throw new TypeError(`${entry.module} has no class ${entry.class} with ${method}()`);
        loaded.push({ entry, Class });
      } catch (error) {
        this.warn(`Calls: ${entry.system}'s ${kind} entry ${entry.id} didn't load`, error);
      }
    }
    return loaded;
  }
}
