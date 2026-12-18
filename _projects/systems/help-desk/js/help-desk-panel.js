// The interactive help center: ask for help with a part of a lesson, browse open requests,
// volunteer and get matched in a private chat, follow your own requests, and keep a helper
// profile. The lesson dialog (help-desk-dialog.js) and the /help-desk/ page both mount it;
// in a lesson it knows the lesson and its parts, on the page it browses every lesson. Report a
// problem (help-desk-report.js) sends a bug or an idea to the site's maintainers instead.
import { HelpDeskModel } from './help-desk-model.js';
import { RequestCard } from './help-desk-cards.js';
import { HelpDeskReport } from './help-desk-report.js';

/** The Help Desk's tabs inside one root element. */
export class HelpDeskPanel {
  /** What a refusal from Spring says, by the reason it gives. */
  static REFUSALS = Object.freeze({
    mentor_no_direct_messages: 'This match would include a mentor, and mentors don’t use direct messages. Ask in your team’s group instead.',
  });

  #root;
  #api;
  #me;
  #lesson;
  #baseurl;
  #notices;
  #now;
  #tabs = new Map(); // name → { button, panel }
  #active = '';
  #profile = null;
  #mine = { requested: [], helping: [] };
  #els = {};
  #onUpdate;
  #report;
  #calls;
  #busy = false;

  /**
   * @param {object} options
   * @param {HTMLElement} options.root where the panel is drawn
   * @param {import('./help-desk-api.js').HelpDeskApi} options.api
   * @param {{uid: string, name: string}} options.me the signed-in account
   * @param {{url: string, title: string, course: string, parts: string[]}|null} [options.lesson]
   *   the lesson being read; null on the /help-desk/ page
   * @param {string} [options.baseurl]
   * @param {import('./help-desk-notices.js').HelpDeskNotices|null} [options.notices]
   * @param {Function} [options.onUpdate] (count) after "My requests" loads: how many changes are new
   * @param {Function} [options.now] Date.now, or a stand-in for tests
   * @param {{pythonURI: string, fetchImpl?: Function}|null} [options.report] Flask, for Report a problem; none hides it
   * @param {boolean} [options.calls] whether the site has calls, for Start a call on a match
   */
  constructor({
    root, api, me, lesson = null, baseurl = '', notices = null, onUpdate = () => {}, now = () => Date.now(),
    report = null, calls = false,
  }) {
    this.#root = root;
    this.#api = api;
    this.#me = me;
    this.#lesson = lesson;
    this.#baseurl = baseurl;
    this.#notices = notices;
    this.#onUpdate = onUpdate;
    this.#now = now;
    this.#report = report;
    this.#calls = calls;
    this.#build();
    this.#root.addEventListener('click', this.#onClick);
  }

  /** Loads the profile and "My requests", then shows the first tab. */
  async start() {
    await Promise.all([this.#loadProfile(), this.#loadMine(), this.#loadAskHelpers()]);
    this.show(this.#lesson ? 'ask' : 'board');
  }

  /**
   * Picks the part of the lesson the student is reading in the Ask form, unless they already
   * picked or typed something there.
   * @param {string|null} part one of the lesson's parts
   */
  setCurrentPart(part) {
    const select = this.#els.part;
    if (!select || !part || this.#els.description.value.trim()) return;
    if ([...select.querySelectorAll('option')].some(option => option.value === part)) select.value = part;
  }

  /**
   * Shows one tab and loads what it lists.
   * @param {string} name ask, board, mine or profile
   */
  show(name) {
    if (!this.#tabs.has(name)) return;
    this.#active = name;
    this.#tabs.forEach(({ button, panel }, key) => {
      const on = key === name;
      button.setAttribute('aria-selected', String(on));
      button.tabIndex = on ? 0 : -1;
      panel.hidden = !on;
    });
    if (name === 'board') this.#loadBoard();
    if (name === 'mine') this.#markSeen();
    if (name === 'profile') this.#loadHelpers();
  }

  /** Something changed on the Help Desk (a socket frame): reload what is showing. */
  refresh() {
    this.#loadMine();
    if (this.#active === 'board') this.#loadBoard();
  }

  /** Takes the panel's listener off its root and empties it. */
  destroy() {
    this.#root.removeEventListener('click', this.#onClick);
    this.#root.replaceChildren();
  }

  // ── Building ──────────────────────────────────────────────────────────────────
  #build() {
    const wrap = this.#make('div', 'help-desk');
    this.#els.notice = this.#make('div', 'ocs__callout help-desk__notice');
    this.#els.notice.setAttribute('role', 'status');
    this.#els.notice.hidden = true;
    const tabs = this.#make('div', 'ocs__tabs');
    const list = this.#make('div', 'ocs__tabs-list');
    list.setAttribute('role', 'tablist');
    list.setAttribute('aria-label', 'Help Desk');
    const panels = this.#make('div', 'ocs__tabs-panels');
    const entries = [
      ...(this.#lesson ? [['ask', 'Ask for help', this.#buildAsk()]] : []),
      ['board', 'Open requests', this.#buildBoard()],
      ['mine', 'My requests', this.#buildMine()],
      ['profile', 'Helper profile', this.#buildProfile()],
      ...(this.#report ? [['report', 'Report a problem', this.#buildReport()]] : []),
    ];
    entries.forEach(([name, label, panel]) => {
      const button = this.#make('button', 'ocs__tabs-btn', label);
      button.type = 'button';
      button.setAttribute('role', 'tab');
      button.dataset.tab = name;
      panel.classList.add('ocs__tabs-panel');
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-label', label);
      panel.hidden = true;
      list.append(button);
      panels.append(panel);
      this.#tabs.set(name, { button, panel });
    });
    this.#els.mineTab = this.#tabs.get('mine').button;
    tabs.append(list, panels);
    this.#els.status = this.#make('p', 'help-desk__status');
    this.#els.status.setAttribute('role', 'status');
    this.#els.status.setAttribute('aria-live', 'polite');
    wrap.append(this.#els.notice, tabs, this.#els.status);
    this.#root.replaceChildren(wrap);
  }

  #buildAsk() {
    const panel = this.#make('form', 'ocs__stack help-desk__ask');
    panel.noValidate = true;
    panel.dataset.form = 'ask';
    const lesson = this.#make('p', 'help-desk__lesson');
    lesson.append(this.#make('b', '', 'Lesson: '), this.#lesson.title);
    const part = this.#select('help-desk-part', this.#lesson.parts.map(text => [text, text]));
    const description = this.#make('textarea', 'ocs__input');
    description.id = 'help-desk-description';
    description.rows = 4;
    description.maxLength = HelpDeskModel.LIMITS.maxDescription;
    description.placeholder = 'What are you trying to do, what did you try, and what happened?';
    if (this.#lesson.current) part.value = this.#lesson.parts.includes(this.#lesson.current) ? this.#lesson.current : part.value;
    const urgency = this.#select('help-desk-urgency', HelpDeskModel.URGENCIES.map(item => [item.value, item.label]));
    urgency.value = 'normal';
    // Who could answer: filled in by #loadAskHelpers.
    this.#els.askHelpers = this.#make('p', 'help-desk__hint help-desk__available');
    this.#els.askHelpers.hidden = true;
    const submit = this.#make('button', 'ocs__btn accent fill');
    submit.type = 'submit';
    submit.dataset.action = 'ask';
    submit.append(this.#icon('fa-paper-plane'), ' Ask for help');
    const row = this.#make('div', 'ocs__links');
    row.append(submit);
    Object.assign(this.#els, { part, description, urgency, askButton: submit });
    panel.append(
      lesson,
      this.#els.askHelpers,
      this.#field('Which part of the lesson or assignment?', part),
      this.#field('Describe the problem', description,
        'Classmates see this on the Help Desk. Don’t paste passwords or keys.'),
      this.#field('How urgent is it?', urgency),
      row,
      this.#make('small', 'help-desk__hint', 'When someone volunteers, you’ll both get a private chat in Messages.'),
    );
    panel.addEventListener('submit', event => {
      event.preventDefault();
      this.#ask();
    });
    return panel;
  }

  #buildReport() {
    const panel = this.#make('div', 'ocs__stack');
    new HelpDeskReport({
      root: panel,
      pythonURI: this.#report.pythonURI,
      fetchImpl: this.#report.fetchImpl,
      uid: this.#me?.uid,
      page: this.#lesson ? { url: this.#lesson.url, title: this.#lesson.title } : { url: '/help-desk/', title: 'Help Desk' },
    });
    return panel;
  }

  #buildBoard() {
    const panel = this.#make('div', 'ocs__stack');
    const filters = this.#make('div', 'help-desk__filters');
    if (this.#lesson) {
      const scopes = [['lesson', 'This lesson'], ...(this.#lesson.course ? [['course', `This course (${this.#lesson.course.toUpperCase()})`]] : []), ['all', 'All lessons']];
      this.#els.scope = this.#select('help-desk-scope', scopes);
      filters.append(this.#field('Show', this.#els.scope));
    } else {
      this.#els.course = this.#select('help-desk-course', [['', 'All courses'], ...HelpDeskModel.COURSES.map(code => [code, code.toUpperCase()])]);
      this.#els.statusFilter = this.#select('help-desk-status', [['open', 'Open'], ['matched', 'Matched'], ['resolved', 'Resolved'], ['all', 'All']]);
      filters.append(this.#field('Course', this.#els.course), this.#field('Status', this.#els.statusFilter));
    }
    this.#els.forMe = this.#make('input');
    this.#els.forMe.type = 'checkbox';
    this.#els.forMe.id = 'help-desk-for-me';
    const forMe = this.#make('label', 'help-desk__check');
    forMe.append(this.#els.forMe, ' Only ones that match my strengths');
    filters.append(forMe);
    [this.#els.scope, this.#els.course, this.#els.statusFilter, this.#els.forMe].filter(Boolean)
      .forEach(control => control.addEventListener('change', () => this.#loadBoard()));
    this.#els.board = this.#make('div', 'ocs__stack help-desk__list');
    panel.append(filters, this.#els.board);
    return panel;
  }

  #buildMine() {
    const panel = this.#make('div', 'ocs__stack');
    this.#els.requested = this.#make('div', 'ocs__stack help-desk__list');
    this.#els.helping = this.#make('div', 'ocs__stack help-desk__list');
    panel.append(this.#make('h3', 'help-desk__heading', 'You asked'), this.#els.requested,
      this.#make('h3', 'help-desk__heading', 'You’re helping'), this.#els.helping);
    return panel;
  }

  #buildProfile() {
    const panel = this.#make('div', 'ocs__stack');
    const form = this.#make('form', 'ocs__stack help-desk__profile');
    form.noValidate = true;
    const available = this.#make('input');
    available.type = 'checkbox';
    available.id = 'help-desk-available';
    const availableLabel = this.#make('label', 'help-desk__check');
    availableLabel.append(available, ' I’m available to help classmates');
    const courses = this.#make('fieldset', 'help-desk__courses');
    courses.append(this.#make('legend', 'ocs__label', 'Courses I can help with'));
    this.#els.courseBoxes = HelpDeskModel.COURSES.map(code => {
      const box = this.#make('input');
      box.type = 'checkbox';
      box.value = code;
      box.dataset.course = code;
      const label = this.#make('label', 'help-desk__check');
      label.append(box, ` ${code.toUpperCase()}`);
      courses.append(label);
      return box;
    });
    const expertise = this.#make('textarea', 'ocs__input');
    expertise.id = 'help-desk-expertise';
    expertise.rows = 4;
    expertise.placeholder = 'One per line, like “Loops popcorn hacks”, “FRQ 2 class design” or “2D arrays homework”';
    const bio = this.#make('textarea', 'ocs__input');
    bio.id = 'help-desk-bio';
    bio.rows = 2;
    bio.maxLength = HelpDeskModel.LIMITS.maxBio;
    const save = this.#make('button', 'ocs__btn accent fill');
    save.type = 'submit';
    save.append(this.#icon('fa-floppy-disk'), ' Save profile');
    const row = this.#make('div', 'ocs__links');
    row.append(save);
    this.#els.helpedCount = this.#make('small', 'help-desk__hint');
    form.append(availableLabel, courses,
      this.#field('Lessons, assignments or skills I’m strong in', expertise, 'Requests that mention these are marked for you on the board.'),
      this.#field('About me (optional)', bio), row, this.#els.helpedCount);
    form.addEventListener('submit', event => {
      event.preventDefault();
      this.#saveProfile();
    });
    Object.assign(this.#els, { available, expertise, bio, saveProfile: save });
    this.#els.helpers = this.#make('div', 'ocs__stack help-desk__list');
    panel.append(form, this.#make('h3', 'help-desk__heading', 'Classmates available to help'), this.#els.helpers);
    return panel;
  }

  // ── Loading ───────────────────────────────────────────────────────────────────
  async #loadProfile() {
    try {
      this.#profile = await this.#api.profile();
    } catch (error) {
      this.#profile = null;
      this.#say(error.message);
      return;
    }
    const profile = this.#profile;
    this.#els.available.checked = Boolean(profile.available);
    this.#els.courseBoxes.forEach(box => { box.checked = (profile.courses || []).includes(box.value); });
    this.#els.expertise.value = (profile.expertise || []).join('\n');
    this.#els.bio.value = profile.bio || '';
    this.#els.helpedCount.textContent = profile.helpedCount
      ? `You’ve helped classmates resolve ${profile.helpedCount} request${profile.helpedCount === 1 ? '' : 's'}. Thank you!`
      : '';
  }

  async #loadMine() {
    try {
      this.#mine = await this.#api.mine() || { requested: [], helping: [] };
    } catch (error) {
      this.#say(error.message);
      return;
    }
    this.#fill(this.#els.requested, this.#mine.requested, 'You haven’t asked for help yet.', { showLesson: true });
    this.#fill(this.#els.helping, this.#mine.helping, 'Volunteer on an open request and it shows here.', { showLesson: true });
    const notes = this.#notices?.changes(this.#mine) || [];
    this.#showNotes(notes);
    this.#els.mineTab.textContent = notes.length ? `My requests (${notes.length} new)` : 'My requests';
    if (this.#active === 'mine') this.#markSeen();
    this.#onUpdate(this.#active === 'mine' ? 0 : notes.length);
  }

  async #loadBoard() {
    const filters = { status: 'open' };
    const scope = this.#els.scope?.value;
    if (this.#lesson && scope === 'lesson') filters.lesson = this.#lesson.url;
    if (this.#lesson && scope === 'course') filters.course = this.#lesson.course;
    if (!this.#lesson) {
      filters.course = this.#els.course.value;
      filters.status = this.#els.statusFilter.value;
    }
    let list;
    try {
      list = await this.#api.board(filters) || [];
    } catch (error) {
      this.#say(error.message);
      return;
    }
    if (this.#els.forMe.checked) list = list.filter(request => HelpDeskModel.matchesProfile(request, this.#profile));
    const empty = filters.lesson ? 'No open requests for this lesson. Nice!' : 'No requests to show.';
    this.#fill(this.#els.board, list, empty, { showLesson: !filters.lesson });
    this.#tabs.get('board').button.textContent = filters.status === 'open' ? `Open requests (${list.length})` : 'Requests';
  }

  // "3 classmates can help with CSA: Ada, Niko and Grace." over the Ask form, or nothing.
  async #loadAskHelpers() {
    if (!this.#lesson || !this.#els.askHelpers) return;
    let helpers;
    try {
      helpers = (await this.#api.helpers(this.#lesson.course || '') || []).filter(helper => helper.uid !== this.#me.uid);
    } catch {
      return; // the form works without it
    }
    const line = this.#els.askHelpers;
    line.hidden = !helpers.length;
    if (!helpers.length) return;
    const names = helpers.slice(0, 3).map(helper => helper.name);
    const more = helpers.length > 3 ? ` and ${helpers.length - 3} more` : '';
    const where = this.#lesson.course ? ` with ${this.#lesson.course.toUpperCase()}` : '';
    const list = names.length > 1 && !more ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names.join(', ');
    line.replaceChildren(this.#icon('fa-user-group'),
      ` ${helpers.length} classmate${helpers.length === 1 ? '' : 's'} can help${where}: ${list}${more}.`);
  }

  async #loadHelpers() {
    let helpers;
    try {
      helpers = await this.#api.helpers(this.#lesson?.course || '') || [];
    } catch (error) {
      this.#say(error.message);
      return;
    }
    this.#els.helpers.replaceChildren(...(helpers.length ? helpers.map(helper => this.#helperRow(helper))
      : [RequestCard.empty('Nobody has said they’re available yet. Be the first!')]));
  }

  #fill(container, list, emptyText, { showLesson }) {
    const now = this.#now();
    container.replaceChildren(...(list.length
      ? list.map(request => RequestCard.build(request, { baseurl: this.#baseurl, profile: this.#profile, now, showLesson, calls: this.#calls }))
      : [RequestCard.empty(emptyText)]));
  }

  #helperRow(helper) {
    const row = this.#make('div', 'ocs__card help-desk__helper');
    const name = this.#make('b', '', helper.uid === this.#me.uid ? `${helper.name} (you)` : helper.name);
    row.append(name);
    if (helper.courses?.length) row.append(' · ', helper.courses.map(code => code.toUpperCase()).join(', '));
    if (helper.helpedCount) row.append(` · helped ${helper.helpedCount}`);
    if (helper.expertise?.length) row.append(this.#make('small', 'help-desk__people', `Strong in: ${helper.expertise.join(', ')}`));
    if (helper.bio) row.append(this.#make('p', 'help-desk__description', helper.bio));
    return row;
  }

  // ── Actions ───────────────────────────────────────────────────────────────────
  #onClick = event => {
    const tab = event.target.closest?.('[data-tab]');
    if (tab && this.#root.contains(tab)) {
      this.show(tab.dataset.tab);
      return;
    }
    const button = event.target.closest?.('[data-request-id][data-action]');
    if (button) this.#act(button.dataset.action, button.dataset.requestId, button);
  };

  async #ask() {
    const draft = {
      part: this.#els.part.value,
      description: this.#els.description.value,
      urgency: this.#els.urgency.value,
    };
    const problems = HelpDeskModel.requestProblems(draft);
    const first = Object.keys(problems)[0];
    if (first) {
      this.#say(problems[first]);
      this.#els[first]?.focus();
      return;
    }
    await this.#run(this.#els.askButton, async () => {
      const saved = await this.#api.ask({
        lessonUrl: this.#lesson.url, lessonTitle: this.#lesson.title, course: this.#lesson.course || null, ...draft,
      });
      this.#notices?.noteOwn(saved);
      this.#els.description.value = '';
      this.#say('Your request is on the Help Desk. You’ll get a chat in Messages when someone volunteers.');
      await this.#loadMine();
      this.show('mine');
    });
  }

  async #act(action, id, button) {
    const calls = {
      volunteer: () => this.#api.volunteer(id),
      resolve: () => this.#api.resolve(id),
      release: () => this.#api.release(id),
      withdraw: () => this.#api.withdraw(id),
    };
    if (!calls[action]) return;
    await this.#run(button, async () => {
      const result = await calls[action]();
      if (result?.id) this.#notices?.noteOwn(result);
      if (action === 'volunteer') this.#matched(result);
      else this.#say({ resolve: 'Marked resolved. Nice work!', release: 'It’s back on the board for someone else.', withdraw: 'Your request was withdrawn.' }[action]);
      await this.#loadMine();
      if (this.#active === 'board') await this.#loadBoard();
    });
  }

  #matched(request) {
    const notice = this.#els.notice;
    notice.replaceChildren(`You’re matched with ${request?.requester?.name || 'your classmate'} on “${request?.part || 'their request'}”. `);
    if (request?.conversationId) {
      const link = this.#make('a', 'ocs__btn small accent fill');
      link.href = HelpDeskModel.chatLink(this.#baseurl, request.conversationId);
      link.append(this.#icon('fa-comments'), ' Open chat');
      notice.append(link);
      if (this.#calls) {
        const call = this.#make('a', 'ocs__btn small accent');
        call.href = HelpDeskModel.callLink(this.#baseurl, request.conversationId);
        call.append(this.#icon('fa-video'), ' Start a call');
        notice.append(' ', call);
      }
    }
    notice.hidden = false;
    this.#say('Matched! Your first message is already in the chat.');
  }

  async #saveProfile() {
    const profile = {
      available: Boolean(this.#els.available.checked),
      courses: this.#els.courseBoxes.filter(box => box.checked).map(box => box.value),
      expertise: HelpDeskModel.parseExpertise(this.#els.expertise.value),
      bio: this.#els.bio.value.trim(),
    };
    const problem = HelpDeskModel.profileProblem(profile);
    if (problem) {
      this.#say(problem);
      return;
    }
    await this.#run(this.#els.saveProfile, async () => {
      this.#profile = await this.#api.saveProfile(profile);
      this.#say(profile.available ? 'Saved. Classmates can see you’re available to help.' : 'Saved.');
      await this.#loadHelpers();
    });
  }

  // One action at a time: its button is off while it runs, and a failure says why.
  async #run(button, action) {
    if (this.#busy) return;
    this.#busy = true;
    if (button) button.disabled = true;
    try {
      await action();
    } catch (error) {
      this.#say(HelpDeskPanel.REFUSALS[error?.reason] || error?.message || 'Something went wrong. Try again.');
    } finally {
      this.#busy = false;
      if (button) button.disabled = false;
    }
  }

  #showNotes(notes) {
    if (!notes.length) return;
    this.#els.notice.replaceChildren(...notes.map(note => this.#make('p', 'help-desk__note', note.text)));
    this.#els.notice.hidden = false;
  }

  #markSeen() {
    this.#notices?.markSeen(this.#mine);
    this.#els.mineTab.textContent = 'My requests';
    this.#onUpdate(0);
  }

  #say(text) {
    this.#els.status.textContent = text || '';
  }

  // ── Small builders ────────────────────────────────────────────────────────────
  #field(labelText, control, hint = '') {
    const field = this.#make('div', 'ocs__field');
    const label = this.#make('label', 'ocs__label', labelText);
    label.setAttribute('for', control.id);
    field.append(label, control);
    if (hint) field.append(this.#make('small', '', hint));
    return field;
  }

  #select(id, options) {
    const select = this.#make('select', 'ocs__input');
    select.id = id;
    options.forEach(([value, text]) => {
      const option = this.#make('option', '', text);
      option.value = value;
      select.append(option);
    });
    select.value = options[0]?.[0] ?? '';
    return select;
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
