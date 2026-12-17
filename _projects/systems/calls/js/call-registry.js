// The entries every system registers for calls, as _includes/registry.html hands them to a page:
// panels on the call page, actions and badges on a person, modules on the room TV, cards on Calls
// home, and the reasons Spring or the browser give. A system adds one file to its own
// data/<kind>/ folder and never edits this one (README.md has each kind's fields).

const KINDS = Object.freeze(['call_panels', 'person_actions', 'person_badges', 'display_modules', 'calls_home', 'reasons']);
// Kinds whose entries name a module the page imports: it must be a .js file under the system's own folder.
const WITH_MODULES = new Set(['call_panels', 'person_actions', 'person_badges', 'display_modules']);
const MODULE = /^assets\/js\/projects\/([a-z0-9-]+)\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.js$/;
// Who a person is, from the roles Spring lists them with (CallRoles.isMinor on the Spring side).
const ADULT_ROLES = Object.freeze(['ROLE_MENTOR', 'ROLE_CALL_GUEST', 'ROLE_TEACHER', 'ROLE_ADMIN']);

const own = (object, key) => object !== null && typeof object === 'object' && Object.hasOwn(object, key);
const list = (value) => (Array.isArray(value) ? value : []);

/**
 * const registry = CallRegistry.from({call_panels: [...], reasons: [...]});
 * registry.for('call_panels', who) lists the panels this person may see, where who is
 * {canModerate, roles, media, settings, purpose, contextType}.
 */
export class CallRegistry {
  static KINDS = KINDS;

  constructor(kinds) {
    this.kinds = kinds;
  }

  /** The page's registries ({kind: [{system, id, entry}]}); a malformed entry is left out with a warning. */
  static from(raw, { warn = (message) => console.warn(message) } = {}) {
    const kinds = {};
    KINDS.forEach((kind) => {
      kinds[kind] = list(own(raw, kind) ? raw[kind] : null)
        .map((item) => CallRegistry.entry(kind, item, warn))
        .filter(Boolean)
        .sort(CallRegistry.order);
    });
    return new CallRegistry(kinds);
  }

  /** Every entry of a kind, in order. */
  entries(kind) {
    if (!own(this.kinds, kind)) throw new TypeError(`CallRegistry: there is no registry called ${kind}`);
    return this.kinds[kind];
  }

  /** The entries of a kind this person may see. */
  for(kind, who) {
    return this.entries(kind).filter((entry) => CallRegistry.allows(entry, who));
  }

  /** The entries left out only because they need Galène: their mesh_note says what is missing. */
  galeneOnly(kind, who) {
    if (who.media === 'galene') return [];
    return this.entries(kind).filter((entry) => entry.media === 'galene' && CallRegistry.allows(entry, { ...who, media: 'galene' }));
  }

  /** A reason's file (code, text, action, tone, retry_in_lobby), or null. */
  reason(code) {
    return this.entries('reasons').find((entry) => entry.code === code) ?? null;
  }

  /** Whether a refusal sends the page back to its lobby to try again (ROOM_FULL, NETWORK...). */
  retryInLobby(code) {
    return this.reason(code)?.retry_in_lobby === true;
  }

  /**
   * Whether an entry is for this person: its audience (students means minors, never mentors), its
   * media (a Galène-only entry is left out under mesh), its setting (a feature key that must be on),
   * its purposes and its contexts.
   */
  static allows(entry, who) {
    if (!CallRegistry.inAudience(entry.audience ?? 'everyone', who)) return false;
    if (entry.media === 'galene' && who.media !== 'galene') return false;
    if (entry.setting && !who.settings?.value(entry.setting)) return false;
    if (Array.isArray(entry.purposes) && !entry.purposes.includes(who.purpose)) return false;
    if (Array.isArray(entry.contexts) && !entry.contexts.includes(who.contextType)) return false;
    return true;
  }

  static inAudience(audience, { canModerate = false, roles = [] }) {
    switch (audience) {
      case 'everyone': return true;
      case 'moderators': return canModerate === true;
      case 'members': return !roles.includes('ROLE_CALL_GUEST');
      case 'mentors': return roles.includes('ROLE_MENTOR');
      case 'students': return CallRegistry.isMinor(roles);
      default: return false;
    }
  }

  /** A student who is none of mentor, guest, teacher or admin, as Spring's CallRoles.isMinor. */
  static isMinor(roles) {
    return roles.includes('ROLE_STUDENT') && !ADULT_ROLES.some((role) => roles.includes(role));
  }

  static entry(kind, item, warn) {
    const system = item?.system;
    const entry = item?.entry;
    if (typeof system !== 'string' || entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      warn(`Calls: a ${kind} entry is not a system's file and is left out`);
      return null;
    }
    const id = typeof entry.id === 'string' ? entry.id : String(item.id ?? '');
    if (WITH_MODULES.has(kind)) {
      const match = typeof entry.module === 'string' ? MODULE.exec(entry.module) : null;
      if (!match || match[1] !== system || typeof entry.class !== 'string') {
        warn(`Calls: ${system}'s ${kind} entry ${id} names no module of its own and is left out`);
        return null;
      }
    }
    return Object.freeze({ ...entry, id, system, order: Number.isFinite(entry.order) ? entry.order : 100 });
  }

  static order(a, b) {
    return a.order - b.order || a.system.localeCompare(b.system) || a.id.localeCompare(b.id);
  }
}
