// What must never go wrong while a teacher changes something: nothing stays when a sign-in ends, a student has no button,
// and names, titles and notes are text.
import assert from 'node:assert/strict';
import test from 'node:test';
import { document, openHub, refusal, rememberingBackend, rest, STUDENT, TEACHER, words } from './class-page.mjs';
import { named, same, window } from './helpers.mjs';
import { HTML } from './progress-fixtures.mjs';
import { fires, logins, root, work } from './stand-ins.mjs';

const comesBack = async () => { document.dispatchEvent({ type: 'visibilitychange' }); await rest(12); };
const assignFrom = (title) => `Assign a mission from ${title}`;

// --- signing out in the middle ----------------------------------------------------------------------------------------------

const gone = () => {
  assert.doesNotMatch(root.textContent, /Sample|Period|Ben|Cleo/);
  same(root.querySelector('dialog'), null);
  assert.equal(root.querySelectorAll('.ocs__toasts').length, 0);
  assert.deepEqual(logins(), ['/preview/login']);
  assert.equal(window.location.hash, '#today');
};

test('a 401 in the middle of saving clears everything, the dialog too', async () => {
  const works = rememberingBackend();
  const page = await openHub({ hash: '#classes/1/sample-ben', answer: (method, ...asked) => {
    if (method !== 'POST') return works(method, ...asked);
    page.person = null;
    return refusal(401, 'Token has expired!');
  } });
  await page.press(words.assign.button);
  page.field('who').value = 'some';
  page.choose('sample-ben');
  await page.submit();
  gone();
  const before = page.calls.length;
  await rest(12);
  assert.equal(page.calls.length, before, 'nothing is asked for afterwards');
});

test('the end of a sign-in takes a dialog off the page at once, before the browser says that it closed', async () => {
  const page = await openHub({ hash: '#classes/1', answer: rememberingBackend() });
  await page.press(words.classes.remove);
  page.dialog().close = () => {}; // its close event comes a moment later
  page.person = null;
  await comesBack();
  gone();
});

test('a 401 while the list of accounts loads does the same', async () => {
  const works = rememberingBackend();
  const page = await openHub({ hash: '#classes/1', answer: (method, path, body) => {
    if (path !== '/api/admin/accounts') return works(method, path, body);
    page.person = null;
    return refusal(401, 'No');
  } });
  await page.press(words.classes.add);
  gone();
});

test('a change on its way when the teacher signs out says nothing and draws nothing after it', async () => {
  const works = rememberingBackend();
  const waiting = [];
  const page = await openHub({
    hash: '#classes/1',
    answer: (method, path, body) => {
      if (method === 'GET') return works(method, path, body);
      return new Promise((resolve) => { waiting.push(resolve); });
    },
  });
  await page.press(words.classes.remove);
  await page.press('Select all that match', { within: page.dialog() });
  await page.submit();
  page.person = null;
  await comesBack();
  gone();
  const before = page.calls.length;
  waiting.forEach((resolve) => resolve({}));
  await rest(12);
  gone();
  assert.equal(page.calls.length, before, 'the other students are not taken out');
});

// --- who gets the buttons, and what is text ------------------------------------------------------------------------------------

test('a student never gets a button to change anything, nor a request for it', async () => {
  const works = rememberingBackend();
  const mine = { id: 1, class_name: 'Period 1', mission_id: 'setup_pc.unbox', title: 'Unbox the PC', note: '', min_score: 0, due_at: '2099-01-04T17:30:00Z',
    status: 'todo', overdue: false, score: null, best_score: null, played_at: null };
  const page = await openHub({
    person: STUDENT,
    answer: (method, path) => (path === '/api/vr/assignments' ? { assignments: [mine] } : path.endsWith('/progress') ? { modules: [], recent_sessions: [] } : works(method, path)),
  });
  const { assign, classes } = words;
  const theirs = [assign.button, assign.from_adventure, assign.edit, assign.delete, classes.new, classes.add, classes.remove, classes.rename, classes.delete, classes.edit];
  for (const hash of ['#today', '#calendar', '#adventures', '#students', '#classes/1/sample-ben']) {
    await page.go(hash);
    work().querySelectorAll('button').find((button) => button.textContent.startsWith('Unbox'))?.click();
    const shown = root.querySelectorAll('button,summary').map((element) => element.getAttribute('aria-label') ?? element.textContent);
    assert.deepEqual(shown.filter((name) => theirs.some((word) => name === word || name.startsWith(`${word} `))), [], hash);
  }
  assert.equal(root.querySelectorAll('.ocs__toasts').length, 0);
  assert.deepEqual(page.changes(), []);
  assert.deepEqual(page.calls.filter((call) => /classes|admin|section/.test(call)), []);
});

test('names, titles and notes that look like HTML are text in every dialog, table and message', async () => {
  const rows = [{ uid: 'x', name: HTML, active: true, results: [{ assignment_id: 8, status: 'todo', overdue: false, score: null, best_score: null, runs: 0 }] }];
  const assignment = { id: 8, mission_id: 'm.one', title: HTML, note: HTML, min_score: 0, due_at: null, whole_class: false, learners: ['x'] };
  const answer = (method, path) => {
    if (path === '/api/vr/classes') return { classes: [{ id: 3, name: HTML, learners: 1, assignments: 1, owner: null }] };
    if (path === '/api/vr/missions') return { missions: [{ id: 'm.one', title: HTML, module: 'm', module_title: HTML }] };
    if (path === '/api/admin/accounts') return { accounts: [{ uid: 'y', name: HTML, role: 'User', active: true, sections: [HTML] }] };
    if (path === '/api/section') return [{ id: 1, abbreviation: HTML, name: HTML }];
    if (path.endsWith('/results')) return { class: { id: 3, name: HTML }, assignments: [assignment], rows };
    if (path.endsWith('/learners')) return { added: [], already: [], refused: [{ uid: 'y', reason: HTML }] };
    return method === 'GET' ? { modules: [], recent_sessions: [] } : {};
  };
  const page = await openHub({ hash: '#classes/3', answer, adventures: [{ url: '/preview/a', title: HTML, mission_ids: ['m.one'] }] });
  const isText = (element) => {
    assert.ok(element.textContent.includes(HTML) || page.dialog().querySelectorAll('textarea').some(({ value }) => value === HTML));
    assert.equal(root.querySelectorAll('img').length, 0);
  };
  isText(work());
  for (const open of [words.assign.button, `Edit ${HTML}`, words.classes.rename, words.classes.remove]) {
    await page.press(open);
    isText(page.dialog());
    await page.press('Cancel', { within: page.dialog() });
  }
  await page.press(words.classes.add);
  page.choose('y');
  await page.submit();
  assert.ok(page.toast().includes(HTML), 'why somebody was refused');
  isText(root.querySelector('.ocs__toasts'));
  await page.go('#adventures');
  await page.press(assignFrom(HTML));
  await page.submit();
  assert.equal(page.toast(), `${HTML} is assigned to ${HTML}.`);
  isText(root);
});

test('of the accounts, the hub keeps only what the picker shows', async () => {
  const { HubData } = await import('../js/hub-data.js');
  const full = { id: 9, uid: 'ana', name: 'Ana', email: 'ana@example.invalid', role: 'User', active: true, pfp: 'a.png', sections: ['CSP'], actions: { delete: true } };
  let asked = 0;
  const data = new HubData({ source: { accounts: async () => { asked += 1; return { accounts: [full], is_admin: true }; }, sections: async () => { throw refusal(500, 'No'); } } });
  assert.deepEqual(await data.people(), { people: [{ uid: 'ana', name: 'Ana', role: 'User', active: true, sections: ['CSP'] }], sections: {} });
  await data.people();
  assert.equal(asked, 2, 'the list is not kept');
});

// --- the sign-in is asked about while a dialog is open --------------------------------------------------------------------

test('the same person keeps an open dialog and what is typed in it, and an ended sign-in takes it away', async () => {
  const works = rememberingBackend();
  let ended = false;
  const page = await openHub({ hash: '#classes/1', answer: (...asked) => (ended ? refusal(401, 'No') : works(...asked)) });
  await page.press(words.assign.button);
  page.field('note').value = 'Half a note';
  const dialog = page.dialog();
  const asked = page.calls.filter((call) => call === 'GET /api/id').length;
  await comesBack();
  assert.equal(page.calls.filter((call) => call === 'GET /api/id').length, asked + 1);
  same(page.dialog(), dialog);
  assert.equal(page.field('note').value, 'Half a note');
  await page.submit();
  assert.match(page.toast(), /is assigned to Sample Period 1/);

  await page.press(words.assign.button);
  ended = true;
  page.person = null;
  await comesBack();
  gone();
});

test('somebody else has signed in: the first teacher\'s dialog goes, and the new one has buttons that work', async () => {
  const page = await openHub({ hash: '#classes/1' });
  await page.press(words.classes.rename);
  page.person = { ...TEACHER, uid: 'tom', name: 'Tom Other' };
  await comesBack();
  same(page.dialog(), null);
  assert.equal(window.location.hash, '#today');
  assert.match(root.textContent, /Signed in as Tom Other/);
  assert.equal(root.querySelectorAll('.ocs__toasts').length, 1, 'the messages of the first teacher are gone');
  await page.press(words.classes.rename);
  page.field('name').value = 'Renamed';
  await page.submit();
  assert.match(page.menu()[0], /^Renamed/);
});

test('S7: two starts at once make one hub, so a sign-out elsewhere closes its dialog and nothing is sent for the next person', async () => {
  let isDown = true;
  const page = await openHub({ hash: '#adventures', answer: rememberingBackend(), who: () => (isDown ? refusal(503, 'Later') : undefined) });
  isDown = false;
  const [again] = named(root, 'button', words.status.try_again);
  again.click();
  again.click();
  await fires(window, 'pageshow', { persisted: true });
  await rest(12);
  assert.equal(root.querySelectorAll('.ocs__toasts').length, 1);
  await page.press(root.querySelectorAll('button').map((one) => one.getAttribute('aria-label') ?? '').find((name) => name.startsWith('Assign a mission from')));
  assert.ok(page.dialog());
  page.person = null;
  await fires(window, 'focus');
  await rest(12);
  gone();
  assert.equal(page.changes().length, 0);
});

test('a change that is pressed right after somebody else signed in in another window is never sent', async () => {
  const page = await openHub({ hash: '#classes/1' });
  await page.press(words.classes.rename);
  page.field('name').value = 'Renamed';
  page.person = { ...TEACHER, uid: 'tom', name: 'Tom Other' };
  window.dispatchEvent({ type: 'focus' }); // a browser says so before the press that brings the window to the front
  await page.submit();
  assert.deepEqual(page.changes(), []);
  same(page.dialog(), null);
  assert.match(root.textContent, /Signed in as Tom Other/);
});

test('a change waits until the server can say who is here, and is not sent when it can not', async () => {
  let isDown = false;
  const page = await openHub({ hash: '#classes/1', who: () => (isDown ? refusal(503, 'Later') : undefined) });
  await page.press(words.classes.rename);
  page.field('name').value = 'Renamed';
  isDown = true;
  await fires(window, 'focus');
  await page.submit();
  assert.deepEqual(page.changes(), []);
  assert.equal(page.field('name').value, 'Renamed', 'what they typed is still there');
  isDown = false;
  await page.submit();
  assert.equal(page.changes().length, 1);
});

const TOM = { ...TEACHER, uid: 'tom', name: 'Tom Other' };

test('an old answer about who is here does not let a change go out for the next person', async () => {
  let slow = null;
  let isSlow = false;
  const page = await openHub({ hash: '#classes/1', who: () => {
    if (!isSlow) return undefined;
    isSlow = false;
    const then = page.person;
    return new Promise((resolve) => { slow = () => resolve(then); });
  } });
  await page.press(words.classes.new);
  page.field('name').value = 'Made by whom';
  isSlow = true;
  await fires(window, 'focus'); // asked while the first teacher was signed in
  page.person = TOM;
  await page.submit();
  slow();
  await rest(12);
  assert.deepEqual(page.changes(), []);
  same(page.dialog(), null);
  assert.match(root.textContent, /Signed in as Tom Other/);
});

test('a batch stops at the request where somebody else is signed in, and their own hub opens', async () => {
  const works = rememberingBackend();
  let removed = 0;
  const page = await openHub({ hash: '#classes/1', answer: (method, path, body) => {
    if (method === 'DELETE' && (removed += 1) === 2) page.person = TOM;
    return works(method, path, body);
  } });
  await page.press(words.classes.remove);
  await page.press('Select all that match', { within: page.dialog() });
  await page.submit();
  await page.yes()?.click();
  await rest(30);
  assert.equal(removed, 2);
  same(page.dialog(), null);
  assert.match(root.textContent, /Signed in as Tom Other/);
  assert.equal(window.location.hash, '#today');
});

test('when only the answer to a change says that somebody else is here, the page starts again for them', async () => {
  let changed = false;
  const page = await openHub({ hash: '#classes/1', who: () => { // it changes in the moment between the question and the change
    if (!changed) return undefined;
    changed = false;
    const then = page.person;
    page.person = TOM;
    return then;
  } });
  await page.press(words.classes.rename);
  page.field('name').value = 'Renamed';
  changed = true;
  await page.submit();
  await rest(12);
  assert.deepEqual(page.changes(), []);
  same(page.dialog(), null);
  assert.equal(root.querySelectorAll('.ocs__toasts').length, 1);
  assert.match(root.textContent, /Signed in as Tom Other/);
  assert.doesNotMatch(root.textContent, /signed out/i);
});

test('a server that goes on saying so about the same person is asked once more, and then by them', async () => {
  let asked = 0;
  const page = await openHub({ answer: () => { asked += 1; return Object.assign(refusal(409, 'Somebody else is signed in now.'), { changed_person: true }); } });
  await rest(30);
  assert.ok(asked < 5, `${asked} requests`);
  assert.ok(work().textContent.startsWith(words.sign_in.unknown));
  assert.equal(page.calls.filter((call) => call === 'GET /api/id').length, 2);
});
