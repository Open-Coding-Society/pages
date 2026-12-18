// BriefView (js/brief-view.js): a brief drawn the one way, in the lobby's Previously on and on the team
// room's Repo tab: the four chapters as a readout of figures with their links, nothing new, a stale copy
// with GitHub's reason, no repo with the Repo tab's link, and who has been on what for mentors and staff.
// Commit messages, titles and logins go in as text; only github.com links are made.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { installFakeDom } from '../../messages/tests/fake-dom.mjs';
import { BriefModel } from '../js/brief-model.js';
import { BriefView } from '../js/brief-view.js';
import { GitHubBriefError } from '../js/github-brief.js';

const fixture = name => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));
const WORDS = {
  shipped: 'Shipped', in_review: 'In review', from_last_time: 'From last time', checks: 'Checks',
  merged_none: 'Nothing merged', commits_one: '1 commit', commits: '{count} commits', waiting_none: 'Nothing waiting',
  actions_none: 'No action items yet', actions_of: '{closed} of {total}', actions_closed: 'closed', issue_open: 'open', issue_closed: 'closed',
  day_one: '1 day', days: '{days} days', today: 'Today', checks_passing: 'Passing', checks_failing: 'Failing', checks_pending: 'Running', checks_none: 'None',
  nothing_new: 'Nothing new on GitHub since {since}.', quiet: 'Nothing new on GitHub since {since}. Here’s what’s still open.',
  push_hint: 'Push your work before the call so your mentor can see it.', people_title: 'Who’s been on what', person_one: '1 commit', person: '{count} commits',
  open_repo_tab: 'Open the Repo tab', failed: 'Couldn’t load what the team did on GitHub.', try_again: 'Try again',
  reasons: {
    GITHUB_BUSY: 'GitHub’s hourly limit for this server is used up. Try again at {time}. What’s on screen is from {asOf}.',
    GITHUB_NO_REPO: 'This team hasn’t added its GitHub repo yet. Anyone on the team can add it on the team room’s Repo tab.',
    GITHUB_REPO_PRIVATE: 'This repo is private, so OCS can’t read it.',
  },
};
const OPTIONS = { words: WORDS, now: () => Date.parse('2026-12-17T20:00:00Z'), locale: 'en-US', timeZone: 'America/Los_Angeles' };
const EVIL = '<img src=x onerror=alert(1)>';
const draw = (outcome, options = {}) => BriefView.draw(outcome, { ...OPTIONS, ...options });
const filled = () => BriefModel.outcome({ brief: fixture('github_brief') });

test('a brief draws as four chapters: term, figure, what it counts and its links', () => {
  installFakeDom();
  const view = draw(filled());
  const chapters = view.element.querySelector('dl.ocs__readout.ocs__readout--chapters');
  const items = chapters.querySelectorAll('.ocs__readout-item');
  assert.deepEqual(items.map(item => item.dataset.chapter), ['shipped', 'review', 'actions', 'checks']);
  assert.deepEqual(items.map(item => item.querySelector('dt').textContent), ['Shipped', 'In review', 'From last time', 'Checks']);
  assert.deepEqual(items.map(item => item.querySelector('[data-loop="figure"]').textContent), ['1', '1', '1 of 2', 'Failing']);
  const review = items[1].querySelector('a');
  assert.equal(review.getAttribute('href'), 'https://github.com/ocs-demo/comm-and-cap/pull/7');
  assert.equal(review.getAttribute('target'), '_blank');
  assert.equal(review.getAttribute('rel'), 'noopener noreferrer');
  assert.match(items[1].textContent, /#7 Socket: reconnect after sleep/);
  assert.match(items[1].textContent, /16 days/);
  const chips = items[2].querySelectorAll('.ocs__status-pill');
  assert.deepEqual(chips.map(chip => [chip.textContent, chip.className]), [['open', 'ocs__status-pill ocs__status-pill--neutral'], ['closed', 'ocs__status-pill ocs__status-pill--good']]);
  assert.deepEqual(items[3].querySelectorAll('.ocs__status-pill').map(chip => chip.textContent), ['test']);
  assert.equal(items[0].hasAttribute('data-edge'), true, 'the first chapter with news is the one whose edge grows');
  assert.equal(items.filter(item => item.hasAttribute('data-edge')).length, 1);
});

test('nothing new: one line, and students are told to push before the call', () => {
  installFakeDom();
  const quiet = BriefModel.outcome({ brief: fixture('github_brief_quiet') });
  const mentor = draw(quiet, { audience: { student: false, mentor: true, staff: false } });
  assert.equal(mentor.element.querySelector('dl'), null);
  assert.match(mentor.element.textContent, /^Nothing new on GitHub since Tuesday\.$/);
  const student = draw(quiet, { audience: { student: true, mentor: false, staff: false } });
  assert.match(student.element.textContent, /Push your work before the call so your mentor can see it\./);
});

test('quiet with things still open says so above the chapters', () => {
  installFakeDom();
  const brief = { ...fixture('github_brief_quiet'), pulls: { merged: [], opened: [], waiting: [{ number: 7, title: 'x', url: 'https://github.com/o/r/pull/7', days: 4, checks: null }] } };
  const view = draw(BriefModel.outcome({ brief }));
  assert.match(view.element.textContent, /Nothing new on GitHub since Tuesday\. Here’s what’s still open\./);
  assert.ok(view.element.querySelector('dl.ocs__readout--chapters'));
});

test('a busy GitHub with a copy shows the copy and says why and from when', () => {
  installFakeDom();
  const error = new GitHubBriefError({ status: 503, reason: 'GITHUB_BUSY', retryAfter: 600, copy: fixture('github_brief'), asOf: '2026-12-17T19:30:00Z' });
  const view = draw(BriefModel.outcome({ error }));
  const banner = view.element.querySelector('.ocs__banner--warn');
  assert.equal(banner.textContent, 'GitHub’s hourly limit for this server is used up. Try again at 12:10 PM. What’s on screen is from 11:30 AM.');
  assert.ok(view.element.querySelector('dl.ocs__readout--chapters'));
});

test('no repo says so with the Repo tab\'s link; a private repo says why; a hidden brief draws nothing', () => {
  installFakeDom();
  const noRepo = draw(BriefModel.outcome({ error: new GitHubBriefError({ status: 404, reason: 'GITHUB_NO_REPO' }) }), { repoHref: '/capstone/2026/comm/#team-room-repo-title' });
  assert.match(noRepo.element.textContent, /hasn’t added its GitHub repo yet/);
  assert.equal(noRepo.element.querySelector('a').getAttribute('href'), '/capstone/2026/comm/#team-room-repo-title');
  const hidden = draw(BriefModel.outcome({ error: new GitHubBriefError({ status: 403, reason: 'NOT_ON_THE_TEAM' }) }));
  assert.equal(hidden, null);
  const privateRepo = draw(BriefModel.outcome({ error: new GitHubBriefError({ status: 403, reason: 'GITHUB_REPO_PRIVATE' }) }));
  assert.match(privateRepo.element.textContent, /This repo is private/);
});

test('a read that failed says so, with Try again when there is a way to', () => {
  installFakeDom();
  let tried = 0;
  const view = draw(BriefModel.outcome({ error: new GitHubBriefError({ status: 0, reason: 'NETWORK' }) }), { retry: () => { tried += 1; } });
  assert.match(view.element.textContent, /Couldn’t load what the team did on GitHub\./);
  view.element.querySelector('button').click();
  assert.equal(tried, 1);
});

test('who has been on what: mentors and staff on a laptop, never students or phones', () => {
  installFakeDom();
  const laptop = draw(filled(), { audience: { student: false, mentor: true, staff: false }, phone: false });
  const people = laptop.element.querySelector('[data-loop="people"]');
  assert.equal(people.querySelector('h4').textContent, 'Who’s been on what');
  assert.deepEqual(people.querySelectorAll('strong').map(name => name.textContent), ['callstudent1', 'Ada-Codes']);
  assert.match(people.textContent, /4 commits/);
  assert.equal(draw(filled(), { audience: { student: true }, phone: false }).element.querySelector('[data-loop="people"]'), null);
  assert.equal(draw(filled(), { audience: { staff: true }, phone: true }).element.querySelector('[data-loop="people"]'), null);
});

test('titles, commit messages and logins are text, and only github.com links are made', () => {
  installFakeDom();
  const brief = fixture('github_brief');
  brief.pulls.merged[0].title = EVIL;
  brief.pulls.merged[0].url = 'javascript:alert(1)';
  brief.actions[0].issue.title = EVIL;
  brief.commits.authors[0].recent = [EVIL];
  brief.checks.failing = [EVIL];
  const view = draw(BriefModel.outcome({ brief }), { audience: { mentor: true }, phone: false });
  assert.equal(view.element.querySelectorAll('img').length, 0);
  assert.ok(view.element.textContent.includes(EVIL));
  const links = view.element.querySelectorAll('a');
  assert.ok(links.length > 0);
  assert.ok(links.every(link => link.getAttribute('href').startsWith('https://github.com/')), 'a javascript: link is left as text');
});

test('the landing (MOTION 5.11): chapters numbered for their stagger, figures turn after them, and it settles', () => {
  installFakeDom();
  const timers = [];
  const motion = {
    Motion: { reduced: false },
    Flap: { set: (element, text) => { element.textContent = text; element.dataset.flapped = text; } },
  };
  const view = draw(filled(), { motion, timers: { setTimeout: (fn, ms) => { timers.push([fn, ms]); return timers.length; }, clearTimeout() {} } });
  view.play();
  const items = view.element.querySelectorAll('.ocs__readout-item');
  assert.deepEqual(items.map(item => item.dataset.fresh), ['landing', 'landing', 'landing', 'landing']);
  assert.deepEqual(items.map(item => item.style.getPropertyValue('--ocs-stagger-index')), ['0', '1', '2', '3']);
  const figures = items.map(item => item.querySelector('[data-loop="figure"]'));
  assert.deepEqual(figures.map(figure => figure.style.getPropertyValue('--ocs-delay')), ['120ms', '180ms', '240ms', '300ms']);
  assert.deepEqual(figures.map(figure => figure.dataset.flapped), ['1', '1', '1 of 2', 'Failing'], 'each figure turns once to its value, never counting up');
  timers.forEach(([fn]) => fn());
  assert.deepEqual(items.map(item => item.dataset.fresh), [undefined, undefined, undefined, undefined], 'the tint settles once it has landed');
});

test('with reduced motion nothing moves: the figures are just there', () => {
  installFakeDom();
  let flapped = 0;
  const motion = { Motion: { reduced: true }, Flap: { set: () => { flapped += 1; } } };
  const view = draw(filled(), { motion });
  view.play();
  const items = view.element.querySelectorAll('.ocs__readout-item');
  assert.equal(items.some(item => item.dataset.fresh !== undefined), false);
  assert.equal(flapped, 0);
  assert.equal(items[2].querySelector('[data-loop="figure"]').textContent, '1 of 2');
});
