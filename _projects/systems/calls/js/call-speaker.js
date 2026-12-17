// Who Speaker view puts on the big pane: a shared screen first; otherwise the newest person who has
// talked for a moment, held a moment after they stop, so the pane doesn't flick between people who
// interrupt each other. Never yourself unless you are alone.

/** new CallSpeaker({settleMs, holdMs}); pick(people, at) returns an identity. */
export class CallSpeaker {
  constructor({ settleMs = 600, holdMs = 1500 } = {}) {
    this.settleMs = settleMs;
    this.holdMs = holdMs;
    this.current = null;
    this.since = new Map(); // identity -> when they started talking
    this.lastHeard = -Infinity;
  }

  pick(people, at) {
    const others = people.filter((person) => !person.isSelf);
    if (!others.length) return this.choose(people[0]?.identity ?? null, at);
    const sharing = others.find((person) => person.screen);
    if (sharing) return this.choose(sharing.identity, at);
    const present = new Set(others.map((person) => person.identity));
    [...this.since.keys()].filter((identity) => !present.has(identity)).forEach((identity) => this.since.delete(identity));
    others.forEach((person) => {
      if (person.speaking) this.since.set(person.identity, this.since.get(person.identity) ?? at);
      else this.since.delete(person.identity);
    });
    if (!present.has(this.current)) this.choose(others[0].identity, -Infinity);
    if (this.since.has(this.current)) {
      this.lastHeard = at;
      return this.current;
    }
    // The newest of the others who have talked long enough, once the current one has been quiet
    // for the hold (or never spoke at all).
    const [challenger] = [...this.since]
      .filter(([, start]) => at - start >= this.settleMs)
      .sort((a, b) => b[1] - a[1]);
    if (challenger && at - this.lastHeard >= this.holdMs) this.choose(challenger[0], at);
    return this.current;
  }

  choose(identity, at) {
    this.current = identity;
    this.lastHeard = at;
    return identity;
  }
}
