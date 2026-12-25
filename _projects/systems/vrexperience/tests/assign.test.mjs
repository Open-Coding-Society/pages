// Assigning a mission from each place that offers it, and the page after every change: the class menu, Today, Students,
// the calendar and the adventures all show what is saved now, in the class, tab and student that were open.
process.env.TZ = 'America/Los_Angeles'; // read when the first date is shown
import assert from 'node:assert/strict';
import test from 'node:test';
import { document, MAP, openHub, refusal, rememberingBackend, rest, STUDENT, words } from './class-page.mjs';
import { named, window } from './helpers.mjs';
import { HTML } from './progress-fixtures.mjs';
import { details, pane, press, root, work } from './stand-ins.mjs';

const NETWORK = MAP.modules.find(({ id }) => id === 'build_network');
const assignFrom = (title) => `Assign a mission from ${title}`;
const cardOf = (title) => root.querySelectorAll('li').find((card) => card.textContent.startsWith(title))?.textContent;
const options = (page) => page.field('mission').querySelectorAll('optgroup').map((group) => [group.label, group.querySelectorAll('option').map((option) => option.value)]);

/** Clicks what a teacher clicks, and counts. */
function counting(page) {
  let clicks = 0;
  return {
    get clicks() { return clicks; },
    async click(name, within) { clicks += 1; await page.press(name, within && { within }); },
    async send() { clicks += 1; await page.submit(); },
  };
}

// --- from an adventure -------------------------------------------------------------------------------------------------

test('from an adventure to assigned takes 2 clicks with the defaults, which are its first new mission for the whole class', async () => {
  const page = await openHub({ hash: '#adventures' });
  assert.match(cardOf(NETWORK.title), /of 7 students in Sample Period 1 finished/);
  const teacher = counting(page);
  await teacher.click(assignFrom(NETWORK.title));
  assert.match(page.dialog().textContent, /Assign a mission to Sample Period 1/);
  const [[first, theirs], ...others] = options(page);
  assert.equal(first, NETWORK.title);
  assert.deepEqual(theirs, NETWORK.missions.map(({ id }) => id), "only this adventure's missions come first");
  assert.equal(others.flatMap(([, ids]) => ids).some((id) => theirs.includes(id)), false);
  await teacher.send();
  assert.ok(teacher.clicks <= 4, `${teacher.clicks} clicks`);
  assert.equal(teacher.clicks, 2);
  const { mission_id: mission, min_score: needed, note, learners, due_at: due } = page.lastBodyOf('POST');
  // The sample class has two of these missions already.
  assert.equal(mission, NETWORK.missions.map(({ id }) => id).find((id) => !['build_network.connect_two', 'build_network.send_packets'].includes(id)));
  assert.deepEqual([needed, note, learners], [0, '', null]);
  const days = (new Date(due) - Date.now()) / 86_400_000;
  assert.ok(days > 6 && days < 8.1, 'due in a week');
  assert.equal(window.location.hash, '#adventures', 'the teacher never left the adventures');
  assert.match(page.toast(), /is assigned to Sample Period 1\.$/);
  assert.equal(document.activeElement.getAttribute('aria-label'), assignFrom(NETWORK.title));
});

test('choosing another mission of the adventure still takes 4 clicks', async () => {
  const page = await openHub({ hash: '#adventures' });
  const teacher = counting(page);
  await teacher.click(assignFrom(NETWORK.title));
  page.field('mission').value = NETWORK.missions.at(-1).id; // two clicks on a list box: open it, and choose
  await teacher.send();
  assert.equal(teacher.clicks + 2, 4);
  assert.equal(page.lastBodyOf('POST').mission_id, NETWORK.missions.at(-1).id);
});

test('an adventure is assigned to the class chosen in the menu, and its count is new right after', async () => {
  const page = await openHub({ hash: '#adventures' });
  await page.pickClass('Sample Period 4');
  assert.match(cardOf(NETWORK.title), /Not assigned in Sample Period 4/);
  await page.press(assignFrom(NETWORK.title));
  await page.submit();
  assert.deepEqual(page.changes(), ['POST /api/vr/classes/2/assignments']);
  assert.match(cardOf(NETWORK.title), /0 of 4 students in Sample Period 4 finished/);
  assert.match(page.menu()[1], /4 students, 3 assignments/);
});

test('a class with nobody in it yet can be given a mission, and the dialog says who gets it', async () => {
  const page = await openHub({ hash: '#adventures' });
  await page.pickClass('Sample Period 6');
  await page.press(assignFrom(NETWORK.title));
  assert.ok(page.dialog().textContent.includes(words.assign.nobody_yet));
  await page.submit();
  assert.match(cardOf(NETWORK.title), /Assigned in Sample Period 6, but no student has it yet/);
  await page.go('#students');
  assert.ok(page.work().includes(words.today.empty_class.title));
  assert.match(page.work(), /Assignments.*The whole class/, 'it can still be changed from here');
});

// --- from Students and Today, with everything filled in ------------------------------------------------------------------

test('from Students: chosen students, a score, a due date and a note', async () => {
  const page = await openHub({ hash: '#classes/1/sample-ben' });
  await page.press(words.assign.button);
  page.field('mission').value = 'build_computer.swap_ssd';
  page.field('minScore').value = '80';
  page.field('due').value = '2099-01-04T09:30';
  page.field('note').value = ' Bring your notes ';
  page.field('who').value = 'some';
  page.field('who').onchange();
  page.choose('sample-ben');
  page.choose('sample-cleo');
  await page.submit();
  assert.deepEqual(page.lastBodyOf('POST'), {
    mission_id: 'build_computer.swap_ssd', note: 'Bring your notes', min_score: 80, due_at: '2099-01-04T17:30:00Z', learners: ['sample-ben', 'sample-cleo'],
  });
  assert.match(page.menu()[0], /9 assignments/);
  assert.match(page.work(), /Bring your notesBen Pretend, Cleo MadeupJan 4, 2099/);
  assert.equal(window.location.hash, '#classes/1/sample-ben', 'the student stays open');
  assert.match(page.details(), /Ben Pretend.*Bring your notes/, 'and has the new assignment');
});

test('from Today: the new assignment is in the list, and its buttons change it and take it away', async () => {
  const page = await openHub({ hash: '#today' });
  await page.pickClass('Sample Period 4');
  await page.press(words.assign.button);
  page.field('mission').value = 'setup_pc.unbox';
  await page.submit();
  assert.match(page.work(), /Unbox the PC.*0 of 4 finished/);
  await page.press('Edit Unbox the PC');
  page.field('due').value = '';
  await page.submit();
  assert.deepEqual(page.lastBodyOf('PUT'), { note: '', min_score: 0, due_at: null });
  assert.match(page.work(), /Unbox the PCNo due date/);
  assert.equal(document.activeElement.getAttribute('aria-label'), 'Edit Unbox the PC', 'the focus is on the new button of the same name');
  await page.press('Delete Unbox the PC');
  assert.doesNotMatch(page.work(), /Unbox the PC/);
  assert.equal(document.activeElement, work());
  assert.equal(page.toast(), 'Unbox the PC is no longer assigned.');
  assert.match(page.menu()[1], /2 assignments/);
});

// --- the calendar --------------------------------------------------------------------------------------------------------

/** The next Sunday but one, as the date field has it. */
function sunday() {
  const day = new Date();
  day.setDate(day.getDate() + 14 - day.getDay());
  const two = (number) => String(number).padStart(2, '0');
  return `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}`;
}

test('a due date on a Sunday shows in the calendar, in the month and in the list, as soon as it is assigned', async () => {
  const day = sunday();
  assert.equal(new Date(`${day}T12:00`).getDay(), 0);
  const page = await openHub({ hash: '#adventures' });
  await page.pickClass('Sample Period 6'); // nothing else is due there
  await page.press(assignFrom(NETWORK.title));
  page.field('due').value = `${day}T23:59`;
  await page.submit();
  await page.go('#calendar');
  const cell = root.querySelectorAll('td').find((one) => one.querySelector('time')?.getAttribute('datetime') === day);
  const { title } = NETWORK.missions[0];
  assert.ok(cell.textContent.includes(title));
  assert.equal(cell.parentNode.children.indexOf(cell), 0, 'in the Sunday column');
  assert.ok(root.querySelector('.vr-hub__calendar-list').textContent.includes(title));
});

test("the calendar's details have Edit and Delete. They stay open after a change, and close when it is gone", async () => {
  const page = await openHub({ hash: '#calendar', wide: false });
  await page.pickClass('Sample Period 4');
  work().querySelectorAll('button').find((button) => button.textContent.startsWith('Swap')).click();
  assert.equal(pane(), 'details');
  const [title] = [details().querySelector('h2').textContent];
  await page.press(`Edit ${title}`, { within: details() });
  page.field('note').value = 'New note';
  await page.submit();
  assert.equal(pane(), 'details');
  assert.match(page.details(), /NoteNew note/);
  assert.equal(document.activeElement.getAttribute('aria-label'), `Edit ${title}`);
  await page.press(`Delete ${title}`, { within: details() });
  assert.equal(pane(), 'work');
  assert.ok(!page.details().includes(title));
  assert.ok(!page.work().includes(title));
  assert.equal(document.activeElement, work());
});

// --- classes ---------------------------------------------------------------------------------------------------------------

test('a new class is chosen, asks for students, gets them, and the menu counts them', async () => {
  for (const [hash, after] of [['#today', '#today'], ['#classes/1/sample-ben', '#classes/4']]) {
    const page = await openHub({ hash });
    await page.press(words.classes.new);
    page.field('name').value = '  Period   9 ';
    await page.submit();
    assert.equal(window.location.hash, after);
    assert.match(page.menu()[3], /^Period 9.*0 students, 0 assignments/);
    assert.equal(root.querySelector('[aria-pressed="true"]').textContent, page.menu()[3]);
    assert.ok(page.work().includes(words.today.empty_class.title));
    assert.doesNotMatch(page.details(), /Ben/);

    await page.press(words.classes.add, { within: work() });
    const section = page.dialog().querySelector('[id="vr-hub-join-section"]');
    assert.deepEqual(section.querySelectorAll('option').map((option) => option.textContent), ['All', 'Sample CSA', 'Sample CSP']);
    section.value = 'CSA';
    section.onchange();
    await page.press('Select all that match', { within: page.dialog() });
    await page.submit();
    assert.deepEqual(page.lastBodyOf('POST').uids.sort(), ['sample-gus', 'sample-ivo', 'sample-june', 'sample-kit']);
    assert.equal(page.toast(), '4 students are added.');
    assert.match(page.menu()[3], /4 students/);
    assert.ok(page.work().includes(words.today.no_assignments.title) || page.work().includes('Kit Nobody'));
  }
});

test('the class tools stay open and keep the focus after a rename, and the new name is everywhere', async () => {
  const page = await openHub({ hash: '#today' });
  const tools = root.querySelector('details');
  tools.open = true;
  await page.press('Rename');
  assert.equal(page.field('name').value, 'Sample Period 1');
  page.field('name').value = 'Period 1 A';
  await page.submit();
  assert.match(page.menu()[0], /^Period 1 A/);
  assert.match(page.work(), /^Period 1 A/);
  assert.ok(tools.isConnected && tools.open);
  assert.equal(tools.querySelector('[role="group"]').getAttribute('aria-label'), 'Edit Period 1 A');
  assert.equal(document.activeElement.textContent, 'Rename');
});

test('taking out the student who is open closes their details, and leaves another one open', async () => {
  const page = await openHub({ hash: '#classes/1/sample-ben' });
  const takeOut = async (uid) => {
    await page.press(words.classes.remove);
    page.choose(uid);
    await page.submit();
  };
  await takeOut('sample-cleo');
  assert.equal(window.location.hash, '#classes/1/sample-ben');
  assert.match(page.details(), /Ben Pretend/);
  assert.doesNotMatch(page.work(), /Cleo/);
  assert.match(page.menu()[0], /7 students/);
  await takeOut('sample-ben');
  assert.equal(window.location.hash, '#classes/1');
  assert.doesNotMatch(page.details() + page.work(), /Ben Pretend/);
  assert.equal(page.toast(), '1 student is no longer in Sample Period 1.');
});

test('deleting the class shows another one without a complaint, and with the last one the way to make a class', async () => {
  const page = await openHub({ hash: '#classes/1/sample-ben' });
  await page.press(words.classes.delete);
  assert.equal(window.location.hash, '#students');
  assert.match(page.work(), /^Sample Period 4/);
  assert.equal(page.toast(), 'Sample Period 1 is deleted.');
  assert.equal(root.querySelector('.vr-hub__status').textContent, '');
  await page.press(words.classes.delete);
  await page.press(words.classes.delete);
  assert.deepEqual(page.menu(), []);
  assert.equal(root.dataset.layout, 'one');
  assert.match(page.work(), new RegExp(words.today.no_class.title));
  await page.press(words.classes.new);
  page.field('name').value = 'Fresh start';
  await page.submit();
  assert.match(page.menu()[0], /^Fresh start/);
  assert.equal(root.dataset.layout, 'panes');
});

test('nothing sends a teacher to the old site any more', async () => {
  assert.equal(words.shell.no_classes_url, undefined);
  const page = await openHub({ answer: () => ({ classes: [] }) });
  assert.ok(page.has(words.classes.new));
  assert.deepEqual(work().querySelectorAll('a').map((link) => link.href), []);
});

// --- signing out in the middle ----------------------------------------------------------------------------------------------

const gone = () => {
  assert.doesNotMatch(root.textContent, /Sample|Period|Ben|Cleo/);
  assert.equal(root.querySelector('dialog'), null);
  assert.equal(root.querySelectorAll('.ocs__toasts').length, 0);
  assert.equal(work().querySelectorAll('form').length, 1, 'the sign-in');
  assert.equal(window.location.hash, '#today');
};

test('a 401 in the middle of saving clears everything, the dialog too', async () => {
  const works = rememberingBackend();
  const page = await openHub({ hash: '#classes/1/sample-ben', answer: (method, ...asked) => (method === 'POST' ? refusal(401, 'Token has expired!') : works(method, ...asked)) });
  await page.press(words.assign.button);
  page.field('who').value = 'some';
  page.choose('sample-ben');
  await page.submit();
  gone();
  const before = page.calls.length;
  await rest(12);
  assert.equal(page.calls.length, before, 'nothing is asked for afterwards');
});

test('signing out takes a dialog off the page at once, before the browser says that it closed', async () => {
  const page = await openHub({ hash: '#classes/1', answer: rememberingBackend() });
  await page.press(words.classes.remove);
  page.dialog().close = () => {}; // its close event comes a moment later
  named(root, 'button', words.shell.not_you)[0].click();
  gone();
  await rest(12);
});

test('a 401 while the list of accounts loads does the same', async () => {
  const works = rememberingBackend();
  const page = await openHub({ hash: '#classes/1', answer: (method, path, body) => (path === '/api/admin/accounts' ? refusal(401, 'No') : works(method, path, body)) });
  await page.press(words.classes.add);
  gone();
});

test('a change on its way when the teacher signs out says nothing and draws nothing after it', async () => {
  const works = rememberingBackend();
  const waiting = [];
  const page = await openHub({
    hash: '#classes/1',
    answer: (method, path, body) => {
      if (path === '/api/authenticate') return {};
      if (method === 'GET') return works(method, path, body);
      return new Promise((resolve) => { waiting.push(resolve); });
    },
  });
  await page.press(words.classes.remove);
  await page.press('Select all that match', { within: page.dialog() });
  await page.submit();
  await press(words.shell.not_you);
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
