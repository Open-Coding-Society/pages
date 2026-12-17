// One match night ranking: the chosen list in order and the rest below it. Rows move with Move up and
// Move down, the arrow keys on a row's buttons, Add and Remove, or by dragging; every change is said in
// the status line a screen reader hears ("Team Nova moved to 2nd"). A pointer move slides the rows
// (Motion.flip); a key press changes them at once, as the motion rules ask. Names go in as text.

function make(tag, className = '', text = null, attrs = {}) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== null && text !== undefined) element.textContent = String(text);
  Object.entries(attrs).forEach(([name, value]) => element.setAttribute(name, String(value)));
  return element;
}

/** new MatchRanking({ root, items, ranked, max, words, motion, onChange }).render() */
export class MatchRanking {
  constructor({ root, items, ranked = [], max = 10, words, motion = null, onChange = () => {}, locale }) {
    this.root = root;
    this.items = new Map((items ?? []).map(item => [item.key, item]));
    this.ranked = ranked.filter(key => this.items.has(key));
    this.max = max;
    this.words = words;
    this.motion = motion;
    this.onChange = onChange;
    this.locale = locale;
    this.dragging = null;
    this.parts = {};
  }

  static fill(template, values = {}) {
    return String(template ?? '').replace(/\{(\w+)\}/g, (whole, key) => (key in values ? String(values[key]) : whole));
  }

  /** "1st", "2nd", "3rd", "4th" from the words' ordinal patterns, by the locale's ordinal rules. */
  ordinal(n) {
    let rule = 'other';
    try {
      rule = new Intl.PluralRules(this.locale ?? 'en', { type: 'ordinal' }).select(n);
    } catch {
      rule = 'other';
    }
    const ordinals = this.words.ordinals ?? {};
    return MatchRanking.fill(ordinals[rule] ?? ordinals.other ?? '{n}', { n });
  }

  value() {
    return [...this.ranked];
  }

  render() {
    this.parts.ranked = make('ol', 'ocs__board', null, { 'data-list': 'ranked', 'aria-label': this.words.ranked });
    this.parts.unranked = make('ol', 'ocs__board', null, { 'data-list': 'unranked', 'aria-label': this.words.unranked });
    // Small, so the title row it shares keeps the kicker's height and both lists start level.
    this.parts.status = make('small', '', null, { role: 'status', 'aria-live': 'polite' });
    this.parts.limit = make('p', 'ocs__text', MatchRanking.fill(this.words.full, { max: this.max }));
    this.parts.rankedHolder = make('div', 'ocs__stack');
    this.parts.unrankedHolder = make('div', 'ocs__stack');
    // Each list sits right under its title (a group isn't a stack, so the title's own margin is the space).
    // The ranked list's title row also says each move, so an empty announcement takes no room.
    const rankedTitle = make('div', 'ocs__card-header');
    rankedTitle.append(make('h4', 'ocs__section-title', this.words.ranked), this.parts.status);
    const rankedGroup = make('div');
    rankedGroup.append(rankedTitle, this.parts.rankedHolder);
    const unrankedGroup = make('div');
    unrankedGroup.append(make('h4', 'ocs__section-title', this.words.unranked), this.parts.unrankedHolder);
    this.root.replaceChildren(rankedGroup, unrankedGroup);
    this.draw();
  }

  draw() {
    const rows = this.ranked.map((key, index) => this.rankedRow(key, index));
    this.parts.ranked.replaceChildren(...rows);
    this.parts.rankedHolder.replaceChildren(rows.length ? this.parts.ranked : make('p', 'ocs__text', this.words.empty_ranked));
    const rest = [...this.items.keys()].filter(key => !this.ranked.includes(key));
    this.parts.unranked.replaceChildren(...rest.map(key => this.unrankedRow(key)));
    const full = this.ranked.length >= this.max;
    this.parts.unrankedHolder.replaceChildren(...(rest.length ? [this.parts.unranked] : [make('p', 'ocs__text', this.words.all_ranked)]),
      ...(full && rest.length ? [this.parts.limit] : []));
  }

  rankedRow(key, index) {
    const item = this.items.get(key);
    const row = make('li', 'ocs__board-row', null, { 'data-key': key, draggable: 'true' });
    // Three icon buttons, each named for what it does (and its word as the tooltip), so a phone row keeps
    // room for the name; the only button in an unranked row keeps its word.
    const up = this.button(this.words.move_up, 'fa-arrow-up', 'up', MatchRanking.fill(this.words.move_up_label, { name: item.label }), true);
    const down = this.button(this.words.move_down, 'fa-arrow-down', 'down', MatchRanking.fill(this.words.move_down_label, { name: item.label }), true);
    const remove = this.button(this.words.remove, 'fa-xmark', 'remove', MatchRanking.fill(this.words.remove_label, { name: item.label }), true);
    up.disabled = index === 0;
    down.disabled = index === this.ranked.length - 1;
    up.addEventListener('click', event => this.move(key, -1, MatchRanking.byPointer(event)));
    down.addEventListener('click', event => this.move(key, 1, MatchRanking.byPointer(event)));
    remove.addEventListener('click', () => this.remove(key));
    [up, down, remove].forEach(button => button.addEventListener('keydown', event => this.arrow(event, key, button)));
    const actions = make('p', 'ocs__links ocs__board-end');
    actions.append(up, down, remove);
    // A board row has four cells in order (time, what, where, end); an empty where keeps the buttons in the end column.
    row.append(make('b', 'ocs__board-time', this.ordinal(index + 1)), make('b', 'ocs__board-what', item.label), make('em', 'ocs__board-where'), actions);
    row.addEventListener('dragstart', event => {
      this.dragging = key;
      event.dataTransfer?.setData?.('text/plain', key);
      if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
    });
    row.addEventListener('dragover', event => {
      if (this.dragging) event.preventDefault();
    });
    row.addEventListener('drop', event => {
      event.preventDefault();
      const dragged = this.dragging ?? event.dataTransfer?.getData?.('text/plain');
      this.dragging = null;
      if (dragged && dragged !== key) this.place(dragged, this.ranked.indexOf(key), true);
    });
    row.addEventListener('dragend', () => { this.dragging = null; });
    return row;
  }

  unrankedRow(key) {
    const item = this.items.get(key);
    const row = make('li', 'ocs__board-row', null, { 'data-key': key });
    const add = this.button(this.words.add, 'fa-plus', 'add', MatchRanking.fill(this.words.add_label, { name: item.label }));
    add.classList.add('ocs__board-end');
    add.disabled = this.ranked.length >= this.max;
    add.addEventListener('click', () => this.add(key));
    row.append(make('b', 'ocs__board-time'), make('b', 'ocs__board-what', item.label), make('em', 'ocs__board-where'), add);
    return row;
  }

  // A click with no pointer behind it (detail 0) came from Enter or Space.
  static byPointer(event) {
    return Number(event?.detail) > 0;
  }

  move(key, delta, animate) {
    const from = this.ranked.indexOf(key);
    this.place(key, from + delta, animate);
    this.keepFocus(key, delta < 0 ? 'up' : 'down');
  }

  // Keyboard users stay on the moved row: on the same button while it still works, else on its other
  // move, else on Remove (a disabled button can't hold focus).
  keepFocus(key, action) {
    // A browser's querySelectorAll is a NodeList, which has forEach but no find: spread it first.
    const row = [...this.parts.ranked.querySelectorAll('[data-key]')].find(node => node.dataset.key === key);
    const buttons = row ? [...row.querySelectorAll('button')] : [];
    const order = [action, action === 'up' ? 'down' : 'up', 'remove'];
    order.map(name => buttons.find(button => button.dataset.action === name && !button.disabled)).find(Boolean)?.focus?.();
  }

  // ArrowUp and ArrowDown on any of a row's buttons move the row at once (a key press never animates)
  // and keep focus on that button; at the top or bottom the key is left to the browser.
  arrow(event, key, button) {
    const delta = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!delta || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const to = this.ranked.indexOf(key) + delta;
    if (to < 0 || to >= this.ranked.length) return;
    event.preventDefault();
    this.place(key, to, false);
    this.keepFocus(key, button.dataset.action);
  }

  place(key, to, animate) {
    const from = this.ranked.indexOf(key);
    if (from < 0 || to < 0 || to >= this.ranked.length || to === from) return;
    this.ranked.splice(from, 1);
    this.ranked.splice(to, 0, key);
    // The rows are the same nodes in a new order, so FLIP can slide each from where it was, and the
    // focused button stays the same button.
    const rows = new Map([...this.parts.ranked.querySelectorAll('[data-key]')].map(row => [row.dataset.key, row]));
    const reorder = move => this.ranked.forEach(item => move(rows.get(item), null));
    const flip = animate ? this.motion?.Motion?.flip : null;
    if (flip) flip.call(this.motion.Motion, this.parts.ranked, reorder, { duration: 300 });
    else reorder((node, before) => this.parts.ranked.insertBefore(node, before));
    this.relabel();
    this.say(MatchRanking.fill(this.words.moved, { name: this.items.get(key).label, place: this.ordinal(to + 1) }));
    this.onChange(this.value());
  }

  // After a move: each row's place and which of its moves still make sense.
  relabel() {
    const rows = this.parts.ranked.querySelectorAll('[data-key]');
    rows.forEach((row, index) => {
      row.querySelector('.ocs__board-time').textContent = this.ordinal(index + 1);
      row.querySelectorAll('button').forEach(button => {
        if (button.dataset.action === 'up') button.disabled = index === 0;
        if (button.dataset.action === 'down') button.disabled = index === rows.length - 1;
      });
    });
  }

  add(key) {
    if (this.ranked.length >= this.max || this.ranked.includes(key)) return;
    this.ranked.push(key);
    this.draw();
    this.say(MatchRanking.fill(this.words.added, { name: this.items.get(key).label, place: this.ordinal(this.ranked.length) }));
    this.onChange(this.value());
  }

  remove(key) {
    this.ranked = this.ranked.filter(item => item !== key);
    this.draw();
    this.say(MatchRanking.fill(this.words.removed, { name: this.items.get(key).label }));
    this.onChange(this.value());
  }

  say(text) {
    this.parts.status.textContent = text;
  }

  button(label, icon, action, ariaLabel, iconOnly = false) {
    const button = make('button', 'ocs__btn small ocs__btn--icon', null, { type: 'button', 'data-action': action, 'aria-label': ariaLabel });
    button.append(make('i', `fas ${icon}`, null, { 'aria-hidden': 'true' }));
    if (iconOnly) button.setAttribute('title', label);
    else button.append(document.createTextNode(label));
    return button;
  }
}
