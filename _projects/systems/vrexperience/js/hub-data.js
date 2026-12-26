// What the hub knows while somebody is signed in. The views ask here and not at the source, so an answer is asked for
// once, and when they sign out there is one place to empty.
import { sameAccount } from './hub-router.js';

/** Nobody is signed in any more, or not the person who asked. Views ignore it. Its status is the server's 401. */
export class SignedOutError extends Error {
  constructor(options) {
    super('Nobody is signed in to OCS', options);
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

/** An answer to compare with another one. The time the server answered at is different every time and says nothing. */
const comparable = (answer) => JSON.stringify(answer, (name, value) => (name === 'server_time' ? undefined : value));

export class HubData {
  #source;
  #onSignedOut;
  #onOther;
  #person = null;
  #classId = null;
  #answers = new Map(); // key -> the promise every caller gets
  #arrived = new Map(); // key -> { answer: that promise, found, at }, once it is here. `at` is when it was asked for
  #checking = null; // while the server is asked whether this is still the same person. Settles with the error, or null
  #unsure = null; // the error, when the last time it was asked that no answer came
  #visit = 0; // goes up when everything is emptied: an answer asked for in an earlier visit belongs to nobody

  /**
   * @param {object} options
   * @param {object} options.source js/vr-source.js or js/sample-source.js
   * @param {Function} [options.onSignedOut] called once when a sign-in ends, after everything is emptied. With the
   *   server's 403 when they are signed in and it refuses them, such as an account that was switched off, or with its error
   *   when it says that somebody else is signed in now. The second argument is the person who is here instead, when that is known
   * @param {Function} [options.onOther] called after that with the person who is signed in instead, or with the same one when
   *   they have another role now
   */
  constructor({ source, onSignedOut = () => {}, onOther = () => {} }) {
    this.#source = source;
    this.#onOther = onOther;
    this.#onSignedOut = onSignedOut;
  }

  /** Who is signed in, as /api/id says it, or null. */
  get person() { return this.#person; }

  /** The chosen class, a number or null. It stays chosen from tab to tab. */
  get classId() { return this.#classId; }

  set classId(value) { this.#classId = toClassId(value); }

  /**
   * Finds out who is signed in. Rejects with a SignedOutError when nobody is. A 403 here is about the account itself:
   * vr-backend refuses it everything, so it ends the sign-in. From any other route a 403 is an ordinary error.
   */
  load(options) {
    const before = this.#person;
    const asked = this.#ask('person', () => this.#source.me(), options, (person) => {
      // Another tab can sign in as somebody else, and a role can be taken away. What was kept isn't for them then.
      const isOther = this.#person && !sameAccount(this.#person, person);
      if (isOther) this.#end(undefined, person);
      this.#person = person;
      this.#source.expect?.(person.uid); // the sample has no server to tell
      if (isOther) this.#onOther(person);
    }).catch((error) => {
      if (before && error.status === 403) this.#end(error);
      throw error;
    });
    if (before && options?.fresh) this.#hold(asked);
    return asked;
  }

  /** Until this answer is here, #certain() lets nothing else be asked. */
  #hold(asked) {
    const checking = asked.then(() => null, (error) => error).then((unsure) => {
      if (this.#checking === checking) {
        this.#checking = null;
        this.#unsure = unsure;
      }
      return unsure;
    });
    this.#checking = checking;
  }

  /**
   * Settles when it is certain who is here, before anything is asked for: it could be somebody else's work, shown under the
   * last one's name. Without an answer to that, nothing is asked. The next try asks again who it is.
   */
  async #certain() {
    if (!this.#checking) this.load({ fresh: true }).catch(() => {}); // it goes on in #checking, for everybody who waits
    const error = await this.#checking;
    if (error) throw Object.assign(error, { isUnsent: true }); // a change that wasn't sent can't have been saved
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
      if (this.#person) this.load({ fresh: true }).catch(() => {}); // #send waits for this answer, not for an older one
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

  /**
   * Asks again for what the page shows, when it is older than `olderThan` milliseconds: the classes, the chosen class's
   * results, your own work, and the progress of `uid`, or else your own. The kept answers change together, when all the new ones
   * are here, so nobody waits for this or sees half of it. True when one of them is really different.
   *
   * A refresh that doesn't work keeps what there was, and says nothing. A 401 ends the sign-in, as it does anywhere. When
   * the server couldn't say who is here, nothing is asked: the answers could be somebody else's.
   */
  async refresh({ uid = this.#person?.uid, olderThan = 0 } = {}) {
    if (this.#checking) await this.#checking;
    if (this.#unsure || !this.#person) return false;
    const classId = this.#classId;
    const at = Date.now();
    const asked = [
      ['classes', () => this.#source.classes()],
      ['mine', () => this.#source.mine()],
      [`results/${classId}`, () => this.#source.classResults(classId)],
      [`progress/${uid}`, () => this.#source.progress(uid)],
    ].map(([key, request]) => ({ key, request, kept: this.#arrived.get(key) }))
      .filter(({ key, kept }) => kept && kept.answer === this.#answers.get(key) && at - kept.at >= olderThan);
    let answers;
    try {
      answers = await Promise.all(asked.map(({ request }) => this.#send(request).then((found) => ({ found }), (error) => {
        if (error.status === 404) return { gone: true }; // the class was deleted: that is news, not a failure
        throw error;
      })));
    } catch (_) {
      return false;
    }
    return asked.map(({ key, kept }, index) => this.#swap(key, kept, answers[index], at)).includes(true);
  }

  /** True when the kept answer made place for a different one. One that was asked for again meanwhile is newer than both. */
  #swap(key, kept, { found, gone = false }, at) {
    if (this.#answers.get(key) !== kept.answer) return false;
    if (gone) return this.#answers.delete(key);
    if (comparable(found) === comparable(kept.found)) {
      kept.at = at;
      return false;
    }
    const answer = Promise.resolve(found);
    this.#answers.set(key, answer);
    this.#arrived.set(key, { answer, found, at });
    return true;
  }

  /** Empties everything. A request on its way rejects with a SignedOutError when its answer arrives. */
  clear() {
    this.#visit += 1;
    this.#answers.clear();
    this.#arrived.clear();
    this.#checking = null;
    this.#unsure = null;
    this.#person = null;
    this.#source.expect?.(null);
    this.#classId = null;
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

  #end(refusal, other) {
    const wasSignedIn = this.#person !== null;
    this.clear();
    if (wasSignedIn) this.#onSignedOut(refusal, other);
  }

  /** The answer kept under `key`, or a new one. `arrived` sees a new one before anybody else does. */
  #ask(key, request, { fresh = false } = {}, arrived = () => {}) {
    if (!fresh && this.#answers.has(key)) return this.#answers.get(key);
    const at = Date.now();
    const answer = this.#send(request, (found) => {
      arrived(found);
      if (this.#answers.get(key) === answer) this.#arrived.set(key, { answer, found, at });
    }, { isCheck: key === 'person' }).catch((error) => {
      if (this.#answers.get(key) === answer) this.#answers.delete(key); // so the next call tries again
      throw error;
    });
    this.#answers.set(key, answer);
    return answer;
  }

  /** One request for whoever is signed in now. It rejects with a SignedOutError when they aren't any more. `isCheck`: it asks who that is. */
  #send(request, arrived = () => {}, { isCheck = false } = {}) {
    const visit = this.#visit;
    const signedIn = this.#person !== null;
    const allowed = () => {
      if (visit !== this.#visit) throw new SignedOutError();
      return request();
    };
    return new Promise((resolve) => { resolve(!isCheck && (this.#checking || this.#unsure) ? this.#certain().then(allowed) : request()); }).then((found) => {
      if (visit !== this.#visit) throw new SignedOutError();
      arrived(found);
      return found;
    }, (error) => {
      if (visit !== this.#visit) throw new SignedOutError({ cause: error });
      if (error.status !== 401 && !error.isSomebodyElse) throw error;
      // One asked before the sign-in says nothing about the person who has signed in since.
      if (signedIn) this.#end(error.isSomebodyElse ? error : undefined);
      throw new SignedOutError({ cause: error });
    });
  }
}
