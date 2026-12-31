import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AccountTypes } from '../js/account-types.js';
import { BUILT_IN_TYPES } from './built-in-types.mjs';

const ids = (types) => types.map((type) => type.id);

test("the page's own list has the student, mentor and guest rules", () => {
  const [student, mentor, guest] = AccountTypes.read(BUILT_IN_TYPES);
  assert.deepEqual(student, { id: 'student', label: 'I am a Student', note: '', asksSchool: true, emailRequired: true, springAccount: true, googleStep: true, needsWindow: false });
  assert.deepEqual(mentor, { id: 'mentor', label: 'I am a Mentor', note: '', asksSchool: false, emailRequired: true, springAccount: true, googleStep: false, needsWindow: false });
  assert.match(guest.note, /^A guest can view pages, .* come back\.$/);
  assert.deepEqual({ ...guest, note: '' }, { id: 'guest', label: 'I am a guest', note: '', asksSchool: false, emailRequired: false, springAccount: false, googleStep: false, needsWindow: true });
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
