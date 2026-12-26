// js/vr-sign-in.js: the form inside the page, and who the hub lets in with it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { document, fakeEvent, named, rest, same, window, words } from './helpers.mjs';
import { SignedOutError } from '../js/hub-data.js';
import { SourceError } from '../js/source-error.js';
import { VrSignIn } from '../js/vr-sign-in.js';
import { log, open, press, refused, root, standInSource, status, stored, STUDENT, tabs, TEACHER, text, visit, work } from './stand-ins.mjs';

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

test('it tells the page the user ID the server knows, else the one that was typed', async () => {
  for (const [answer, known] of [[{ user: { uid: 'José' } }, 'José'], [{}, 'jose']]) {
    const told = [];
    const { send } = form({ signIn: async () => answer, onSignedIn: (uid) => { told.push(uid); } });
    await send(' jose ', 'pw');
    assert.deepEqual(told, [known]);
  }
});

test('the reason it shows stays over the form until the page takes it away', async () => {
  const { view, send } = form({ signIn: async () => { throw new SourceError('no', 401); } });
  view.explain('An old account.');
  await send('ana', 'nope');
  assert.match(view.element.textContent, /^An old account\.Sign in.*don't match/);
  view.explain('');
  assert.doesNotMatch(view.element.textContent, /An old account/);
});

// --- an account the server refuses ---------------------------------------------------------------------------------------

const EXPIRED = 'This account has expired.';
const [REFUSED, HELD] = [SAY.refused, SAY.still_held].map((said) => said.replace('{message}', EXPIRED));
const over = () => work().querySelector('form')?.querySelector('[role="status"]').textContent;
const fires = async (target, type, more = {}) => { target.dispatchEvent({ type, ...more }); await rest(); };
const send = async (uid) => {
  const [name, password] = work().querySelectorAll('input');
  [name.value, password.value] = [uid, 'not a real one'];
  work().querySelector('form').dispatchEvent(fakeEvent('submit'));
  await rest();
};

test('an account that is refused when the page opens leads to the sign-in, with the reason, and the next person can sign in', async () => {
  for (const hash of ['', '#today', '#classes/3/ana']) {
    root.replaceChildren();
    window.listeners = [];
    stored.set('vr-hub-signed-in', '1');
    const source = standInSource(null, { me: async () => { throw refused(403, EXPIRED); } });
    await open(source, { hash });
    assert.equal(over(), REFUSED, hash);
    assert.equal(stored.size, 0);
    source.me = async () => source.person ?? assert.fail('nobody');
    await send('ana');
    assert.match(root.querySelector('.vr-hub__account').textContent, /Ana Sample/);
  }
});

test('an account that is refused while the hub is open: the page empties and says why over the sign-in', async () => {
  const source = standInSource(TEACHER);
  await open(source, { hash: '#classes/3/ana' });
  source.me = async () => { throw refused(403, EXPIRED); };
  await fires(document, 'visibilitychange');
  assert.doesNotMatch(root.textContent, /Sample|Period/);
  assert.equal(over(), REFUSED);
  assert.deepEqual([window.location.hash, stored.size, status()], ['#today', 0, ''], 'and it does not say that they are signed out');
  await visit('#adventures');
  await visit('#today');
  assert.equal(over(), REFUSED);
});

test('a 403 from any other route signs nobody out', async () => {
  const source = standInSource(TEACHER, { classResults: async () => { throw refused(403, 'Not yours'); } });
  await open(source);
  await log.views.TeacherToday.options.data.results(4).catch(() => {});
  await fires(document, 'visibilitychange');
  assert.match(root.querySelector('.vr-hub__account').textContent, /Tess Sample/);
  assert.equal(stored.size, 1);
});

test('a sign-out that is refused leads to the form too, and says that this browser holds the old sign-in until then', async () => {
  const source = standInSource(TEACHER, { signOut: async () => { throw refused(403, EXPIRED); } });
  await open(source);
  await press(text.not_you);
  assert.equal(over(), HELD);
  assert.deepEqual([stored.size, named(work(), 'button', 'Try again').length], [0, 0]);
  await send('ana');
  assert.match(root.querySelector('.vr-hub__account').textContent, /Ana Sample/);
});

// --- somebody else -------------------------------------------------------------------------------------------------------

test('when the server answers as somebody else after a sign-in, nobody sees a hub and no name is left', async () => {
  let known = null;
  const source = standInSource(null, { signIn: async (uid) => { known = TEACHER; return { user: { uid } }; }, me: async () => known ?? Promise.reject(refused(401)) });
  await open(source, { hash: '#today' });
  await send('ana');
  assert.match(work().textContent, new RegExp(SAY.somebody_else));
  assert.doesNotMatch(root.textContent, /Tess|Sample|Period/);
  assert.deepEqual([tabs(), log.shown, stored.size, work().querySelector('input').value], [['Adventures', 'Sign in'], [], 0, '']);
  assert.ok(source.calls.includes('signOut'), 'the sign-in that was just made does not wait here for the next person');
  await fires(document, 'visibilitychange');
  assert.doesNotMatch(root.textContent, /Tess/);
});

test('a user ID typed with other letters or spaces is still the same person', async () => {
  await open(standInSource(null, {}), { hash: '#today' });
  await send('  ANA ');
  assert.match(root.querySelector('.vr-hub__account').textContent, /Ana Sample/);
});

// --- a second tab --------------------------------------------------------------------------------------------------------

const inElsewhere = () => fires(window, 'storage', { key: 'vr-hub-signed-in', newValue: '1' });

test('somebody who signs in from another tab gets their hub here too, and what was half typed is gone', async () => {
  const source = standInSource(TEACHER);
  await open(source);
  await press(text.not_you);
  const [, password] = work().querySelectorAll('input');
  password.value = 'half';
  source.person = STUDENT;
  await inElsewhere();
  assert.match(work().textContent, /StudentToday for Ana Sample/);
  assert.equal(password.value, '');
});

test('it does not run over a sign-in that is on its way from this tab, or adventures that are being read', async () => {
  const answers = [];
  const source = standInSource(null, { signIn: () => new Promise((resolve) => { answers.push(resolve); }) });
  await open(source, { hash: '#today' });
  await send('ana');
  const asked = source.calls.length;
  await inElsewhere();
  assert.equal(source.calls.length, asked);
  assert.equal(work().querySelectorAll('form').length, 1);

  root.replaceChildren();
  window.listeners = [];
  const reading = standInSource(null);
  await open(reading);
  reading.person = STUDENT;
  await inElsewhere();
  assert.match(work().textContent, /Build a network/);
  assert.deepEqual(tabs(), ['Today', 'Calendar', 'Adventures']);
});
