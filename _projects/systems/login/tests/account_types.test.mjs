import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AccountTypes } from '../js/account-types.js';
import { BUILT_IN_TYPES } from './built-in-types.mjs';

const ids = (types) => types.map((type) => type.id);
const GENERAL_PROMPT = 'Please sign in with Google to verify your email.';
const withGoogle = (rules) => AccountTypes.read([{ id: 'student', label: 'I am a Student', google_step: true, ...rules }])[0];

test("the page's own list has the student, mentor and guest rules", () => {
  const [student, mentor, guest] = AccountTypes.read(BUILT_IN_TYPES);
  assert.deepEqual(student, {
    id: 'student', label: 'I am a Student', note: '', asksSchool: true, emailRequired: true, springAccount: true, googleStep: true, needsWindow: false,
    googleDomains: ['stu.powayusd.com', 'powayusd.com'],
    googlePrompt: "Please sign in with your school Google account to verify you're a Poway USD student or teacher.",
  });
  assert.deepEqual(mentor, { id: 'mentor', label: 'I am a Mentor', note: '', asksSchool: false, emailRequired: true, springAccount: true, googleStep: false, needsWindow: false, googleDomains: [], googlePrompt: GENERAL_PROMPT });
  assert.match(guest.note, /^A guest can view pages, .* come back\.$/);
  assert.deepEqual({ ...guest, note: '' }, { id: 'guest', label: 'I am a guest', note: '', asksSchool: false, emailRequired: false, springAccount: false, googleStep: false, needsWindow: true, googleDomains: [], googlePrompt: GENERAL_PROMPT });
});

test('a list with nothing usable in it is null, and one bad type does not cost the others', () => {
  for (const list of [undefined, null, 'student', {}, [], [null, 7, {}, { id: 'a' }, { label: 'A' }, { id: ' ', label: 'A' }, { id: 1, label: 'A' }]]) {
    assert.equal(AccountTypes.read(list), null, JSON.stringify(list));
  }
  assert.deepEqual(ids(AccountTypes.read([null, { id: 'member', label: 'I am a User' }, { id: 'x' }])), ['member']);
});

test('a type that needs the Guest Window is offered only while it is open', () => {
  const types = AccountTypes.read(BUILT_IN_TYPES);
  assert.deepEqual(ids(AccountTypes.offered(types, false)), ['student', 'mentor']);
  assert.deepEqual(ids(AccountTypes.offered(types, true)), ['student', 'mentor', 'guest']);
});

test('choosing takes the first id in the list, or else the first type', () => {
  const types = AccountTypes.read(BUILT_IN_TYPES);
  assert.equal(AccountTypes.choose(types, 'gone', 'mentor').id, 'mentor');
  assert.equal(AccountTypes.choose(types, undefined, 'gone').id, 'student');
  assert.equal(AccountTypes.choose([], 'student'), undefined);
});

test('the Google step takes an email at one of the domains, and nothing that only ends like one', () => {
  const student = withGoogle({ google_domains: ['stu.powayusd.com', 'powayusd.com'] });
  for (const email of ['ada@stu.powayusd.com', 'ada@powayusd.com', 'Ada@Stu.PowayUSD.com']) assert.equal(AccountTypes.takesEmail(student, email), true, email);
  for (const email of ['ada@notpowayusd.com', 'ada@other.powayusd.com', 'ada@powayusd.com.example.org', 'powayusd.com', 'ada@gmail.com', '']) {
    assert.equal(AccountTypes.takesEmail(student, email), false, email);
  }
  assert.equal(AccountTypes.takesEmail(withGoogle({ google_domains: ['Students.Example.org'] }), 'ada@students.example.org'), true);
});

test('the email endings read as a sentence, however many there are', () => {
  const endings = (...google_domains) => AccountTypes.emailEndings(withGoogle({ google_domains }));
  assert.equal(endings('a.example'), '@a.example');
  assert.equal(endings('a.example', 'b.example'), '@a.example or @b.example');
  assert.equal(endings('a.example', 'b.example', 'c.example'), '@a.example, @b.example, or @c.example');
});

test('a type with no domain to check has no Google step, as in Flask', () => {
  for (const google_domains of [undefined, null, 'powayusd.com', [], ['', ' ', null, 7]]) {
    assert.equal(withGoogle({ google_domains }).googleStep, false, JSON.stringify(google_domains));
  }
  assert.deepEqual(withGoogle({ google_domains: [null, 'a.example'] }).googleDomains, ['a.example']);
  for (const google_prompt of [undefined, null, '', ' ', 7]) assert.equal(withGoogle({ google_prompt }).googlePrompt, GENERAL_PROMPT);
});
