// The help line's Visit action (js/help-line-visit.js) on the Messages fake DOM: the button names the
// team and ticket, a visit says the mentor waits for a teacher (or that one is in), a refusal comes back
// as words, and team names stay text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { HelpLineVisit } from '../js/help-line-visit.js';

const WORDS = {
  visit: 'Visit', visit_label: 'Visit {team}, help line #{ticket}', visiting: 'Opening the visit…', visited: 'Visit open',
  visit_done: 'You’re on your way to {team}. Wait in the team call’s lobby until a teacher joins.',
  visit_live: 'A teacher is in {team}’s call. Open the team room to join.', visit_open: 'Your visit to {team} is open until {time}.',
  open_room: 'Open team room', reasons: { ALREADY_VISITED: 'Another visit already answered that ticket.' }, error: 'Something went wrong.',
};
const EVIL = '<img src=x onerror=alert(1)>';
const TICKET = { ticket: 7, requestId: 'r-7', groupId: 12, team: 'OCS Comm and Cap' };

test('the Visit button names the team and its ticket', () => {
  installFakeDom();
  const button = HelpLineVisit.button(TICKET, WORDS);
  assert.equal(button.getAttribute('aria-label'), 'Visit OCS Comm and Cap, help line #7');
  assert.equal(button.textContent, 'Visit');
});

test('a visit with no teacher yet says to wait in the lobby; with one in, says to join', async () => {
  installFakeDom();
  const waiting = await HelpLineVisit.open({ api: { visit: async id => ({ requestId: id, team: 'OCS Comm and Cap', groupId: 12, teacherHere: false }) },
    ticket: TICKET, button: HelpLineVisit.button(TICKET, WORDS), words: WORDS });
  assert.equal(waiting.sentence, WORDS.visit_done.replace('{team}', 'OCS Comm and Cap'));
  const live = await HelpLineVisit.open({ api: { visit: async () => ({ team: 'OCS Comm and Cap', groupId: 12, teacherHere: true }) },
    ticket: TICKET, button: HelpLineVisit.button(TICKET, WORDS), words: WORDS });
  assert.equal(live.sentence, 'A teacher is in OCS Comm and Cap’s call. Open the team room to join.');
});

test('a refused visit gives the refusal in words and the button back', async () => {
  installFakeDom();
  const button = HelpLineVisit.button(TICKET, WORDS);
  const refusal = Object.assign(new Error('409'), { status: 409, reason: 'ALREADY_VISITED' });
  await assert.rejects(HelpLineVisit.open({ api: { visit: async () => { throw refusal; } }, ticket: TICKET, button, words: WORDS }),
    error => error.message === 'Another visit already answered that ticket.');
  assert.equal(button.disabled, false);
});

test('the notice links to the team room and sets the team name as text', () => {
  installFakeDom();
  const notice = HelpLineVisit.notice({ team: EVIL, expiresAt: '2026-12-16T20:20:00Z' }, { words: WORDS, roomHref: '/capstone/team/#team-room', time: '12:20 PM' });
  assert.equal(notice.querySelectorAll('img').length, 0);
  assert.match(notice.textContent, /Your visit to <img src=x onerror=alert\(1\)> is open until 12:20 PM\./);
  assert.equal(notice.querySelector('a').getAttribute('href'), '/capstone/team/#team-room');
});
