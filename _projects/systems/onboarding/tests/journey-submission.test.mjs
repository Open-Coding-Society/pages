import test from 'node:test';
import assert from 'node:assert/strict';
import { JourneySubmission, JourneySubmissionError, journeyFiles } from '../js/journey-submission.js';
import {
  JOURNEY_CONTENT_URL, JOURNEY_PAGE_CONTENT, JOURNEY_QUESTIONS, JOURNEY_RECORD_FILE,
} from '../js/journey-assignment.js';

const RECORD = '# Onboarding Journey Record\n\nPassed 5 of 13 unlocks and stations.\n';
const ANSWERS = {
  'journey-learned': 'Identity Forge taught me that my account is my identity, for example when I picked a uid.',
  'journey-next-step': 'Set up VS Code at home, because Toolchain Trail showed I skipped the editor station.',
};

function response(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

/**
 * A fake backend: each URL pattern answers with the given response, and every call is recorded
 * so tests can check the order and what was sent.
 */
function setup(overrides = {}) {
  const calls = [];
  const gists = [];
  const answers = {
    autoCreate: response(200, { id: 42, name: 'Onboarding Journey Check-in' }),
    flaskId: response(200, { uid: 'ada' }),
    person: response(200, { id: 7, uid: 'ada' }),
    submit: response(201, { id: 900, grading: { revision: 1 } }),
    ...overrides,
  };
  const request = async (url, options = {}) => {
    calls.push({ url, options });
    if (url.endsWith('/api/assignments/auto-create')) return answers.autoCreate;
    if (url.endsWith('/api/id')) return answers.flaskId;
    if (url.includes('/api/person/uid/')) return answers.person;
    if (url.includes('/api/submissions/')) return answers.submit;
    throw new Error(`Unexpected request ${url}`);
  };
  const exportToGist = overrides.exportToGist || (async (files, opts) => {
    gists.push({ files, opts });
    return 'https://gist.github.com/ada/abc123';
  });
  const submission = new JourneySubmission({
    javaURI: 'https://spring.test',
    pythonURI: 'https://flask.test',
    fetchOptions: { credentials: 'include', headers: { 'Content-Type': 'application/json', 'X-Origin': 'client' } },
    exportToGist,
    gradingMessage: (outcome, detail) => `message for ${outcome}${detail ? ` (${detail})` : ''}`,
    request,
  });
  return { submission, calls, gists };
}

test('a check-in registers the assignment, finds the student, makes a Gist and submits it', async () => {
  const { submission, calls, gists } = setup();
  const result = await submission.submit({ recordMarkdown: RECORD, answers: ANSWERS });

  assert.deepEqual(result, { submissionId: 900, assignmentId: 42, points: null, revised: false, grading: { revision: 1 } });
  assert.deepEqual(calls.map(call => call.url), [
    'https://spring.test/api/assignments/auto-create',
    'https://flask.test/api/id',
    'https://spring.test/api/person/uid/ada',
    'https://spring.test/api/submissions/42',
  ]);

  const created = calls[0].options;
  assert.equal(created.method, 'POST');
  assert.equal(created.credentials, 'include');
  assert.equal(created.headers['Content-Type'], 'application/x-www-form-urlencoded');
  assert.equal(created.headers['X-Origin'], 'client');
  assert.equal(created.body.get('contentUrl'), JOURNEY_CONTENT_URL);
  assert.equal(created.body.get('assignmentType'), 'code');
  assert.equal(created.body.get('pageContent'), JOURNEY_PAGE_CONTENT);

  assert.equal(gists.length, 1);
  assert.equal(gists[0].opts.type, 'submission');
  assert.equal(gists[0].files[JOURNEY_RECORD_FILE].content, RECORD);

  const sent = JSON.parse(calls[3].options.body);
  assert.equal(calls[3].options.method, 'POST');
  assert.deepEqual(sent, {
    assignmentId: 42,
    submitterId: 7,
    isGroupSubmission: false,
    content: { type: 'code', url: 'https://gist.github.com/ada/abc123', notes: 'Onboarding Journey Check-in' },
    comment: 'Onboarding Journey Check-in',
    isLate: false,
  });
});

test('checking in again is reported as a revision of the earlier check-in', async () => {
  const { submission } = setup({ submit: response(200, { id: 900, grading: null }) });
  const result = await submission.submit({ recordMarkdown: RECORD, answers: ANSWERS });
  assert.equal(result.revised, true);
});

test('the AI grader gets weighted hacks that Spring can read', () => {
  // Spring's AssignmentRubricService.WEIGHTED_HACK, copied as is: every match becomes a weighted hack.
  const springPattern = /\bHack\s*#?\s*(\d+)\s*[([]?\s*(?:weight|worth)\s*[:=-]?\s*(\d+(?:\.\d+)?)\s*%?\s*[)\]]?/gi;
  const weights = [...JOURNEY_PAGE_CONTENT.matchAll(springPattern)]
    .map(match => [Number(match[1]), Number(match[2])]);
  assert.deepEqual(weights, [[1, 40], [2, 40], [3, 20]]);
  assert.equal(weights.reduce((sum, [, weight]) => sum + weight, 0), 100);
  for (const question of JOURNEY_QUESTIONS) assert.ok(JOURNEY_PAGE_CONTENT.includes(question.prompt));
});

test('the Gist holds the record and each answer with its question, all marked as prose', () => {
  const { files, manifest } = journeyFiles(RECORD, ANSWERS);
  assert.deepEqual(Object.keys(files), [JOURNEY_RECORD_FILE, 'journey-learned.md', 'journey-next-step.md']);
  assert.match(files['journey-learned.md'].content,
    /^Question: What the games taught you\n.+\n\nAnswer \(reflection: journey-learned\):\n\nIdentity Forge taught me/);
  assert.deepEqual(manifest.kinds, {
    [JOURNEY_RECORD_FILE]: 'reflection', 'journey-learned.md': 'reflection', 'journey-next-step.md': 'reflection',
  });
  assert.equal(manifest.runners.total, 3);
  assert.deepEqual(manifest.runners.skipped, []);
});

test('a blank answer or an empty record stops before anything is sent', async () => {
  const { submission, calls, gists } = setup();
  await assert.rejects(
    submission.submit({ recordMarkdown: RECORD, answers: { ...ANSWERS, 'journey-next-step': '   ' } }),
    error => error instanceof JourneySubmissionError && error.reason === 'answers' && /Your next step/.test(error.message),
  );
  await assert.rejects(submission.submit({ recordMarkdown: '', answers: ANSWERS }), { reason: 'answers' });
  assert.equal(calls.length, 0);
  assert.equal(gists.length, 0);
});

test('a signed-out student is asked to sign in, and no Gist is made', async () => {
  for (const overrides of [
    { autoCreate: response(401, { error: 'Authentication required' }) },
    { flaskId: response(401, {}) },
  ]) {
    const { submission, gists } = setup(overrides);
    await assert.rejects(submission.submit({ recordMarkdown: RECORD, answers: ANSWERS }),
      { reason: 'sign-in', message: 'Sign in to submit your journey.' });
    assert.equal(gists.length, 0);
  }
});

test('a student missing from the gradebook gets a clear message', async () => {
  const { submission } = setup({ person: response(404, { error: 'not found' }) });
  await assert.rejects(submission.submit({ recordMarkdown: RECORD, answers: ANSWERS }),
    { reason: 'account', status: 404, message: /gradebook/ });
});

test('an assignment Spring will not open names the problem', async () => {
  const { submission } = setup({ autoCreate: response(400, { error: 'Content URL is required' }) });
  await assert.rejects(submission.submit({ recordMarkdown: RECORD, answers: ANSWERS }),
    { reason: 'assignment', message: /Content URL is required/ });
});

test('a missing Gist connection keeps the link to Profile', async () => {
  const gistError = Object.assign(new Error('Connect your GitHub account to create Gists.'), {
    settingsUrl: '/profile#gist-connection-heading',
  });
  const { submission, calls } = setup({ exportToGist: async () => { throw gistError; } });
  await assert.rejects(submission.submit({ recordMarkdown: RECORD, answers: ANSWERS }), error => {
    assert.equal(error.reason, 'gist');
    assert.equal(error.settingsUrl, '/profile#gist-connection-heading');
    assert.equal(error.cause, gistError);
    return true;
  });
  assert.ok(!calls.some(call => call.url.includes('/api/submissions/')));
});

test('Spring refusing the submission shows the standard grading message', async () => {
  const closed = setup({ submit: response(409, { outcome: 'ASSIGNMENT_CLOSED', grading: null }) });
  await assert.rejects(closed.submission.submit({ recordMarkdown: RECORD, answers: ANSWERS }),
    { reason: 'submit', status: 409, message: 'message for ASSIGNMENT_CLOSED' });

  const broken = setup({ submit: response(500, { error: 'Database unavailable' }) });
  await assert.rejects(broken.submission.submit({ recordMarkdown: RECORD, answers: ANSWERS }),
    { reason: 'submit', status: 500, message: 'Database unavailable' });
});

test('the submission needs its URLs and the shared Gist and grading helpers', () => {
  assert.throws(() => new JourneySubmission({ pythonURI: 'x', exportToGist() {}, gradingMessage() {} }), /URLs/);
  assert.throws(() => new JourneySubmission({ javaURI: 'x', pythonURI: 'y', gradingMessage() {} }), /exportToGist/);
});

test('the result carries what the grade is out of and the grade Spring gave during the submit', async () => {
  const grading = { revision: 1, effectiveGrade: 0.86, aiGrade: 0.86, needsAiRegrade: false, source: 'AI' };
  const { submission } = setup({
    autoCreate: response(200, { id: 42, name: 'Onboarding Journey Check-in', points: 1.0 }),
    submit: response(201, { id: 900, grading }),
  });
  const result = await submission.submit({ recordMarkdown: RECORD, answers: ANSWERS });
  assert.equal(result.points, 1);
  assert.deepEqual(result.grading, grading);
});
