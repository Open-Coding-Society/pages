// The event's window on its room (Spring's calls/events routes): when one of the room's moderators
// opens the event page, the page opens the room (POST /api/calls, which returns the room a group or a
// class already has) and saves the event's times on it (PUT /api/calls/{id}/windows), keyed by the
// event's path so saving again updates the same window. The call's lobby says "This room is for
// Capstone Demo Day, 1-3 PM" from it, and with calls.events.enforce-windows on, Spring refuses passes
// outside it. Spring checks the moderator again; the page only skips requests that would be refused.

// Spring's calls.moderator-roles by default: teachers and admins.
const MODERATOR_ROLES = Object.freeze(['ROLE_TEACHER', 'ROLE_ADMIN']);

/** EventWindows.save(place, person, options) gives the saved window or null. */
export class EventWindows {
  static async save(place, person, { javaURI, fetchOptions, fetch = null, sourceKey, title, window, now = () => Date.now() }) {
    if (!EventWindows.moderates(person) || !window || now() >= window.ends) return null;
    const send = fetch ?? ((url, init) => globalThis.fetch(url, init));
    const base = `${String(javaURI).replace(/\/+$/, '')}/api/calls`;
    const request = (method, url, body) => send(url, {
      ...fetchOptions, method, headers: { 'Content-Type': 'application/json', ...fetchOptions?.headers }, body: JSON.stringify(body),
    });
    try {
      const opened = await request('POST', base, { contextType: place.contextType, contextKey: place.contextKey });
      if (!opened.ok) throw new Error(`opening the room answered ${opened.status}`);
      const room = await opened.json();
      const saved = await request('PUT', `${base}/${Number(room.id)}/windows`, {
        sourceKey, title, startsAt: new Date(window.starts).toISOString(), endsAt: new Date(window.ends).toISOString(), timezone: window.zone,
      });
      if (!saved.ok) throw new Error(`saving the window answered ${saved.status}`);
      return await saved.json();
    } catch (error) {
      console.warn('Events: the event\'s window was not saved on its room', error);
      return null;
    }
  }

  /** Whether a person from Spring's /api/person/get holds a moderator role. */
  static moderates(person) {
    const roles = (Array.isArray(person?.roles) ? person.roles : []).map((role) => (typeof role === 'string' ? role : role?.name));
    return roles.some((role) => MODERATOR_ROLES.includes(role));
  }
}
