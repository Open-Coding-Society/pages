// The Night at the Museum passport (/events/passport/, js/passport.js; UI-DIRECTION 6.11): a
// visitor's stamps for one event's booths, kept only in this browser's localStorage. A booth's QR
// opens #booth=<n>, or the visitor types the number. A stamp rises in with Haptics.success(); the
// last one plays the full-card moment once (one Land, Haptics.success(), "You visited every
// booth"; no confetti). It never calls a server, and team names stay text.
import assert from 'node:assert/strict';
import test from 'node:test';
import { installFakeDom, fakeEvent, settle } from '../../messages/tests/fake-dom.mjs';
import { clockTimers, memoryStorage, recordingMotion } from '../../calls/tests/room-tv-harness.mjs';
import { Passport, PassportModel } from '../js/passport.js';

const TEXTS = {
  title: 'Your passport', choose: 'Pick your event', none: 'No event has booths yet.', booths: 'Booths', stamps: 'Stamps',
  empty: 'Scan a booth\'s code to get your first stamp.', stamped: '{team}, stamped {time}', not_yet: '{team}, not stamped yet',
  complete: 'You visited every booth', unknown: 'That code isn\'t a booth at this event. Scan it again.', type_label: 'Booth number',
  type_button: 'Stamp it', type_hint: 'The number printed on the booth\'s card', no_booth: 'No booth has that number at this event.', kept: 'Your stamps stay on this phone.', ended: 'Thanks for coming.', event_link: 'Back to the event',
};
const EVIL = '<img src=x onerror=alert(1)>';
const EVENT = {
  slug: 'booth-night', title: 'Booth Night', url: '/events/booth-night/', when: 'December 17, 2026 · 6:00 PM – 9:00 PM', day: '2026-12-17',
  start_time: '18:00', end_time: '21:00', timezone: 'America/Los_Angeles',
  booths: [{ n: 1, team: 'OCS Comm and Cap', project: 'Calls', table: 'A' }, { n: 2, team: EVIL, project: null, table: 'B' }],
};
const DURING = Date.parse('2026-12-18T03:00:00Z'); // 7:00 PM in Los Angeles

function mount({ search = '?event=booth-night', hash = '', storage = memoryStorage(), now = DURING, data = { texts: TEXTS, events: [EVENT] } } = {}) {
  const { document } = installFakeDom();
  const root = document.createElement('article');
  document.body.appendChild(root);
  const timers = clockTimers(now);
  const motion = recordingMotion();
  const replaced = [];
  const location = { search, hash, pathname: '/base/events/passport/' };
  const history = { replaceState: (state, title, url) => { replaced.push(url); location.hash = ''; } };
  const fetches = [];
  globalThis.fetch = (...args) => { fetches.push(args); throw new Error('the passport never calls a server'); };
  const listeners = new Map();
  const events = {
    addEventListener: (type, fn) => listeners.set(type, [...(listeners.get(type) ?? []), fn]),
    removeEventListener: (type, fn) => listeners.set(type, (listeners.get(type) ?? []).filter((each) => each !== fn)),
  };
  const passport = Passport.start(root, { data, storage, motion, location, history, events, timers, now: timers.now, baseurl: '/base' });
  // A booth's code opened in this same tab changes only the hash: the page doesn't reload.
  const scan = (next) => { location.hash = next; (listeners.get('hashchange') ?? []).forEach((fn) => fn(fakeEvent('hashchange'))); };
  return { document, root, passport, storage, motion, timers, replaced, fetches, location, scan, listeners };
}

// The stamps: one row per booth in an ocs__entity-list (a list with no bullets or indent), the
// stamp's avatar beside the team name; a stamped row is marked data-stamped.
const cells = (root) => Array.from(root.querySelector('[data-passport-stamps]')?.children ?? []);
const stampedCount = (root) => cells(root).filter((cell) => cell.hasAttribute('data-stamped')).length;

test('the model reads and adds stamps for one event, and reads a booth from the hash', () => {
  const storage = memoryStorage({ 'ocs-passport:booth-night': '[{"booth":1,"at":5},{"booth":"x"},{"booth":1,"at":6}]' });
  assert.deepEqual(PassportModel.read(storage, 'booth-night'), [{ booth: 1, at: 5 }]);
  assert.deepEqual(PassportModel.read(memoryStorage({ 'ocs-passport:booth-night': 'not json' }), 'booth-night'), []);
  assert.deepEqual(PassportModel.stamp([{ booth: 1, at: 5 }], 1, 9), [{ booth: 1, at: 5 }], 'a booth stamps once');
  assert.equal(PassportModel.boothFromHash('#booth=2'), 2);
  assert.equal(PassportModel.boothFromHash('#booth=two'), null);
  assert.equal(PassportModel.complete(EVENT, [{ booth: 1 }, { booth: 2 }]), true);
  assert.equal(PassportModel.complete(EVENT, [{ booth: 1 }]), false);
});

test('an empty passport shows every booth not yet stamped and says how to start', () => {
  const { root, fetches } = mount();
  assert.equal(root.querySelector('h2').textContent, 'Booth Night');
  const list = root.querySelector('[data-passport-stamps]');
  assert.equal(list.tagName, 'UL');
  assert.equal(list.className, 'ocs__entity-list', 'a row per booth: gallery squares fill a phone one at a time');
  assert.equal(cells(root).length, 2);
  assert.equal(stampedCount(root), 0);
  cells(root).forEach((cell) => {
    assert.equal(cell.tagName, 'LI');
    const row = cell.children[0];
    assert.equal(row.className, 'ocs__keypoint', 'the stamp beside the team name');
    assert.equal(row.children[0].tagName, 'ABBR');
  });
  assert.equal(cells(root)[0].querySelector('abbr').classList.contains('ocs__avatar--empty'), true);
  assert.equal(cells(root)[0].querySelector('strong').textContent, 'OCS Comm and Cap');
  assert.equal(cells(root)[0].querySelector('time'), null, 'no time until it is stamped');
  assert.equal(cells(root)[1].getAttribute('aria-label'), `${EVIL}, not stamped yet`);
  assert.equal(root.querySelectorAll('img').length, 0, 'a team name is text');
  assert.equal(root.querySelector('[data-passport-empty]').textContent, TEXTS.empty);
  assert.deepEqual(fetches, []);
});

test('the card is one ocs__stack of its parts, and the status line takes room only while it says something', () => {
  const { root, scan } = mount();
  assert.equal(root.children.length, 1);
  const stack = root.children[0];
  assert.equal(stack.className, 'ocs__stack', 'the parts are spaced, not touching');
  const [header, meter, status, stamps, empty, form, footer] = stack.children;
  assert.equal(header.querySelector('h2').textContent, 'Booth Night');
  assert.equal(header.querySelector('p').textContent, EVENT.when);
  assert.ok(meter.querySelector('dl.ocs__readout') && meter.querySelector('progress.ocs__progress'), 'the count with its bar');
  assert.equal(status.getAttribute('data-passport-status'), '');
  assert.equal(stamps.getAttribute('data-passport-stamps'), '');
  assert.equal(empty.getAttribute('data-passport-empty'), '');
  assert.equal(form.tagName, 'FORM');
  assert.equal(footer.querySelector('a.ocs__btn').getAttribute('href'), '/base/events/booth-night/');
  // A plain wrapper takes [hidden] (an ocs__stack's display beats it), so an empty one leaves no gap.
  assert.equal(status.className, '');
  assert.equal(status.getAttribute('aria-live'), 'polite');
  assert.equal(status.hidden, true);
  scan('#booth=9');
  assert.equal(status.hidden, false);
  assert.equal(status.textContent, TEXTS.unknown);
  scan('#booth=1');
  assert.equal(status.hidden, true, 'a good stamp clears the warning and its room');
  assert.equal(status.textContent, '');
});

test('a booth\'s code stamps it, rises in with a haptic, saves it here and clears the hash', () => {
  const { root, storage, motion, replaced, fetches } = mount({ hash: '#booth=1' });
  assert.equal(stampedCount(root), 1);
  const avatar = cells(root)[0].querySelector('abbr');
  assert.equal(avatar.classList.contains('ocs__enter'), true);
  assert.equal(avatar.classList.contains('ocs__avatar--empty'), false);
  assert.equal(avatar.getAttribute('title'), 'OCS Comm and Cap');
  assert.equal(avatar.textContent, 'OC');
  assert.equal(cells(root)[0].querySelector('time').textContent, '7:00 PM');
  assert.equal(cells(root)[0].getAttribute('aria-label'), 'OCS Comm and Cap, stamped 7:00 PM');
  assert.deepEqual(motion.haptics, ['success']);
  assert.deepEqual(JSON.parse(storage.getItem('ocs-passport:booth-night')).map((stamp) => stamp.booth), [1]);
  assert.deepEqual(replaced, ['/base/events/passport/?event=booth-night']);
  assert.equal(motion.flaps.at(-1).text, '1', 'the stamps count flaps to its value');
  assert.deepEqual(fetches, []);
});

test('the last stamp plays the full-card moment once: one Land, one haptic and the banner', async () => {
  const storage = memoryStorage({ 'ocs-passport:booth-night': JSON.stringify([{ booth: 1, at: DURING - 60000 }]) });
  const first = mount({ storage, hash: '#booth=2' });
  const last = cells(first.root)[1];
  assert.equal(last.getAttribute('data-fresh'), 'landing');
  assert.equal(first.root.querySelector('.ocs__banner--live').textContent, 'You visited every booth');
  assert.deepEqual(first.motion.haptics, ['success'], 'one haptic for the last stamp and the full card');
  await first.timers.advance(2000);
  assert.equal(last.hasAttribute('data-fresh'), false, 'the tint settles away');
  const again = mount({ storage, hash: '#booth=2' });
  assert.equal(cells(again.root)[1].hasAttribute('data-fresh'), false, 'it plays once');
  assert.deepEqual(again.motion.haptics, []);
  assert.equal(again.root.querySelector('.ocs__banner--live').textContent, 'You visited every booth');
});

test('an unknown booth says so, and typing a booth\'s number stamps it', () => {
  const { root, document, motion } = mount({ hash: '#booth=9' });
  // The kit's failed() hands back the call that takes its message away again.
  const failed = motion.Feedback.failed;
  let cleared = 0;
  motion.Feedback.failed = (...args) => { failed(...args); return () => { cleared += 1; }; };
  assert.equal(root.querySelector('.ocs__banner--warn').textContent, TEXTS.unknown);
  const form = root.querySelector('form');
  form.querySelector('input').value = '2';
  form.dispatchEvent(fakeEvent('submit'));
  assert.equal(stampedCount(root), 1);
  assert.equal(root.querySelector('.ocs__banner--warn'), null);
  form.querySelector('input').value = '7';
  form.dispatchEvent(fakeEvent('submit'));
  const field = form.querySelector('.ocs__field');
  assert.equal(field.getAttribute('data-state'), 'failed');
  // A typed number that isn't a booth is the field's error, said once, beside the field.
  assert.equal(field.querySelectorAll('small').at(-1).textContent, TEXTS.no_booth);
  assert.equal(root.querySelector('.ocs__banner--warn'), null, 'not the scan banner too');
  form.querySelector('input').value = '1';
  form.dispatchEvent(fakeEvent('submit'));
  assert.equal(stampedCount(root), 2);
  assert.equal(cleared, 1, 'a booth\'s number that works takes the error away');
  assert.ok(document);
});

test('after the event the passport is read only and thanks the visitor', () => {
  const { root } = mount({ hash: '#booth=1', now: Date.parse('2026-12-18T06:00:00Z') });
  assert.equal(stampedCount(root), 0);
  assert.equal(root.querySelector('form'), null);
  assert.equal(root.querySelector('.ocs__banner').textContent, 'Thanks for coming.');
});

test('without ?event the visitor picks from the events with booths; with none it says so', async () => {
  const many = mount({ search: '', data: { texts: TEXTS, events: [EVENT, { ...EVENT, slug: 'demo-day', title: 'Demo Day' }] } });
  assert.deepEqual(many.root.querySelectorAll('a').map((a) => [a.textContent, a.getAttribute('href')]), [
    ['Booth Night', '/base/events/passport/?event=booth-night'], ['Demo Day', '/base/events/passport/?event=demo-day'],
  ]);
  const one = mount({ search: '' });
  assert.equal(one.root.querySelector('h2').textContent, 'Booth Night', 'a single event opens by itself');
  const none = mount({ search: '?event=nope', data: { texts: TEXTS, events: [] } });
  assert.equal(none.root.querySelector('p').textContent, 'No event has booths yet.');
  await settle();
});

test('a second booth\'s code opened in the same tab stamps it, though only the hash changed', () => {
  const { root, scan, replaced, motion, fetches } = mount({ hash: '#booth=1' });
  assert.equal(stampedCount(root), 1);
  scan('#booth=2');
  assert.equal(stampedCount(root), 2);
  assert.equal(root.querySelector('.ocs__banner--live').querySelector('.ocs__banner-text').textContent, 'You visited every booth');
  assert.deepEqual(replaced, ['/base/events/passport/?event=booth-night', '/base/events/passport/?event=booth-night'], 'the address drops the booth again');
  assert.deepEqual(motion.haptics, ['success', 'success'], 'one for each stamp; the last is the full card\'s');
  scan('');
  assert.equal(stampedCount(root), 2, 'the hash the page clears itself stamps nothing');
  assert.equal(fetches.length, 0);
});

test('destroy stops listening for codes', () => {
  const { root, scan, passport, listeners } = mount();
  passport.destroy();
  assert.deepEqual(listeners.get('hashchange'), []);
  scan('#booth=1');
  assert.equal(stampedCount(root), 0);
});
