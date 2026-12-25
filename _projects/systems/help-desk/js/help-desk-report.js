// Report a problem: the Help Desk's tab for a bug, an idea or a question for the course's
// maintainers, rather than for classmates. It sends what the old floating "Issue" button sent,
// to Flask's POST /api/feedback/, which saves it and opens a [User Feedback] issue on GitHub. It
// works signed out too (uid "Anonymous"), so it shows under the sign-in notice as well.

/** The Report a problem form inside one root element. */
export class HelpDeskReport {
  /** The kinds Flask's feedback takes, value and label. */
  static TYPES = Object.freeze([
    ['Bug', 'Something is broken'],
    ['Feature Request', 'An idea or a feature request'],
    ['Hacks', 'A problem with a hack or an assignment'],
    ['Inquiry', 'A question for the teachers'],
    ['Other', 'Something else'],
  ]);

  static LIMITS = Object.freeze({ title: 200, body: 5000 });

  #root;
  #pythonURI;
  #fetch;
  #uid;
  #page;
  #els = {};
  #sending = false;

  /**
   * @param {object} options
   * @param {HTMLElement} options.root where the form goes
   * @param {string} options.pythonURI Flask's address, from config.js
   * @param {string} [options.uid] the signed-in account, or Anonymous
   * @param {{url: string, title: string}} [options.page] the page the report is about
   * @param {Function} [options.fetchImpl]
   */
  constructor({ root, pythonURI, uid = 'Anonymous', page = { url: '/', title: '' }, fetchImpl = globalThis.fetch }) {
    this.#root = root;
    this.#pythonURI = String(pythonURI || '').replace(/\/+$/, '');
    this.#uid = uid || 'Anonymous';
    this.#page = page;
    this.#fetch = fetchImpl;
    this.#build();
  }

  /**
   * The page's place, as the old Issue button named it for Flask's hack_category: its path's
   * parts joined with dashes, without a leading "hacks-".
   * @param {string} url
   * @returns {string}
   */
  static categoryOf(url) {
    return String(url || '').split('/').filter(Boolean).join('-')
      .replace(/^hacks-/, '').replace(/-(game|lesson)$/, '').toLowerCase();
  }

  /**
   * What is missing from a report, or '' when it can be sent.
   * @param {{type: string, title: string, body: string}} report
   * @returns {string}
   */
  static problem({ type, title, body }) {
    if (!type) return 'Pick what kind of report this is.';
    if (!title.trim()) return 'Give the report a short title.';
    if (!body.trim()) return 'Say what happened, or what you’d like.';
    return '';
  }

  /** Sends the report. @returns {Promise<boolean>} whether Flask took it */
  async send() {
    if (this.#sending) return false;
    const report = {
      type: this.#els.type.value,
      title: this.#els.title.value.trim(),
      body: this.#els.body.value.trim(),
    };
    const problem = HelpDeskReport.problem(report);
    if (problem) {
      this.#say(problem, false);
      return false;
    }
    const category = HelpDeskReport.categoryOf(this.#page.url);
    const payload = {
      ...report,
      body: `${report.body}\n\nPage: ${this.#page.url}`,
      uid: this.#uid,
      ...(category ? { hack_category: category } : {}),
    };
    // Flask opens a GitHub issue per POST and takes a few seconds: a second click would open another.
    this.#sending = true;
    this.#els.submit.disabled = true;
    this.#say('Sending…', true);
    try {
      const response = await this.#fetch(`${this.#pythonURI}/api/feedback/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error(`Feedback answered ${response.status}`);
      this.#els.title.value = this.#defaultTitle();
      this.#els.body.value = '';
      this.#els.type.value = '';
      this.#say('Thanks! Your report reached the course’s maintainers.', true);
      return true;
    } catch (error) {
      console.warn('Help Desk: the report was not sent', error);
      this.#say('Your report didn’t send. Check your connection and try again.', false);
      return false;
    } finally {
      this.#sending = false;
      this.#els.submit.disabled = false;
    }
  }

  #defaultTitle() {
    return this.#page.title ? `${this.#page.title} feedback` : '';
  }

  #build() {
    const form = this.#make('form', 'ocs__stack help-desk__report');
    form.noValidate = true;
    form.dataset.form = 'report';
    const type = this.#make('select', 'ocs__input');
    type.id = 'help-desk-report-type';
    [['', 'Choose one'], ...HelpDeskReport.TYPES].forEach(([value, text]) => {
      const option = this.#make('option', '', text);
      option.value = value;
      type.append(option);
    });
    type.value = '';
    const title = this.#make('input', 'ocs__input');
    title.id = 'help-desk-report-title';
    title.type = 'text';
    title.maxLength = HelpDeskReport.LIMITS.title;
    title.value = this.#defaultTitle();
    const body = this.#make('textarea', 'ocs__input');
    body.id = 'help-desk-report-body';
    body.rows = 4;
    body.maxLength = HelpDeskReport.LIMITS.body;
    body.placeholder = 'What happened, and what did you expect? Steps to see it help the most.';
    const submit = this.#make('button', 'ocs__btn accent fill');
    submit.type = 'submit';
    submit.dataset.action = 'report';
    submit.append(this.#icon('fa-flag'), ' Send report');
    const row = this.#make('div', 'ocs__links');
    row.append(submit);
    const status = this.#make('p', 'help-desk__status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    Object.assign(this.#els, { type, title, body, submit, status });
    form.append(
      this.#make('small', 'help-desk__hint', 'For a broken page, a bug or an idea. It goes to the people who run this site, not to classmates, and becomes a public GitHub issue, so leave out anything private.'),
      this.#field('What kind of report?', type),
      this.#field('Title', title),
      this.#field('Details', body),
      row,
      status,
    );
    form.addEventListener('submit', event => {
      event.preventDefault();
      this.send();
    });
    this.#root.append(form);
  }

  #say(text, ok) {
    this.#els.status.textContent = text;
    this.#els.status.dataset.ok = String(ok);
  }

  #field(labelText, control) {
    const field = this.#make('div', 'ocs__field');
    const label = this.#make('label', 'ocs__label', labelText);
    label.setAttribute('for', control.id);
    field.append(label, control);
    return field;
  }

  #icon(name) {
    const icon = document.createElement('i');
    icon.className = `fas ${name}`;
    icon.setAttribute('aria-hidden', 'true');
    return icon;
  }

  #make(tag, className = '', text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }
}
