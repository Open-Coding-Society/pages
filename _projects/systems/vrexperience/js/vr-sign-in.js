// The VR sign-in, inside the page. It never sends anybody to /login: that is the OCS account, which is another one.
import { make } from './dom.js';

/**
 * @param {object} options
 * @param {object} options.words every word the hub shows; this reads sign_in
 * @param {object} options.source js/vr-source.js
 * @param {Function} options.onSignedIn called after the server said yes, with the user ID it knows them by. When it returns a promise the form stays busy
 *   until that settles, and says what went wrong if it rejects, such as a browser that didn't keep the cookie
 */
export class VrSignIn {
  #words;
  #source;
  #onSignedIn;
  #busy = false;
  #uid = make('input', {
    id: 'vrhub-sign-in-uid', className: 'ocs__input', type: 'text', name: 'username', autocomplete: 'username',
    autocapitalize: 'none', spellcheck: false, required: true, 'aria-describedby': 'vrhub-sign-in-about',
  });
  #password = make('input', {
    id: 'vrhub-sign-in-password', className: 'ocs__input', type: 'password', name: 'password', autocomplete: 'current-password', required: true,
  });
  #button = make('button', { type: 'submit', className: 'ocs__btn accent fill medium' });
  #reason = make('div', { role: 'status' });
  #problem = make('div', { role: 'alert' }); // always on the page, so a screen reader hears what is put in it

  constructor({ words, source, onSignedIn }) {
    this.#words = words.sign_in;
    this.#source = source;
    this.#onSignedIn = onSignedIn;
    const { title, about, not_ocs: notOcs, user_id: userId, password, submit, help } = this.#words;
    this.#button.textContent = submit;
    // noValidate: an empty field is answered in the hub's own words, below.
    this.element = make('form', { className: 'ocs__card ocs__stack vr-hub__sign-in', noValidate: true, 'aria-labelledby': 'vrhub-sign-in-title' },
      this.#reason,
      make('h2', { id: 'vrhub-sign-in-title', className: 'ocs__section-title' }, title),
      make('p', { id: 'vrhub-sign-in-about', className: 'ocs__text' }, `${about} ${notOcs}`),
      this.#field(this.#uid, userId),
      this.#field(this.#password, password),
      this.#problem,
      make('div', {}, this.#button),
      make('p', { className: 'ocs__text' }, help));
    this.element.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!this.#busy) this.#submit();
    });
  }

  focus() { this.#uid.focus(); }

  /** True while a sign-in is on its way. */
  get busy() { return this.#busy; }

  /** Says over the form why it is there, such as an account that can't be used. It stays until it is called with ''. */
  explain(text = '') {
    if (this.#reason.textContent !== text) this.#reason.replaceChildren(...this.#banner(text)); // the same words aren't read out twice
  }

  /** Empties the form, for the next person at this computer. */
  clear() {
    this.#uid.value = '';
    this.#password.value = '';
    this.#say('');
    this.explain('');
  }

  #field(input, label) {
    return make('div', { className: 'ocs__field' }, make('label', { className: 'ocs__label', htmlFor: input.id }, label), input);
  }

  async #submit() {
    const uid = this.#uid.value.trim();
    if (!uid || !this.#password.value) {
      this.#fail(this.#words.missing, uid ? this.#password : this.#uid);
      return;
    }
    this.#say('');
    this.#setBusy(true);
    try {
      const known = await this.#send(uid);
      if (known) await this.#enter(known);
    } finally {
      this.#setBusy(false);
    }
  }

  /** The user ID as the server has it when it said yes, else null. The password is gone from the page either way. */
  async #send(uid) {
    try {
      const answer = await this.#source.signIn(uid, this.#password.value);
      return answer?.user?.uid ?? uid;
    } catch (error) {
      this.#fail(error.status === 401 ? this.#words.wrong : error.message, this.#password);
      return null;
    } finally {
      this.#password.value = '';
    }
  }

  async #enter(uid) {
    try {
      await this.#onSignedIn(uid);
      this.clear();
    } catch (error) {
      // A 401 straight after a sign-in means the browser didn't send the cookie back.
      if (error.status === 401) this.#fail(this.#words.not_kept, this.#password);
      else if (error.status !== undefined) this.#fail(error.message, this.#password);
      else {
        this.#fail(this.#words.unexpected, this.#password);
        throw error; // a mistake in the page itself, so the console should have it
      }
    }
  }

  /** The button stays enabled while it waits: a disabled one would lose the keyboard's place. */
  #setBusy(busy) {
    this.#busy = busy;
    this.element.setAttribute('aria-busy', String(busy));
    this.#button.textContent = busy ? this.#words.busy : this.#words.submit;
    if (busy) this.#button.setAttribute('data-state', 'pending');
    else this.#button.removeAttribute('data-state');
  }

  #fail(text, field) {
    this.#say(text);
    field.focus();
  }

  #say(text) {
    this.#problem.replaceChildren(...this.#banner(text));
  }

  #banner(text) {
    return text ? [make('div', { className: 'ocs__banner ocs__banner--bad' }, make('p', { className: 'ocs__banner-text' }, text))] : [];
  }
}
