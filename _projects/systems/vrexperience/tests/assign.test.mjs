// Assigning a mission from each place that offers it, and the page after every change: the class menu, Today, Students,
// the calendar and the adventures all show what is saved now, in the class, tab and student that were open.
process.env.TZ = 'America/Los_Angeles'; // read when the first date is shown
import assert from 'node:assert/strict';
import test from 'node:test';
import { document, MAP, openHub, rememberingBackend, TEACHER, words } from './class-page.mjs';
import { same, window } from './helpers.mjs';
import { details, pane, press, root, work } from './stand-ins.mjs';

const NETWORK = MAP.modules.find(({ id }) => id === 'build_network');
const assignFrom = (title) => `Assign a mission from ${title}`;
const cardOf = (title) => root.querySelectorAll('.ocs__grid-cell').find((card) => card.textContent.startsWith(title))?.textContent;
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
  assert.match(cardOf(NETWORK.title), /of 7 students finished in Sample Period 1/);
  const teacher = counting(page);
  await teacher.click(assignFrom(NETWORK.title));
  assert.match(page.dialog().textContent, /Assign a mission to Sample Period 1/);
  assert.ok(!page.dialog().textContent.includes(words.shell.sample_dialog), 'this is not the sample');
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

test('only Assign opens the dialog, and a press on the rest of the card does nothing', async () => {
  const page = await openHub({ hash: '#adventures' });
  const card = root.querySelectorAll('.ocs__grid-cell').find((one) => one.textContent.startsWith(NETWORK.title));
  const foot = card.querySelector('.ocs__links');
  assert.deepEqual(card.querySelectorAll('button').map((button) => button.getAttribute('aria-label')), [assignFrom(NETWORK.title)]);
  assert.ok(foot.contains(card.querySelector('button')) && !card.querySelector('a').contains(foot));
  foot.click();
  foot.querySelector('b').click();
  card.click();
  same(page.dialog(), null);
  assert.equal(window.location.hash, '#adventures');
});

test("a class that has the whole adventure starts on one of its missions, never on another adventure's", async () => {
  const works = rememberingBackend();
  for (const { id } of NETWORK.missions) {
    await works('POST', '/api/vr/classes/2/assignments', { mission_id: id });
  }
  const page = await openHub({ hash: '#adventures', answer: works });
  await page.pickClass('Sample Period 4');
  await page.press(assignFrom(NETWORK.title));
  await page.submit();
  assert.equal(page.lastBodyOf('POST').mission_id, NETWORK.missions[0].id);
});

test('an adventure whose missions the server does not have starts on none, and Assign waits for a choice', async () => {
  const adventure = { url: '/preview/new', title: 'Brand new', mission_ids: ['brand_new.one'] };
  const page = await openHub({ hash: '#adventures', adventures: [adventure] });
  await page.press(assignFrom('Brand new'));
  const mission = page.field('mission');
  const assign = page.dialog().querySelectorAll('button').find(({ type }) => type === 'submit');
  assert.equal(mission.value, '');
  assert.equal(mission.querySelector('option').textContent, 'Choose a mission');
  assert.equal(assign.disabled, true);
  await page.submit();
  assert.deepEqual(page.changes(), []);
  mission.value = 'setup_pc.unbox';
  mission.onchange();
  assert.equal(assign.disabled, false);
  await page.submit();
  assert.equal(page.lastBodyOf('POST').mission_id, 'setup_pc.unbox');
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
  assert.match(cardOf(NETWORK.title), /0 of 4 students finished in Sample Period 4/);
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
  assert.match(page.work(), /Bring your notesDue Sun, Jan 4, 2099, 9:30 AMBen Pretend, Cleo Madeup0 of 2 finished/);
  assert.equal(window.location.hash, '#classes/1/sample-ben', 'the student stays open');
  assert.match(page.details(), /Ben Pretend.*Bring your notes/, 'and has the new assignment');
});

test('the search in Students stays after a change, and so do its order and the student who is open', async () => {
  const page = await openHub({ hash: '#classes/1/sample-ben' });
  const search = page.search(words.students.label);
  search.value = 'b';
  search.oninput();
  root.querySelector('.ocs__table-sort').click(); // from Z to A
  const names = () => work().querySelector('table').querySelectorAll('a').map((link) => link.textContent);
  const before = names();
  assert.ok(before.length > 1 && before.length < 8);
  await page.press(words.assign.button);
  await page.submit();
  same(page.search(words.students.label), search);
  assert.equal(search.value, 'b');
  assert.deepEqual(names(), before);
  assert.match(page.details(), /Ben Pretend/);
});

test('Edit is plain and Delete red, both as tall as every other button, in Students and in the details', async () => {
  const page = await openHub({ hash: '#classes/1' });
  const looks = (within) => within.querySelectorAll('button').filter(({ textContent }) => [words.assign.edit, words.assign.delete].includes(textContent)).slice(0, 2).map(({ className }) => className);
  const wanted = ['ocs__btn', 'ocs__btn alert-red']; // 44px tall on a phone, where a small one is 28px
  assert.deepEqual(looks(work()), wanted);
  await page.go('#today');
  work().querySelector('[data-assignment]').click();
  assert.deepEqual(looks(details()), wanted);
});

test('the students and the assignments stand on the same kind of card', async () => {
  await openHub({ hash: '#classes/1' });
  const cards = work().querySelectorAll('.ocs__band--card').filter((card) => card.querySelector('table'));
  assert.equal(cards.length, 2);
});

test('on a phone and a tablet the assignments are the mission and its buttons, with the rest under the mission', async () => {
  await openHub({ hash: '#classes/1' });
  const table = root.querySelectorAll('table').at(-1);
  const seen = table.querySelectorAll('th').filter((head) => !head.className.includes('vr-hub__when-roomy')).map((head) => head.textContent);
  assert.deepEqual(seen, [words.assign.columns.mission, words.assign.columns.change]);
  const [row] = table.querySelectorAll('tr').slice(1);
  const [mission] = row.querySelectorAll('td');
  assert.match(mission.querySelector('.vr-hub__when-tight').textContent, /^Due .*The whole class/);
  assert.equal(row.querySelectorAll('td').filter((cell) => cell.className === 'vr-hub__when-roomy').length, 3);
});

test('the assignments are in the order they are due, with a named note, and the top of the page leads to them', async () => {
  const page = await openHub({ hash: '#classes/1' });
  const table = root.querySelectorAll('table').at(-1);
  const due = table.querySelectorAll('tr').slice(1).map((tr) => tr.querySelectorAll('td')[2].textContent);
  assert.equal(due.at(-1), words.status.no_due);
  const days = due.slice(0, -1).map((text) => {
    const [, day, year = new Date().getFullYear()] = /(\w{3} \d+)(?:, (\d{4}))?/.exec(text);
    return Date.parse(`${day}, ${year}`);
  });
  assert.ok(days.length > 3 && days.every((day, index) => !index || days[index - 1] <= day), due.join(' | '));
  assert.match(table.textContent, new RegExp(`${words.summary.note} `));
  assert.ok(table.querySelectorAll('td')[0].querySelector('a').href, 'a mission leads to its adventure, as in a student\'s details');
  await page.press(words.assign.table_title);
  assert.equal(document.activeElement.textContent, words.assign.table_title);
  assert.equal(document.activeElement.tagName.toLowerCase(), 'h3');
});

test('from Today: the new assignment is in the list, and its details change it and take it away', async () => {
  const page = await openHub({ hash: '#today' });
  await page.pickClass('Sample Period 4');
  await page.press(words.assign.button);
  page.field('mission').value = 'setup_pc.unbox';
  await page.submit();
  assert.match(page.work(), /Unbox the PC.*0 of 4 finished/);
  assert.ok(!page.has('Edit Unbox the PC'), 'a row only opens the details');
  await page.press('Unbox the PC');
  await page.press('Edit Unbox the PC', { within: details() });
  page.field('due').value = '';
  await page.submit();
  assert.deepEqual(page.lastBodyOf('PUT'), { due_at: null }, 'only what changed');
  assert.match(page.work(), /Unbox the PCNo due date/);
  assert.match(page.details(), /Unbox the PC.*DueNo due date/, 'the details stay open, with what is saved now');
  assert.equal(document.activeElement.getAttribute('aria-label'), 'Edit Unbox the PC', 'the focus is on the new button of the same name');
  assert.ok(details().contains(document.activeElement));
  await page.press('Delete Unbox the PC');
  assert.doesNotMatch(page.work() + page.details(), /Unbox the PC/);
  same(document.activeElement, work().querySelector('.vr-hub__view').querySelector('h2'), 'the title, as nothing of that name is left');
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
  assert.ok(root.querySelector('.vr-hub__table--days').textContent.includes(title));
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
  assert.match(page.details(), /Your noteNew note/);
  assert.equal(document.activeElement.getAttribute('aria-label'), `Edit ${title}`);
  await page.press(`Delete ${title}`, { within: details() });
  assert.equal(pane(), 'work');
  assert.ok(!page.details().includes(title));
  assert.ok(!page.work().includes(title));
  same(document.activeElement, work().querySelector('.vr-hub__view').querySelector('h2'));
});

test('details that are open belong to their assignment: another class, or another tab, closes them', async () => {
  const page = await openHub({ hash: '#today' });
  await page.pickClass('Sample Period 4');
  await page.press('Swap in an SSD');
  assert.match(page.details(), /Swap in an SSD/);
  await page.pickClass('Sample Period 1');
  assert.doesNotMatch(page.details(), /Swap/);
  await page.press('Install the RAM');
  await page.go('#calendar');
  assert.doesNotMatch(page.details(), /Install the RAM/);
});

// --- classes ---------------------------------------------------------------------------------------------------------------

test('a new class is chosen, asks for students, gets them, and the menu counts them', async () => {
  for (const [hash, after] of [['#today', '#today'], ['#classes/1/sample-ben', '#classes/4']]) {
    const page = await openHub({ hash });
    await page.press(words.classes.new);
    page.field('name').value = '  Period   9 ';
    await page.submit();
    assert.equal(window.location.hash, after);
    const made = () => page.menu().find((line) => line.startsWith('Period 9')); // the menu is by name
    assert.match(made(), /Empty$/);
    assert.equal(root.querySelector('[aria-pressed="true"]').textContent, made());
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
    assert.match(made(), /4 students/);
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

test('the class tools change the class that shows, also when somebody starts on another one than the first', async () => {
  const page = await openHub({ hash: '#today', person: { ...TEACHER, role: 'Admin', is_admin: true } }); // none of these are theirs
  const shown = root.querySelector('[aria-pressed="true"]').textContent;
  await page.press('Rename');
  const { value } = page.field('name');
  assert.notEqual(value, 'Sample Period 1', 'the first one');
  assert.ok(shown.startsWith(value) && page.work().startsWith(value), `${value} and ${shown}`);
});

test('taking out the student who is open closes their details, and leaves another one open', async () => {
  const page = await openHub({ hash: '#classes/1/sample-ben' });
  const takeOut = async (uid) => {
    await page.press(words.classes.remove);
    page.choose(uid);
    await page.submit();
    await page.press(page.yes().textContent, { within: page.dialog() }); // yes to the question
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
