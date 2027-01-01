// Sign-up, sign-in, logout and the signed-in user. FlaskSession is the core every site has (OCS
// for Business); SpringSession extends it for sites that also run Spring (OCS for Education) and
// does each step on Spring too. Flask's step must work. Spring's is reported, never thrown, so a
// Spring failure never undoes a Flask account or sign-in.
import { BackendError } from './backend.js';

export class FlaskSession {
  constructor({ flask }) {
    this.flask = flask;
  }

  get usesSpring() {
    return false;
  }

  // Whether signing up as this account type (see account-types.js) also creates a Spring account.
  createsSpringAccount(type) {
    return false;
  }

  // Creates the account in Flask. `type` is its account type, which only SpringSession needs.
  // Resolves { flask: true, spring, needsApproval }, where spring is
  // null here and, in SpringSession, a promise of Spring's own result, so the page can show Flask's
  // result first. needsApproval: Flask made the account inactive until a Teacher or Admin approves it.
  // Rejects with a BackendError whose message is what to show (status 0: Flask is unreachable).
  async signUp(account, type) {
    let answer;
    try {
      answer = await this.flask.request('/api/user', { method: 'POST', body: account });
    } catch (error) {
      if (error.status === 0) throw error;
      throw signUpRefused(error.status, error.body);
    }
    // Not a JSON object (an error page from a proxy, or "null") is a failure too. Flask answers a
    // created account with 200.
    if (!isObject(answer) || answer.success === false) throw signUpRefused(200, answer);
    return { flask: true, spring: null, needsApproval: answer.active === false };
  }

  // Signs in to Flask. Resolves Flask's answer, which says whether the student must re-verify.
  // Rejects with a BackendError (status 0: Flask is unreachable).
  async signIn(uid, password) {
    const answer = await this.flask.request('/api/authenticate', { method: 'POST', body: { uid, password } });
    return { flask: isObject(answer) ? answer : undefined };
  }

  async signOut() {
    try {
      await this.flask.request('/api/authenticate', { method: 'DELETE' });
    } catch (error) {
      console.error('python logout failed:', error);
    }
  }

  // The signed-in user, or null when nobody is signed in, Flask can't be reached, or the answer
  // isn't a user (a proxy's error page, for example). `signedOut` is true only when Flask itself said
  // that nobody is signed in.
  async currentUser() {
    this.signedOut = false;
    try {
      const user = await this.flask.request('/api/id');
      return isObject(user) ? user : null;
    } catch (error) {
      this.signedOut = error.status === 401;
      if (error.status) console.warn('HTTP status code: ' + error.status);
      else console.error('Fetch error: ', error);
      return null;
    }
  }
}

export class SpringSession extends FlaskSession {
  constructor({ flask, spring }) {
    super({ flask });
    this.spring = spring;
  }

  get usesSpring() {
    return true;
  }

  // Yes, unless the type says no: a guest's Spring account would be a full account.
  createsSpringAccount({ springAccount = true } = {}) {
    return springAccount;
  }

  // After Flask accepts the account, creates it in Spring as well. `spring` is a promise of
  // { created, error } that never rejects; error is Spring's own text, "HTTP <status>", or
  // "Spring server unreachable".
  async signUp(account, type) {
    const result = await super.signUp(account, type);
    if (!this.createsSpringAccount(type)) return result;
    return { ...result, spring: this.#createSpringAccount(account) };
  }

  async #createSpringAccount(account) {
    try {
      await this.spring.request('/api/person/create', { method: 'POST', body: account });
      return { created: true, error: '' };
    } catch (error) {
      console.warn('Spring signup failed:', error.status, error.body);
      return { created: false, error: springErrorText(error) };
    }
  }

  // Signs in to Flask and Spring at the same time. Rejects only when Flask refuses; spring is
  // false when only Spring refused. When both accept, Spring is told what Flask knows about the
  // account's roles (see #confirmRole). A Flask refusal carries springLock and springTries too
  // (see #signInToSpring).
  async signIn(uid, password) {
    const spring = this.#signInToSpring(uid, password);
    let flask;
    try {
      ({ flask } = await super.signIn(uid, password));
    } catch (error) {
      ({ lock: error.springLock, tries: error.springTries } = await spring);
      throw error;
    }
    const { signedIn, lock, tries } = await spring;
    if (signedIn) await this.#confirmRole(flask);
    return { flask, spring: signedIn, springLock: lock, springTries: tries };
  }

  // Which mentors a Teacher or Admin has verified is kept in Flask, so Spring cannot see it. At sign-in
  // Flask signs a short statement about the account (`role_attestation`); Spring checks the signature and
  // gives the person ROLE_MENTOR, or takes it away. A refusal is only logged, so it never stops a sign-in:
  // the person simply keeps the roles they had.
  async #confirmRole(flaskAnswer) {
    const attestation = flaskAnswer && flaskAnswer.role_attestation;
    if (typeof attestation !== 'string' || attestation === '') return;  // Flask signed nothing (no shared secret)
    try {
      await this.spring.request('/api/person/mentor/confirm', { method: 'POST', body: { attestation } });
    } catch (error) {
      console.warn('Spring did not accept the role statement from Flask:', error.status);
    }
  }

  // Resolves { signedIn, lock, tries }. lock is null unless Spring refused with 429 after too many
  // wrong passwords; then it is { seconds }, the time left on the lock, or null when Spring did not
  // say. tries is null unless Spring refused with 401 and said { left, lockMinutes }: the wrong
  // passwords left before the lock and how long it lasts.
  async #signInToSpring(uid, password) {
    try {
      await this.spring.request('/authenticate', { method: 'POST', body: { uid, password } });
      await this.spring.request('/api/person/get');
      return { signedIn: true, lock: null, tries: null };
    } catch (error) {
      console.error('Spring login failed:', error.message);
      return {
        signedIn: false,
        lock: error.status === 429 ? springLock(error.body) : null,
        tries: error.status === 401 ? springTries(error.body) : null,
      };
    }
  }

  async signOut() {
    await super.signOut();
    try {
      await this.spring.request('/api/logout', { method: 'POST' });
    } catch (error) {
      console.error('java logout failed:', error);
    }
  }

  // Whether Spring still has this browser signed in. Resolves false when Spring refuses, and
  // rejects when Spring can't be reached, since then nothing is known.
  async springSignedIn() {
    try {
      await this.spring.request('/api/person/get');
      return true;
    } catch (error) {
      if (error.status === 0) throw error;
      return false;
    }
  }
}

// SpringSession only when the site has a Spring backend (createBackends makes it for spring: true).
export function createSession({ flask, spring }) {
  return spring ? new SpringSession({ flask, spring }) : new FlaskSession({ flask });
}

function signUpRefused(status, answer) {
  const message = isObject(answer) && answer.message ? answer.message : `Flask signup failed (${status})`;
  const error = new BackendError({ status, method: 'POST', path: '/api/user', body: answer });
  error.message = message;
  return error;
}

// Spring's /api/person/create answers errors as {"error": "..."}, for example a uid conflict.
function springErrorText(error) {
  if (error.status === 0) return 'Spring server unreachable';
  return isObject(error.body) && error.body.error ? error.body.error : `HTTP ${error.status}`;
}

// Spring's 429 from /authenticate is {"message", "retryAfterSeconds"}; an older Spring sends only text.
function springLock(body) {
  const seconds = isObject(body) ? Number(body.retryAfterSeconds) : NaN;
  return { seconds: Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : null };
}

// Spring's 401 from /authenticate is {"message", "triesLeft", "lockMinutes"}; an older Spring sends only text.
function springTries(body) {
  const left = isObject(body) ? Number(body.triesLeft) : NaN;
  const lockMinutes = isObject(body) ? Number(body.lockMinutes) : NaN;
  if (!Number.isInteger(left) || left < 1) return null;
  return { left, lockMinutes: Number.isFinite(lockMinutes) && lockMinutes > 0 ? lockMinutes : null };
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
