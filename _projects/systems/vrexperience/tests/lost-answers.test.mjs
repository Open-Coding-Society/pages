// The server saved it, but its answer never came: on a bad connection, or a server that is too slow. Nothing may be made
// twice, and nothing may be said to be saved that isn't.
process.env.TZ = 'America/Los_Angeles'; // read when the first date is shown
import assert from 'node:assert/strict';
import test from 'node:test';
import { comesBack, losing, NO_ANSWER, reason, sent, waiting, ways } from './change-helpers.mjs';
import { openHub, refusal, rememberingBackend, rest, TEACHER, words } from './class-page.mjs';
import { same } from './helpers.mjs';

test('an assignment whose answer was lost is found in the list, and not made again', async () => {
  for (const lost of [NO_ANSWER, refusal(502, 'Bad gateway'), '<html>Accept the terms</html>']) {
    const page = await openHub({ hash: '#classes/1', answer: losing('POST', [lost]) });
    await page.press(words.assign.button);
    page.field('note').value = 'Once';
    await page.submit();
    if (page.dialog()) await page.submit(); // what a teacher does when it says to try again
    same(page.dialog(), null);
    assert.equal(sent(page, 'POST'), 1);
    assert.match(page.toast(), /is assigned to Sample Period 1\.$/);
    assert.match(page.menu()[0], /9 assignments/);
  }
});

test('a class whose answer was lost is found too, and chosen', async () => {
  const page = await openHub({ hash: '#today', answer: losing('POST', [NO_ANSWER]) });
  await page.press(words.classes.new);
  page.field('name').value = ' Period   9 ';
  await page.submit();
  if (page.dialog()) await page.submit();
  assert.equal(sent(page, 'POST'), 1);
  assert.equal(page.menu().filter((line) => line.startsWith('Period 9')).length, 1);
  assert.ok(page.work().startsWith('Period 9'));
});

test('one that was not saved can be tried again, and an older one with the same values is not taken for it', async () => {
  const works = rememberingBackend();
  const twin = { mission_id: 'setup_pc.unbox', note: '', min_score: 0, due_at: null, learners: null };
  await works('POST', '/api/vr/classes/1/assignments', twin);
  let tries = 0;
  const page = await openHub({ hash: '#classes/1', answer: (method, ...asked) => {
    if (method === 'POST') tries += 1;
    return method === 'POST' && tries === 1 ? NO_ANSWER : works(method, ...asked);
  } });
  await page.press(words.assign.button);
  page.field('mission').value = 'setup_pc.unbox';
  page.field('due').value = '';
  await page.submit();
  assert.equal(reason(page), words.sign_in.problems.no_answer);
  await page.submit();
  same(page.dialog(), null);
  assert.equal(tries, 2);
  assert.match(page.menu()[0], /10 assignments/);
});

test("another class of that name isn't taken for the lost one: an older one, or another teacher's", async () => {
  for (const [person, when] of [[undefined, 'before'], [{ ...TEACHER, role: 'Admin', is_admin: true }, 'meanwhile']]) {
    const works = rememberingBackend();
    const twin = () => works('POST', '/api/vr/classes', { name: 'Period 9' });
    if (when === 'before') await twin();
    const page = await openHub({ hash: '#today', person, answer: async (method, ...asked) => {
      if (method !== 'POST') return works(method, ...asked);
      if (when === 'meanwhile') await twin();
      return NO_ANSWER;
    } });
    await page.press(words.classes.new);
    page.field('name').value = 'Period 9';
    await page.submit();
    assert.equal(reason(page), words.sign_in.problems.no_answer, when);
  }
});

test('one that is saved only after the first look is still found before anything is sent again', async () => {
  const works = rememberingBackend();
  let late = null;
  const page = await openHub({ hash: '#classes/1', answer: (method, ...asked) => {
    if (method !== 'POST' || late) return works(method, ...asked);
    late = () => works(method, ...asked);
    return NO_ANSWER;
  } });
  await page.press(words.assign.button);
  await page.submit();
  assert.ok(page.dialog());
  await late();
  await page.submit();
  same(page.dialog(), null);
  assert.equal(sent(page, 'POST'), 1);
  assert.match(page.menu()[0], /9 assignments/);
});

test('when the list does not load either, it says that it may be saved, and sends nothing until the list is there', async () => {
  let offline = false;
  const page = await openHub({ hash: '#classes/1', answer: losing('POST', [NO_ANSWER], { offline: (path) => offline && path.endsWith('/results') }) });
  await page.press(words.assign.button);
  offline = true;
  await page.submit();
  assert.equal(reason(page), 'It may already have been saved. Check the list before you try again.');
  await page.submit();
  assert.equal(sent(page, 'POST'), 1);
  offline = false;
  await page.submit();
  same(page.dialog(), null);
  assert.equal(sent(page, 'POST'), 1);
});

test('what was changed in the dialog after a lost answer is never said to be saved', async () => {
  const works = rememberingBackend();
  let late = null;
  const page = await openHub({ hash: '#classes/1', answer: (method, ...asked) => {
    if (method !== 'POST' || late) return works(method, ...asked);
    late = () => works(method, ...asked);
    return NO_ANSWER;
  } });
  await page.press(words.assign.button);
  await page.submit();
  await late();
  page.field('note').value = 'Second thoughts';
  await page.submit();
  assert.equal(reason(page), words.editing.saved_before);
  assert.equal(sent(page, 'POST'), 1);
  await ways.Cancel(page);
  await page.press(words.editing.drop, { within: page.dialog() });
  assert.match(page.menu()[0], /9 assignments/, 'the list behind it has it');
});

test('while it looks for a lost one, the dialog stays busy', async () => {
  const works = rememberingBackend();
  let look = null;
  const page = await openHub({ hash: '#classes/1', answer: async (method, path, body) => {
    const answer = await works(method, path, body);
    if (method === 'POST') { look = () => {}; return NO_ANSWER; }
    return look && path.endsWith('/results') ? new Promise((resolve) => { look = () => resolve(works(method, path, body)); }) : answer;
  } });
  await page.press(words.assign.button);
  await page.submit();
  assert.equal(page.dialog()?.querySelectorAll('button').find(({ type }) => type === 'submit')?.disabled ?? 'no button', true);
  await page.submit();
  assert.equal(sent(page, 'POST'), 1);
  look();
  await rest(12);
  same(page.dialog(), null);
});

test('it looks in the class of the dialog, also after the teacher went to another one', async () => {
  const server = waiting();
  const page = await openHub({ hash: '#classes/1', answer: server.answer });
  await page.press(words.assign.button);
  await page.submit();
  await page.go('#classes/2');
  const works = server.held.shift();
  works(NO_ANSWER);
  await rest(12);
  assert.equal(page.calls.at(-1).startsWith('GET /api/vr/classes'), true);
  assert.ok(page.calls.slice(page.calls.indexOf('POST /api/vr/classes/1/assignments')).includes('GET /api/vr/classes/1/results'));
  assert.match(page.alert(), /^Assign a mission to Sample Period 1: /, 'over another class, it says what this is about');
});

test('N7: when nothing was sent, because the server could not say who is here, nothing may have been saved', async () => {
  const page = await openHub({ hash: '#today' });
  await page.press(words.assign.button);
  const { person } = page;
  Object.defineProperty(page, 'person', { get() { throw refusal(0, 'We cannot reach the VR server'); }, configurable: true });
  await comesBack();
  await page.submit();
  assert.equal(sent(page, 'POST'), 0);
  assert.doesNotMatch(reason(page), /may already have been saved/);
  assert.match(reason(page), /reach the VR server/);
  Object.defineProperty(page, 'person', { value: person, writable: true, configurable: true });
  await page.submit();
  assert.equal(sent(page, 'POST'), 1);
  assert.match(page.toast(), /is assigned/);
});

test('N8: a refusal in between does not make the page forget a try whose answer was lost', async () => {
  const works = rememberingBackend();
  let late = null;
  const answers = [(...asked) => { late = () => works(...asked); return NO_ANSWER; }, () => refusal(429, 'Too many requests')];
  const page = await openHub({ hash: '#classes/1', answer: (method, path, body) => (method === 'POST' && answers.length ? answers.shift()(method, path, body) : works(method, path, body)) });
  await page.press(words.assign.button);
  await page.submit();
  await page.submit();
  assert.match(reason(page), /Too many requests/);
  await late(); // the first one is saved only now
  await page.submit();
  assert.equal(sent(page, 'POST'), 2, 'and not a third time');
  assert.match(page.toast(), /is assigned/);
});
