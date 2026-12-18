// The call itself: shared screens across the top, then one cell per person: two big cells a row
// while the call is small, the grammar's card grid once it grows, and one column on a phone. Each
// person keeps the same cell and <video> while the call goes on; render() only sets a stream that
// changed and moves cells whose order changed, so nothing that is playing gets rebuilt.
//
// Your own shared screen is never played back on your page: sharing the whole screen (or this
// window) would show the call inside itself, again and again. You get a line saying you're sharing,
// with Stop sharing, as the others see your screen. Their screens each have Full screen.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';

/**
 * new CallStage({root, strings, onStopShare, timers}); render(snapshot) after every change;
 * react(identity, reaction) shows a reaction on someone's cell; destroy() when the call ends.
 */
export class CallStage {
  constructor({ root, strings, onStopShare = null, timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) } }) {
    this.strings = strings;
    this.t = strings.text;
    this.onStopShare = onStopShare;
    this.timers = timers;
    this.reactions = new Map(); // identity -> {emoji, timer} while their reaction shows
    this.screens = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call': 'screens' } });
    this.grid = CallDom.el('div', 'ocs__grid ocs__grid--col2', { attrs: { 'data-call': 'cells' } });
    root.append(this.screens, this.grid);
    this.cells = new Map(); // identity -> cell parts
    this.shared = new Map(); // identity -> screen parts
    this.people = []; // the last snapshot's people, to redraw a cell when a reaction comes or goes
  }

  /** Shows a reaction on someone's cell for reaction_seconds; a new one from them replaces it. */
  react(identity, reaction) {
    const emoji = CallModel.reaction(reaction, this.strings);
    if (!emoji) return;
    const shown = this.reactions.get(identity);
    if (shown) this.timers.clear(shown.timer);
    const timer = this.timers.set(() => {
      this.reactions.delete(identity);
      this.refresh(identity);
    }, (this.strings.reaction_seconds ?? 4) * 1000);
    this.reactions.set(identity, { emoji, timer });
    this.refresh(identity);
  }

  refresh(identity) {
    const person = this.people.find((p) => p.identity === identity);
    const parts = this.cells.get(identity);
    if (person && parts) this.updateCell(parts, person);
  }

  render(snapshot) {
    this.renderScreens(snapshot.screens);
    const people = CallModel.order(snapshot.people);
    this.people = people;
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
    this.reactions.forEach(({ timer }) => this.timers.clear(timer));
    this.reactions.clear();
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
    const video = CallDom.video(person.name);
    // Double-click a camera for full screen, as with a screen.
    const onFull = () => CallStage.fullScreen(video);
    video.addEventListener('dblclick', onFull);
    const parts = { cell, media, name, pills, video, onFull, stream: null, avatar: null, avatarName: null };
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
    const pills = [];
    const reaction = this.reactions.get(person.identity);
    if (reaction) pills.push(CallDom.el('b', 'ocs__status-pill', { text: reaction.emoji, attrs: { 'data-call': 'reaction' } }));
    if (person.hand) pills.push(CallDom.pill(`✋ ${this.t.hand_raised}`, 'warn'));
    pills.push(...CallModel.roleLabels(person.roles, this.strings).map((label) => CallDom.pill(label)));
    if (person.speaking) pills.push(CallDom.pill(this.t.speaking, 'good'));
    else if (!person.micOn) pills.push(CallDom.pill(this.t.muted, 'neutral'));
    return pills;
  }

  dropCell(identity) {
    const parts = this.cells.get(identity);
    parts.video.removeEventListener('dblclick', parts.onFull);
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
        parts = screen.isSelf ? this.ownScreen() : this.screenOf(screen);
        this.screens.appendChild(parts.figure);
        this.shared.set(screen.identity, parts);
      }
      if (parts.video && parts.stream !== screen.stream) {
        parts.video.srcObject = screen.stream;
        parts.stream = screen.stream;
      }
    });
  }

  // Someone else's screen: the video, whose it is, and Full screen.
  screenOf(screen) {
    const label = CallModel.format(this.t.screen_of, { name: screen.name });
    // A div, not a <figure>: the browser's figure margins would indent it.
    const figure = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call': 'screen' } });
    const video = CallDom.video(label);
    const row = CallDom.el('p', 'ocs__links');
    const full = CallDom.button(this.t.full_screen, 'ocs__btn small', { hook: 'full-screen', icon: 'fa-expand' });
    const onFull = () => CallStage.fullScreen(video);
    full.addEventListener('click', onFull);
    video.addEventListener('dblclick', onFull);
    row.append(CallDom.el('span', 'ocs__text', { text: label }), full);
    figure.append(video, row);
    return { figure, video, stream: null, release: () => { full.removeEventListener('click', onFull); video.removeEventListener('dblclick', onFull); } };
  }

  // Yours: no playback (it would show the call inside itself), only a line and Stop sharing.
  ownScreen() {
    const figure = CallDom.callout(`${this.t.you_are_sharing} `);
    figure.dataset.call = 'own-screen';
    const stop = CallDom.button(this.t.stop_sharing, 'ocs__btn small alert-red', { hook: 'stop-share', icon: 'fa-stop' });
    const onStop = () => this.onStopShare?.();
    stop.addEventListener('click', onStop);
    figure.appendChild(stop);
    return { figure, video: null, stream: null, release: () => stop.removeEventListener('click', onStop) };
  }

  /** Full screen for a player, where the browser allows it; the browser's Escape leaves it. */
  static fullScreen(video) {
    const ask = video.requestFullscreen ?? video.webkitRequestFullscreen ?? video.webkitEnterFullscreen;
    try {
      const asked = ask?.call(video);
      asked?.catch?.((error) => console.warn('Calls: full screen was refused', error));
    } catch (error) {
      console.warn('Calls: full screen was refused', error);
    }
  }

  dropScreen(identity) {
    const parts = this.shared.get(identity);
    parts.release?.();
    if (parts.video) parts.video.srcObject = null;
    parts.figure.remove();
    this.shared.delete(identity);
  }
}
