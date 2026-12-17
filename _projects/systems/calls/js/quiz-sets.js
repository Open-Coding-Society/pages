// A class's quiz sets (/calls/quiz-sets/?course=CSA, pages/quiz-sets.md): the questions the class
// answers on phones or paper cards while the room TV shows them. A teacher makes a set (saved as
// approved, or as a draft), edits any set, deletes it and approves what students proposed; a student
// saves a draft or proposes one, and sees the class's approved sets. A set file in
// fixtures/quiz-3.json's shape imports into the editor. The editor checks a set the way Spring does
// (QuizModel.problems) and says what's wrong on the field it's on. Routes: /api/calls/quiz-sets CRUD
// and /approve (staff). Words: data/quiz.yml sets. See docs/quiz.md.
import { CallConfirm } from './call-confirm.js';
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { CallRegistry } from './call-registry.js';
import { CallSettings } from './call-settings.js';
import { CallsApi, CallsApiError } from './calls-api.js';
import { QuizModel } from './quiz-model.js';

const COURSE = /^[A-Za-z]{2,8}$/;
const STAFF = Object.freeze(['ROLE_TEACHER', 'ROLE_ADMIN']);
const STATUS_TONES = Object.freeze({ APPROVED: 'good', PROPOSED: 'warn', DRAFT: 'neutral' });

/** QuizSetsPage.start({root, strings, words, config, motion, registry}) from pages/quiz-sets.md. */
export class QuizSetsPage {
  static async start(options) {
    const page = new QuizSetsPage(options);
    await page.begin();
    return page;
  }

  constructor({ root, strings, words, config, motion = null, registry = {}, search = globalThis.location?.search ?? '', fetch = null }) {
    this.root = root;
    this.strings = strings;
    this.t = strings.text;
    this.quiz = words;
    this.words = words.sets;
    this.baseurl = config.baseurl ?? '';
    this.motion = motion;
    this.feedback = motion?.Feedback ?? null;
    this.registry = registry instanceof CallRegistry ? registry : CallRegistry.from(registry ?? {});
    this.search = search;
    this.api = config.springEnabled === false ? null : new CallsApi({ javaURI: config.javaURI, fetchOptions: config.fetchOptions, fetch });
    this.confirm = new CallConfirm({ root, strings });
    this.state = 'loading';
    this.course = null;
    this.staff = false;
    this.sets = [];
    this.limits = { maxQuestions: 30, maxSeconds: 120 };
    this.editor = null; // {id, form, title, titleField, cards, status}
    this.listeners = [];
    this.clearFailure = null;
    this.savedId = null;
    this.uid = 0;
  }

  async begin() {
    if (!this.api) return this.show('unavailable', CallDom.callout(this.words.turned_off));
    this.show('loading', CallDom.callout(this.words.loading));
    let me;
    try {
      me = await this.api.me();
    } catch (error) {
      const signedOut = error instanceof CallsApiError && (error.status === 401 || error.status === 403);
      if (signedOut) return this.show('signed-out', CallDom.callout(this.words.signed_out), CallDom.links(CallDom.link(this.t.sign_in, `${this.baseurl}/login`, 'ocs__btn small accent fill')));
      return this.trouble();
    }
    const roles = (Array.isArray(me?.roles) ? me.roles : []).map((role) => (typeof role === 'string' ? role : role?.name));
    this.staff = roles.some((role) => STAFF.includes(role));
    const settings = await CallSettings.load(this.api);
    this.limits = {
      maxQuestions: Number(settings.value('quiz.max-questions')) || this.limits.maxQuestions,
      maxSeconds: Number(settings.value('quiz.max-seconds')) || this.limits.maxSeconds,
    };
    this.course = this.courseInAddress() ?? await this.courseOf(me);
    if (!this.course) return undefined;
    return this.loadSets();
  }

  show(state, ...nodes) {
    this.state = state;
    this.root.replaceChildren(...nodes);
    return undefined;
  }

  trouble() {
    const again = CallDom.button(this.t.try_again, 'ocs__btn small', { attrs: { 'data-quiz': 'try-again' } });
    this.listen(again, 'click', () => this.begin());
    return this.show('trouble', CallDom.callout(this.t.unavailable), CallDom.links(again));
  }

  listen(element, type, handler) {
    element.addEventListener(type, handler);
    this.listeners.push([element, type, handler]);
  }

  courseInAddress() {
    const course = new URLSearchParams(this.search).get('course');
    return course && COURSE.test(course) ? course.toUpperCase() : null;
  }

  // The class from the person's groups: theirs when they're in one, a question when in several.
  async courseOf(me) {
    let groups = [];
    try {
      const found = await this.api.groupsOf(me.id);
      groups = Array.isArray(found) ? found : [];
    } catch (error) {
      console.warn('Calls: the quiz sets page could not read your groups', error);
    }
    const classes = (this.quiz.classes ?? []).map((name) => String(name).toUpperCase());
    const mine = [...new Set(groups.map((group) => String(group?.name ?? '').trim().toUpperCase()).filter((name) => classes.includes(name)))];
    if (mine.length === 1) return mine[0];
    if (!mine.length) {
      this.show('none', CallDom.callout(this.words.no_classes), CallDom.links(CallDom.link(this.t.to_profile, `${this.baseurl}/profile`, 'ocs__btn small')));
      return null;
    }
    const links = mine.map((course) => {
      const link = CallDom.link(course, `?course=${course}`, 'ocs__btn medium');
      link.setAttribute('data-quiz', 'class');
      return link;
    });
    this.show('pick', CallDom.el('p', 'ocs__text', { text: this.words.pick_class }), CallDom.links(...links));
    return null;
  }

  async loadSets() {
    try {
      const sets = await this.api.request('GET', `/quiz-sets?course=${this.course}`);
      this.sets = Array.isArray(sets) ? sets : [];
    } catch (error) {
      console.warn('Calls: the quiz sets did not load', error);
      return this.trouble();
    }
    return this.showList();
  }

  // ---- the list ----

  showList(notice = null) {
    this.closeEditor();
    const add = CallDom.button(this.words.new, 'ocs__btn small accent fill', { icon: 'fa-plus', attrs: { 'data-quiz': 'new' } });
    const file = CallDom.el('input', '', { attrs: { type: 'file', accept: 'application/json,.json', hidden: '', 'data-quiz': 'import-file', 'aria-label': this.words.import_label } });
    const load = CallDom.button(this.words.import, 'ocs__btn small', { icon: 'fa-file-arrow-up', attrs: { 'data-quiz': 'open-file', 'aria-describedby': 'quizImportHelp' } });
    this.listen(add, 'click', () => this.openEditor(null, QuizSetsPage.blank()));
    this.listen(load, 'click', () => file.click());
    this.listen(file, 'change', async () => {
      const chosen = file.files?.[0];
      file.value = '';
      if (chosen) this.importText(await chosen.text());
    });
    const header = CallDom.el('div', 'ocs__card-header');
    header.append(CallDom.el('p', 'ocs__text', { text: CallModel.format(this.words.class_label, { course: this.course }) }), CallDom.links(add, load));
    this.status = CallDom.el('p', 'ocs__text', { text: notice ?? '', attrs: { 'data-quiz': 'status', role: 'status' } });
    const parts = [header, CallDom.el('small', '', { text: this.words.import_help, attrs: { id: 'quizImportHelp' } }), file, this.status];
    if (this.sets.length) {
      const list = CallDom.el('ul', 'ocs__file-list', { attrs: { 'data-quiz': 'sets', 'aria-label': this.words.page_title } });
      list.append(...this.sets.map((set) => this.row(set)));
      parts.push(list);
    } else {
      parts.push(CallDom.callout(CallModel.format(this.words.none, { course: this.course })));
    }
    this.show('list', ...parts);
  }

  canChange(set) {
    return Array.isArray(set.questions) && (this.staff || (set.mine && set.status !== 'APPROVED'));
  }

  row(set) {
    const title = String(set.title ?? '');
    const item = CallDom.el('li', set.id === this.savedId ? 'ocs__file ocs__enter' : 'ocs__file', { attrs: { 'data-set': String(set.id) } });
    const text = CallDom.el('div', 'ocs__file-text');
    const count = Number(set.count) || 0;
    text.append(
      CallDom.el('b', 'ocs__file-name', { text: title, attrs: { title } }),
      CallDom.el('em', 'ocs__file-meta', { text: count === 1 ? this.words.count_one : CallModel.format(this.words.count_many, { count }) }),
    );
    const actions = CallDom.el('div', 'ocs__file-actions');
    actions.appendChild(CallDom.pill(this.words[`status_${set.status}`] ?? this.words.status_DRAFT, STATUS_TONES[set.status] ?? 'neutral'));
    const button = (key, hook, icon, run) => {
      const element = CallDom.button(this.words[key], 'ocs__btn small', { icon, attrs: { 'data-quiz': hook, 'aria-label': CallModel.format(this.words[`${key}_label`], { title }) } });
      this.listen(element, 'click', () => run(element));
      actions.appendChild(element);
    };
    if (this.staff && set.status !== 'APPROVED') button('approve', 'approve', 'fa-check', (element) => this.approve(set, element));
    if (this.canChange(set)) {
      button('edit', 'edit', 'fa-pen', () => this.openEditor(set.id, { title: set.title, questions: set.questions }));
      button('delete', 'delete', 'fa-trash', (element) => this.remove(set, element));
    }
    item.append(CallDom.el('i', 'fas fa-list-check ocs__file-icon', { attrs: { 'aria-hidden': 'true' } }), text, actions);
    return item;
  }

  async approve(set, button) {
    const restore = this.feedback?.pending(button, this.words.approving) ?? null;
    try {
      await this.api.request('POST', `/quiz-sets/${set.id}/approve`);
    } catch (error) {
      restore?.();
      this.status.textContent = this.reasonWords(error);
      return;
    }
    restore?.();
    this.savedId = set.id;
    await this.loadSets();
  }

  async remove(set, button) {
    const title = String(set.title ?? '');
    const yes = await this.confirm.ask({ title: CallModel.format(this.words.delete_label, { title }), text: CallModel.format(this.words.delete_confirm, { title }), confirm: this.words.delete });
    if (!yes) return;
    const restore = this.feedback?.pending(button, this.words.deleting) ?? null;
    try {
      await this.api.request('DELETE', `/quiz-sets/${set.id}`);
    } catch (error) {
      restore?.();
      this.status.textContent = this.reasonWords(error);
      return;
    }
    restore?.();
    await this.loadSets();
  }

  reasonWords(error) {
    const reason = error instanceof CallsApiError ? error.reason : null;
    return this.registry.reason(reason)?.text ?? CallModel.reasonText(reason, this.strings) ?? this.words.failed;
  }

  /** A quiz set file's text: opens the editor with it, or says the file isn't a set. */
  importText(text) {
    const set = QuizModel.fromFile(text);
    if (!set) {
      if (this.state === 'list') this.status.textContent = this.words.import_failed;
      else this.showList(this.words.import_failed);
      return;
    }
    this.openEditor(null, set);
  }

  // ---- the editor ----

  static blank() {
    return { title: '', questions: [QuizSetsPage.blankQuestion()] };
  }

  static blankQuestion() {
    return { text: '', code: null, choices: ['', ''], answer: null, seconds: QuizModel.DEFAULT_SECONDS };
  }

  openEditor(id, draft) {
    this.closeEditor();
    const form = CallDom.el('form', 'ocs__card ocs__stack', { attrs: { 'data-quiz': 'editor', novalidate: '', 'aria-labelledby': 'quizEditorTitle' } });
    this.editor = { id, form, cards: [] };
    this.listen(form, 'submit', (event) => event?.preventDefault?.());
    this.show('editor', form);
    this.drawEditor(draft);
  }

  closeEditor() {
    this.clearProblem();
    this.editor = null;
  }

  drawEditor(draft) {
    const editor = this.editor;
    const { form } = editor;
    const header = CallDom.el('div', 'ocs__card-header');
    header.appendChild(CallDom.el('h3', 'ocs__section-title', { text: editor.id === null ? this.words.editor_new : this.words.editor_edit, attrs: { id: 'quizEditorTitle' } }));
    const title = this.field('title', 'input', this.words.title, this.words.title_help, { maxlength: '80', autocomplete: 'off' });
    title.control.value = draft.title ?? '';
    editor.title = title.control;
    editor.titleField = title.field;
    const questions = CallDom.el('div', 'ocs__stack', { attrs: { 'data-quiz': 'questions' } });
    editor.cards = (draft.questions ?? []).map((question, index) => this.questionCard(question, index, draft.questions.length));
    questions.append(...editor.cards.map((card) => card.section));
    const add = CallDom.button(this.words.add_question, 'ocs__btn small', { icon: 'fa-plus', attrs: { 'data-quiz': 'add-question' } });
    add.disabled = editor.cards.length >= this.limits.maxQuestions;
    this.listen(add, 'click', () => this.change((current) => current.questions.push(QuizSetsPage.blankQuestion())));
    const limit = CallDom.el('small', '', { text: CallModel.format(this.words.limit, { max: this.limits.maxQuestions }) });
    const actions = this.staff
      ? [this.saveButton('save', this.words.save_teacher, true, { draft: false }), this.saveButton('save-draft', this.words.save_draft, false, { draft: true })]
      : [this.saveButton('propose', this.words.propose, true, { propose: true }), this.saveButton('save-draft', this.words.save_draft, false, { propose: false })];
    const cancel = CallDom.button(this.words.cancel, 'ocs__btn small', { attrs: { 'data-quiz': 'cancel' } });
    this.listen(cancel, 'click', () => this.showList());
    editor.status = CallDom.el('p', 'ocs__text', { attrs: { 'data-quiz': 'status', role: 'status' } });
    form.replaceChildren(header, title.field, questions, CallDom.links(add, limit), CallDom.links(...actions, cancel), editor.status);
  }

  // A label, its control and a line of help, in the grammar's field.
  field(name, tag, label, help, attrs = {}) {
    this.uid += 1;
    const id = `quiz-${name}-${this.uid}`;
    const field = CallDom.el('div', 'ocs__field');
    const control = CallDom.el(tag, 'ocs__input', { attrs: { id, name, 'data-quiz': name, ...(help ? { 'aria-describedby': `${id}-help` } : {}), ...attrs } });
    field.append(CallDom.el('label', 'ocs__label', { text: label, attrs: { for: id } }), control);
    if (help) field.appendChild(CallDom.el('small', '', { text: help, attrs: { id: `${id}-help` } }));
    return { field, control };
  }

  questionCard(question, index, total) {
    const n = index + 1;
    const section = CallDom.el('section', 'ocs__card ocs__stack', { attrs: { 'data-question': String(index), 'aria-labelledby': `quizQuestion${index}` } });
    const header = CallDom.el('div', 'ocs__card-header');
    const remove = CallDom.button('', 'ocs__btn small', { icon: 'fa-trash', attrs: { 'data-quiz': 'remove-question', 'aria-label': CallModel.format(this.words.remove_question, { n }) } });
    remove.disabled = total <= 1;
    this.listen(remove, 'click', () => this.change((current) => current.questions.splice(index, 1)));
    header.append(CallDom.el('h4', 'ocs__section-title', { text: CallModel.format(this.words.question, { n }), attrs: { id: `quizQuestion${index}` } }), CallDom.links(remove));
    const text = this.field('text', 'textarea', this.words.question_text, null, { rows: '2', maxlength: '300' });
    text.control.value = question.text ?? '';
    const code = this.field('code', 'textarea', this.words.code, this.words.code_help, { rows: '3', maxlength: '600', spellcheck: 'false' });
    code.control.value = question.code ?? '';
    const choices = (Array.isArray(question.choices) && question.choices.length ? question.choices : ['', '']).slice(0, QuizModel.MAX_CHOICES);
    const card = { section, text: text.control, textField: text.field, code: code.control, codeField: code.field, choices: [], choiceFields: [], rights: [] };
    const list = CallDom.el('div', 'ocs__stack', { attrs: { role: 'group', 'aria-labelledby': `quizQuestion${index}` } });
    choices.forEach((choice, at) => list.appendChild(this.choiceRow(card, index, at, choice, question.answer === at, choices.length)));
    const addChoice = CallDom.button(this.words.add_choice, 'ocs__btn small', { icon: 'fa-plus', attrs: { 'data-quiz': 'add-choice' } });
    addChoice.disabled = choices.length >= QuizModel.MAX_CHOICES;
    this.listen(addChoice, 'click', () => this.change((current) => current.questions[index].choices.push('')));
    const seconds = this.field('seconds', 'input', this.words.seconds, CallModel.format(this.words.seconds_help, { max: this.limits.maxSeconds }), {
      type: 'number', min: String(QuizModel.MIN_SECONDS), max: String(this.limits.maxSeconds), step: '1', inputmode: 'numeric',
    });
    seconds.control.value = String(question.seconds ?? QuizModel.DEFAULT_SECONDS);
    card.seconds = seconds.control;
    card.secondsField = seconds.field;
    card.list = list;
    section.append(header, text.field, code.field, list, CallDom.links(addChoice), seconds.field);
    return card;
  }

  choiceRow(card, index, at, value, right, total) {
    const choice = QuizModel.choice(at, this.quiz) ?? { letter: String(at + 1), icon: 'fa-circle' };
    this.uid += 1;
    const id = `quiz-choice-${this.uid}`;
    const field = CallDom.el('div', 'ocs__field');
    const label = CallDom.el('label', 'ocs__label', { attrs: { for: id } });
    label.append(CallDom.el('i', `fas ${choice.icon}`, { attrs: { 'aria-hidden': 'true' } }), document.createTextNode(` ${CallModel.format(this.words.choice, { letter: choice.letter })}`));
    const input = CallDom.el('input', 'ocs__input', { attrs: { id, type: 'text', maxlength: '80', autocomplete: 'off', 'data-quiz': 'choice' } });
    input.value = value ?? '';
    const rightButton = CallDom.button(this.words.right, 'ocs__btn small', { icon: 'fa-check', attrs: { 'data-quiz': 'right', 'aria-label': CallModel.format(this.words.right_label, { letter: choice.letter }) } });
    CallDom.setToggle(rightButton, right);
    this.listen(rightButton, 'click', () => card.rights.forEach((button) => CallDom.setToggle(button, button === rightButton)));
    const remove = CallDom.button('', 'ocs__btn small', { icon: 'fa-xmark', attrs: { 'data-quiz': 'remove-choice', 'aria-label': CallModel.format(this.words.remove_choice, { letter: choice.letter }) } });
    remove.disabled = total <= QuizModel.MIN_CHOICES;
    this.listen(remove, 'click', () => this.change((current) => {
      const question = current.questions[index];
      question.choices.splice(at, 1);
      if (question.answer === at) question.answer = null;
      else if (question.answer > at) question.answer -= 1;
    }));
    field.append(label, input, CallDom.links(rightButton, remove));
    card.choices.push(input);
    card.choiceFields.push(field);
    card.rights.push(rightButton);
    return field;
  }

  /** The set as the editor shows it now. */
  readDraft() {
    const { title, cards } = this.editor;
    return {
      title: title.value,
      questions: cards.map((card) => {
        const right = card.rights.findIndex((button) => button.getAttribute('aria-pressed') === 'true');
        const seconds = Number.parseInt(card.seconds.value, 10);
        return {
          text: card.text.value,
          code: card.code.value,
          choices: card.choices.map((input) => input.value),
          answer: right >= 0 ? right : null,
          seconds: Number.isNaN(seconds) ? QuizModel.DEFAULT_SECONDS : seconds,
        };
      }),
    };
  }

  // Redraws the editor after a change to what it holds, keeping everything typed.
  change(edit) {
    const draft = this.readDraft();
    edit(draft);
    this.clearProblem();
    this.drawEditor(draft);
  }

  saveButton(hook, label, primary, flags) {
    const button = CallDom.button(label, primary ? 'ocs__btn small accent fill' : 'ocs__btn small', { attrs: { 'data-quiz': hook } });
    this.listen(button, 'click', () => this.save(button, flags));
    return button;
  }

  async save(button, flags) {
    const editor = this.editor;
    if (!editor) return;
    this.clearProblem();
    editor.status.textContent = '';
    const draft = this.readDraft();
    const [problem] = QuizModel.problems(draft, this.limits);
    if (problem) {
      this.showProblem(problem);
      return;
    }
    const body = {
      course: this.course,
      title: QuizModel.clean(draft.title),
      questions: draft.questions.map((question) => ({
        text: QuizModel.clean(question.text),
        code: QuizModel.cleanCode(question.code) || null,
        choices: question.choices.map((choice) => QuizModel.clean(choice)),
        answer: question.answer,
        seconds: question.seconds,
      })),
      ...flags,
    };
    const restore = this.feedback?.pending(button, this.words.saving) ?? null;
    let saved;
    try {
      saved = editor.id === null
        ? await this.api.request('POST', '/quiz-sets', body)
        : await this.api.request('PUT', `/quiz-sets/${editor.id}`, body);
    } catch (error) {
      restore?.();
      if (this.editor === editor) editor.status.textContent = this.reasonWords(error);
      return;
    }
    restore?.();
    this.savedId = saved?.id ?? editor.id;
    await this.loadSets();
  }

  // The first problem, on the field it is on (or the editor's status line when it has no field).
  showProblem(problem) {
    const editor = this.editor;
    const words = CallModel.format(this.words[problem.key], { max: problem.key === 'too_many' ? this.limits.maxQuestions : this.limits.maxSeconds });
    const card = problem.question === null ? null : editor.cards[problem.question];
    const at = {
      title: [editor.titleField, editor.title],
      text: card && [card.textField, card.text],
      code: card && [card.codeField, card.code],
      seconds: card && [card.secondsField, card.seconds],
      choice: card && [card.choiceFields[problem.choice], card.choices[problem.choice]],
    }[problem.field];
    if (at && this.feedback) {
      this.clearFailure = this.feedback.failed(at[0], { message: words, field: at[1] });
      return;
    }
    editor.status.textContent = words;
    const target = card?.rights[0] ?? editor.title;
    target.focus?.();
    this.feedback?.nudge?.(card?.list ?? target);
  }

  clearProblem() {
    this.clearFailure?.();
    this.clearFailure = null;
  }

  destroy() {
    this.closeEditor();
    this.confirm.close(false);
    this.listeners.forEach(([element, type, handler]) => element.removeEventListener(type, handler));
    this.listeners = [];
  }
}
