// The lobby's event line (data/call_panels/event-window.yml): an event page saves its window on its
// room (the Events system's js/event-windows.js), and the lobby says what the room is for and when,
// from GET /api/calls/{id}/windows: the window on now, or else the next one. With
// calls.events.enforce-windows on, Spring refuses passes outside them (OUTSIDE_WINDOW). A room with
// no window today or ahead, or a refusal, shows nothing: the panel takes its element out of the
// lobby (the element is an ocs__stack, whose display beats [hidden]).
import { CallDom } from './call-dom.js';

/** EventWindowPanel.mount(slot, context) -> {ready, update(), destroy()}. */
export class EventWindowPanel {
  static mount(slot, context) {
    return new EventWindowPanel(slot, context);
  }

  constructor(slot, context) {
    this.slot = slot;
    this.context = context;
    this.words = context.text ?? {};
    this.now = context.now ?? (() => Date.now());
    this.ready = this.load();
  }

  async load() {
    let windows = [];
    try {
      const id = Number(this.context.room?.id);
      if (Number.isSafeInteger(id) && id > 0) windows = await this.context.api.request('GET', `/${id}/windows`);
    } catch (error) {
      console.warn('Calls: the room\'s event windows could not be read', error);
    }
    const chosen = EventWindowPanel.current(windows, this.now());
    if (!chosen) {
      this.slot.remove();
      return;
    }
    this.slot.replaceChildren(this.line(chosen));
  }

  /** The window on now, else the next one to start; null when none is ahead. */
  static current(windows, now) {
    return (Array.isArray(windows) ? windows : [])
      .map((window) => ({ ...window, starts: Date.parse(window?.startsAt), ends: Date.parse(window?.endsAt) }))
      .filter((window) => typeof window.title === 'string' && Number.isFinite(window.starts) && Number.isFinite(window.ends) && window.ends > now)
      .sort((a, b) => a.starts - b.starts)[0] ?? null;
  }

  // "This room is for <strong>Capstone Demo Day</strong>, 1:00 – 3:00 PM": the title stands out, as text.
  line(window) {
    const zone = window.timezone || undefined;
    const day = (at) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(at));
    const time = new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit' }).formatRange(new Date(window.starts), new Date(window.ends));
    const sameDay = day(window.starts) === day(this.now());
    const date = new Intl.DateTimeFormat('en-US', { timeZone: zone, weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(window.starts));
    const words = String((sameDay ? this.words.for : this.words.for_on) ?? '').replace('{date}', date).replace('{time}', time);
    const [before, after = ''] = words.split('{title}');
    const line = CallDom.el('p', 'ocs__text');
    line.append(before, CallDom.el('strong', '', { text: window.title }), after);
    return line;
  }

  update() {}

  destroy() {
    this.slot.replaceChildren();
  }
}
