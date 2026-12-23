import test from 'node:test';
import assert from 'node:assert/strict';
import { fakeEvent, installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { ANSWERS_KEY, JourneyCheckinPanel, submittedMessage } from '../js/journey-checkin-panel.js';
import { loadJourneyProgress } from '../js/journey-progress.js';
import { JourneySubmissionError } from '../js/journey-submission.js';

const SIGNED_IN = {
  signedIn: true,
  gameProfile: { game_profile: { 'identity-forge': { progress: { identityUnlocked: true } } } },
  unlocked: ['identity-forge'],
  scores: [{ levelKey: 'identity-forge', percentComplete: 60, finished: false }],
};

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key),
  };
}

/** The panel markup from pages/onboarding-view.md, built on the fake DOM. */
function panelMarkup(document) {
  const make = (tag, hook) => {
    const element = document.createElement(tag);
    if (hook) element.setAttribute(`data-journey-${hook}`, '');
    return element;
  };
  const root = make('section', 'checkin');
  root.hidden = true;
  const status = make('p', 'status');
  status.hidden = true;
  const form = make('form', 'form');
  form.append(make('div', 'questions'), make('button', 'submit'));
  root.append(make('b', 'summary'), make('tbody', 'rows'), form, status);
  document.body.append(root);
  return root;
}

function setup({ saved = SIGNED_IN, submit, storage = memoryStorage() } = {}) {
  const { document } = installFakeDom();
  const root = panelMarkup(document);
  const sent = [];
  const panel = new JourneyCheckinPanel({
    root,
    storage,
    baseurl: '/pages',
    today: () => '2026-12-14',
    loadSaved: async () => {
      if (saved instanceof Error) throw saved;
      return saved;
    },
    submission: {
      async submit(checkIn) {
        sent.push(checkIn);
        if (submit) return submit(checkIn);
        return { submissionId: 900, assignmentId: 42, revised: false, grading: null };
      },
    },
  });
  const q = selector => root.querySelector(selector);
  const textareas = () => root.querySelectorAll('textarea');
  const type = (index, value) => {
    const answer = textareas()[index];
    answer.value = value;
    answer.dispatchEvent(fakeEvent('input'));
  };
  const submitForm = async () => {
    q('[data-journey-form]').dispatchEvent(fakeEvent('submit'));
    await settle();
  };
  return { document, root, panel, sent, storage, q, textareas, type, submitForm };
}

test('opening shows the panel, the record table and both questions', async () => {
  const env = setup();
  const totals = await env.panel.open();

  assert.deepEqual(totals, { passed: 2, total: 13 });
  assert.equal(env.root.hidden, false);
  assert.equal(env.q('[data-journey-summary]').textContent, 'Passed 2 of 13');
  const rowText = env.q('[data-journey-rows]').querySelectorAll('tr').map(row => row.textContent);
  assert.equal(rowText[0], 'Unlock games');
  assert.ok(rowText.includes('Identity ForgeUnlocked'));
  assert.ok(rowText.includes('Identity Forge60% complete'));

  const fields = env.root.querySelectorAll('.ocs__field');
  assert.equal(fields.length, 2);
  const label = fields[0].querySelector('label');
  assert.equal(label.getAttribute('class'), 'ocs__label');
  assert.equal(label.getAttribute('for'), 'journey-answer-journey-learned');
  assert.equal(env.textareas()[0].getAttribute('class'), 'ocs__input');
  assert.match(env.q('[data-journey-status]').textContent, /Answer both questions/);
  assert.equal(env.q('[data-journey-submit]').disabled, false);
});

test('reopening reloads the record but keeps one set of questions', async () => {
  const env = setup();
  await env.panel.open();
  env.type(0, 'Draft answer');
  await env.panel.open();
  assert.equal(env.root.querySelectorAll('.ocs__field').length, 2);
  assert.equal(env.textareas()[0].value, 'Draft answer');
});

test('answers are kept in this browser while typing and come back on the next visit', async () => {
  const storage = memoryStorage();
  const first = setup({ storage });
  await first.panel.open();
  first.type(0, 'Identity Forge taught me accounts.');
  assert.deepEqual(JSON.parse(storage.getItem(ANSWERS_KEY)), {
    'journey-learned': 'Identity Forge taught me accounts.', 'journey-next-step': '',
  });

  const second = setup({ storage });
  await second.panel.open();
  assert.equal(second.textareas()[0].value, 'Identity Forge taught me accounts.');
});

test('submitting sends the Markdown record and the answers, then clears the draft', async () => {
  const env = setup();
  await env.panel.open();
  env.type(0, 'I learned to sign in.');
  env.type(1, 'Set up VS Code.');
  await env.submitForm();

  assert.equal(env.sent.length, 1);
  assert.match(env.sent[0].recordMarkdown, /^# Onboarding Journey Record/);
  assert.match(env.sent[0].recordMarkdown, /Recorded 2026-12-14/);
  assert.deepEqual(env.sent[0].answers, { 'journey-learned': 'I learned to sign in.', 'journey-next-step': 'Set up VS Code.' });
  const status = env.q('[data-journey-status]');
  assert.match(status.textContent, /^Submitted\. Check Grades for your score\./);
  assert.equal(status.querySelector('a').getAttribute('href'), '/pages/grades/');
  assert.equal(env.storage.getItem(ANSWERS_KEY), null);
  assert.equal(env.q('[data-journey-submit]').disabled, false);
});

test('a second check-in says it replaced the first', async () => {
  const env = setup({ submit: async () => ({ submissionId: 900, assignmentId: 42, revised: true, grading: null }) });
  await env.panel.open();
  await env.submitForm();
  assert.match(env.q('[data-journey-status]').textContent, /replaced your earlier one/);
});

test('when Spring graded the check-in during the submit, the panel shows the score', async () => {
  const env = setup({ submit: async () => ({ submissionId: 900, assignmentId: 42, points: 1, revised: false,
    grading: { effectiveGrade: 0.8649, needsAiRegrade: false } }) });
  await env.panel.open();
  await env.submitForm();
  const status = env.q('[data-journey-status]');
  assert.match(status.textContent, /^Submitted and graded: 0\.86 out of 1\. Open Grades/);
  assert.equal(status.querySelector('a').getAttribute('href'), '/pages/grades/');
});

test('the after-submit message follows what Spring reported', () => {
  assert.equal(submittedMessage({ revised: true, points: 1, grading: { effectiveGrade: 0.9 } }),
    "Submitted again and graded: 0.9 out of 1. Open Grades for the AI's feedback on each part.");
  assert.equal(submittedMessage({ revised: false, points: null, grading: { effectiveGrade: 0.75 } }),
    "Submitted and graded: 0.75. Open Grades for the AI's feedback on each part.");
  assert.equal(submittedMessage({ revised: false, points: 1, grading: { effectiveGrade: null, needsAiRegrade: true } }),
    'Submitted. Your journey is saved and waiting for its AI grade; check Grades later.');
  assert.equal(submittedMessage({ revised: false, points: 1, grading: null }), 'Submitted. Check Grades for your score.');
  assert.match(submittedMessage({ revised: true, points: 1, grading: null }), /replaced your earlier one/);
});

test('the button is off while a check-in is sending, so it is sent once', async () => {
  let finish;
  const env = setup({ submit: () => new Promise(resolve => { finish = resolve; }) });
  await env.panel.open();
  env.q('[data-journey-form]').dispatchEvent(fakeEvent('submit'));
  env.q('[data-journey-form]').dispatchEvent(fakeEvent('submit'));
  assert.equal(env.q('[data-journey-submit]').disabled, true);
  assert.match(env.q('[data-journey-status]').textContent, /Submitting/);
  finish({ submissionId: 1, assignmentId: 42, revised: false, grading: null });
  await settle();
  assert.equal(env.sent.length, 1);
});

test('each failure says what to do, with a link where one helps', async () => {
  const cases = [
    [new JourneySubmissionError('sign-in', 'Sign in to submit your journey.'), 'Sign in', '/pages/login'],
    [Object.assign(new JourneySubmissionError('gist', 'Connect your GitHub account.'), { settingsUrl: '/pages/profile#gist-connection-heading' }),
      'Connect GitHub Gist in Profile', '/pages/profile#gist-connection-heading'],
    [new JourneySubmissionError('submit', 'This assignment is closed.'), null, null],
  ];
  for (const [error, linkText, href] of cases) {
    const env = setup({ submit: async () => { throw error; } });
    await env.panel.open();
    await env.submitForm();
    const status = env.q('[data-journey-status]');
    assert.match(status.textContent, new RegExp(error.message.replace('.', '\\.')));
    const link = status.querySelector('a');
    if (linkText) {
      assert.equal(link.textContent, linkText);
      assert.equal(link.getAttribute('href'), href);
    } else {
      assert.equal(link, null);
    }
  }
});

test('a missing answer moves focus to the empty box', async () => {
  const env = setup({ submit: async () => { throw new JourneySubmissionError('answers', 'Answer "Your next step" before you submit.'); } });
  await env.panel.open();
  env.type(0, 'Something I learned.');
  await env.submitForm();
  assert.equal(env.document.activeElement, env.textareas()[1]);
});

test('a guest sees their browser unlocks and a sign-in link', async () => {
  const env = setup({ saved: { signedIn: false, gameProfile: null, unlocked: ['toolchain-trail'], scores: [] } });
  await env.panel.open();
  const status = env.q('[data-journey-status]');
  assert.match(status.textContent, /Sign in to submit/);
  assert.equal(status.querySelector('a').getAttribute('href'), '/pages/login');
  assert.equal(env.q('[data-journey-summary]').textContent, 'Passed 1 of 13');
});

test('progress that cannot load is reported and submitting stays off', async () => {
  const env = setup({ saved: new Error('Loading CS Pathway scores failed (HTTP 500)') });
  assert.equal(await env.panel.open(), null);
  assert.match(env.q('[data-journey-status]').textContent, /could not load: Loading CS Pathway scores failed \(HTTP 500\)/);
  assert.equal(env.q('[data-journey-submit]').disabled, true);
  await env.panel.submit();
  assert.equal(env.sent.length, 0);
});

test('the panel needs its markup', () => {
  const { document } = installFakeDom();
  assert.throws(() => new JourneyCheckinPanel({ root: null }), /missing from the page/);
  const root = document.createElement('section');
  assert.throws(() => new JourneyCheckinPanel({ root }), /data-journey-rows/);
});

test('guests are not asked for account progress; signed-in students need both sources', async () => {
  let profileCalls = 0;
  let scoreCalls = 0;
  const profile = { gameProfile: async () => { profileCalls++; return { game_profile: {} }; } };
  const fetchScores = async () => { scoreCalls++; return [{ levelKey: 'toolchain-trail', percentComplete: 20 }]; };

  const guest = await loadJourneyProgress({
    store: { read: async () => ({ user: null, unlocked: ['identity-forge'] }) }, profile, fetchScores,
  });
  assert.deepEqual(guest, { signedIn: false, offline: false, gameProfile: null, unlocked: ['identity-forge'], scores: [] });
  assert.equal(profileCalls + scoreCalls, 0);

  const student = await loadJourneyProgress({
    store: { read: async () => ({ user: { uid: 'ada' }, unlocked: [] }) }, profile, fetchScores,
  });
  assert.equal(student.signedIn, true);
  assert.deepEqual(student.scores, [{ levelKey: 'toolchain-trail', percentComplete: 20 }]);

  await assert.rejects(loadJourneyProgress({
    store: { read: async () => ({ user: { uid: 'ada' }, unlocked: [] }) },
    profile,
    fetchScores: async () => { throw new Error('Loading CS Pathway scores failed (HTTP 401)'); },
  }), /HTTP 401/);
});
