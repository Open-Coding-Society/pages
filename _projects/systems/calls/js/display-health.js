// The room TV's overlay (data/display_modules/health.yml): what the room should know whatever layer
// shows. "Reconnecting…" in a pill while the feed can't be reached (the board below keeps its last
// state, so the TV is never blank), and, while the room's own camera and mic are in the call, the
// banner that says so for as long as they are. Nothing at all while the TV is well: the layer stays
// hidden. No live regions: nobody listens to a TV across a room.
export class DisplayHealth {
  constructor(layer, context) {
    this.layer = layer;
    this.words = context.text ?? {};
    this.notices = new Map(); // what -> element on screen
    layer.hidden = true;
  }

  static mount(layer, context) {
    return new DisplayHealth(layer, context);
  }

  /** The overlay always shows when it has something; it never takes the screen from another layer. */
  wants() {
    return false;
  }

  update(feed) {
    if (!feed) return;
    const paired = feed.kind === 'paired';
    this.notice('room-device', paired && feed.sections?.['room-device']?.live === true, () => {
      const banner = this.el('div', 'ocs__banner ocs__banner--live');
      banner.appendChild(this.el('p', 'ocs__banner-text', this.words.room_device));
      return banner;
    });
    this.notice('reconnecting', paired && feed.connection === 'lost', () => this.el('b', 'ocs__status-pill ocs__status-pill--warn ocs__status-pill--waiting', this.words.reconnecting));
    this.layer.hidden = this.notices.size === 0;
  }

  destroy() {
    this.notices.clear();
    this.layer.replaceChildren();
  }

  // Adds a notice the first time it is needed and takes it away when it isn't.
  notice(what, needed, make) {
    const shown = this.notices.get(what);
    if (needed && !shown) {
      const element = make();
      this.notices.set(what, element);
      this.layer.appendChild(element);
    } else if (!needed && shown) {
      shown.remove();
      this.notices.delete(what);
    }
  }

  el(tag, className, text = null) {
    const node = document.createElement(tag);
    node.className = className;
    if (text !== null) node.textContent = text;
    return node;
  }
}
