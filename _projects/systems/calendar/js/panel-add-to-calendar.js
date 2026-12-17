// Add to calendar, the calendar's panel in a call's Tools tab (data/call_panels/add-to-calendar.yml,
// moderators of a group's or a course's call): one link that opens this system's page with the Add
// New Event window filled in from the call. The calls kit's CallLink.forCalendar makes the address
// (the call's link as the Linked doc, "<room> call" as the title, the group by id or the course's
// class group by name), so no /calls/ address is built here. It is loaded by the site's address, as
// the panel host loads panels: a system module never imports another system with "../".

// A path on this site: one leading slash, never two (//host is another site), no spaces or backslashes.
const SITE_PATH = /^\/(?![/\\])[^\s\\?#]*$/;
const CALL_LINK = 'assets/js/projects/calls/call-link.js';

/** AddToCalendarPanel.mount(slot, context) -> {ready, update(state), destroy()}. */
export class AddToCalendarPanel {
  static mount(slot, context) {
    return new AddToCalendarPanel(slot, context);
  }

  constructor(slot, context) {
    this.slot = slot;
    this.context = context;
    this.words = context.text ?? {};
    this.warn = context.warn ?? ((message, error) => console.warn(message, error));
    const document = slot.ownerDocument ?? globalThis.document;
    this.document = document;
    const header = AddToCalendarPanel.el(document, 'div', 'ocs__card-header');
    header.appendChild(AddToCalendarPanel.el(document, 'h3', 'ocs__section-title', this.words.title));
    slot.replaceChildren(header, AddToCalendarPanel.el(document, 'p', 'ocs__text', this.words.body));
    this.ready = this.load();
  }

  // Adds the link once CallLink has made its address. A button and the panel host's stack set their own
  // display, which beats [hidden], so nothing here is hidden: a room with no calendar event (a DM)
  // takes the panel off the page instead.
  async load() {
    try {
      const base = AddToCalendarPanel.base(this.context.baseurl);
      const importModule = this.context.importModule ?? ((url) => import(url));
      const { CallLink } = await importModule(`${base}/${CALL_LINK}`);
      const link = AddToCalendarPanel.el(this.document, 'a', 'ocs__btn accent', this.words.add);
      link.setAttribute('href', AddToCalendarPanel.address(CallLink, this.context, this.words));
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener');
      const links = AddToCalendarPanel.el(this.document, 'p', 'ocs__links');
      links.appendChild(link);
      this.slot.appendChild(links);
    } catch (error) {
      this.slot.remove();
      this.warn('Calendar: this call has no calendar event to add, so Add to calendar is left out', error);
    }
  }

  /** The calendar's Add New Event address for the call in context.room. */
  static address(CallLink, context, words) {
    const room = context.room ?? {};
    const page = context.entry?.page;
    if (typeof page !== 'string' || !SITE_PATH.test(page)) throw new TypeError(`Calendar: the calendar page must be a path on this site, not ${String(page)}`);
    const base = AddToCalendarPanel.base(context.baseurl);
    const title = String(words.call_title ?? '{room}').replace('{room}', String(room.title ?? ''));
    return CallLink.forCalendar({ contextType: room.contextType, contextKey: String(room.contextKey ?? '') }, title, `${base}${page}`, base);
  }

  update() {}

  destroy() {
    this.slot.replaceChildren();
  }

  static base(baseurl) {
    return String(baseurl ?? '').replace(/\/+$/, '');
  }

  static el(document, tag, className, text = null) {
    const node = document.createElement(tag);
    node.className = className;
    if (text !== null) node.textContent = String(text);
    return node;
  }
}
