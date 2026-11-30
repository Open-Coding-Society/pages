// @mentions: what is being typed, who matches it, and marking mentions in a drawn message.
import assert from 'node:assert/strict';
import test from 'node:test';

import { installFakeDom } from './fake-dom.mjs';

installFakeDom();

const { Mentions } = await import('../js/mentions.js');

const people = [
  { name: 'Ada Lovelace', uid: 'ada' },
  { name: 'Grace Hopper', uid: 'grace' },
  { name: 'Alan Turing', uid: 'alan' },
  { name: 'Adam Smith', uid: 'adam' },
];
const me = { uid: 'ada', name: 'Ada Lovelace' };

test('a mention is being typed after an @ at the start or after a space', () => {
  assert.deepEqual(Mentions.typing('@'), { query: '', length: 1 });
  assert.deepEqual(Mentions.typing('hey @gr'), { query: 'gr', length: 3 });
  assert.deepEqual(Mentions.typing('hey @Grace Ho'), { query: 'Grace Ho', length: 9 });
  assert.equal(Mentions.typing('mail ada@example'), null, 'an email address is not a mention');
  assert.equal(Mentions.typing('@ada '), null, 'a finished mention closes the menu');
  assert.equal(Mentions.typing(''), null);
});

test('matches put names that start with the query first, and leave you out', () => {
  assert.deepEqual(Mentions.matches(people, 'a', me).map(person => person.uid), ['adam', 'alan', 'grace']);
  assert.deepEqual(Mentions.matches(people, 'tur', me).map(person => person.uid), ['alan']);
  assert.deepEqual(Mentions.matches(people, 'zzz', me), []);
  assert.deepEqual(Mentions.matches(people, 'he', me, { wholeGroup: true }).map(person => person.uid), ['here']);
  assert.ok(!Mentions.matches(people, 'he', me).some(person => person.uid === 'here'), '@here only in a group');
});

test('a picked person goes in as their name and a space', () => {
  assert.equal(Mentions.textFor({ name: 'Grace Hopper', uid: 'grace' }), '@Grace Hopper ');
  assert.equal(Mentions.textFor({ name: '', uid: 'grace' }), '@grace ');
});

test('highlight marks mentions of people in the chat, and yours more strongly', () => {
  const body = document.createElement('span');
  body.appendChild(document.createTextNode('ping @Grace Hopper and @ada, not mail@ada or @nobody'));
  Mentions.highlight(body, people.flatMap(person => [person.name, person.uid]), [me.name, me.uid]);
  const marks = body.querySelectorAll('mark');
  assert.deepEqual([...marks].map(mark => mark.textContent), ['@Grace Hopper', '@ada']);
  assert.equal(marks[0].className, 'chat-mention');
  assert.equal(marks[1].className, 'chat-mention is-me');
  assert.equal(body.textContent, 'ping @Grace Hopper and @ada, not mail@ada or @nobody', 'the words are unchanged');
});
