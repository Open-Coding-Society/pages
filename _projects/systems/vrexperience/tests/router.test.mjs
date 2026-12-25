import assert from 'node:assert/strict';
import test from 'node:test';
import { placeFor, readAddress, tabFor, TABS, writeAddress } from '../js/hub-router.js';

const at = (tab, classId = null, uid = null) => ({ tab, classId, uid });

test('each address in the contract reads as its params, and is written back the same', () => {
  const addresses = {
    '#today': at('today'),
    '#students': at('students'),
    '#classes/3': at('students', 3),
    '#classes/3/ana': at('students', 3, 'ana'),
    '#calendar': at('calendar'),
    '#adventures': at('adventures'),
  };
  for (const [address, params] of Object.entries(addresses)) {
    assert.deepEqual(readAddress(address), params, address);
    assert.equal(writeAddress(params), address);
  }
});

test('a uid with any characters in it survives the trip', () => {
  for (const uid of ['a/b', '50%', 'jo smith', '#today', 'ñandú', '../x', '<img src=x onerror=alert(1)>', '?a=b&c']) {
    const address = writeAddress(at('students', 12, uid));
    assert.deepEqual(readAddress(address), at('students', 12, uid));
    assert.equal(address.split('/').length, 3, `${uid} adds no part to the address`);
  }
});

test('the old class list address and a slash at the end still work', () => {
  assert.deepEqual(readAddress('#classes'), at('students'));
  assert.deepEqual(readAddress('#classes/3/'), at('students', 3));
});

test('anything else is not an address of the hub', () => {
  const odd = [
    '', '#', null, undefined, '#Today', '#nowhere', '#constructor', '#__proto__', '#today/3', '#students/3', '#classes/',
    '#classes/abc', '#classes/0', '#classes/-1', '#classes/1e3', '#classes/3.5', '#classes/03', '#classes/ 3', '#classes/9999999999',
    '#classes/3/%', '#classes/3/%E0%A4%A', '#classes/3/%20', '#classes/3/ana/more', '#classes//ana', '/classes/3',
  ];
  for (const address of odd) assert.equal(readAddress(address), null, String(address));
});

test('an address a visitor has no view for leads somewhere they do', () => {
  assert.deepEqual(placeFor('#classes/3/ana', 'teacher'), at('students', 3, 'ana'));
  for (const address of ['', '#nowhere', '#students', '#classes/3', '#classes/3/ana']) {
    assert.deepEqual(placeFor(address, 'student'), at('today'), address);
  }
  assert.deepEqual(placeFor('#calendar', 'student'), at('calendar'));
  assert.deepEqual(placeFor('#calendar', 'guest'), at('today'));
  assert.deepEqual(placeFor('', 'teacher'), at('today'));
});

test('signed out, an unknown address is Adventures and no address keeps a learner id', () => {
  assert.deepEqual(placeFor('', 'out'), at('adventures'));
  assert.deepEqual(placeFor('#nowhere', 'out'), at('adventures'));
  assert.deepEqual(placeFor('#calendar', 'out'), at('calendar'));
  assert.deepEqual(placeFor('#classes/3/ana', 'out'), at('students', 3));
  assert.equal(tabFor(at('students', 3), 'out'), 'today');
  assert.equal(tabFor(at('adventures'), 'out'), 'adventures');
});

test('every tab a visitor has is an address', () => {
  for (const tabs of Object.values(TABS)) for (const tab of tabs) assert.deepEqual(readAddress(`#${tab}`), at(tab));
});
