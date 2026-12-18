import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CallLink } from '../js/call-link.js';
import { CallModel } from '../js/call-model.js';

test('links carry the site\'s baseurl', () => {
  assert.equal(CallLink.forGroup(12, '/pages'), '/pages/calls/?group=12');
  assert.equal(CallLink.forDm(34, '/pages/'), '/pages/calls/?dm=34');
  assert.equal(CallLink.forGroup(12), '/calls/?group=12');
});

test('a link opens the room it names', () => {
  const group = new URL(CallLink.forGroup(12), 'https://pages.example');
  assert.deepEqual(CallModel.contextFromQuery(group.searchParams), { contextType: 'GROUP', contextKey: '12', purpose: null });
  const dm = new URL(CallLink.forDm(34), 'https://pages.example');
  assert.equal(CallModel.contextFromQuery(dm.searchParams).contextType, 'DM');
});

test('ids must be positive whole numbers', () => {
  for (const id of [0, -3, 1.5, '12', NaN, null]) {
    assert.throws(() => CallLink.forGroup(id), TypeError, String(id));
    assert.throws(() => CallLink.forDm(id), TypeError, String(id));
  }
});

test('a course call links by its code, and opens that class\'s room', () => {
  assert.equal(CallLink.forCourse('CSA', '/pages'), '/pages/calls/?course=CSA');
  const course = new URL(CallLink.forCourse('csp'), 'https://pages.example');
  assert.equal(CallModel.contextFromQuery(course.searchParams).contextKey, 'CSP');
  for (const code of ['', 'CS A', 'csa&dm=1', 12, null]) {
    assert.throws(() => CallLink.forCourse(code), TypeError, String(code));
  }
});

test('forContext links the call a chat\'s call record names, or gives null for one it can\'t open', () => {
  assert.equal(CallLink.forContext('GROUP', '12', '/pages'), '/pages/calls/?group=12');
  assert.equal(CallLink.forContext('DM', '34'), '/calls/?dm=34');
  assert.equal(CallLink.forContext('COURSE', 'CSA'), '/calls/?course=CSA');
  assert.equal(CallLink.forContext('DM', 'abc'), null);
  assert.equal(CallLink.forContext('DM', '0'), null);
  assert.equal(CallLink.forContext('COURSE', 'C S A'), null);
  assert.equal(CallLink.forContext('PARTY', '1'), null);
});
