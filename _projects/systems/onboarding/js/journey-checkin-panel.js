// The Journey Check-in panel under the game: shows the journey record, asks the two
// questions and submits them. Everything it needs is passed in, so the panel itself makes
// no requests and can be tested on a fake DOM. All text goes in with textContent.
import { buildJourneyRecord, journeyRecordMarkdown } from './journey-record.js';
import { JOURNEY_QUESTIONS } from './journey-assignment.js';

/** Unsent answers are kept in this browser, so leaving the page does not lose them. */
export const ANSWERS_KEY = 'ocs-journey-checkin-answers';

const MESSAGES = {
  loading: 'Loading your journey...',
  guest: 'Sign in to submit your journey. Your unlocks on this browser are shown below.',
  ready: 'Answer both questions, then submit your journey.',
  submitting: 'Submitting your journey...',
};

/**
 * What to tell the student after Spring accepted the check-in. Spring usually grades during the
 * submit itself (SubmissionAiGrader.autoGrade), so the reply carries the grade. Otherwise it flags
 * the check-in (needsAiRegrade) to grade later: inside the night-grading window it queues every
 * submission for the overnight run, and when the AI fails it retries, so the wording stays neutral.
 *
 * @param {{revised: boolean, points: number|null, grading: Object|null}} result from JourneySubmission
 * @returns {string}
 */
export function submittedMessage({ revised, points, grading }) {
  const submitted = revised ? 'Submitted again' : 'Submitted';
  const grade = grading?.effectiveGrade;
  if (Number.isFinite(grade)) {
    const score = Math.round(grade * 100) / 100;
    const outOf = Number.isFinite(points) ? ` out of ${points}` : '';
    return `${submitted} and graded: ${score}${outOf}. Open Grades for the AI's feedback on each part.`;
  }
  if (grading?.needsAiRegrade) {
    return `${submitted}. Your journey is saved and waiting for its AI grade; check Grades later.`;
  }
  return revised ? 'Submitted again. This check-in replaced your earlier one; check Grades for your score.'
    : 'Submitted. Check Grades for your score.';
}

export class JourneyCheckinPanel {
  /**
   * @param {Object} deps
   * @param {Element} deps.root the [data-journey-checkin] section
   * @param {Function} deps.loadSaved resolves to loadJourneyProgress's result
   * @param {{submit: Function}} deps.submission a JourneySubmission
   * @param {Storage} [deps.storage] where unsent answers are kept
   * @param {Function} [deps.today] the check-in date as YYYY-MM-DD
   * @param {string} [deps.baseurl] the site's baseurl, for the sign-in link
   */
  constructor({ root, loadSaved, submission, storage = null, today = () => new Date().toISOString().slice(0, 10), baseurl = '' }) {
    if (!root) throw new Error('The Journey Check-in panel is missing from the page.');
    this.root = root;
    this.loadSaved = loadSaved;
    this.submission = submission;
    this.storage = storage;
    this.today = today;
    this.baseurl = baseurl;
    this.document = root.ownerDocument;
    this.rows = this.hook('rows');
    this.summary = this.hook('summary');
    this.form = this.hook('form');
    this.questions = this.hook('questions');
    this.button = this.hook('submit');
    this.status = this.hook('status');
    this.fields = [];
    this.record = null;
    this.signedIn = false;
    this.busy = false;
    this.opened = false;
  }

  hook(name) {
    const element = this.root.querySelector(`[data-journey-${name}]`);
    if (!element) throw new Error(`The Journey Check-in panel has no [data-journey-${name}].`);
    return element;
  }

  /** Shows the panel and (re)loads the record. Resolves to the record's totals, or null if it could not load. */
  async open() {
    if (!this.opened) {
      this.opened = true;
      this.renderQuestions();
      this.form.addEventListener('submit', event => {
        event.preventDefault();
        void this.submit();
      });
    }
    this.root.hidden = false;
    this.root.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    await this.refresh();
    return this.record ? { passed: this.record.passed, total: this.record.total } : null;
  }

  async refresh() {
    this.setStatus(MESSAGES.loading);
    this.button.disabled = true;
    try {
      const saved = await this.loadSaved();
      this.record = buildJourneyRecord(saved);
      this.signedIn = saved.signedIn === true;
    } catch (error) {
      this.record = null;
      this.rows.replaceChildren();
      this.summary.textContent = '';
      this.setStatus(`Your journey could not load: ${error.message} Reload to try again.`);
      return;
    }
    this.renderRecord();
    this.button.disabled = false;
    if (this.signedIn) this.setStatus(MESSAGES.ready);
    else this.setStatus(MESSAGES.guest, { href: `${this.baseurl}/login`, text: 'Sign in' });
  }

  renderRecord() {
    this.summary.textContent = `Passed ${this.record.passed} of ${this.record.total}`;
    const rows = [];
    for (const section of this.record.sections) {
      const heading = this.document.createElement('th');
      heading.setAttribute('scope', 'rowgroup');
      heading.setAttribute('colspan', '2');
      heading.textContent = section.title;
      rows.push(this.row(heading));
      for (const item of section.rows) {
        const name = this.document.createElement('td');
        const result = this.document.createElement('td');
        name.textContent = item.name;
        result.textContent = item.result;
        rows.push(this.row(name, result));
      }
    }
    this.rows.replaceChildren(...rows);
  }

  row(...cells) {
    const row = this.document.createElement('tr');
    row.append(...cells);
    return row;
  }

  renderQuestions() {
    const saved = this.savedAnswers();
    this.fields = JOURNEY_QUESTIONS.map(question => {
      const id = `journey-answer-${question.id}`;
      const field = this.document.createElement('div');
      field.className = 'ocs__field';
      const label = this.document.createElement('label');
      label.className = 'ocs__label';
      label.setAttribute('for', id);
      label.textContent = question.title;
      const answer = this.document.createElement('textarea');
      answer.className = 'ocs__input';
      answer.id = id;
      answer.rows = 4;
      answer.required = true;
      answer.setAttribute('aria-describedby', `${id}-help`);
      answer.value = saved[question.id] || '';
      answer.addEventListener('input', () => this.saveAnswers());
      const help = this.document.createElement('small');
      help.id = `${id}-help`;
      help.textContent = question.prompt;
      field.append(label, answer, help);
      return { question, answer, field };
    });
    this.questions.replaceChildren(...this.fields.map(entry => entry.field));
  }

  answers() {
    return Object.fromEntries(this.fields.map(({ question, answer }) => [question.id, answer.value]));
  }

  savedAnswers() {
    try {
      const saved = JSON.parse(this.storage?.getItem(ANSWERS_KEY) || '{}');
      return saved && typeof saved === 'object' ? saved : {};
    } catch (error) {
      console.warn('Saved Journey Check-in answers could not be read; starting blank.', error);
      return {};
    }
  }

  saveAnswers() {
    try {
      this.storage?.setItem(ANSWERS_KEY, JSON.stringify(this.answers()));
    } catch (error) {
      // A full or blocked storage only loses the draft; the answers on screen still submit.
      console.warn('Journey Check-in answers could not be saved in this browser.', error);
    }
  }

  async submit() {
    if (this.busy || !this.record) return null;
    this.busy = true;
    this.button.disabled = true;
    this.setStatus(MESSAGES.submitting);
    try {
      const result = await this.submission.submit({
        recordMarkdown: journeyRecordMarkdown(this.record, this.today()),
        answers: this.answers(),
      });
      this.storage?.removeItem?.(ANSWERS_KEY);
      this.setStatus(submittedMessage(result), { href: `${this.baseurl}/grades/`, text: 'Open Grades' });
      return result;
    } catch (error) {
      this.showFailure(error);
      return null;
    } finally {
      this.busy = false;
      this.button.disabled = false;
    }
  }

  showFailure(error) {
    if (error.reason === 'sign-in') {
      this.setStatus(error.message, { href: `${this.baseurl}/login`, text: 'Sign in' });
    } else if (error.reason === 'gist' && error.settingsUrl) {
      this.setStatus(error.message, { href: error.settingsUrl, text: 'Connect GitHub Gist in Profile' });
    } else {
      this.setStatus(error.message || 'Your journey could not be submitted. Try again.');
    }
    if (error.reason === 'answers') this.fields.find(({ answer }) => !answer.value.trim())?.answer.focus();
  }

  /** One message at a time; an optional link follows it. */
  setStatus(text, link = null) {
    const parts = [this.document.createTextNode(text)];
    if (link) {
      const anchor = this.document.createElement('a');
      anchor.setAttribute('href', link.href);
      anchor.textContent = link.text;
      parts.push(this.document.createTextNode(' '), anchor);
    }
    this.status.replaceChildren(...parts);
    this.status.hidden = false;
  }
}
