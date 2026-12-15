import test from 'node:test';
import assert from 'node:assert/strict';
import { courseMenus } from '../js/onboarding-courses.js';

const COURSES = [{
  code: 'CSSE',
  title: 'Software Engineering',
  menus: [
    { title: 'Start', challenge: 'identity-forge', links: [{ title: 'Home', url: '/home/' }] },
    { title: 'Build', challenge: 'toolchain-trail', links: [{ title: 'Games', url: '/games/' }] },
  ],
}];
const open = (unlocked, showAll) => courseMenus(COURSES, unlocked, showAll)[0].menus.map(menu => menu.open);

test('a new student starts with every course menu locked', () => {
  assert.deepEqual(open([]), [false, false]);
});

test('winning a gate opens only its own menu', () => {
  assert.deepEqual(open(['identity-forge']), [true, false]);
  assert.deepEqual(open(['identity-forge', 'toolchain-trail']), [true, true]);
});

test('show all opens every menu without counting it as earned', () => {
  const menus = courseMenus(COURSES, ['identity-forge'], true)[0].menus;
  assert.deepEqual(menus.map(menu => menu.open), [true, true]);
  assert.deepEqual(menus.map(menu => menu.earned), [true, false]);
});

test('a menu whose challenge is unknown or has no gate is rejected, since it could never open', () => {
  for (const challenge of ['unknown', 'mission-tools', 'journey-checkin', 'ui-builder']) {
    const courses = [{ code: 'CSSE', title: '', menus: [{ title: 'Broken', challenge, links: [] }] }];
    assert.throws(() => courseMenus(courses, []), new RegExp(`CSSE menu "Broken".*"${challenge}"`));
  }
});
