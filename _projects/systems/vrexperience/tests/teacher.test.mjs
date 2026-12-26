import test from 'node:test';
import assert from 'node:assert/strict';
import { document, named, rest, same, words } from './helpers.mjs';
import { HTML, assignment, classResults, everything, later, line, map, progress, result, row, standIn } from './progress-fixtures.mjs';
import { WORDS, over, done, low, PERIOD_2, PERIOD_5, resultsOf, today, students } from './teacher-page.mjs';
import { assignmentCounts, columnTitles, needsLook } from '../js/class-results.js';
import { CalendarView } from '../js/calendar-view.js';

test('who needs a look comes first, then what is coming up, then what the server calls overdue', async () => {
  const { data, cards } = await today();
  assert.equal(data.classId, 3, 'with no class chosen, the first one, and it stays chosen');
  assert.deepEqual(Object.keys(cards()), ['Needs a look', 'Coming up', 'Past due']);
  const { 'Coming up': [undated], 'Past due': [first, second] } = cards();
  assert.match(undated, /Undated one.*No due date.*2 of 4 finished.*2 still to do/);
  assert.match(first, /Later one.*2 of 4 finished1 overdue$/, 'the newest first, and nobody is counted twice');
  assert.match(second, /Sooner one.*1 of 4 finished2 overdue$/);
  assert.deepEqual(assignmentCounts(2, PERIOD_2.rows), { given: 4, finished: 1, left: 3, overdue: 2 });
});

test('coming up is the soonest first and then what has no due date, and an old date nobody is late for is not past due', async () => {
  const { cards, text } = await today({ results: classResults(3, 'Period 2', [
    assignment(1, { title: 'No date' }), assignment(2, { title: 'In March', due_at: '2027-03-01T07:59:00Z' }),
    assignment(3, { title: 'In June 2020', due_at: '2020-06-01T07:59:00Z' }), assignment(4, { title: 'All done' }),
  ], [row('a', 'A', [result(1), result(2), result(3), done(4)])]) });
  assert.deepEqual(Object.keys(cards()), ['Coming up']);
  assert.deepEqual(cards()['Coming up'].map((line) => /^(No date|In March|In June 2020)/.exec(line)[1]), ['In June 2020', 'In March', 'No date']);
  assert.match(text(), /1 more assignment is finished by everyone\.Nobody needs a look right now/, 'calm is one line, after the work');
});

test('a mission is a button that opens the same details as the calendar', async () => {
  const { view, pane, opened, cards } = await today({ classId: 3 });
  named(view.element, 'button', 'Sooner one')[0].click();
  assert.equal(opened.at(-1), 'Sooner one');
  const calendarPane = document.createElement('div');
  const calendar = new CalendarView({
    data: standIn({ person: { uid: 't', name: 'T', is_teacher: true }, classId: 3, results: resultsOf }), words: WORDS,
    showDetails: (node) => calendarPane.replaceChildren(...(node ? [node] : [])),
  });
  document.body.append(calendar.element, calendarPane);
  await calendar.show();
  calendar.element.querySelectorAll('button').find((button) => button.textContent.startsWith('Sooner one')).click();
  assert.equal(pane.textContent, calendarPane.textContent);
  assert.match(pane.textContent, /2 overdue 1 of 4 finished.*80 or more.*Who is finished: 1 of 4.*Ben.*Overdue.*Below 80.*Di.*Overdue.*Ana.*Below 80.*40.*Cy.*Done90/);
  assert.equal(cards()['Past due'].length, view.element.querySelectorAll('button').length - 1);
  view.clear();
  assert.equal(pane.textContent, '', 'signing out empties the details too');
});

test('an inactive student is said to be left out, and has no pill that calls for a look', async () => {
  const results = classResults(3, 'Period 2', [1, 2, 3, 4].map((id) => assignment(id)), [row('a', 'A', [done(1)]), row('off', 'Off', [over(1), over(2)], false)]);
  assert.match((await today({ results })).text(), /1 inactive student isn't counted/);
  const { view } = await students({ results });
  assert.doesNotMatch(view.element.textContent, /isn't counted/, 'the table shows and counts them');
  const [active, off] = view.element.querySelectorAll('tr').slice(1);
  assert.ok(off.querySelector('td').textContent.includes(WORDS.students.inactive), 'said in words');
  assert.equal(off.querySelectorAll('.ocs__status-pill--bad').length, 0);
  assert.equal(active.querySelectorAll('em').map((none) => none.textContent).join(), 'Nothing now,0,0', 'nothing to look at is quiet');
});

test('a phone has two columns, a tablet the counts, a laptop each mission, and no count shows twice at the same width', async () => {
  const looks = (view) => view.element.querySelectorAll('th').map((head) => [head.textContent, head.className]);
  const [WIDE, ROOMY, TIGHT] = ['vr-hub__when-wide', 'vr-hub__when-roomy', 'vr-hub__when-tight'];
  const PART = `${WIDE} ${TIGHT}`; // from a tablet's width up, until a laptop's
  const few = await students();
  const many = await students({ results: classResults(3, 'Period 2', [1, 2, 3, 4].map((id) => assignment(id)), [row('a', 'A', [over(1), low(2)])]) });
  for (const { view } of [few, many]) {
    assert.deepEqual(looks(view).filter(([, look]) => ['', TIGHT].includes(look)).map(([title]) => title), ['Student', 'Needs']);
    assert.match(view.element.querySelectorAll('tr')[1].querySelector('.vr-hub__when-narrow').textContent, /^\d of \d finished$/, 'under the name there');
    const cells = view.element.querySelectorAll('tr')[1].querySelectorAll('td').map((cell) => cell.className);
    assert.deepEqual(cells, looks(view).map(([, look]) => look), 'a cell comes and goes with its heading');
  }
  assert.equal(looks(few.view)[1][1], PART);
  assert.deepEqual(looks(many.view), [['Student', ''], ['Done', WIDE], ['Needs', TIGHT], ['Overdue', ROOMY], ['Score too low', ROOMY], ['Last scored', WIDE]]);
});

test('a teacher reads which score was missed', async () => {
  const { view } = await students();
  assert.match(view.element.querySelectorAll('tr')[1].textContent, /Below 80Score 40/);
});

test('the chosen class is the one shown', async () => {
  const { text } = await today({ classId: 4 });
  assert.match(text(), /Period 5/);
  assert.doesNotMatch(text(), /Period 2/);
});

test('needs a look: overdue work or a low score, the most first, each one link from the learner', async () => {
  assert.deepEqual(needsLook(PERIOD_2.rows).map(({ row: { name }, overdue, low: tooLow }) => [name, overdue, tooLow]), [['Ben', 2, 0], ['Di', 1, 0], ['Ana', 0, 1]]);
  const { view } = await today();
  const [look] = view.element.querySelectorAll('section');
  assert.deepEqual(look.querySelectorAll('a').map(({ textContent, href }) => [textContent, href]), [
    ['Ben', '#classes/3/u-ben'], ['Di', '#classes/3/u-di'], ['Ana', '#classes/3/u-ana'],
  ]);
  assert.match(look.textContent, /2 overdue/);
  assert.match(look.textContent, /1 low score/);
  assert.equal(needsLook([row('off', 'Off', [over(1)], false)]).length, 0, 'an account that is switched off can\'t play');
});

test('overdue is the server\'s, not the clock\'s', () => {
  const rows = [row('a', 'A', [result(1)]), row('b', 'B', [over(1)])];
  assert.deepEqual(needsLook(rows).map(({ row: { uid } }) => uid), ['b']);
});

test('nobody to look at, nothing left to do, no classes, an empty class and nothing assigned each say so', async () => {
  const calm = await today({ results: classResults(3, 'Period 2', [assignment(1)], [row('a', 'A', [done(1)])]) });
  assert.ok(calm.text().includes(WORDS.today.nobody_needs_look));
  assert.ok(calm.text().includes(WORDS.today.everything_done));
  for (const [answers, hint] of [
    [{ classes: { classes: [] } }, WORDS.today.no_class],
    [{ results: classResults(3, 'Period 2', [assignment(1)], []) }, WORDS.today.empty_class],
    [{ classId: 4 }, WORDS.today.no_assignments],
  ]) {
    const { text } = await today(answers);
    assert.ok(text().includes(hint.about));
    assert.doesNotMatch(text(), /null|undefined/);
  }
  const table = await students({}, { classId: 4 });
  assert.ok(table.view.element.textContent.includes(WORDS.students.no_assignments));
  const empty = await students({ results: classResults(3, 'Period 2', [], []) });
  assert.ok(empty.view.element.textContent.includes(WORDS.today.empty_class.about));
});

test('the table has a cell for each of a few assignments, and counts when there are many', async () => {
  const few = await students();
  const cells = (view) => view.element.querySelectorAll('tr')[2].querySelectorAll('td').map((cell) => cell.textContent);
  assert.match(few.view.element.querySelectorAll('th').map((head) => head.textContent).join('|'), /Student\|Done\|Needs\|Later one\|Sooner one\|Undated one\|Last scored/);
  assert.match(cells(few.view)[4], /OverdueBelow 80/);
  assert.equal(cells(few.view)[6], WORDS.students.never);

  const ids = [1, 2, 3, 4, 5, 6];
  const many = await students({ results: classResults(3, 'Period 2', ids.map((id) => assignment(id)), [row('a', 'A', ids.map((id) => done(id))), row('b', 'B', [over(1), low(2), done(3)])]) });
  assert.equal(many.view.element.querySelectorAll('th').length, 6);
  assert.deepEqual(cells(many.view).slice(1, 5), ['1 of 3', '1 overdue1 low score', '1', '1']);
});

test('the same mission assigned twice has columns that can be told apart', () => {
  const titles = columnTitles([assignment(1, { title: 'Hop' }), assignment(2, { title: 'Hop' }), assignment(3, { title: 'Skip' })], WORDS);
  assert.deepEqual(titles, ['Hop (No due date), 1', 'Hop (No due date), 2', 'Skip']);
});

test('sorting and searching: headings turn the order round, and the search reads names and user ids', async () => {
  const { view, names, search } = await students();
  assert.deepEqual(names(), ['Ana', 'Ben', 'Cy', 'Di']);
  const heading = view.element.querySelector('.ocs__table-sort');
  heading.click();
  assert.deepEqual(names(), ['Di', 'Cy', 'Ben', 'Ana']);
  assert.equal(heading.parentNode.getAttribute('aria-sort'), 'descending');
  assert.ok(heading.isConnected, 'the heading that was pressed keeps its focus');
  await search('u-ben');
  assert.deepEqual(names(), ['Ben']);
  assert.match(view.element.textContent, /Showing 1 of 4/);
  await search('zzz');
  assert.ok(view.element.textContent.includes(WORDS.students.no_match));
});

test('Previous and Next go by name in the table\'s order, also after sorting and searching', async () => {
  const { view, pane, state, step, search } = await students({}, { classId: 3, uid: 'u-ana' });
  assert.equal(state.title, 'Ana');
  assert.match(pane.textContent, /1 of 4/);
  const [previous, next] = pane.querySelectorAll('button');
  assert.equal(previous.getAttribute('aria-disabled'), 'true');
  assert.equal(next.getAttribute('aria-label'), 'Next: Ben');
  next.focus();
  await step('Next');
  assert.equal(state.title, 'Ben');
  same(document.activeElement, next, 'focus stays on Next');
  assert.ok(next.isConnected);
  view.element.querySelector('.ocs__table-sort').click(); // Di, Cy, Ben, Ana
  assert.equal(next.getAttribute('aria-label'), 'Next: Ana');
  await step('Previous');
  assert.equal(state.title, 'Cy');
  await search('ana');
  assert.equal(next.getAttribute('aria-label'), 'Next: Ana', 'a search that hides the open learner starts at the first one found');
  assert.deepEqual(state.went, ['#classes/3/u-ben', '#classes/3/u-cy']);
});

test('the open learner is marked in the table, which is not drawn again for them', async () => {
  const { view } = await students();
  const [ana, ben] = view.element.querySelectorAll('a');
  view.show({ classId: 3, uid: 'u-ben' });
  await rest();
  assert.ok(ben.isConnected, 'the link that was pressed keeps its focus');
  assert.equal(ben.getAttribute('aria-current'), 'true');
  assert.equal(ana.getAttribute('aria-current'), null);
});

test('a user id with a slash or a space in it is encoded in its address', async () => {
  const uid = 'a/b c';
  const { view } = await students({ results: classResults(3, 'Period 2', [], [row(uid, 'Slash')]) });
  assert.equal(view.element.querySelector('a').href, '#classes/3/a%2Fb%20c');
});

test('someone who is not in the class gets a sentence, and nothing is asked about them', async () => {
  const { data, pane } = await students({}, { classId: 3, uid: 'stranger' });
  assert.equal(pane.textContent, WORDS.students.not_in_class);
  assert.deepEqual(data.asked, ['classes', 'results/3']);
});

test('names and notes that look like HTML are shown as text', async () => {
  const results = classResults(3, HTML, [assignment(1, { title: HTML, note: HTML })], [row('x', HTML, [over(1)]), row('y', HTML, [low(1)], false)]);
  const { view, pane } = await students({ results }, { classId: 3, uid: 'x' });
  const { view: home } = await today({ results });
  for (const element of [view.element, pane, home.element]) {
    assert.ok(element.textContent.includes(HTML));
    same(element.querySelector('img'), null);
  }
  assert.match(view.element.textContent, /onerror=alert\(1\)>x/, 'two learners with one name also show their user ids');
});

test('a late answer for another class or learner is not drawn', async () => {
  const slow = { 3: later(), 4: later() };
  const { view, state, pane } = await students({ results: (id) => slow[id].promise });
  view.show({ classId: 4 });
  await rest();
  slow[4].resolve(PERIOD_5);
  await rest();
  slow[3].resolve(PERIOD_2);
  await rest();
  assert.match(view.element.textContent, /Period 5.*Eve/);
  assert.doesNotMatch(view.element.textContent, /Period 2|Ana/);

  const answers = { 'u-ana': later(), 'u-ben': later() };
  const second = await students({ progress: (uid) => answers[uid].promise }, { classId: 3, uid: 'u-ana' });
  await second.step('Next');
  answers['u-ben'].resolve(progress([line('net.switch', { best_score: 22 })]));
  await rest();
  answers['u-ana'].resolve(progress([line('net.switch', { best_score: 11 })]));
  await rest();
  assert.match(second.pane.textContent, /Best score 22/);
  assert.doesNotMatch(second.pane.textContent, /Best score 11/);
  assert.equal(state.title, null);
  assert.equal(pane.textContent, '');
});

test('clear leaves no name, score or date, in the page or in the details', async () => {
  const { view, pane, state } = await students({}, { classId: 3, uid: 'u-ana' });
  const details = pane.firstChild;
  assert.match(everything(details), /Ana.*Ben/s);
  view.clear();
  for (const element of [view.element, details, pane]) assert.doesNotMatch(everything(element), /Ana|Ben|Cy|Di\b|Period|u-|\d/);
  assert.equal(view.element.textContent, '');
  assert.equal(state.title, null);
  const { view: home } = await today();
  home.clear();
  assert.equal(everything(home.element).trim(), 'ocs__stack ocs__stack--flush ocs__stack--wide');

  const slow = later();
  const waiting = await today({ results: () => slow.promise });
  waiting.view.clear();
  slow.resolve(PERIOD_2);
  await rest();
  assert.equal(waiting.text(), '');
});

test('a class that can\'t be loaded says so and can be tried again', async () => {
  for (const start of [today, students]) {
    let tries = 0;
    const results = () => { tries += 1; if (tries === 1) throw new Error('No answer'); return PERIOD_2; };
    const { view } = await start({ results });
    assert.match(view.element.textContent, /No answer/);
    view.element.querySelector('.ocs__banner-action').click();
    await rest();
    assert.match(view.element.textContent, /Period 2/);
  }
});
