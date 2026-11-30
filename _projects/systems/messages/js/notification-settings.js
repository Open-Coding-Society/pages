// The notification controls at the top of /dm: the Email alerts and Text alerts switches, Pause
// notifications, and the Notification settings dialog (your phone and carrier, a test on each
// channel, and your chat status). Spring keeps all of it (mvc/notifications) and does the
// sending: an email to the address you sign in with, and a text to the phone you gave on /login,
// whenever someone messages you, @mentions you or replies in your thread. These buttons only
// say what you want.
import { createDialog } from './dialogs.js';
import { PopupMenu } from './popup-menu.js';

/**
 * Pure helpers: the pause lengths, and the words the switches and the pause say.
 */
export class NotificationText {
  static TEXTS = Object.freeze({
    emailOn: 'On',
    emailOff: 'Off',
    smsOn: 'On',
    smsOff: 'Off',
    smsNoPhone: 'Add phone',
    emailTitleOn: 'Emails go to {email} when someone messages you. Press to turn them off.',
    emailTitleOff: 'Email alerts are off. Press to get an email when someone messages you.',
    smsTitleOn: 'Texts go to {phone} when someone messages you. Press to turn them off.',
    smsTitleOff: 'Text alerts are off. Press to get a text when someone messages you.',
    smsTitleNoPhone: 'Add your phone number to get a text when someone messages you.',
    emailTurnedOn: 'Email alerts are on. You’ll get an email at {email} when someone messages you.',
    emailTurnedOff: 'Email alerts are off.',
    smsTurnedOn: 'Text alerts are on. You’ll get a text at {phone} when someone messages you.',
    smsTurnedOff: 'Text alerts are off.',
    smsCantReach: 'Text alerts are on, but pick your carrier in Notification settings so texts can reach your phone.',
    pause: 'Pause',
    paused: 'Paused until {time}',
    pausedFor: 'Notifications paused until {time}. Emails, texts and phone alerts wait until then.',
    resumed: 'Notifications are back on.',
    resume: 'Resume notifications',
    failed: 'Could not change that. Try again.',
    phoneSaved: 'Saved. Texts go to {phone}.',
    phoneRemoved: 'Your phone number is removed. No more texts.',
    testSentEmail: 'Test email sent to {email}. It can take a minute to arrive.',
    testSentSms: 'Test text sent. It can take a minute to arrive.',
    statusSaved: 'Status set.',
    statusCleared: 'Status cleared.',
    unavailable: 'Notification settings aren’t available right now.',
  });

  /** What Pause offers. tomorrow and monday are worked out from the clock. */
  static PAUSES = Object.freeze([
    Object.freeze({ id: '30m', label: '30 minutes', minutes: 30 }),
    Object.freeze({ id: '1h', label: '1 hour', minutes: 60 }),
    Object.freeze({ id: '2h', label: '2 hours', minutes: 120 }),
    Object.freeze({ id: 'tomorrow', label: 'Until tomorrow, 8 AM', until: 'tomorrow' }),
    Object.freeze({ id: 'monday', label: 'Until Monday, 8 AM', until: 'monday' }),
  ]);

  /** How long a status lasts, from the dialog's "Clear after". 0 keeps it. */
  static STATUS_LENGTHS = Object.freeze([
    Object.freeze({ label: 'Don’t clear', minutes: 0 }),
    Object.freeze({ label: '30 minutes', minutes: 30 }),
    Object.freeze({ label: '1 hour', minutes: 60 }),
    Object.freeze({ label: '4 hours', minutes: 240 }),
    Object.freeze({ label: 'Today', minutes: -1 }),
    Object.freeze({ label: 'This week', minutes: 7 * 24 * 60 }),
  ]);

  /** Statuses one click sets, as Slack offers them. */
  static STATUS_PRESETS = Object.freeze([
    Object.freeze({ emoji: '🏫', text: 'In class', minutes: 60 }),
    Object.freeze({ emoji: '💻', text: 'Coding', minutes: 120 }),
    Object.freeze({ emoji: '📚', text: 'Studying', minutes: 120 }),
    Object.freeze({ emoji: '🍕', text: 'Out for lunch', minutes: 60 }),
    Object.freeze({ emoji: '🤒', text: 'Out sick', minutes: -1 }),
  ]);

  /**
   * Minutes from `now` until 8 AM on the next day, or on the next Monday.
   * @param {'tomorrow'|'monday'} until
   * @param {Date} now
   * @returns {number}
   */
  static minutesUntil(until, now = new Date()) {
    const target = new Date(now);
    target.setHours(8, 0, 0, 0);
    if (until === 'monday') {
      const days = ((8 - now.getDay()) % 7) || 7; // the next Monday, never today
      target.setDate(target.getDate() + days);
    } else {
      target.setDate(target.getDate() + 1);
    }
    return Math.max(1, Math.round((target.getTime() - now.getTime()) / 60000));
  }

  /**
   * Minutes left in today (to midnight), for a status that clears "Today".
   * @param {Date} now
   * @returns {number}
   */
  static minutesLeftToday(now = new Date()) {
    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0);
    return Math.max(1, Math.round((midnight.getTime() - now.getTime()) / 60000));
  }

  /**
   * When a pause ends, as the page says it: a time today, or a weekday and a time.
   * @param {string} iso
   * @param {Date} now
   * @returns {string}
   */
  static pauseEnds(iso, now = new Date()) {
    const end = new Date(iso);
    if (Number.isNaN(end.getTime())) return '';
    const time = end.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    const sameDay = end.toDateString() === now.toDateString();
    return sameDay ? time : `${end.toLocaleDateString(undefined, { weekday: 'short' })} ${time}`;
  }

  /**
   * Fills a text's {slots}.
   * @param {string} template
   * @param {object} values
   * @returns {string}
   */
  static fill(template, values = {}) {
    return String(template).replace(/\{(\w+)\}/g, (slot, key) => (key in values ? String(values[key]) : slot));
  }
}

/**
 * The switches, Pause and the settings dialog, kept in step with Spring.
 */
export class NotificationSettings {
  #api;
  #el;
  #notice;
  #onStatusChange;
  #prefs = null;
  #busy = false;
  #pauseMenu = null;
  #dialog = null;

  /**
   * @param {object} options
   * @param {object} options.api messages-api.js
   * @param {object} options.elements emailToggle, emailState, smsToggle, smsState, pauseButton,
   *   pauseState, pauseHost, settingsButton, dialog, phoneForm, phone, carrier, carrierField,
   *   phoneRemove, phoneStatus, email, testEmail, testSms, statusForm, statusEmoji, statusText,
   *   statusLength, statusClear, statusPresets, statusStatus
   * @param {HTMLElement} options.notice the page's notice line
   * @param {Function} [options.onStatusChange] after your status changes (the sidebar redraws)
   */
  constructor({ api, elements, notice, onStatusChange = () => {} }) {
    this.#api = api;
    this.#el = elements;
    this.#notice = notice;
    this.#onStatusChange = onStatusChange;
    elements.emailToggle?.addEventListener('click', () => this.#toggleEmail());
    elements.smsToggle?.addEventListener('click', event => this.#toggleSms(event.currentTarget));
    elements.settingsButton?.addEventListener('click', event => this.openSettings(event.currentTarget));
    if (elements.pauseButton && elements.pauseHost) {
      this.#pauseMenu = new PopupMenu({
        button: elements.pauseButton,
        container: elements.pauseHost,
        label: 'Pause notifications',
        items: () => this.#pauseItems(),
      });
    }
    if (elements.dialog) this.#dialog = createDialog(elements.dialog);
    this.#wireDialog();
  }

  /** The settings as Spring last answered them, or null before they load. */
  preferences() {
    return this.#prefs;
  }

  /** Reads your settings and turns the controls on. */
  async load() {
    try {
      this.#prefs = await this.#api.notificationPreferences();
    } catch (error) {
      console.warn('Messages: could not load notification settings', error);
      return;
    }
    this.#render();
    this.#loadCarriers();
  }

  /** Opens the settings dialog, at the phone field when there's no phone yet. */
  openSettings(opener) {
    if (!this.#prefs) {
      this.#say(NotificationText.TEXTS.unavailable);
      return;
    }
    this.#fillDialog();
    this.#dialog?.open(opener);
    if (!this.#prefs.hasPhone) this.#el.phone?.focus();
  }

  #say(text) {
    if (this.#notice) this.#notice.textContent = text;
  }

  #render() {
    const prefs = this.#prefs;
    const { TEXTS, fill } = NotificationText;
    if (!prefs) return;
    const el = this.#el;
    if (el.emailToggle) {
      el.emailToggle.disabled = false;
      el.emailToggle.setAttribute('aria-pressed', String(Boolean(prefs.emailEnabled)));
      el.emailToggle.title = fill(prefs.emailEnabled ? TEXTS.emailTitleOn : TEXTS.emailTitleOff, { email: prefs.email });
      if (el.emailState) el.emailState.textContent = prefs.emailEnabled ? TEXTS.emailOn : TEXTS.emailOff;
    }
    if (el.smsToggle) {
      const on = Boolean(prefs.smsEnabled && prefs.hasPhone);
      el.smsToggle.disabled = false;
      el.smsToggle.setAttribute('aria-pressed', String(on));
      el.smsToggle.title = !prefs.hasPhone ? TEXTS.smsTitleNoPhone : fill(on ? TEXTS.smsTitleOn : TEXTS.smsTitleOff, { phone: prefs.phone });
      if (el.smsState) el.smsState.textContent = !prefs.hasPhone ? TEXTS.smsNoPhone : (on ? TEXTS.smsOn : TEXTS.smsOff);
    }
    if (el.pauseButton) {
      el.pauseButton.disabled = false;
      const paused = Boolean(prefs.snoozeUntil);
      el.pauseButton.setAttribute('aria-pressed', String(paused));
      if (el.pauseState) el.pauseState.textContent = paused
        ? fill(TEXTS.paused, { time: NotificationText.pauseEnds(prefs.snoozeUntil) })
        : TEXTS.pause;
      el.pauseButton.closest('.dm')?.classList.toggle('is-paused', paused);
    }
    if (el.settingsButton) el.settingsButton.disabled = false;
  }

  async #change(request, message) {
    if (this.#busy) return false;
    this.#busy = true;
    try {
      this.#prefs = await request();
      this.#render();
      if (message) this.#say(typeof message === 'function' ? message(this.#prefs) : message);
      return true;
    } catch (error) {
      console.warn('Messages: could not change notification settings', error);
      this.#say(NotificationText.TEXTS.failed);
      return false;
    } finally {
      this.#busy = false;
    }
  }

  #toggleEmail() {
    if (!this.#prefs) return;
    const on = !this.#prefs.emailEnabled;
    const { TEXTS, fill } = NotificationText;
    this.#change(() => this.#api.setNotificationChannels({ emailEnabled: on }),
      prefs => (on ? fill(TEXTS.emailTurnedOn, { email: prefs.email }) : TEXTS.emailTurnedOff));
  }

  #toggleSms(opener) {
    if (!this.#prefs) return;
    if (!this.#prefs.hasPhone) {
      this.openSettings(opener);
      return;
    }
    const on = !this.#prefs.smsEnabled;
    const { TEXTS, fill } = NotificationText;
    this.#change(() => this.#api.setNotificationChannels({ smsEnabled: on }), prefs => {
      if (!on) return TEXTS.smsTurnedOff;
      return prefs.canText ? fill(TEXTS.smsTurnedOn, { phone: prefs.phone }) : TEXTS.smsCantReach;
    });
  }

  #pauseItems() {
    const { TEXTS, fill } = NotificationText;
    const items = NotificationText.PAUSES.map(pause => ({
      icon: 'fa-moon',
      label: pause.label,
      onPick: () => {
        const minutes = pause.minutes ?? NotificationText.minutesUntil(pause.until);
        this.#change(() => this.#api.snoozeNotifications(minutes),
          prefs => fill(TEXTS.pausedFor, { time: NotificationText.pauseEnds(prefs.snoozeUntil) }));
      },
    }));
    if (this.#prefs?.snoozeUntil) {
      items.unshift({ icon: 'fa-bell', label: TEXTS.resume, onPick: () => this.#change(() => this.#api.resumeNotifications(), TEXTS.resumed) });
    }
    return items;
  }

  async #loadCarriers() {
    const select = this.#el.carrier;
    if (!select || select.options.length > 1) return;
    try {
      const { carriers = [], carrierNeeded = true } = (await this.#api.smsCarriers()) || {};
      select.append(...carriers.map(carrier => {
        const option = document.createElement('option');
        option.value = carrier.key;
        option.textContent = carrier.label;
        return option;
      }));
      // With Twilio set up on the server, texts don't need the carrier.
      if (this.#el.carrierField) this.#el.carrierField.hidden = !carrierNeeded;
      select.value = this.#prefs?.carrier || '';
    } catch (error) {
      console.warn('Messages: could not load the carriers', error);
    }
  }

  #fillDialog() {
    const prefs = this.#prefs;
    const el = this.#el;
    if (el.email) el.email.textContent = prefs.email || '—';
    if (el.phone) {
      el.phone.value = '';
      el.phone.placeholder = prefs.hasPhone ? `Saved: ${prefs.phone}` : '858-555-0123';
    }
    if (el.carrier) el.carrier.value = prefs.carrier || '';
    if (el.phoneRemove) el.phoneRemove.hidden = !prefs.hasPhone;
    if (el.testSms) el.testSms.disabled = !prefs.hasPhone;
    if (el.phoneStatus) el.phoneStatus.textContent = '';
    if (el.statusStatus) el.statusStatus.textContent = '';
    if (el.statusEmoji) el.statusEmoji.value = prefs.status?.emoji || '';
    if (el.statusText) el.statusText.value = prefs.status?.text || '';
  }

  #wireDialog() {
    const el = this.#el;
    const { TEXTS, fill } = NotificationText;
    el.phoneForm?.addEventListener('submit', async event => {
      event.preventDefault();
      const phone = el.phone.value.trim();
      if (!phone) {
        el.phone.focus();
        return;
      }
      try {
        this.#prefs = await this.#api.setPhone(phone, el.carrier?.value || '');
        this.#render();
        this.#fillDialog();
        el.phoneStatus.textContent = fill(TEXTS.phoneSaved, { phone: this.#prefs.phone });
      } catch (error) {
        el.phoneStatus.textContent = error?.status === 400 ? 'That doesn’t look like a phone number. Try 858-555-0123.' : TEXTS.failed;
      }
    });
    el.phoneRemove?.addEventListener('click', async () => {
      try {
        this.#prefs = await this.#api.clearPhone();
        this.#render();
        this.#fillDialog();
        el.phoneStatus.textContent = TEXTS.phoneRemoved;
      } catch {
        el.phoneStatus.textContent = TEXTS.failed;
      }
    });
    const test = (channel, button, done) => async () => {
      button.disabled = true;
      try {
        await this.#api.testNotification(channel);
        el.phoneStatus.textContent = done();
      } catch (error) {
        el.phoneStatus.textContent = error?.status === 409
          ? 'Add your phone number and carrier first.'
          : 'The test couldn’t be sent. Try again later.';
      } finally {
        button.disabled = channel === 'sms' && !this.#prefs?.hasPhone;
      }
    };
    if (el.testEmail) el.testEmail.addEventListener('click', test('email', el.testEmail, () => fill(TEXTS.testSentEmail, { email: this.#prefs.email })));
    if (el.testSms) el.testSms.addEventListener('click', test('sms', el.testSms, () => TEXTS.testSentSms));

    if (el.statusLength && !el.statusLength.options.length) {
      el.statusLength.append(...NotificationText.STATUS_LENGTHS.map(length => {
        const option = document.createElement('option');
        option.value = String(length.minutes);
        option.textContent = length.label;
        return option;
      }));
    }
    const minutesFor = value => (Number(value) === -1 ? NotificationText.minutesLeftToday() : Number(value) || 0);
    const setStatus = async (emoji, text, minutes) => {
      try {
        this.#prefs = await this.#api.setStatus(emoji, text, minutes);
        el.statusStatus.textContent = emoji || text ? TEXTS.statusSaved : TEXTS.statusCleared;
        this.#fillDialog();
        el.statusStatus.textContent = emoji || text ? TEXTS.statusSaved : TEXTS.statusCleared;
        this.#onStatusChange(this.#prefs.status);
      } catch (error) {
        el.statusStatus.textContent = error?.status === 400 ? 'Keep your status to one emoji and 100 characters.' : TEXTS.failed;
      }
    };
    el.statusForm?.addEventListener('submit', event => {
      event.preventDefault();
      setStatus(el.statusEmoji.value.trim(), el.statusText.value.trim(), minutesFor(el.statusLength?.value));
    });
    el.statusClear?.addEventListener('click', () => setStatus('', '', 0));
    if (el.statusPresets && !el.statusPresets.childElementCount) {
      el.statusPresets.append(...NotificationText.STATUS_PRESETS.map(preset => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'ocs__btn small pill';
        chip.textContent = `${preset.emoji} ${preset.text}`;
        chip.addEventListener('click', () => setStatus(preset.emoji, preset.text, minutesFor(preset.minutes)));
        return chip;
      }));
    }
  }
}
