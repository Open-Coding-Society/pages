// What the room should know whatever the TV shows, as status pills for the header of the layer that has
// the screen (the board's status row, the shared screens' header): "Reconnecting…" while the feed can't
// be reached (the layer keeps its last state, so the TV is never blank) and, while the room's own camera
// and mic are in the call, a line that says so. A room TV's layer is a whole screen and a room screen
// never shows a toast, so nothing goes over the board or the shared screens. No live regions: nobody
// listens to a TV across a room. The words are each layer's own (reconnecting, room_device).
export class DisplayHealth {
  /** [<b class="ocs__status-pill">] for a paired feed: the room device's line first, then Reconnecting. */
  static pills(feed, words, document = globalThis.document) {
    if (feed?.kind !== 'paired') return [];
    const pills = [];
    if (feed.sections?.['room-device']?.live === true) pills.push(DisplayHealth.pill(document, words?.room_device, 'ocs__status-pill--good ocs__status-pill--live'));
    if (feed.connection === 'lost') pills.push(DisplayHealth.pill(document, words?.reconnecting, 'ocs__status-pill--warn ocs__status-pill--waiting'));
    return pills;
  }

  static pill(document, text, tone) {
    const pill = document.createElement('b');
    pill.className = `ocs__status-pill ${tone}`;
    pill.textContent = text ?? '';
    return pill;
  }
}
