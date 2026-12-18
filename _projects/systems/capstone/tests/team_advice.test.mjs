// The team room's Advice section (js/team-advice.js) on the Messages fake DOM: advice with its commits,
// a mentor logging advice, the team's repo and commit check, a hand-linked commit, GitHub's limit, and
// text set as text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom, fakeEvent, settle } from '../../messages/tests/fake-dom.mjs';
import { TeamRoomAdvice } from '../js/team-advice.js';
import { AdviceApi } from '../js/advice-api.js';

const TEXTS = {
  title: 'Advice', loading: 'Loading advice…', empty: 'No advice yet.', cite_hint: 'Cite advice like “advice #{id}”.',
  item: '{text} → {count} commits', item_one: '{text} → 1 commit', item_none: '{text} · no commits yet', meta: 'advice #{id} · {mentor} · {date}',
  opt_in: 'Turn on advice receipts', opt_in_hint: 'hint', opt_out: 'Turn off advice receipts', advice_label: 'Advice for the team', advice_hint: 'h',
  log: 'Log advice', logging: 'Logging…', logged: 'Logged',
  repo_is: 'Commits come from {repo}.', refresh: 'Check commits', refreshing: 'Checking…', refreshed: '{count} new',
  repo_none: 'Your team’s GitHub repo isn’t set yet.', repo_set: 'Set it on the Repo tab', repo_change: 'Change it on the Repo tab',
  link_label: 'Link a commit by hand', link_advice: 'Advice it answers', link_url: 'Commit link', link_hint: 'h', link: 'Link commit',
  linking: 'Linking…', linked: 'Linked', rate_limited: 'Limit used up. Try again in {minutes} min.', unreachable: 'GitHub can’t be reached right now.',
  error: 'Advice couldn’t load.', retry: 'Try again', reasons: { BAD_COMMIT_URL: 'Paste a github.com commit link.' },
};
const EVIL = '<img src=x onerror=alert(1)>';
const advice = (overrides = {}) => ({
  id: 1, groupId: 12, text: 'Split the login form into two steps', mentor: { uid: 'callmentor', name: 'Morgan Mentor' },
  createdAt: '2026-12-16T18:00:00Z', receipts: [], ...overrides,
});

function fakeFetch(answers) {
  const sent = [];
  const fetch = async (url, init = {}) => {
    const path = url.replace('http://spring', '');
    const body = init.body ? JSON.parse(init.body) : undefined;
    sent.push([init.method ?? 'GET', path, body]);
    const answer = answers[`${init.method ?? 'GET'} ${path.split('?')[0]}`];
    const value = typeof answer === 'function' ? answer(body) : answer;
    if (value?.status && value.status >= 400) {
      return { ok: false, status: value.status, headers: { get: name => (name === 'Retry-After' ? value.retryAfter ?? null : null) }, text: async () => JSON.stringify({ reason: value.reason }) };
    }
    return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify(value ?? {}) };
  };
  return { fetch, sent };
}

async function mount(viewer, answers) {
  installFakeDom();
  const slot = document.createElement('div');
  document.body.append(slot);
  const { fetch, sent } = fakeFetch(answers);
  let hidden = null;
  const instance = TeamRoomAdvice.mount(slot, {
    texts: TEXTS, group: { id: 12, name: 'OCS Comm and Cap' }, viewer, baseurl: '',
    api: { javaURI: 'http://spring', fetchOptions: { headers: { 'X-Origin': 'client' } }, fetch },
    hide: value => { hidden = value; },
  });
  await settle();
  await settle();
  return { slot, instance, sent, hidden: () => hidden };
}

const STUDENT = { uid: 'callstudent1', roles: [{ name: 'ROLE_STUDENT' }] };
const MENTOR = { uid: 'callmentor', roles: [{ name: 'ROLE_MENTOR' }] };
const click = el => el.dispatchEvent(fakeEvent('click', { target: el }));

test('the section lists each piece of advice with the commits that answer it', async () => {
  const { slot, sent } = await mount(STUDENT, {
    'GET /api/advice': { groupId: 12, repo: 'team/app', advice: [
      advice({ receipts: [{ sha: '12a552bd', url: 'https://github.com/team/app/commit/12a552bd', message: 'Split the login form (advice #1)' }] }),
      advice({ id: 2, text: 'Add a loading state' }),
    ] },
  });
  assert.equal(sent[0][1], '/api/advice?groupId=12');
  const items = slot.querySelectorAll('.ocs__tree-item').filter(item => item.dataset.advice);
  assert.deepEqual(items.map(item => item.querySelector('strong').textContent), ['Split the login form into two steps → 1 commit', 'Add a loading state · no commits yet']);
  assert.equal(items[0].querySelector('a').getAttribute('href'), 'https://github.com/team/app/commit/12a552bd');
  assert.match(slot.textContent, /Commits come from team\/app\./);
});

test('the room’s band titles the section, so the section draws no title of its own', async () => {
  const { slot } = await mount(STUDENT, { 'GET /api/advice': { groupId: 12, repo: 'team/app', advice: [advice()] } });
  assert.equal(slot.querySelectorAll('h3').length, 0);
  assert.equal(slot.querySelector('ol').getAttribute('aria-label'), 'Advice');
});

test('the commits under a piece of advice are a timeline, and its details sit on a line of their own', async () => {
  const { slot } = await mount(STUDENT, { 'GET /api/advice': { groupId: 12, repo: 'team/app', advice: [
    advice({ receipts: [{ sha: '12a552bd', url: 'https://github.com/team/app/commit/12a552bd', message: 'Split (advice #1)' }] }),
  ] } });
  const item = slot.querySelectorAll('.ocs__tree-item').find(node => node.dataset.advice === '1');
  const commits = item.querySelector('ol');
  assert.ok(commits.className.split(' ').includes('ocs__tree--timeline'), 'a timeline has no list numbers');
  assert.notEqual(item.querySelector('strong').parentElement, item.querySelector('small').parentElement);
});

test('the notice takes no room until it has something to say', async () => {
  const { slot } = await mount(STUDENT, {
    'GET /api/advice': { groupId: 12, repo: 'team/app', advice: [advice()] },
    'POST /api/advice/refresh': { status: 503, reason: 'GITHUB_LIMIT', retryAfter: '900' },
  });
  const notice = slot.querySelector('[data-advice-notice]');
  assert.equal(notice.hidden, true);
  assert.equal(notice.className, '', 'a grammar class that sets display (ocs__stack) would beat the hidden attribute');
  click(slot.querySelector('[data-action="refresh"]'));
  await settle();
  assert.equal(notice.hidden, false);
  assert.equal(notice.querySelector('.ocs__banner').getAttribute('role'), 'alert', 'it shows as it is said, so it must be an alert to be heard');
});

test('a mentor who opted in logs advice, and it appears at once', async () => {
  const { slot, sent } = await mount(MENTOR, {
    'GET /api/advice': { groupId: 12, repo: null, advice: [], optedIn: true },
    'POST /api/advice': body => advice({ id: 3, text: body.text }),
  });
  const box = slot.querySelector('[data-field="advice"]');
  box.value = 'Write one test for the login';
  click(slot.querySelector('[data-action="log"]'));
  await settle();
  assert.deepEqual(sent.find(call => call[0] === 'POST'), ['POST', '/api/advice', { groupId: 12, text: 'Write one test for the login' }]);
  assert.match(slot.textContent, /Write one test for the login · no commits yet/);
  assert.equal(box.value, '');
});

test('linking by hand sets the advice and the link side by side, under their title', async () => {
  const { slot } = await mount(STUDENT, { 'GET /api/advice': { groupId: 12, repo: 'team/app', advice: [advice()] } });
  const pick = slot.querySelector('[data-field="pick"]');
  const fields = pick.closest('.ocs__split');
  assert.ok(fields && fields.contains(slot.querySelector('[data-field="url"]')), 'two columns on a wide page, one on a phone');
  assert.equal(fields.parentElement.children[0].textContent, TEXTS.link_label, 'the title sits right above the fields it names');
  assert.equal(fields.parentElement.className, '', 'title and fields share a plain block, so their margins fold into one gap');
  assert.ok(slot.children[0].className.split(' ').includes('ocs__stack--wide'), 'the parts of the section sit further apart than a title and its fields');
  const hint = slot.querySelectorAll('p').find(p => p.textContent === 'Cite advice like “advice #1”.');
  assert.deepEqual(hint.parentElement.children.map(child => child.tagName), ['OL', 'P'], 'how to cite advice sits with the receipts it makes');
  assert.equal(hint.parentElement.className, '', 'the receipts and their hint are one part of the section');
});

test('a mentor who hasn’t opted in is offered the switch, not the form', async () => {
  const { slot, sent } = await mount(MENTOR, {
    'GET /api/advice': { groupId: 12, repo: null, advice: [], optedIn: false },
    'PUT /api/advice/me/opt-in': { optIn: true },
  });
  assert.equal(slot.querySelector('[data-field="advice"]'), null);
  click(slot.querySelector('[data-action="opt-in"]'));
  await settle();
  assert.deepEqual(sent.find(call => call[0] === 'PUT'), ['PUT', '/api/advice/me/opt-in', { optIn: true }]);
  assert.ok(slot.querySelector('[data-field="advice"]'));
});

test('checking commits says when GitHub’s limit is used up and keeps the linked commits', async () => {
  const { slot } = await mount(STUDENT, {
    'GET /api/advice': { groupId: 12, repo: 'team/app', advice: [advice({ receipts: [{ sha: '12a552bd', url: 'https://github.com/team/app/commit/12a552bd', message: 'm' }] })] },
    'POST /api/advice/refresh': { status: 503, reason: 'GITHUB_LIMIT', retryAfter: '900' },
  });
  click(slot.querySelector('[data-action="refresh"]'));
  await settle();
  assert.match(slot.textContent, /Limit used up\. Try again in 15 min\./);
  assert.equal(slot.querySelectorAll('.ocs__tree-item').filter(item => item.dataset.advice).length, 1);
});

test('a student sets the repo, checks commits and links one by hand, and a bad link is refused in words', async () => {
  let receipts = [];
  const { slot, sent } = await mount(STUDENT, {
    'GET /api/advice': () => ({ groupId: 12, repo: 'team/app', advice: [advice({ receipts })] }),
    'POST /api/advice/refresh': () => { receipts = [{ sha: '12a552bd', url: 'https://github.com/team/app/commit/12a552bd', message: 'Split' }]; return { linked: 1, cached: false }; },
    'POST /api/advice/1/receipt': body => (body.url.startsWith('https://github.com/') ? advice({ receipts }) : { status: 400, reason: 'BAD_COMMIT_URL' }),
  });
  click(slot.querySelector('[data-action="refresh"]'));
  await settle();
  await settle();
  assert.equal(sent.filter(call => call[1].startsWith('/api/advice?')).length, 2, 'the list reloads after a check');
  assert.match(slot.textContent, /→ 1 commit/);
  slot.querySelector('[data-field="url"]').value = 'javascript:alert(1)';
  click(slot.querySelector('[data-action="link"]'));
  await settle();
  assert.match(slot.textContent, /Paste a github\.com commit link\./);
  assert.deepEqual(sent.filter(call => call[1] === '/api/advice/1/receipt').map(call => call[2].url), ['javascript:alert(1)']);
});

test('advice, names and commit messages are set as text, and only github.com links are made', async () => {
  const { slot } = await mount(STUDENT, {
    'GET /api/advice': { groupId: 12, repo: 'team/app', advice: [advice({ text: EVIL, mentor: { name: EVIL },
      receipts: [{ sha: 'abc1234', url: 'javascript:alert(1)', message: EVIL }] })] },
  });
  assert.equal(slot.querySelectorAll('img').length, 0);
  // Every link made from the team's data is a github.com one; the room's own link to its Repo tab is not data.
  const fromData = slot.querySelectorAll('a').filter(link => link.dataset.action !== 'repo-tab');
  assert.equal(fromData.filter(link => !String(link.getAttribute('href')).startsWith('https://github.com/')).length, 0);
});

test('the client reads Retry-After from a refusal', async () => {
  const { fetch } = fakeFetch({ 'POST /api/advice/refresh': { status: 503, reason: 'GITHUB_LIMIT', retryAfter: '120' } });
  const api = new AdviceApi({ javaURI: 'http://spring', fetchOptions: {}, fetch });
  await assert.rejects(api.refresh(12), error => error.status === 503 && error.reason === 'GITHUB_LIMIT' && error.retryAfter === 120);
});

// The repo has one home, the Repo tab (js/team-repo.js): Advice says where commits come from and links there.
test('the repo is set on the Repo tab: Advice has no field of its own and links there', async () => {
  const { slot, sent } = await mount(STUDENT, { 'GET /api/advice': { groupId: 12, repo: null, advice: [] } });
  assert.equal(slot.querySelector('[data-field="repo"]'), null, 'no second place to set the repo');
  assert.match(slot.textContent, /Your team’s GitHub repo isn’t set yet\./);
  const link = slot.querySelector('[data-action="repo-tab"]');
  assert.equal(link.textContent, 'Set it on the Repo tab');
  assert.equal(link.getAttribute('href'), '#team-room-repo-title');
  const title = document.createElement('h3');
  title.setAttribute('id', 'team-room-repo-title');
  document.body.append(title);
  const event = fakeEvent('click', { target: link });
  link.dispatchEvent(event);
  assert.equal(event.defaultPrevented, true);
  assert.ok(title.scrolledIntoView, 'the Repo tab comes into view');
  assert.equal(document.activeElement, title, 'and takes the focus, so a keyboard lands there too');
  assert.equal(sent.filter(call => call[0] === 'PUT').length, 0);
});

test('with a repo set, the team can change it on the Repo tab; a mentor just reads where commits come from', async () => {
  const student = await mount(STUDENT, { 'GET /api/advice': { groupId: 12, repo: 'team/app', advice: [] } });
  assert.match(student.slot.textContent, /Commits come from team\/app\./);
  assert.equal(student.slot.querySelector('[data-action="repo-tab"]').textContent, 'Change it on the Repo tab');
  const mentor = await mount(MENTOR, { 'GET /api/advice': { groupId: 12, repo: 'team/app', advice: [], optedIn: true } });
  assert.match(mentor.slot.textContent, /Commits come from team\/app\./);
  assert.equal(mentor.slot.querySelector('[data-action="repo-tab"]'), null);
});

test('Advice reads the team again when the Repo tab saves its repo, and stops listening when it goes', async () => {
  let repo = null;
  const { slot, sent, instance } = await mount(STUDENT, { 'GET /api/advice': () => ({ groupId: 12, repo, advice: [] }) });
  assert.equal(window.listenerCount('team-room:repo'), 1);
  repo = 'team/app';
  window.dispatchEvent(fakeEvent('team-room:repo', { detail: { groupId: 13, repo: 'other/team' } }));
  await settle();
  assert.equal(sent.filter(call => call[1].startsWith('/api/advice?')).length, 1, 'another team\'s repo is not this one');
  window.dispatchEvent(fakeEvent('team-room:repo', { detail: { groupId: 12, repo } }));
  await settle();
  await settle();
  assert.equal(sent.filter(call => call[1].startsWith('/api/advice?')).length, 2);
  assert.match(slot.textContent, /Commits come from team\/app\./);
  instance.destroy();
  assert.equal(window.listenerCount('team-room:repo'), 0);
});
