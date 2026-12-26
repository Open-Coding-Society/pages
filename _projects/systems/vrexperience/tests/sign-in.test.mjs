// js/vr-sign-in.js: the form inside the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { document, fakeEvent, rest, same, words } from './helpers.mjs';
import { SignedOutError } from '../js/hub-data.js';
import { SourceError } from '../js/source-error.js';
import { VrSignIn } from '../js/vr-sign-in.js';

const WORDS = words();
const SAY = WORDS.sign_in;

function form({ signIn = async () => ({}), onSignedIn = () => {} } = {}) {
  const tries = [];
  const view = new VrSignIn({ words: WORDS, source: { signIn: (...about) => { tries.push(about); return signIn(...about); } }, onSignedIn });
  document.body.replaceChildren(view.element);
  const [uid, password] = view.element.querySelectorAll('input');
  const button = view.element.querySelector('button');
  const problem = view.element.querySelector('[role="alert"]');
  const send = async (id, secret) => {
    uid.value = id;
    password.value = secret;
    const event = fakeEvent('submit');
    view.element.dispatchEvent(event);
    assert.ok(event.defaultPrevented, 'the browser must not send the form itself');
    await rest();
  };
  return { view, tries, uid, password, button, problem, send };
}

test('it says which account this is, and never sends anybody to /login', () => {
  const { view, uid, password } = form();
  assert.ok(view.element.textContent.includes('This is the account you use in the game'));
  assert.ok(view.element.textContent.includes(SAY.not_ocs));
  assert.ok(view.element.textContent.endsWith('No VR account, or forgot your password? Ask your teacher.'));
  assert.equal(view.element.querySelectorAll('a').length, 0);
  assert.equal(uid.getAttribute('autocomplete'), 'username');
  assert.equal(password.getAttribute('autocomplete'), 'current-password');
  assert.equal(password.type, 'password');
  const labels = view.element.querySelectorAll('label');
  assert.deepEqual(labels.map((label) => [label.htmlFor, label.textContent]), [[uid.id, SAY.user_id], [password.id, SAY.password]]);
  view.focus();
  same(document.activeElement, uid);
});

test('a sign-in that works empties the form and tells the page', async () => {
  let told = 0;
  const { tries, uid, password, problem, send } = form({ onSignedIn: () => { told += 1; } });
  await send(' ana ', ' p w ');
  assert.deepEqual(tries, [['ana', ' p w ']], 'spaces around the user ID go, those of a password stay');
  assert.deepEqual([told, uid.value, password.value, problem.textContent], [1, '', '', '']);
});

test('a wrong password says so, keeps the user ID and empties the password', async () => {
  let told = 0;
  const { uid, password, problem, send } = form({
    signIn: async () => { throw new SourceError('Invalid user id or password', 401); }, onSignedIn: () => { told += 1; },
  });
  await send('ana', 'nope');
  assert.deepEqual([told, uid.value, password.value, problem.textContent], [0, 'ana', '', SAY.wrong]);
  same(document.activeElement, password);
});

test('no connection, or a reason from the server, is shown as it came', async () => {
  for (const [message, status] of [[SAY.problems.no_answer, 0], ['This account has expired', 403], ['<img src=x onerror=alert(1)>', 500]]) {
    const { password, problem, send } = form({ signIn: async () => { throw new SourceError(message, status); } });
    await send('ana', 'pw');
    assert.equal(problem.textContent, message);
    assert.equal(problem.querySelectorAll('img').length, 0);
    assert.equal(password.value, '');
  }
});

test('while it waits it says so, sends once, and keeps the button in reach', async () => {
  const answers = [];
  const { view, tries, button, password, send } = form({ signIn: () => new Promise((resolve) => { answers.push(resolve); }) });
  await send('ana', 'pw');
  assert.equal(button.textContent, SAY.busy);
  assert.equal(view.element.getAttribute('aria-busy'), 'true');
  assert.equal(button.disabled, false);
  await send('ana', 'pw');
  assert.equal(tries.length, 1);
  answers[0]({});
  await rest();
  assert.equal(button.textContent, SAY.submit);
  assert.equal(view.element.getAttribute('aria-busy'), 'false');
  assert.equal(password.value, '');
});

test('it stays busy while the page loads the person, and says when that fails', async () => {
  const cases = [
    [new SignedOutError(), SAY.not_kept], // the browser didn't keep the cookie
    [new SourceError('Account pending verification.', 403), 'Account pending verification.'],
  ];
  for (const [error, said] of cases) {
    let fail;
    const { button, problem, password, send } = form({ onSignedIn: () => new Promise((_, reject) => { fail = reject; }) });
    await send('ana', 'pw');
    assert.equal(button.textContent, SAY.busy);
    assert.equal(password.value, '', 'the password is gone as soon as it was used');
    fail(error);
    await rest();
    assert.equal(problem.textContent, said);
    assert.equal(button.textContent, SAY.submit);
  }
});

test('an empty field is asked for and nothing is sent', async () => {
  const { tries, uid, password, problem, send } = form();
  await send('  ', 'pw');
  same(document.activeElement, uid);
  await send('ana', '');
  same(document.activeElement, password);
  assert.equal(problem.textContent, SAY.missing);
  assert.equal(tries.length, 0);
});

test('clear leaves nothing for the next person', async () => {
  const { view, uid, password, problem, send } = form({ signIn: async () => { throw new SourceError('no', 401); } });
  await send('ana', 'pw');
  password.value = 'half typed';
  view.clear();
  assert.deepEqual([uid.value, password.value, problem.textContent], ['', '', '']);
});
