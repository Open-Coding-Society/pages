// The call itself: shared screens first, then one tile per person (the grammar's figure.ocs__pane).
// Gallery shows everyone, two a row while the call is small, then three, then four a row;
// Speaker puts the person talking (CallSpeaker) large above a strip of the rest. Each person keeps
// the same tile and <video> while the call goes on: render() changes only what changed and moves
// only tiles whose order changed, so nothing playing is rebuilt. New tiles rise in, leaving ones
// fade (Motion.leave) while the rest slide (Motion.flip); a shared screen leaves at once (privacy).
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { CallSpeaker } from './call-speaker.js';

/**
 * new CallStage({root, strings, motion}); render(snapshot) after every change; setView('gallery' |
 * 'speaker'); setCues({handFor, weak, reactions}); paneFor(identity); onPane(fn); destroy().
 */
export class CallStage {
  constructor({ root, strings, motion = null, view = 'gallery', now = () => Date.now(), speaker = new CallSpeaker(), onVisibility = null, enterFirst = false }) {
    this.enterFirst = enterFirst; // let in after a wait: the others' tiles rise as your own arrives
    this.strings = strings;
    this.t = strings.text;
    this.motion = motion;
    this.view = view;
    this.now = now;
    this.speaker = speaker;
    this.root = root;
    // Shared screens get their row above the tiles only while there is one (an empty row would
    // add the stack's gap and push the tiles below the aside's top).
    this.screens = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call': 'screens' } });
    // A plain wrapper, so `hidden` holds: it holds one tile.
    this.spotlight = CallDom.el('div', '', { attrs: { 'data-call': 'spotlight', hidden: '' } });
    this.grid = CallDom.el('div', 'ocs__grid ocs__grid--col2', { attrs: { 'data-call': 'cells' } });
    root.append(this.spotlight, this.grid);
    this.tiles = new Map(); // identity -> a tile's parts
    this.shared = new Map(); // identity -> a shared screen's parts
    this.paneListeners = new Set();
    this.cues = { handFor: () => null, weak: new Set(), reactions: new Map() };
    this.rendered = false;
    this.columns = null;
    this.last = null;
    this.watch = CallStage.observer(onVisibility);
  }

  // Off-screen tiles can ask their sender to pause video to this page (the mesh's media care).
  static observer(onVisibility) {
    if (!onVisibility || typeof globalThis.IntersectionObserver !== 'function') return null;
    return new globalThis.IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const identity = entry.target.dataset.identity;
        if (identity) onVisibility(identity, entry.isIntersecting);
      });
    });
  }

  render(snapshot) {
    this.last = snapshot;
    this.renderScreens(snapshot.screens);
    const people = CallModel.order(snapshot.people);
    const columns = CallStage.columnsFor(people.length, this.strings);
    const layoutChanged = this.columns !== null && this.columns !== columns;
    this.columns = columns;
    this.layout();
    const present = new Set(people.map((person) => person.identity));
    [...this.tiles.keys()].filter((identity) => !present.has(identity)).forEach((identity) => this.dropTile(identity));
    people.forEach((person) => this.updateTile(this.tiles.get(person.identity) ?? this.makeTile(person), person));
    const spot = this.view === 'speaker' && people.length > 1 ? this.speaker.pick(people, this.now()) : null;
    this.place(spot, people, layoutChanged);
    this.rendered = true;
  }

  /** 'gallery' or 'speaker'; the tiles move, nothing is rebuilt. */
  setView(view) {
    if (view === this.view) return;
    this.view = view;
    if (this.last) this.render(this.last);
  }

  /** What the tiles say besides names: handFor(identity) words, weak identities, reactions by identity. */
  setCues(cues) {
    this.cues = { ...this.cues, ...cues };
    if (this.last) this.render(this.last);
  }

  /** A person's tile, for a tool drawn over it (pointer ink). */
  paneFor(identity) {
    return this.tiles.get(identity)?.tile ?? null;
  }

  /** fn({identity, pane, present}) when a tile comes or goes; returns a way to stop. */
  onPane(fn) {
    this.paneListeners.add(fn);
    return () => this.paneListeners.delete(fn);
  }

  destroy() {
    this.watch?.disconnect();
    [...this.tiles.keys()].forEach((identity) => this.dropTile(identity, { instant: true }));
    [...this.shared.keys()].forEach((identity) => this.dropScreen(identity));
    this.paneListeners.clear();
    this.screens.remove();
    this.spotlight.remove();
    this.grid.remove();
  }

  /** Gallery's columns for a call of this many: 2, 3 or 4 (data/calls.yml). */
  static columnsFor(count, strings) {
    if (count <= strings.large_cells_up_to) return 2;
    return count <= strings.three_a_row_up_to ? 3 : 4;
  }

  // Gallery: the grammar's two-column grid, then its standard grid (three a row, cols-4 for four).
  // Speaker: a strip.
  layout() {
    const gallery = this.view === 'speaker' ? 0 : this.columns;
    this.grid.classList.toggle('ocs__grid--col2', gallery === 2);
    this.grid.classList.toggle('ocs__grid--standard', gallery >= 3);
    this.grid.classList.toggle('cols-4', gallery === 4);
    this.grid.classList.toggle('ocs__grid--strip', gallery === 0);
  }

  // The spotlight holds the speaker's tile; the grid holds the rest in order. Reorders slide, except
  // when the grid's layout class just changed (the sizes change) or before the first render. Tiles
  // move with the kit's Motion.move, so a playing video keeps playing and a tile doesn't rise in
  // again; the speaker who stepped down leaves the spotlight when the grid takes them back.
  place(spot, people, layoutChanged) {
    const spotTile = spot ? this.tiles.get(spot).tile : null;
    if (spotTile && this.spotlight.firstChild !== spotTile) {
      this.moveTile(this.spotlight, spotTile, this.spotlight.firstChild);
      CallStage.resume(spotTile);
    }
    this.spotlight.hidden = !spotTile;
    // The large tile is capped to the screen's height, its camera shown whole (README.md, "Speaker").
    spotTile?.classList.add('ocs__pane--spotlight');
    const order = people.filter((person) => person.identity !== spot).map((person) => this.tiles.get(person.identity).tile);
    order.forEach((tile) => tile.classList.remove('ocs__pane--spotlight'));
    if (!order.some((tile, index) => this.grid.children[index] !== tile)) return;
    const move = (moveTo = (tile, before) => this.moveTile(this.grid, tile, before)) => order.forEach((tile) => {
      moveTo(tile, null);
      CallStage.resume(tile);
    });
    const focused = order.some((tile) => tile.contains(globalThis.document?.activeElement ?? null));
    if (this.motion && this.rendered && !layoutChanged && !focused) this.motion.Motion.flip(this.grid, move);
    else move();
  }

  moveTile(parent, tile, before = null) {
    if (this.motion) this.motion.Motion.move(parent, tile, before);
    else parent.insertBefore(tile, before);
  }

  // A <video> moved in the page can pause; a muted autoplaying one starts again.
  static resume(tile) {
    const video = tile.querySelector('video');
    if (video?.srcObject && typeof video.play === 'function') video.play().catch(() => {});
  }

  makeTile(person) {
    const tile = CallDom.el('figure', 'ocs__pane ocs__pane--tile', { attrs: { 'data-identity': person.identity } });
    // New tiles rise in once the call is on screen; the first render's tiles just appear (or rise,
    // all but yours, when you were let in after a wait).
    if (this.rendered || (this.enterFirst && !person.isSelf)) tile.classList.add('ocs__enter');
    if (person.isSelf) tile.style.setProperty?.('--ocs-pane-name', 'ocs-self');
    const label = CallDom.el('figcaption', 'ocs__pane-label');
    const parts = {
      tile, label, video: CallStage.video(person.name), stream: null, avatar: null, avatarName: null, words: null,
    };
    tile.append(label);
    this.tiles.set(person.identity, parts);
    this.watch?.observe(tile);
    this.paneListeners.forEach((fn) => fn({ identity: person.identity, pane: tile, present: true }));
    return parts;
  }

  static video(label) {
    const video = CallDom.el('video', 'ocs__pane-media', { attrs: { autoplay: '', playsinline: '', muted: '', 'aria-label': label } });
    video.muted = true;
    return video;
  }

  updateTile(parts, person) {
    if (parts.stream !== person.camera) {
      parts.video.srcObject = person.camera;
      if (person.camera && parts.stream === null) this.motion?.Motion.firstFrame(parts.video);
      parts.stream = person.camera;
    }
    if (parts.avatarName !== person.name) {
      parts.avatar = CallDom.avatar(person.name);
      parts.avatarName = person.name;
      parts.video.setAttribute('aria-label', person.name);
    }
    const shown = person.camera ? parts.video : parts.avatar;
    const current = parts.tile.firstChild;
    if (current !== shown) {
      if (current && current !== parts.label) current.remove();
      parts.tile.insertBefore(shown, parts.label);
    }
    parts.tile.classList.toggle('ocs__pane--waiting', !person.camera);
    parts.tile.classList.toggle('ocs__pane--speaking', Boolean(person.speaking));
    this.label(parts, person);
  }

  // The label: whose (<b>), then state words as pills. Rebuilt only when the words change.
  label(parts, person) {
    const name = CallModel.nameOf(person, this.strings);
    const hand = this.cues.handFor(person.identity);
    const weak = this.cues.weak.has(person.identity);
    const reaction = this.cues.reactions.get(person.identity) ?? null;
    const roles = CallModel.roleLabels(person.roles, this.strings);
    const words = JSON.stringify([name, roles, hand, weak, reaction?.id ?? null, Boolean(person.speaking), Boolean(person.micOn)]);
    if (words === parts.words) return;
    const hadReaction = parts.reactionId ?? null;
    parts.words = words;
    parts.reactionId = reaction?.id ?? null;
    const pills = roles.map((role) => CallDom.pill(role));
    if (hand) pills.push(CallDom.iconPill(hand, 'fa-hand', 'warn'));
    if (person.speaking) pills.push(CallDom.pill(this.t.speaking, 'good'));
    else if (!person.micOn) pills.push(CallDom.pill(this.t.muted, 'neutral'));
    if (weak) pills.push(CallDom.iconPill(this.t.weak_connection, 'fa-wifi', 'bad'));
    if (reaction) {
      const pill = CallDom.iconPill(this.t.reactions[reaction.id], reaction.icon, 'good');
      if (hadReaction !== reaction.id) pill.classList.add('ocs__enter');
      pill.dataset.call = 'reaction';
      pills.push(pill);
    }
    parts.label.replaceChildren(CallDom.el('b', '', { text: name }), ...pills);
  }

  dropTile(identity, { instant = false } = {}) {
    const parts = this.tiles.get(identity);
    // The stage forgets them at once, so a quick rejoin makes a new tile.
    this.tiles.delete(identity);
    this.watch?.unobserve(parts.tile);
    this.paneListeners.forEach((fn) => fn({ identity, pane: parts.tile, present: false }));
    const gone = () => {
      parts.video.srcObject = null;
      parts.tile.remove();
    };
    if (this.motion && !instant && parts.tile.parentNode) this.motion.Motion.leave(parts.tile).then(gone, gone);
    else gone();
  }

  renderScreens(screens) {
    const present = new Set(screens.map((screen) => screen.identity));
    [...this.shared.keys()].filter((identity) => !present.has(identity)).forEach((identity) => this.dropScreen(identity));
    screens.forEach((screen) => {
      let parts = this.shared.get(screen.identity);
      if (!parts) {
        const label = CallModel.format(this.t.screen_of, { name: screen.name });
        const figure = CallDom.el('figure', 'ocs__pane', { attrs: { 'data-screen-of': screen.identity } });
        if (this.rendered) figure.classList.add('ocs__enter');
        const video = CallStage.video(label);
        figure.append(video, CallDom.el('figcaption', 'ocs__pane-label', { text: label }));
        this.screens.appendChild(figure);
        if (this.screens.parentNode !== this.root) this.root.insertBefore(this.screens, this.spotlight);
        parts = { figure, video, stream: null };
        this.shared.set(screen.identity, parts);
      }
      if (parts.stream !== screen.stream) {
        parts.video.srcObject = screen.stream;
        parts.stream = screen.stream;
      }
    });
  }

  // A screen that stops sharing leaves at once: nothing of it lingers on anyone's page.
  dropScreen(identity) {
    const parts = this.shared.get(identity);
    parts.video.srcObject = null;
    parts.figure.remove();
    this.shared.delete(identity);
    if (!this.screens.children.length) this.screens.remove();
  }
}
