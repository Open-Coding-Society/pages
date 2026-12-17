// Who is in the call: raised hands first, in the order they went up ("Hand up · 1st"), then
// everyone else, then anyone a moderator paused (they wait in their lobby). A moderator (a teacher,
// by Spring's calls.policy.moderator-roles) gets Lower all while hands are up and, behind each
// person's Manage, Lower hand, Pause or Resume, Remove and other systems' actions (CallPersonHost).
// Nobody gets tools on themselves. A polite live line says who raised a hand or reacted.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';

/**
 * new CallPeople({...}); render(snapshot, {hands}) after every change; announce(words).
 * onAction(action, person) does the asking; onLowerAll() lowers every hand.
 */
export class CallPeople {
  constructor({ root, strings, canModerate, onAction, onLowerAll = null, personHost = null, motion = null }) {
    this.strings = strings;
    this.t = strings.text;
    this.canModerate = canModerate;
    this.onAction = onAction;
    this.personHost = personHost;
    this.motion = motion;
    this.card = CallDom.el('div', 'ocs__stack', { attrs: { 'data-call': 'people' } });
    this.header = CallDom.el('div', 'ocs__card-header');
    this.heading = CallDom.el('h3', 'ocs__section-title', { text: this.t.people });
    this.header.appendChild(this.heading);
    // Lower all joins the header while a hand is up (a button's display would beat `hidden`).
    this.lowerAll = null;
    if (canModerate && onLowerAll) {
      this.lowerAll = CallDom.button(this.t.lower_all, 'ocs__btn small', { hook: 'lower-all', icon: 'fa-hand' });
      this.onLowerAllClick = () => onLowerAll();
      this.lowerAll.addEventListener('click', this.onLowerAllClick);
    }
    this.live = CallDom.el('p', 'ocs__text', { attrs: { role: 'status', 'aria-live': 'polite', 'data-call': 'people-live' } });
    // The grammar's list of people: a row each, with no bullet indent in the narrow aside.
    this.list = CallDom.el('ul', 'ocs__entity-list');
    this.card.append(this.header, this.live, this.list);
    root.appendChild(this.card);
    this.buttons = []; // [button, handler] to take back on the next render
    this.manage = new Map(); // identity -> its Manage <details>
    this.shown = null; // what the list shows, to skip redraws that would change nothing
  }

  /** Polite news for People's live line ("Ben raised a hand", "Ada reacted"). */
  announce(words) {
    this.live.textContent = words;
  }

  // The list redraws only when what it shows changes (talking and muting don't show here), and
  // a Manage someone had open stays open, so a teacher can reach Pause in a lively call.
  render(snapshot, { hands = null } = {}) {
    const inCall = CallModel.order(snapshot.people);
    const people = [...(hands ? hands.sortFirst(inCall) : inCall), ...CallModel.order(snapshot.paused)];
    const handOf = (person) => hands?.labelFor(person.identity) ?? null;
    const shown = JSON.stringify(people.map((p) => [p.identity, p.name, p.isSelf, p.paused, p.roles, handOf(p), this.badgeWords(p)]));
    if (this.lowerAll) {
      if (!people.some((person) => handOf(person))) this.lowerAll.remove();
      else if (this.lowerAll.parentNode !== this.header) this.header.appendChild(this.lowerAll);
    }
    if (shown === this.shown) return;
    this.shown = shown;
    const open = new Set([...this.manage].filter(([, details]) => details.open).map(([identity]) => identity));
    const focus = this.focused();
    const redraw = () => {
      this.release();
      this.manage = new Map();
      this.list.replaceChildren(...people.map((person) => this.row(person, handOf(person))));
      open.forEach((identity) => { if (this.manage.has(identity)) this.manage.get(identity).open = true; });
      if (focus) this.refocus(focus);
    };
    // Raised hands move up the list; the rows slide (never with focus inside, which a redraw keeps).
    if (this.motion && !focus && this.list.children.length) this.motion.Motion.flip(this.list, redraw);
    else redraw();
  }

  badgeWords(person) {
    return this.personHost ? this.personHost.badgesFor(person).map((badge) => badge.text) : [];
  }

  // Which control in the list has keyboard focus, as a person and a control, to give it back after a redraw.
  focused() {
    const active = document.activeElement;
    if (!active || !this.list.contains(active)) return null;
    const row = active.closest('[data-person]');
    if (!row) return null;
    return { identity: row.dataset.person, action: active.dataset.action ?? null, summary: active.tagName === 'SUMMARY' };
  }

  refocus({ identity, action, summary }) {
    const row = [...this.list.children].find((item) => item.dataset.person === identity);
    const target = action ? row?.querySelector(`[data-action="${action}"]`) : (summary ? row?.querySelector('summary') : null);
    target?.focus();
  }

  destroy() {
    this.release();
    if (this.lowerAll) this.lowerAll.removeEventListener('click', this.onLowerAllClick);
    this.card.remove();
  }

  row(person, hand) {
    const item = CallDom.el('li', 'ocs__links', { attrs: { 'data-person': person.identity } });
    item.appendChild(CallDom.el('strong', '', { text: CallModel.nameOf(person, this.strings) }));
    if (hand) item.appendChild(CallDom.iconPill(hand, 'fa-hand', 'warn'));
    CallModel.roleLabels(person.roles, this.strings).forEach((label) => item.appendChild(CallDom.pill(label)));
    if (this.personHost) this.personHost.badgesFor(person).forEach((badge) => item.appendChild(CallDom.pill(badge.text, badge.tone)));
    if (person.paused) item.appendChild(CallDom.pill(this.t.paused, 'warn'));
    if (this.canModerate && !person.isSelf) item.appendChild(this.tools(person, hand));
    else if (!person.isSelf && this.personHost) {
      const extra = this.extraActions(person);
      if (extra.length) item.appendChild(this.menu(person, extra));
    }
    return item;
  }

  // Kept behind Manage so Remove isn't in the everyday view.
  tools(person, hand) {
    const pause = person.paused ? 'resume' : 'pause';
    const own = [
      ...(hand ? [['lower-hand', this.t.lower_hand, 'ocs__btn small']] : []),
      [pause, this.t[pause], 'ocs__btn small'],
      ['remove', this.t.remove, 'ocs__btn small alert-red'],
    ].map(([action, label, className]) => ({ action, label, className, run: () => this.onAction(action, person) }));
    return this.menu(person, [...this.extraActions(person), ...own]);
  }

  // Other systems' actions for this person (room-tv's "Show on the room TV" and the like).
  extraActions(person) {
    if (!this.personHost) return [];
    return this.personHost.actionsFor(person).map((action) => ({
      action: `${action.system}-${action.id}`, label: action.label, className: 'ocs__btn small', run: () => action.run(),
    }));
  }

  menu(person, actions) {
    const details = CallDom.el('details');
    this.manage.set(person.identity, details);
    details.appendChild(CallDom.el('summary', 'ocs__btn small', { text: this.t.manage }));
    const row = CallDom.el('div', 'ocs__links');
    actions.forEach(({ action, label, className, run }) => {
      const button = CallDom.button(label, className, { attrs: { 'data-action': action, 'data-identity': person.identity } });
      button.addEventListener('click', run);
      this.buttons.push([button, run]);
      row.appendChild(button);
    });
    details.appendChild(row);
    return details;
  }

  release() {
    this.buttons.forEach(([button, handler]) => button.removeEventListener('click', handler));
    this.buttons = [];
  }
}
