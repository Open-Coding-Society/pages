// What the room should know whatever the TV shows, drawn inside the layer that has the screen (the board,
// the shared screens): a room TV's layer is a whole screen with its own background and a room screen
// never shows a toast, so nothing is laid over the board or the screens. "Reconnecting…" is a pill in the
// corner while the feed can't be reached (the layer keeps its last state, so the TV is never blank); while
// the room's own camera and mic are in the call, the live banner across the top says so (UI-DIRECTION
// 5.6). The banner is kept from feed to feed, so it drops in once. No live regions: nobody listens to a
// TV across a room. The words are each layer's own (reconnecting, room_device).
export class DisplayHealth {
  /** [<b class="ocs__status-pill">] for the corner: Reconnecting… while a paired TV's feed is lost. */
  static pills(feed, words, document = globalThis.document) {
    if (feed?.kind !== 'paired' || feed.connection !== 'lost') return [];
    const pill = document.createElement('b');
    pill.className = 'ocs__status-pill ocs__status-pill--warn ocs__status-pill--waiting';
    pill.textContent = words?.reconnecting ?? '';
    return [pill];
  }

  /** The room device's banner while the room's camera and mic are in the call: kept, a new one, or null. */
  static banner(feed, words, kept = null, document = globalThis.document) {
    if (feed?.kind !== 'paired' || feed.sections?.['room-device']?.live !== true) return null;
    if (kept) return kept;
    const banner = document.createElement('div');
    banner.className = 'ocs__banner ocs__banner--live';
    const text = document.createElement('p');
    text.className = 'ocs__banner-text';
    text.textContent = words?.room_device ?? '';
    banner.appendChild(text);
    return banner;
  }
}
