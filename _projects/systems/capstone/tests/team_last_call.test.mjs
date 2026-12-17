// Last call: the newest call's readout (when, how long, people) with its minutes.
import assert from 'node:assert/strict';
import test from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { TeamLastCall } from '../js/team-last-call.js';
import { CHAT, ended, fakeMotion, msg, recordsOf, sectionContext, shown, started } from './team_room_fixtures.mjs';

function mount(state, overrides = {}) {
  installFakeDom();
  const slot = document.createElement('div');
  const context = sectionContext('last-call', overrides);
  const section = TeamLastCall.mount(slot, context);
  if (state) section.update(state);
  return { slot, context, section };
}

const values = slot => slot.querySelectorAll('dd').map(dd => shown(dd));
const terms = slot => slot.querySelectorAll('dt').map(dt => shown(dt));

test('the newest call reads as a readout: when, how long, how many, and who', () => {
  const { slot } = mount({ records: recordsOf(), phone: false });
  assert.ok(slot.querySelector('dl').classList.contains('ocs__readout'));
  assert.deepEqual(terms(slot), ['When', 'How long', 'People']);
  assert.deepEqual(values(slot), ['Monday', '42 min', '4']);
  assert.match(shown(slot), /Sam Student, Morgan Mentor and 2 more/);
  const names = slot.querySelectorAll('p').find(line => /Sam Student/.test(shown(line)));
  assert.ok(names.classList.contains('ocs__text'), 'who was there is the secondary line, with no margin of its own');
});

test('its minutes link opens them in Messages, under the site\'s baseurl', () => {
  const { slot } = mount({ records: recordsOf(), phone: false }, { baseurl: '/pages' });
  const link = slot.querySelector('a');
  assert.equal(link.getAttribute('href'), '/pages/dm?group=7&message=5');
  assert.equal(shown(link), 'Read the minutes');
  assert.ok(link.classList.contains('ocs__btn'));
});

test('a call with no minutes has no minutes link', () => {
  const { slot } = mount({ records: recordsOf(CHAT.filter(message => message.id !== 5)), phone: false });
  assert.equal(slot.querySelector('a'), null);
});

// The timeline says the same thing once, with Try again, so this band doesn't repeat it.
test("with no call to show the band steps aside; while the records load it waits as a placeholder", () => {
  const none = mount({ records: recordsOf([]), phone: false });
  assert.equal(none.context.hidden, true, 'no call yet');
  assert.equal(shown(none.slot), '');
  assert.equal(mount({ records: false, phone: false }).context.hidden, true, "the records couldn't be read");
  const loading = mount({ records: null, phone: false });
  assert.equal(loading.context.hidden, false);
  assert.ok(loading.slot.querySelector('.ocs__skeleton'));
  assert.equal(shown(loading.slot), '');
  // The readout's size: its three figures, every term and value blank.
  const blank = loading.slot.querySelector('.ocs__skeleton').querySelector('dl.ocs__readout');
  assert.ok(blank, 'the placeholder holds a readout');
  assert.deepEqual(blank.querySelectorAll('dt, dd').map(cell => cell.textContent), Array(6).fill('\u00a0'));
});

test('the first call to end brings the band back', () => {
  const { section, context, slot } = mount({ records: recordsOf([]), phone: false });
  section.update({ records: recordsOf(), phone: false });
  assert.equal(context.hidden, false);
  assert.deepEqual(values(slot), ['Monday', '42 min', '4']);
});

test('on a phone the section folds away (Now carries the readout)', () => {
  const { section, context } = mount({ records: recordsOf(), phone: true });
  assert.equal(context.hidden, true);
  section.update({ records: recordsOf(), phone: false });
  assert.equal(context.hidden, false);
});

test('the values flap when a newer call ends, never on the first draw or an unchanged update', () => {
  const motion = fakeMotion();
  const { section } = mount({ records: recordsOf(), phone: false }, { motion });
  assert.deepEqual(motion.calls.flap, []);
  section.update({ records: recordsOf(), phone: false });
  assert.deepEqual(motion.calls.flap, []);
  const newer = recordsOf([...CHAT,
    msg(7, '2026-12-16T19:00:00Z', started(41), 'Spring'),
    msg(8, '2026-12-16T19:18:00Z', ended(41, '2026-12-16T19:00:00Z', '2026-12-16T19:18:00Z'), 'Spring')]);
  section.update({ records: newer, phone: false, arrived: ['7', '8'] });
  assert.deepEqual(motion.calls.flap, ['Today', '18 min', '1']);
});

test("people's names are text, never markup", () => {
  const evil = encodeURIComponent('<img src=x onerror=alert(1)>');
  const { slot } = mount({
    records: recordsOf([msg(1, '2026-12-16T19:00:00Z', ended(41, '2026-12-16T18:00:00Z', '2026-12-16T19:00:00Z', `${evil}:ROLE_STUDENT`), 'Spring')]),
    phone: false,
  });
  assert.equal(slot.querySelector('img'), null);
  assert.match(shown(slot), /<img src=x onerror=alert\(1\)>/);
});

test('render() gives the readout alone, for Now to carry on a phone', () => {
  installFakeDom();
  const context = sectionContext('now');
  const nodes = TeamLastCall.render(TeamLastCall.find(recordsOf()), { ...context, texts: context.textsFor('last-call') });
  const box = document.createElement('div');
  box.append(...nodes);
  assert.deepEqual(values(box), ['Monday', '42 min', '4']);
  assert.equal(TeamLastCall.find(recordsOf([])), null);
});
