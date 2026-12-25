// What the hub knows while somebody is signed in. The views ask here and not at the source, so an answer is asked for
// once, and signing out has one place to empty.

/** Nobody is signed in any more, or not the person who asked. Views ignore it. Its status is the server's 401. */
export class SignedOutError extends Error {
  constructor(options) {
    super('Nobody is signed in to VR', options);
    this.name = 'SignedOutError';
    this.status = 401;
  }
}

/** Somebody else's progress was asked for, and they aren't in the chosen class. Nothing was sent. */
export class NotInClassError extends Error {
  constructor(uid) {
    super('This learner is not in the chosen class');
    this.name = 'NotInClassError';
    this.uid = uid;
  }
}

/** A class id as the server gives it. An address has it as text. */
function toClassId(value) {
  const id = Number(value ?? NaN);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export class HubData {
  #source;
  #onSignedOut;
  #person = null;
  #classId = null;
  #answers = new Map(); // key -> the promise every caller gets
  #visit = 0; // goes up when everything is emptied: an answer asked for in an earlier visit belongs to nobody

  /**
   * @param {object} options
   * @param {object} options.source js/vr-source.js or js/sample-source.js
   * @param {Function} [options.onSignedOut] called once when a sign-in ends, after everything is emptied
   */
  constructor({ source, onSignedOut = () => {} }) {
    this.#source = source;
    this.#onSignedOut = onSignedOut;
  }

  /** Who is signed in, as /api/id says it, or null. */
  get person() { return this.#person; }

  /** The chosen class, a number or null. It stays chosen from tab to tab. */
  get classId() { return this.#classId; }

  set classId(value) { this.#classId = toClassId(value); }

  /** Finds out who is signed in. Rejects with a SignedOutError when nobody is. */
  load(options) {
    return this.#ask('person', () => this.#source.me(), options, (person) => {
      // Another tab can sign in as somebody else. The cookie is theirs now, so what was kept isn't this person's.
      if (this.#person && this.#person.uid !== person.uid) this.#end();
      this.#person = person;
    });
  }

  catalog(options) { return this.#ask('catalog', () => this.#source.catalog(), options); }

  mine(options) { return this.#ask('mine', () => this.#source.mine(), options); }

  classes(options) { return this.#ask('classes', () => this.#source.classes(), options); }

  /** results(), results(3), results({ fresh: true }) or results(3, { fresh: true }) */
  results(classId = this.#classId, options = undefined) {
    if (classId !== null && typeof classId === 'object') return this.results(this.#classId, classId);
    const id = toClassId(classId);
    if (id === null) return Promise.reject(new Error('No class is chosen'));
    return this.#ask(`results/${id}`, () => this.#source.classResults(id), options);
  }

  /** One learner's progress: your own, or somebody's in the chosen class. */
  progress(uid, options) {
    const ask = () => this.#ask(`progress/${uid}`, () => this.#source.progress(uid), options);
    if (uid === this.#person?.uid) return ask();
    const visit = this.#visit;
    return this.#checkInClass(uid).then(() => {
      if (visit !== this.#visit) throw new SignedOutError();
      return ask();
    });
  }

  /**
   * One change: `send(source)` makes the request. Afterwards the classes and their results are asked for again, also
   * when the change was refused, because what was kept may be out of date then too.
   */
  async change(send) {
    try {
      return await this.#send(() => send(this.#source));
    } finally {
      [...this.#answers.keys()].filter((key) => key === 'classes' || key.startsWith('results/'))
        .forEach((key) => this.#answers.delete(key));
    }
  }

  /**
   * Whom a teacher can pick from: {people: [{uid, name, role, active, sections}], sections: {abbreviation: name}}.
   * The server says more about an account, such as its email. That is dropped here, and nothing of it is kept.
   */
  async people() {
    const [{ accounts }, sections] = await Promise.all([
      this.#send(() => this.#source.accounts()),
      this.#send(() => this.#source.sections()).catch((error) => {
        if (error instanceof SignedOutError) throw error;
        return []; // without their names, the course sections show as their short names
      }),
    ]);
    return {
      people: accounts.map(({ uid, name, role, active, sections: own }) => ({ uid, name, role, active, sections: own ?? [] })),
      sections: Object.fromEntries(sections.map(({ abbreviation, name }) => [abbreviation, name])),
    };
  }

  /** Empties everything. A request on its way rejects with a SignedOutError when its answer arrives. */
  clear() {
    this.#visit += 1;
    this.#answers.clear();
    this.#person = null;
    this.#classId = null;
  }

  /**
   * Empties everything at once, then waits for the server. Rejects when the server couldn't be told: the browser is
   * then still signed in, though nothing is shown, and signOut() can be called again.
   */
  async signOut() {
    const told = this.#source.signOut?.(); // the sample has nobody to sign out
    this.#end();
    await told;
  }

  async #checkInClass(uid) {
    let classId;
    let rows = [];
    do { // another class can be chosen while this one loads
      classId = this.#classId;
      if (classId === null) throw new NotInClassError(uid);
      ({ rows } = await this.results(classId));
    } while (classId !== this.#classId);
    if (!rows.some((row) => row.uid === uid)) throw new NotInClassError(uid);
  }

  #end() {
    const wasSignedIn = this.#person !== null;
    this.clear();
    if (wasSignedIn) this.#onSignedOut();
  }

  /** The answer kept under `key`, or a new one. `arrived` sees a new one before anybody else does. */
  #ask(key, request, { fresh = false } = {}, arrived = () => {}) {
    if (!fresh && this.#answers.has(key)) return this.#answers.get(key);
    const answer = this.#send(request, arrived).catch((error) => {
      if (this.#answers.get(key) === answer) this.#answers.delete(key); // so the next call tries again
      throw error;
    });
    this.#answers.set(key, answer);
    return answer;
  }

  /** One request for whoever is signed in now. It rejects with a SignedOutError when they aren't any more. */
  #send(request, arrived = () => {}) {
    const visit = this.#visit;
    const signedIn = this.#person !== null;
    return new Promise((resolve) => { resolve(request()); }).then((found) => {
      if (visit !== this.#visit) throw new SignedOutError();
      arrived(found);
      return found;
    }, (error) => {
      if (visit !== this.#visit) throw new SignedOutError({ cause: error });
      if (error.status !== 401) throw error;
      // One asked before the sign-in says nothing about the person who has signed in since.
      if (signedIn) this.#end();
      throw new SignedOutError({ cause: error });
    });
  }
}
