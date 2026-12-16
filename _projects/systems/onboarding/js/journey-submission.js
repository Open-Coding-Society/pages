// Sends a Journey Check-in to Spring as an ordinary code submission, so it is AI-graded
// like any lesson: register the assignment, find the student, put the files in a Gist,
// then POST /api/submissions/{assignmentId}. Every network call is passed in, so the
// order and each failure can be tested without a browser.
import {
  JOURNEY_CONTENT_URL, JOURNEY_DESCRIPTION, JOURNEY_PAGE_CONTENT, JOURNEY_QUESTIONS,
  JOURNEY_RECORD_FILE, JOURNEY_TITLE,
} from './journey-assignment.js';

/** Why a check-in could not be sent; `reason` lets the panel choose what to tell the student. */
export class JourneySubmissionError extends Error {
  /**
   * @param {'sign-in'|'account'|'assignment'|'answers'|'gist'|'submit'} reason
   * @param {string} message
   * @param {{status?: number, cause?: Error}} [details]
   */
  constructor(reason, message, { status = null, cause } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = 'JourneySubmissionError';
    this.reason = reason;
    this.status = status;
  }
}

async function bodyOf(response) {
  return response.json().catch(() => ({}));
}

/**
 * The files a check-in sends, in the shape exportToGist takes. Each answer carries its
 * question, like a lesson's reflection runner, so the Gist reads on its own.
 *
 * @param {string} recordMarkdown from journeyRecordMarkdown
 * @param {Object<string, string>} answers question id -> the student's answer
 * @returns {{files: Object, manifest: Object}}
 */
export function journeyFiles(recordMarkdown, answers) {
  if (typeof recordMarkdown !== 'string' || !recordMarkdown.trim()) {
    throw new JourneySubmissionError('answers', 'The journey record is empty.');
  }
  const files = { [JOURNEY_RECORD_FILE]: { content: recordMarkdown } };
  const kinds = { [JOURNEY_RECORD_FILE]: 'reflection' };
  for (const question of JOURNEY_QUESTIONS) {
    const answer = typeof answers?.[question.id] === 'string' ? answers[question.id].trim() : '';
    if (!answer) {
      throw new JourneySubmissionError('answers', `Answer "${question.title}" before you submit.`);
    }
    const name = `${question.id}.md`;
    files[name] = { content: `Question: ${question.title}\n${question.prompt}\n\nAnswer (reflection: ${question.id}):\n\n${answer}` };
    kinds[name] = 'reflection';
  }
  const submitted = Object.keys(files).map(name => ({ id: name.replace(/\.md$/, ''), title: name }));
  // Same manifest fields a lesson sends: kinds marks prose, runners says nothing was skipped.
  return { files, manifest: { kinds, runners: { total: submitted.length, submitted, skipped: [] } } };
}

export class JourneySubmission {
  /**
   * @param {Object} deps
   * @param {string} deps.javaURI Spring base URL
   * @param {string} deps.pythonURI Flask base URL
   * @param {Object} deps.fetchOptions shared credentials and headers from config.js
   * @param {Function} deps.exportToGist gist.js's exportToGist
   * @param {Function} deps.gradingMessage grading.js's gradingMessage (outcome text)
   * @param {Function} [deps.request] fetch
   */
  constructor({ javaURI, pythonURI, fetchOptions, exportToGist, gradingMessage, request = (...args) => fetch(...args) }) {
    if (!javaURI || !pythonURI) throw new Error('JourneySubmission needs the Spring and Flask URLs.');
    if (typeof exportToGist !== 'function' || typeof gradingMessage !== 'function') {
      throw new Error('JourneySubmission needs exportToGist and gradingMessage.');
    }
    this.javaURI = javaURI;
    this.pythonURI = pythonURI;
    this.fetchOptions = fetchOptions || {};
    this.exportToGist = exportToGist;
    this.gradingMessage = gradingMessage;
    this.request = request;
  }

  /**
   * The Spring assignment, created the first time anyone checks in.
   *
   * @returns {Promise<{id: number, points: number|null}>} points is what a grade is out of
   */
  async assignment() {
    const response = await this.request(`${this.javaURI}/api/assignments/auto-create`, {
      ...this.fetchOptions,
      method: 'POST',
      headers: { ...this.fetchOptions.headers, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        name: JOURNEY_TITLE,
        contentUrl: JOURNEY_CONTENT_URL,
        description: JOURNEY_DESCRIPTION,
        assignmentType: 'code',
        pageContent: JOURNEY_PAGE_CONTENT,
      }),
    });
    if (response.status === 401 || response.status === 403) {
      throw new JourneySubmissionError('sign-in', 'Sign in to submit your journey.', { status: response.status });
    }
    const body = await bodyOf(response);
    if (!response.ok || !Number.isInteger(body.id)) {
      throw new JourneySubmissionError('assignment',
        `The Journey Check-in assignment could not be opened: ${body.error || `HTTP ${response.status}`}.`,
        { status: response.status });
    }
    return { id: body.id, points: Number.isFinite(body.points) ? body.points : null };
  }

  /** The signed-in student's Spring person ID, found through their Flask uid. */
  async submitterId() {
    const idResponse = await this.request(`${this.pythonURI}/api/id`, { ...this.fetchOptions });
    if (!idResponse.ok) {
      throw new JourneySubmissionError('sign-in', 'Sign in to submit your journey.', { status: idResponse.status });
    }
    const { uid } = await bodyOf(idResponse);
    if (typeof uid !== 'string' || !uid) {
      throw new JourneySubmissionError('sign-in', 'Sign in to submit your journey.');
    }
    const personResponse = await this.request(`${this.javaURI}/api/person/uid/${encodeURIComponent(uid)}`, { ...this.fetchOptions });
    const person = await bodyOf(personResponse);
    if (!personResponse.ok || !Number.isInteger(person.id)) {
      throw new JourneySubmissionError('account', 'Your account was not found in the gradebook. Ask your teacher to check it.',
        { status: personResponse.status });
    }
    return person.id;
  }

  /**
   * Sends one check-in.
   *
   * @param {{recordMarkdown: string, answers: Object<string, string>}} checkIn
   * @returns {Promise<{submissionId: number, assignmentId: number, points: number|null, revised: boolean, grading: Object|null}>}
   *          revised is true when it replaced the student's earlier check-in; grading is Spring's
   *          state after it graded the check-in during the submit (effectiveGrade, needsAiRegrade)
   */
  async submit({ recordMarkdown, answers }) {
    // Checked before any request, so a missing answer never creates a Gist.
    const { files, manifest } = journeyFiles(recordMarkdown, answers);
    const { id: assignmentId, points } = await this.assignment();
    const submitterId = await this.submitterId();

    let gistUrl;
    try {
      gistUrl = await this.exportToGist(files, { type: 'submission', description: JOURNEY_TITLE, manifest });
    } catch (error) {
      // gist.js's error carries settingsUrl when Profile's Gist connection is missing.
      const failure = new JourneySubmissionError('gist', error.message, { cause: error });
      failure.settingsUrl = error.settingsUrl;
      throw failure;
    }

    const content = { type: 'code', url: gistUrl, notes: JOURNEY_TITLE };
    const response = await this.request(`${this.javaURI}/api/submissions/${assignmentId}`, {
      ...this.fetchOptions,
      method: 'POST',
      body: JSON.stringify({
        assignmentId, submitterId, isGroupSubmission: false, content, comment: JOURNEY_TITLE, isLate: false,
      }),
    });
    const body = await bodyOf(response);
    if (!response.ok) {
      const message = body.outcome ? this.gradingMessage(body.outcome, body.detail)
        : body.error || body.message || `HTTP ${response.status}`;
      throw new JourneySubmissionError('submit', message, { status: response.status });
    }
    if (!Number.isInteger(body.id)) {
      throw new JourneySubmissionError('submit', 'Spring saved the check-in but did not return its ID.');
    }
    return { submissionId: body.id, assignmentId, points, revised: response.status === 200, grading: body.grading ?? null };
  }
}
