// Pair mode (data/call_panels/pair.yml, docs/code-together.md). Start picks the drivers from the team members in
// the call (PUT /api/calls/{id}/pair {action: start}); a moderator's Start first asks whether the mentor drives too
// ("Mentor can drive"). Idle, it is one button in the toolbar's row; running (or choosing) it takes a line of its own
// under the row (the grammar's ocs__viewer__line), so a phone's toolbar keeps its buttons whole. The room's pair
// section says who drives and when the turn
// ends, so every laptop and the TV count the same turn. Laptops show the driver's name; the TV shows "Driver" only.
// When the turn comes to this person: "Your turn to drive", Show my screen (the page's own Share button, with its
// own browser prompt) and Pull first (git pull to copy), a haptic tap, and the knock cue only when sounds are on.
// When it passes on, the last driver's screen keeps showing until they stop it themselves.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { CallState } from './call-state.js';
import { PairModel } from './pair-model.js';

/** CallPair.mount(slot, context) -> {update(state), destroy()}. */
export class CallPair {
  static mount(slot, context) {
    return new CallPair(slot, context);
  }

  constructor(slot, context) {
    this.slot = slot;
    this.context = context;
    this.words = context.text ?? {};
    this.room = context.room ?? {};
    this.timers = context.timers ?? globalThis;
    this.now = context.now ?? (() => Date.now());
    this.motion = context.motion ?? null;
    this.pair = null;
    this.yourTurn = false;
    this.turnOver = false;
    this.message = '';
    this.busy = new Set(); // hooks of the buttons whose request is out
    this.copied = false;
    this.choosing = false; // a moderator's Start is open on Who drives?
    this.tick = null;
    // A toolbar row, named for screen readers: no heading, the turn prompts under it.
    this.row = CallDom.el('div', 'ocs__links', { attrs: { role: 'group', 'aria-label': this.words.title ?? '' } });
    this.body = CallDom.el('div', 'ocs__stack');
    slot.replaceChildren(this.row);
    this.draw();
  }

  get identity() {
    return this.context.self?.identity ?? null;
  }

  update(state) {
    const pair = CallState.sectionOf(state, 'pair');
    // Every room change reaches every panel: only pair mode or the people's names redraw this one.
    const seen = JSON.stringify([pair, this.people().map((person) => [person.identity, person.name])]);
    if (seen === this.seen) return;
    this.seen = seen;
    const fresh = PairModel.newTurn(this.pair, pair);
    const wasDriving = this.pair?.driver === this.identity;
    if (!pair) {
      this.yourTurn = false;
      this.turnOver = false;
    } else if (fresh && pair.driver === this.identity) {
      // A turn that comes to you taps and knocks; seeing pair mode first while you drive (a start, a reload) doesn't.
      if (this.pair !== null) this.turnCame();
      else this.yourTurn = true;
    } else if (fresh) {
      this.yourTurn = false;
      this.turnOver = wasDriving;
    }
    this.pair = pair ?? null;
    this.draw();
  }

  shareButton() {
    return this.slot.ownerDocument?.documentElement?.querySelector?.('[data-call="share"]') ?? null;
  }

  turnCame() {
    this.yourTurn = true;
    this.copied = false;
    this.motion?.Haptics?.tap?.();
    if (this.motion?.SoundCues?.enabled) this.motion.SoundCues.play('knock');
  }

  people() {
    return this.context.people?.snapshot?.().people ?? [];
  }

  nameOf(identity) {
    return this.people().find((person) => person.identity === identity)?.name ?? this.words.someone ?? '';
  }

  // hook names the button that sent it: it stays disabled (aria-busy) until Spring answers, so it isn't sent twice.
  async send(method, body = null, hook = null) {
    if (hook && this.busy.has(hook)) return;
    this.message = '';
    if (hook) {
      this.busy.add(hook);
      this.draw();
    }
    try {
      await this.context.api.request(method, `/${this.room.id}/pair`, body ?? undefined);
    } catch (error) {
      this.message = this.context.reasonWords?.(error?.reason) ?? '';
    } finally {
      if (hook) this.busy.delete(hook);
    }
    this.draw();
  }

  button(label, className, hook, icon) {
    const button = CallDom.button(label, className, { hook, icon });
    if (this.busy.has(hook)) {
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
    }
    return button;
  }

  draw() {
    if (this.tick) this.timers.clearTimeout(this.tick);
    this.tick = null;
    if (this.pair) this.choosing = false;
    const { row, below } = this.pair ? this.running() : this.idle();
    if (this.message) below.push(CallDom.callout(this.message));
    this.slot.classList.toggle('ocs__viewer__line', Boolean(this.pair) || this.choosing);
    this.row.replaceChildren(...row);
    this.body.replaceChildren(...below);
    // Under the row only while there's a prompt: an empty box would still take the toolbar's gap.
    if (below.length && this.body.parentNode !== this.slot) this.slot.appendChild(this.body);
    else if (!below.length) this.body.remove();
  }

  idle() {
    const start = this.button(this.words.start, 'ocs__btn small', 'pair-start', 'fa-people-arrows');
    start.setAttribute('title', this.words.idle ?? '');
    const row = [start];
    if (!this.room.canModerate) {
      start.addEventListener('click', () => this.start(false, 'pair-start'));
      return { row, below: [] };
    }
    start.setAttribute('aria-expanded', String(this.choosing));
    start.addEventListener('click', () => {
      this.choosing = !this.choosing;
      this.draw();
    });
    if (this.choosing) row.push(...this.choice());
    return { row, below: [] };
  }

  // Who drives? Students, or Students and the mentor ("Mentor can drive"); Cancel closes it.
  choice() {
    const students = this.button(this.words.start_students, 'ocs__btn small accent', 'pair-start-students', 'fa-play');
    students.addEventListener('click', () => this.start(false, 'pair-start-students'));
    const mentor = this.button(this.words.start_with_mentor, 'ocs__btn small', 'pair-start-mentor', 'fa-play');
    mentor.addEventListener('click', () => this.start(true, 'pair-start-mentor'));
    const cancel = this.button(this.words.cancel, 'ocs__btn small', 'pair-choice-cancel', 'fa-xmark');
    cancel.addEventListener('click', () => {
      this.choosing = false;
      this.draw();
    });
    return [CallDom.el('small', '', { text: this.words.choose ?? '' }), students, mentor, cancel];
  }

  start(mentorCanDrive, hook) {
    return this.send('PUT', { action: 'start', mentorCanDrive }, hook);
  }

  running() {
    const pair = this.pair;
    const left = PairModel.left(pair, this.now());
    const over = !pair.paused && left <= 0;
    const line = CallDom.el('p', `ocs__countdown${over ? ' ocs__countdown--over' : left <= 10000 && !pair.paused ? ' ocs__countdown--warn' : ''}`, {
      text: over ? this.words.over : CallModel.format(pair.paused ? this.words.paused ?? '' : this.words.driving ?? '', { name: this.nameOf(pair.driver), time: PairModel.clock(left) }),
      attrs: { role: 'timer', 'data-call': 'pair-line' },
    });
    const row = [line];
    const below = [];
    const next = PairModel.upNext(pair, this.people().map((person) => person.identity));
    if (next) row.push(CallDom.el('small', '', { text: CallModel.format(this.words.up_next ?? '', { name: this.nameOf(next) }) }));
    if (this.yourTurn && pair.driver === this.identity) below.push(this.turnCard());
    if (this.turnOver && pair.driver !== this.identity && this.shareButton()?.getAttribute('aria-pressed') === 'true') below.push(this.turnOverCard());
    const toggle = pair.paused
      ? this.button(this.words.resume, 'ocs__btn small', 'pair-resume', 'fa-play')
      : this.button(this.words.pause, 'ocs__btn small', 'pair-pause', 'fa-pause');
    toggle.addEventListener('click', () => this.send('PUT', { action: pair.paused ? 'resume' : 'pause' }, pair.paused ? 'pair-resume' : 'pair-pause'));
    const nextDriver = this.button(this.words.next, over ? 'ocs__btn small accent' : 'ocs__btn small', 'pair-next', 'fa-forward');
    nextDriver.addEventListener('click', () => this.send('PUT', { action: 'next' }, 'pair-next'));
    const end = this.button(this.words.end, 'ocs__btn small', 'pair-end', 'fa-stop');
    end.addEventListener('click', () => this.send('DELETE', null, 'pair-end'));
    row.push(toggle, nextDriver, end);
    if (!pair.paused && !over) this.tick = this.timers.setTimeout(() => { this.tick = null; this.draw(); }, ((left % 1000) + 1000) % 1000 || 1000);
    return { row, below };
  }

  turnCard() {
    const card = CallDom.el('div', 'ocs__callout ocs__stack', { attrs: { role: 'status', 'data-call': 'pair-your-turn' } });
    card.appendChild(CallDom.el('strong', '', { text: this.words.your_turn }));
    const share = this.shareButton();
    const links = [];
    if (share) {
      const show = CallDom.button(this.words.show_screen, 'ocs__btn small accent', { hook: 'pair-show-screen', icon: 'fa-display' });
      show.addEventListener('click', () => share.click());
      links.push(show);
    }
    card.appendChild(CallDom.el('p', 'ocs__text', { text: this.words.pull_first }));
    const copy = CallDom.button(this.copied ? this.words.copied : this.words.copy, 'ocs__btn small', { hook: 'pair-pull-copy', icon: 'fa-copy' });
    copy.addEventListener('click', async () => {
      try {
        await (this.context.clipboard ?? globalThis.navigator?.clipboard).writeText(this.words.pull_command);
        this.copied = true;
      } catch (error) {
        this.copied = false;
      }
      this.draw();
    });
    card.append(CallDom.links(CallDom.el('code', '', { text: this.words.pull_command, attrs: { 'data-call': 'pair-pull' } }), copy, ...links));
    return card;
  }

  turnOverCard() {
    const card = CallDom.el('div', 'ocs__callout ocs__stack', { attrs: { role: 'status', 'data-call': 'pair-turn-over' } });
    const stop = CallDom.button(this.words.stop_screen, 'ocs__btn small', { hook: 'pair-stop-screen', icon: 'fa-display' });
    stop.addEventListener('click', () => {
      this.turnOver = false;
      this.shareButton()?.click();
      this.draw();
    });
    card.append(CallDom.el('p', 'ocs__text', { text: this.words.turn_over }), CallDom.links(stop));
    return card;
  }

  destroy() {
    if (this.tick) this.timers.clearTimeout(this.tick);
    this.slot.replaceChildren();
  }
}
