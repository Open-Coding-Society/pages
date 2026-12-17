// CardModel: what the answer cards read and check, with no page or network: the code on a card
// (OCS1:<class>:<card>), which edge a card is held up by from where a scanner found the code's
// corners, the class list a teacher gives cards to (no mentors, no teacher, never an email), and the
// card numbers Spring would refuse.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CardModel } from '../js/card-model.js';

test('a card\'s code names the class and the card, and reads back only for that class', () => {
  assert.equal(CardModel.payload('CSA', 12), 'OCS1:CSA:12');
  assert.equal(CardModel.read('OCS1:CSA:12', 'CSA'), 12);
  assert.equal(CardModel.read('OCS1:csa:7', 'CSA'), 7);
  assert.equal(CardModel.read('OCS1:CSP:12', 'CSA'), null, 'another class\'s card');
  assert.equal(CardModel.read('OCS1:CSA:100', 'CSA'), null);
  assert.equal(CardModel.read('OCS1:CSA:0', 'CSA'), null);
  assert.equal(CardModel.read('https://example.com', 'CSA'), null);
  assert.equal(CardModel.read(null, 'CSA'), null);
});

// The code is printed upright with A at the top. Corners come top-left, top-right, bottom-right,
// bottom-left of the code itself, in the picture's pixels (y grows down).
const square = (angle) => {
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const turn = (angle * Math.PI) / 180;
  return corners.map(([x, y]) => ({ x: 100 + 50 * (x * Math.cos(turn) - y * Math.sin(turn)), y: 100 + 50 * (x * Math.sin(turn) + y * Math.cos(turn)) }));
};

test('the edge held up is the answer: A upright, B turned left, C upside down, D turned right', () => {
  assert.equal(CardModel.choiceFrom(square(0)), 0);
  assert.equal(CardModel.choiceFrom(square(-90)), 1);
  assert.equal(CardModel.choiceFrom(square(180)), 2);
  assert.equal(CardModel.choiceFrom(square(90)), 3);
  assert.equal(CardModel.choiceFrom(square(-80)), 1, 'a card held a little crooked still reads');
  assert.equal(CardModel.choiceFrom(square(30)), 0);
  assert.equal(CardModel.choiceFrom([]), null);
  assert.equal(CardModel.choiceFrom(null), null);
});

test('the class list is the class group\'s students: no teacher, no mentors, no emails, by name', () => {
  const groups = [
    { id: 1, name: 'CSA Tutors', members: [{ uid: 'x', name: 'Not this group' }] },
    { id: 2, name: 'csa', members: [
      { id: 9, uid: 'callteacher', name: 'Ms. Lopez', email: 't@example.com' },
      { id: 4, uid: 'callstudent2', name: 'Grace', email: 'g@example.com' },
      { id: 3, uid: 'callstudent1', name: 'Ada', email: 'a@example.com' },
      { id: 7, uid: 'callmentor', name: 'Mentor', email: 'm@example.com', mentor: true },
      null,
    ] },
  ];
  assert.deepEqual(CardModel.students(groups, 'CSA', 'callteacher'), [{ uid: 'callstudent1', name: 'Ada' }, { uid: 'callstudent2', name: 'Grace' }]);
  assert.deepEqual(CardModel.students(null, 'CSA', 'x'), []);
});

test('in order gives cards 1, 2, 3 down the list', () => {
  assert.deepEqual(CardModel.inOrder([{ uid: 'a' }, { uid: 'b' }]), [{ card: 1, uid: 'a' }, { card: 2, uid: 'b' }]);
});

test('a card number Spring would refuse is found first: out of range, or a second student on it', () => {
  assert.equal(CardModel.problem([{ uid: 'a', card: 1 }, { uid: 'b', card: 2 }]), null);
  assert.equal(CardModel.problem([{ uid: 'a', card: null }, { uid: 'b', card: 2 }]), null, 'a student with no card is fine');
  assert.deepEqual(CardModel.problem([{ uid: 'a', card: 0 }]), { uid: 'a', key: 'out_of_range', card: 0 });
  assert.deepEqual(CardModel.problem([{ uid: 'a', card: 3.5 }]), { uid: 'a', key: 'out_of_range', card: 3.5 });
  assert.deepEqual(CardModel.problem([{ uid: 'a', card: 4 }, { uid: 'b', card: 4 }]), { uid: 'b', key: 'duplicate', card: 4 });
});
