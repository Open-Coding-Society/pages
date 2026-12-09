// The call itself: shared screens across the top, then one cell per person: two big cells a row
// while the call is small, the grammar's card grid once it grows, and one column on a phone. Each
// person keeps the same cell and <video> while the call goes on; render() only sets a stream that
// changed and moves cells whose order changed, so nothing that is playing gets rebuilt. A shared
// screen on the room display (/calls/display/) says so, and a moderator gets the button that puts
// it there or takes it off.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';

/**
 * new CallStage({root, strings, canModerate, onDisplay}); render(snapshot) after every change;
 * destroy() when the call ends. onDisplay(screen) asks for a moderator's pick of the room display.
 */
export class CallStage {
  constructor({ root, strings, canModerate = false, onDisplay = null }) {
    this.strings = strings;
    this.t = strings.text;
    this.canModerate = canModerate;
    this.onDisplay = onDisplay;
    this.screens = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call': 'screens' } });
    this.grid = CallDom.el('div', 'ocs__grid ocs__grid--col2', { attrs: { 'data-call': 'cells' } });
    root.append(this.screens, this.grid);
    this.cells = new Map(); // identity -> cell parts
    this.shared = new Map(); // identity -> screen parts
  }

  render(snapshot) {
    this.renderScreens(snapshot.screens);
    const people = CallModel.order(snapshot.people);
    // Big cells, two a row, while a call is small; the card grid's smaller cells once it grows.
    const small = people.length <= this.strings.large_cells_up_to;
    this.grid.classList.toggle('ocs__grid--col2', small);
    this.grid.classList.toggle('ocs__grid--card', !small);
    const present = new Set(people.map((person) => person.identity));
    [...this.cells.keys()].filter((identity) => !present.has(identity)).forEach((identity) => this.dropCell(identity));
    people.forEach((person) => this.updateCell(this.cells.get(person.identity) ?? this.makeCell(person), person));
    const order = people.map((person) => this.cells.get(person.identity).cell);
    if (order.some((cell, index) => this.grid.childNodes[index] !== cell)) order.forEach((cell) => this.grid.appendChild(cell));
  }

  destroy() {
    [...this.cells.keys()].forEach((identity) => this.dropCell(identity));
    [...this.shared.keys()].forEach((identity) => this.dropScreen(identity));
    this.screens.remove();
    this.grid.remove();
  }

  makeCell(person) {
    const cell = CallDom.el('div', 'ocs__grid-cell ocs__stack', { attrs: { 'data-identity': person.identity } });
    const media = CallDom.el('div');
    const name = CallDom.el('strong');
    const pills = CallDom.el('p', 'ocs__links');
    cell.append(media, name, pills);
    const parts = { cell, media, name, pills, video: CallDom.video(person.name), stream: null, avatar: null, avatarName: null };
    this.cells.set(person.identity, parts);
    return parts;
  }

  updateCell(parts, person) {
    if (parts.stream !== person.camera) {
      parts.video.srcObject = person.camera;
      parts.stream = person.camera;
    }
    if (parts.avatarName !== person.name) {
      parts.avatar = CallDom.avatar(person.name);
      parts.avatarName = person.name;
      parts.video.setAttribute('aria-label', person.name);
    }
    const shown = person.camera ? parts.video : parts.avatar;
    if (parts.media.firstChild !== shown) parts.media.replaceChildren(shown);
    parts.name.textContent = CallModel.nameOf(person, this.strings);
    // An empty row would still take a gap, and ocs__links sets display, which beats [hidden].
    const pills = this.pillsFor(person);
    parts.pills.replaceChildren(...pills);
    if (pills.length && !parts.pills.parentNode) parts.cell.appendChild(parts.pills);
    if (!pills.length) parts.pills.remove();
  }

  pillsFor(person) {
    const pills = CallModel.roleLabels(person.roles, this.strings).map((label) => CallDom.pill(label));
    if (person.speaking) pills.push(CallDom.pill(this.t.speaking, 'good'));
    else if (!person.micOn) pills.push(CallDom.pill(this.t.muted, 'neutral'));
    return pills;
  }

  dropCell(identity) {
    const parts = this.cells.get(identity);
    parts.video.srcObject = null;
    parts.cell.remove();
    this.cells.delete(identity);
  }

  renderScreens(screens) {
    const present = new Set(screens.map((screen) => screen.identity));
    [...this.shared.keys()].filter((identity) => !present.has(identity)).forEach((identity) => this.dropScreen(identity));
    screens.forEach((screen) => {
      let parts = this.shared.get(screen.identity);
      if (!parts) {
        const label = CallModel.format(this.t.screen_of, { name: screen.name });
        // A div, not a <figure>: the browser's figure margins would indent it.
        const figure = CallDom.el('div', 'ocs__stack');
        const video = CallDom.video(label);
        const status = CallDom.el('p', 'ocs__links');
        figure.append(video, CallDom.el('p', 'ocs__text', { text: label }), status);
        this.screens.appendChild(figure);
        parts = { figure, video, status, stream: null, onDisplay: false, pill: CallDom.pill(this.t.on_display, 'good'), button: null, onClick: null };
        if (this.canModerate) parts.button = this.displayButton(screen.identity, parts);
        this.shared.set(screen.identity, parts);
      }
      if (parts.stream !== screen.stream) {
        parts.video.srcObject = screen.stream;
        parts.stream = screen.stream;
      }
      parts.onDisplay = screen.onDisplay === true;
      if (parts.onDisplay && !parts.pill.parentNode) parts.status.insertBefore(parts.pill, parts.status.firstChild);
      if (!parts.onDisplay) parts.pill.remove();
      if (parts.button) CallDom.setToggle(parts.button, parts.onDisplay);
      // An empty row is taken out, not hidden: ocs__links sets display, which beats [hidden].
      if (parts.status.childNodes.length === 0) parts.status.remove();
      else if (!parts.status.parentNode) parts.figure.appendChild(parts.status);
    });
  }

  // One label; aria-pressed and the filled look say whether this share is on the room display.
  displayButton(identity, parts) {
    const button = CallDom.button(this.t.show_on_display, 'ocs__btn small', { attrs: { 'data-action': 'display', 'data-identity': identity } });
    parts.onClick = () => this.onDisplay?.({ identity, onDisplay: parts.onDisplay });
    button.addEventListener('click', parts.onClick);
    parts.status.appendChild(button);
    return button;
  }

  dropScreen(identity) {
    const parts = this.shared.get(identity);
    parts.video.srcObject = null;
    parts.button?.removeEventListener('click', parts.onClick);
    parts.figure.remove();
    this.shared.delete(identity);
  }
}
