// What the hub makes of each answer about who is signed in to OCS: straight in, the link to /login, a refusal, no answer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { addLoginReturn, loginReturnPath } from '../../../../assets/js/api/login-return.js';
import { document, named, rest, same, window } from './helpers.mjs';
import {
  comesBack, current, GUEST, log, logins, open, press, refused, root, signsOut, standInSource, status, stored, STUDENT, tabs, TEACHER, text,
  visit, words, work,
} from './stand-ins.mjs';

const SAY = words.sign_in;
const account = () => root.querySelector('.vr-hub__account').textContent;
const canRead = () => assert.match(work().textContent, /Build a network/);
const again = () => { root.replaceChildren(); window.listeners = []; document.listeners = []; stored.clear(); };

// --- signed in ----------------------------------------------------------------------------------------------------------

test('signed in to OCS, the page opens on their own hub with nothing to type or press', async () => {
  for (const [person, view] of [[TEACHER, 'TeacherToday'], [STUDENT, 'StudentToday']]) {
    again();
    log.shown = [];
    await open(standInSource(person));
    assert.deepEqual(log.shown.map(([kind]) => kind), [view]);
    assert.equal(current(), 'Today');
    assert.equal(account(), `Signed in as ${person.name}`);
    assert.deepEqual(logins(), []);
  }
});

test('no file of the hub has a form for a password, a sign-out or a second account', () => {
  const folder = new URL('../', import.meta.url);
  const files = ['js/', 'pages/', 'data/', '_includes/', 'docs/'].flatMap((name) => readdirSync(new URL(name, folder)).map((file) => name + file));
  for (const file of [...files, 'README.md']) {
    // The game still has its own account, so how to play it says so.
    const source = readFileSync(new URL(file, folder), 'utf8').replace(/^how_to_play:[\s\S]*?^errors:/m, '');
    assert.doesNotMatch(source, /type: 'password'|type="password"|\/api\/authenticate|signOut\(/, file);
    assert.doesNotMatch(source, /VR (user ID|password|account)|normal OCS login|different account/i, file);
  }
});

test('whose user ID was taken reads one line about what they had before: a student on Today, a teacher where classes are', async () => {
  const { student, teacher } = words.today.uid_taken;
  const { shown } = { shown: () => [student, teacher].map((line) => root.textContent.split(line).length - 1) };
  assert.match(student, /ask your teacher/i);
  assert.match(teacher, /admin/i);
  await open(standInSource({ ...STUDENT, uid: 'ana-ocs', uid_taken: true }));
  assert.deepEqual(shown(), [1, 0]);
  await visit('#calendar');
  assert.deepEqual(shown(), [0, 0]);
  again();
  await open(standInSource({ ...TEACHER, uid_taken: true }));
  assert.deepEqual(shown(), [0, 1]);
  await visit('#students');
  assert.deepEqual(shown(), [0, 1]);
  await visit('#adventures');
  assert.deepEqual(shown(), [0, 0]);
  again();
  await open(standInSource({ ...TEACHER, uid_taken: true }, { classes: async () => ({ classes: [] }) }));
  assert.ok(work().textContent.includes(words.today.no_class.title));
  assert.deepEqual(shown(), [0, 1]);
  for (const person of [STUDENT, { ...TEACHER, uid_taken: false }]) {
    again();
    await open(standInSource(person));
    assert.deepEqual(shown(), [0, 0]);
  }
});

// --- 401: not signed in ---------------------------------------------------------------------------------------------------

test('not signed in: the adventures, and over them Log in, the solid button, and a sample of a class', async () => {
  await open(standInSource(null));
  canRead();
  assert.deepEqual([tabs(), root.querySelector('nav').hidden], [[], true], 'one tab leads nowhere');
  const banner = work().querySelector('.ocs__banner');
  assert.equal(banner.textContent, SAY.ask + SAY.link + SAY.sample);
  assert.deepEqual(banner.querySelectorAll('a').map(({ href, className }) => [href, className]), [
    ['/preview/login', 'ocs__btn accent fill'], ['/preview/vrexperience/?sample=teacher', 'ocs__btn'],
  ]);
  assert.deepEqual(logins(), ['/preview/login']);
  assert.equal(root.querySelectorAll('form').length + root.querySelectorAll('input').length, 0);
  assert.deepEqual(log.shown, []);
});

test('every address shows the same, and the link leads back to that address', async () => {
  const origin = 'https://pages.example';
  for (const [hash, kept] of [['', ''], ['#today', '#today'], ['#calendar', '#calendar'], ['#classes/3/ana', '#classes/3'], ['#adventures', '#adventures']]) {
    again();
    await open(standInSource(null), { hash });
    canRead();
    assert.equal(window.location.hash, kept, 'a student in the address is dropped');
    // As the site's header does with every link to /login when it is pressed.
    const link = { href: new URL(logins()[0], origin).href };
    addLoginReturn(link, `${origin}/preview/vrexperience/${kept}`, '/preview');
    assert.equal(loginReturnPath(link.href, '', '/preview'), `/preview/vrexperience/${kept}`);
  }
});

// --- 403: signed in, and refused -------------------------------------------------------------------------------------------

const REASON = 'Your teacher switched this account off.';

test('refused when the page opens: the server\'s reason and the adventures, and nobody is sent to /login', async () => {
  for (const hash of ['', '#calendar']) {
    again();
    stored.set('vr-hub-signed-in', '1');
    await open(standInSource(null, { me: async () => { throw refused(403, REASON); } }), { hash });
    assert.ok(work().textContent.startsWith(SAY.refused.replace('{message}', REASON)));
    canRead();
    assert.deepEqual(logins(), [], 'they would come straight back');
    assert.equal(stored.size, 0);
  }
});

test('refused while the hub is open: the page empties, says why, and does not say that they signed out', async () => {
  const source = standInSource(TEACHER);
  await open(source, { hash: '#classes/3/ana' });
  source.me = async () => { throw refused(403, REASON); };
  await comesBack();
  assert.doesNotMatch(root.textContent, /Sample|Period/);
  assert.ok(work().textContent.includes(REASON));
  canRead();
  assert.deepEqual([window.location.hash, status(), logins().length], ['#today', '', 0]);
  source.me = async () => STUDENT; // the next person
  await comesBack();
  assert.equal(account(), 'Signed in as Ana Sample');
  assert.ok(!root.textContent.includes(REASON));
});

test('a 403 or a 503 from any other route signs nobody out', async () => {
  for (const code of [403, 503]) {
    again();
    const source = standInSource(TEACHER, { classResults: async () => { throw refused(code, 'No'); } });
    await open(source);
    await log.views.TeacherToday.options.data.results(4).catch(() => {});
    await comesBack();
    assert.equal(account(), 'Signed in as Tess Sample');
    assert.equal(stored.size, 1);
  }
});

// --- 503, or no answer -----------------------------------------------------------------------------------------------------

test('when it can\'t be checked, the page says so with Try again, and never that they are signed out', async () => {
  for (const [code, marked] of [[503, true], [503, false], [0, true], [0, false], [500, false]]) {
    again();
    if (marked) stored.set('vr-hub-signed-in', '1');
    const source = standInSource(null, { me: async () => { throw refused(code, 'odd'); } });
    await open(source);
    assert.ok(work().textContent.startsWith(SAY.unknown), `${code}`);
    canRead();
    assert.deepEqual(logins(), []);
    assert.doesNotMatch(root.textContent, /signed out/i);
    assert.equal(stored.size, marked ? 1 : 0, 'nothing is known, so nothing is forgotten');
    source.me = async () => STUDENT;
    await press(words.status.try_again);
    assert.match(work().textContent, /StudentToday for Ana Sample/);
    assert.ok(!root.textContent.includes(SAY.unknown));
  }
});

test('a first question that failed is put right by coming back, also when a later one was answered before it', async () => {
  let fail;
  const source = standInSource(null, { me: () => new Promise((_resolve, reject) => { fail = () => reject(refused(503)); }) });
  const opening = open(source);
  await rest();
  const failFirst = fail;
  source.me = async () => ({ ...STUDENT });
  await comesBack();
  failFirst();
  await opening;
  await rest();
  assert.ok(work().textContent.startsWith(SAY.unknown));
  await comesBack();
  assert.equal(account(), 'Signed in as Ana Sample');
  assert.equal(stored.size, 1, 'and the next visit waits for Today');
});

test('Try again keeps the address, puts the focus on the message when it fails again, and can end in the link', async () => {
  const source = standInSource(null, { me: async () => { throw refused(503); } });
  await open(source, { hash: '#calendar' });
  await press(words.status.try_again);
  same(document.activeElement, work().querySelector('.ocs__banner--bad'));
  assert.equal(window.location.hash, '#calendar');
  source.me = async () => { throw refused(401); };
  await press(words.status.try_again);
  assert.deepEqual(logins(), ['/preview/login']);
});

test('pressed twice, Try again asks once', async () => {
  const source = standInSource(null, { me: async () => { throw refused(503); } });
  await open(source);
  const waiting = [];
  source.me = () => new Promise((resolve) => { waiting.push(resolve); });
  const [button] = named(root, 'button', words.status.try_again);
  button.click();
  if (!button.disabled) button.click(); // a browser doesn't press one that is off
  await rest();
  assert.equal(waiting.length, 1);
  source.me = async () => ({ ...TEACHER }); // for the page that is loaded again
  waiting[0]({ ...TEACHER });
  await rest(16);
  assert.equal(log.shown.filter(([kind]) => kind === 'TeacherToday').length, 1);
});

test('when Try again in a view finds somebody else signed in, it is their hub that opens', async () => {
  const source = standInSource(TEACHER, { classes: async () => { throw refused(0); } }); // so Today still has to ask
  await open(source, { hash: '#adventures' });
  source.me = async () => { throw refused(0); };
  await visit('#today');
  await press(words.status.try_again);
  source.me = async () => ({ ...STUDENT });
  await press(words.status.try_again);
  assert.equal(account(), 'Signed in as Ana Sample');
  assert.doesNotMatch(root.textContent, /Tess|Period/);
});

// --- a guest ---------------------------------------------------------------------------------------------------------------

test('a guest is told how to get to their own work, and is not sent to /login while signed in', async () => {
  const source = standInSource(GUEST);
  await open(source);
  assert.equal(work().textContent, text.guest);
  assert.match(text.guest, /log in with your own OCS account/);
  assert.deepEqual(logins(), []);
  await visit('#adventures');
  canRead();
  await signsOut(source);
  assert.deepEqual(logins(), ['/preview/login']);
  assert.doesNotMatch(root.textContent, /Guest One/);
});
