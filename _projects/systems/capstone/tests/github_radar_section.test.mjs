// Waiting on you as it draws (GitHubRadar.mount): the mentor's login line or the field to add one
// (this browser only), the rows for that login, nothing waiting, GitHub busy with Try again, a stale
// list, background reads every refreshMinutes while Spring says live, and the section gone when GitHub
// or the radar is off.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { fakeEvent, installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { GitHubRadar } from '../js/github-radar.js';
import { fakeStorage, fakeTimers, shown } from './team_room_fixtures.mjs';

const RADAR = JSON.parse(readFileSync(new URL('./fixtures/github_radar.json', import.meta.url), 'utf8'));
const WORDS = {
  title: 'Waiting on you', empty: 'Nothing is waiting for you. Teams can ask by adding the {label} label to a pull request.',
  asked_you: 'asks you', labeled: 'labeled {label}', age_new: 'Today', age_one: '1 day', age: '{days} days',
  checks_passing: 'Checks pass', checks_failing: 'Checks fail', checks_pending: 'Checks running', checks_none: 'No checks',
  walk: 'Walk through it in a call', walk_label: 'Walk {team} through #{number} in a call',
  login_is: 'Showing pull requests that ask {login} for a review or carry the {label} label.',
  no_login: 'Add your GitHub login to see pull requests that ask you for a review. Until then this shows the ones labeled {label}.',
  login_label: 'Your GitHub login', login_hint: 'Kept in this browser only.', login_save: 'Save login', login_change: 'Change login',
  bad_login: 'A GitHub login is letters, numbers and single dashes, up to 39 characters.', refreshed: 'Saved',
  stale: 'GitHub is busy, so this list is from {asOf}.', unread: '{count} team repos couldn’t be read this time.',
  error: 'Couldn’t load the pull requests waiting for you.', retry: 'Try again',
};
const REASONS = { GITHUB_BUSY: 'GitHub’s hourly limit for this server is used up. Try again at {time}.' };
const click = element => element.dispatchEvent(fakeEvent('click', { target: element }));

function respond(status, body, headers = {}) {
  return { ok: status >= 200 && status < 300, status, headers: { get: name => headers[name] ?? null }, text: async () => (body === null ? '' : JSON.stringify(body)) };
}

let made = 0;
async function mount({ uid = 'callmentor', stored = {}, answers = [() => respond(200, RADAR)] } = {}) {
  installFakeDom();
  made += 1;
  const asked = [];
  let next = 0;
  const fetch = async url => {
    asked.push(new URL(url).searchParams.get('background'));
    const answer = answers[Math.min(next, answers.length - 1)];
    next += 1;
    return answer();
  };
  const container = document.createElement('div');
  const storage = fakeStorage(stored);
  const timers = fakeTimers();
  const failed = [];
  const hidden = [];
  const motion = { Feedback: { failed: (field, { message }) => failed.push(message), done() {} } };
  const radar = GitHubRadar.mount(container, {
    connection: { javaURI: `https://spring-radar-${made}.example`, fetchOptions: {}, fetch },
    words: WORDS, reasons: REASONS, uid, baseurl: '/pages', motion, storage, timers,
    now: () => Date.parse('2026-12-17T19:00:00Z'), locale: 'en-US', timeZone: 'America/Los_Angeles',
    hide: () => hidden.push(true), warn: () => {},
  });
  await settle();
  await settle();
  return { container, radar, asked, storage, timers, failed, hidden };
}

const rows = container => container.querySelectorAll('li');

test('with a login-shaped uid the rows that ask that login or carry the label show, oldest first, with both actions', async () => {
  const { container } = await mount();
  const who = container.querySelector('[data-loop="radar-login"]');
  assert.equal(shown(who.querySelector('p')), 'Showing pull requests that ask callmentor for a review or carry the mentor-review label.');
  assert.ok(who.querySelector('[data-loop="radar-change"]'));
  assert.deepEqual(rows(container).map(row => shown(row).match(/#(\d+)/)?.[1]), ['7', '4']);
  const first = rows(container)[0];
  assert.match(shown(first), /OCS Comm and Cap/);
  assert.match(shown(first), /Socket: reconnect after sleep/);
  assert.match(shown(first), /16 days/);
  assert.match(shown(first), /Checks fail/);
  const walk = first.querySelectorAll('a').find(link => link.textContent.includes(WORDS.walk));
  assert.equal(walk.getAttribute('href'), `/pages/calls/?group=12&purpose=board&walk=${encodeURIComponent('https://github.com/ocs-demo/comm-and-cap/pull/7')}`);
});

test('the rows are a board of rows that end in actions, so on a phone the pill and Walk take their own line', async () => {
  const { container } = await mount();
  const board = container.querySelector('[data-loop="radar-rows"]');
  assert.equal(board.tagName.toLowerCase(), 'ol');
  assert.deepEqual([...board.classList], ['ocs__board', 'ocs__board--actions']);
});

test('without a login only labelled rows show, and the field keeps a good login in this browser only', async () => {
  const { container, storage, failed } = await mount({ uid: 'not a login' });
  assert.match(shown(container), /Add your GitHub login/);
  assert.equal(rows(container).length, 1, 'only the labelled pull request');
  const input = container.querySelector('input');
  input.value = 'bad login!';
  click(container.querySelector('[data-loop="radar-save"]'));
  assert.deepEqual(failed, [WORDS.bad_login]);
  assert.equal(storage.getItem(GitHubRadar.STORAGE_KEY), null);
  input.value = 'CallMentor';
  click(container.querySelector('[data-loop="radar-save"]'));
  assert.equal(storage.getItem(GitHubRadar.STORAGE_KEY), 'CallMentor');
  assert.equal(rows(container).length, 2, 'now the pull request that asks for this login shows too');
  click(container.querySelector('[data-loop="radar-change"]'));
  assert.equal(container.querySelector('input').value, 'CallMentor', 'Change opens the field with the login in it');
});

test('a login kept in this browser wins over the uid', async () => {
  const { container } = await mount({ uid: 'callmentor', stored: { [GitHubRadar.STORAGE_KEY]: 'another-mentor' } });
  assert.deepEqual(rows(container).map(row => shown(row).match(/#(\d+)/)?.[1]), ['8', '4']);
});

test('nothing waiting says how teams can ask, with the label', async () => {
  const { container } = await mount({ answers: [() => respond(200, { ...RADAR, rows: [] })] });
  assert.equal(shown(container.querySelector('[data-loop="radar-empty"]')), 'Nothing is waiting for you. Teams can ask by adding the mentor-review label to a pull request.');
});

test('GitHub busy says when to try again, and Try again reads again', async () => {
  const { container, asked } = await mount({ answers: [() => respond(503, { reason: 'GITHUB_BUSY' }, { 'Retry-After': '600' }), () => respond(200, RADAR)] });
  const banner = container.querySelector('[data-loop="radar-failed"]');
  assert.match(shown(banner), /^GitHub’s hourly limit for this server is used up\. Try again at 11:10 AM\./);
  click(banner.querySelector('button'));
  await settle();
  await settle();
  assert.equal(rows(container).length, 2);
  assert.deepEqual(asked, ['false', 'false']);
});

test('a stale list says when it is from, and repos that couldn\'t be read are counted', async () => {
  const { container } = await mount({ answers: [() => respond(200, { ...RADAR, stale: true, asOf: '2026-12-17T18:30:00Z', unread: 2 })] });
  const notes = container.querySelectorAll('[data-loop="radar-note"]').map(shown);
  assert.equal(notes.length, 2);
  assert.match(notes[0], /^GitHub is busy, so this list is from 10:30 AM\.$/);
  assert.equal(notes[1], '2 team repos couldn’t be read this time.');
});

test('while Spring says live it reads again in the background every refreshMinutes, and destroy stops it', async () => {
  const { radar, asked, timers } = await mount();
  timers.tick(10 * 60_000);
  await settle();
  await settle();
  assert.deepEqual(asked, ['false', 'true']);
  radar.destroy();
  timers.tick(10 * 60_000);
  await settle();
  assert.deepEqual(asked, ['false', 'true']);
});

test('with GitHub or the radar off, or a viewer who isn\'t a mentor, the section goes away', async () => {
  for (const reason of ['GITHUB_OFF', 'NOT_A_MENTOR']) {
    const { hidden } = await mount({ answers: [() => respond(404, { reason })] });
    assert.deepEqual(hidden, [true], reason);
  }
});

test('a pull request\'s title and team stay words', async () => {
  const evil = '<img src=x onerror=alert(1)>';
  const { container } = await mount({ answers: [() => respond(200, { ...RADAR, rows: [{ ...RADAR.rows[1], title: evil, team: evil }] })] });
  assert.equal(container.querySelectorAll('img').length, 0);
  assert.ok(shown(container).includes(evil));
});

test('when Spring says background reads aren\'t allowed (live false) it reads only when the lounge opens', async () => {
  const { asked, timers } = await mount({ answers: [() => respond(200, { ...RADAR, live: false })] });
  timers.tick(60 * 60_000);
  await settle();
  assert.deepEqual(asked, ['false']);
});

test('a background read that fails keeps the list on screen and tries again later', async () => {
  const { container, asked, timers } = await mount({ answers: [() => respond(200, RADAR), () => respond(503, { reason: 'GITHUB_BUSY' }), () => respond(200, RADAR)] });
  timers.tick(10 * 60_000);
  await settle();
  await settle();
  assert.equal(container.querySelector('[data-loop="radar-failed"]'), null);
  assert.equal(rows(container).length, 2, 'the rows stay');
  timers.tick(10 * 60_000);
  await settle();
  assert.deepEqual(asked, ['false', 'true', 'true']);
});
