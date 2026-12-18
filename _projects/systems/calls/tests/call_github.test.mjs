// CallGitHub: Spring's /api/github routes asked the way the calls routes are, each refusal turned
// into its reason file's sentence (with the time to try again and how old the copy on screen is),
// and the openers other features register for the GitHub links people give in a call.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { GitHubLinks } from '../../messages/js/github-links.js';
import { CallGitHub, CallGitHubError } from '../js/call-github.js';
import { CallRegistry } from '../js/call-registry.js';
import { CallsApi } from '../js/calls-api.js';
import { CallSettings } from '../js/call-settings.js';
import { CONFIG, answer, readRegistry, scriptedFetch } from './helpers.mjs';

const registry = CallRegistry.from(readRegistry(), { warn: () => {} });
const NOW = Date.parse('2026-12-17T18:00:00Z');
const GITHUB_REASONS = ['GITHUB_NO_REPO', 'GITHUB_REPO_PRIVATE', 'GITHUB_NOT_FOUND', 'GITHUB_BUSY', 'GITHUB_UNREACHABLE',
  'GITHUB_LINK_NOT_ALLOWED', 'GITHUB_OFF', 'GITHUB_TOO_LARGE', 'GITHUB_NO_OPENER'];
// en-US puts a narrow no-break space before AM and PM; the sentences are compared with plain spaces.
const plain = (text) => String(text).replace(/\u202f/g, ' ');

function fakeToasts() {
  const shown = [];
  return { shown, show: (text, options = {}) => shown.push({ text, ...options }) };
}

// A page's context as a call panel gets it: the calls client, the reasons, the toasts and Messages' parser.
function setup({ route = () => answer(200, {}), settings = undefined } = {}) {
  const { fetch, calls } = scriptedFetch(CONFIG.javaURI, (method, path, call) => route(method, path, call));
  const toasts = fakeToasts();
  const opened = [];
  const warnings = [];
  const context = {
    api: new CallsApi({ javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, fetch }),
    settings,
    toasts,
    reason: (code) => registry.reason(code),
    records: { GitHubLinks },
    now: () => NOW,
    locale: 'en-US',
    timeZone: 'UTC',
    openWindow: (url) => opened.push(url),
    warn: (...args) => warnings.push(args),
  };
  return { context, calls, toasts, opened, warnings };
}

async function refusal(promise) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  assert.fail('expected a refusal');
}

test('a GitHub route is asked like the calls routes: the sign-in cookie, X-Origin and checked parts only', async () => {
  const { context, calls } = setup({ route: () => answer(200, { repo: 'ocs-demo/comm-and-cap' }) });

  assert.deepEqual(await CallGitHub.get('/repo/12', {}, context), { repo: 'ocs-demo/comm-and-cap' });
  await CallGitHub.get('/pulls/12', { state: 'open', limit: 5, since: null }, context);

  assert.deepEqual(calls.map((call) => call.url), [
    'http://localhost:8585/api/github/repo/12', 'http://localhost:8585/api/github/pulls/12?state=open&limit=5',
  ]);
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].init.credentials, 'include');
  assert.equal(calls[0].init.headers['X-Origin'], 'client');
  for (const path of ['repo/12', '/repo/../calls/1', '/repo//12', '/repo/12?x=1', '/repo/./12', 'https://evil.example/x', '/Repo/12']) {
    assert.throws(() => CallGitHub.url(CONFIG.javaURI, path), TypeError, path);
  }
  assert.throws(() => CallGitHub.url(CONFIG.javaURI, '/repo/12', { ref: { evil: true } }), TypeError);
  assert.equal(CallGitHub.url(CONFIG.javaURI, '/file/12', { path: 'src/a b&c.js' }), 'http://localhost:8585/api/github/file/12?path=src%2Fa+b%26c.js');
});

test('a busy GitHub says when to try again and how old the copy on screen is, and hands the copy back', async () => {
  const copy = { repo: 'ocs-demo/comm-and-cap', languages: ['Java'] };
  const { context } = setup({
    route: () => answer(503, { reason: 'GITHUB_BUSY', stale: true, asOf: '2026-12-17T17:40:00Z', copy }, { 'Retry-After': '1200' }),
  });

  const error = await refusal(CallGitHub.get('/repo/12', {}, context));

  assert.ok(error instanceof CallGitHubError);
  assert.equal(error.status, 503);
  assert.equal(error.reason, 'GITHUB_BUSY');
  assert.equal(error.retryAfter, 1200);
  assert.deepEqual(error.copy, copy);
  assert.equal(error.asOf, '2026-12-17T17:40:00Z');
  assert.equal(error.tone, 'warn');
  assert.equal(plain(error.text), 'GitHub’s hourly limit for this server is used up. Try again at 6:20 PM. What’s on screen is from 5:40 PM.');
});

test('each refusal becomes its one sentence, dropping what it can’t say', async () => {
  const cases = [
    [404, { reason: 'GITHUB_NO_REPO' }, {}, 'This team hasn’t added its GitHub repo yet. Anyone on the team can add it on the team room’s Repo tab.'],
    [403, { reason: 'GITHUB_REPO_PRIVATE' }, {}, 'This repo is private, so OCS can’t read it. Make it public on GitHub, or ask your teacher.'],
    [404, { reason: 'GITHUB_NOT_FOUND' }, {}, 'GitHub doesn’t have that. Check the link, or open it on GitHub.'],
    [503, { reason: 'GITHUB_UNREACHABLE' }, { 'Retry-After': '60' }, 'Couldn’t reach GitHub. Try again in a minute.'],
    [503, { reason: 'GITHUB_UNREACHABLE', stale: true, asOf: '2026-12-16T17:40:00Z', copy: {} }, { 'Retry-After': '60' },
      'Couldn’t reach GitHub. What’s on screen is from Dec 16, 5:40 PM. Try again in a minute.'],
    [503, { reason: 'GITHUB_BUSY' }, {}, 'GitHub’s hourly limit for this server is used up.'],
    [400, { reason: 'GITHUB_LINK_NOT_ALLOWED' }, {},
      'That isn’t a GitHub link OCS can open here. Paste a link to a file, a pull request or a repo on github.com.'],
    [502, { reason: 'GITHUB_TOO_LARGE' }, {}, 'That’s too big to show here. Open it on GitHub to read it.'],
    [404, { reason: 'GITHUB_OFF' }, {}, 'GitHub is turned off for this school’s calls. Ask your teacher if your team needs it.'],
  ];
  for (const [status, body, headers, text] of cases) {
    const { context } = setup({ route: () => answer(status, body, headers) });
    const error = await refusal(CallGitHub.get('/repo/12', {}, context));
    assert.equal(error.reason, body.reason);
    assert.equal(plain(error.text), text, body.reason);
  }
});

test('no answer at all is the network’s reason, and an answer that isn’t Spring’s has none', async () => {
  const offline = setup({ route: () => { throw new Error('offline'); } });
  const lost = await refusal(CallGitHub.get('/repo/12', {}, offline.context));
  assert.equal(lost.status, 0);
  assert.equal(lost.reason, 'NETWORK');
  assert.equal(lost.text, registry.reason('NETWORK').text);

  const proxy = setup({ route: () => answer(502, '<html>Bad gateway</html>') });
  const odd = await refusal(CallGitHub.get('/repo/12', {}, proxy.context));
  assert.equal(odd.status, 502);
  assert.equal(odd.reason, null);
});

test('with GitHub off, or the calls settings unread, nothing is asked', async () => {
  for (const settings of [new CallSettings({ features: { github: false, githubLive: false } }), CallSettings.none()]) {
    const { context, calls } = setup({ settings });
    const error = await refusal(CallGitHub.get('/repo/12', {}, context));
    assert.equal(error.reason, 'GITHUB_OFF');
    assert.equal(calls.length, 0);
  }
  const on = setup({ settings: new CallSettings({ features: { github: true, githubLive: false } }) });
  await CallGitHub.get('/repo/12', {}, on.context);
  assert.equal(on.calls.length, 1);
});

test('on and live read the two switches, and anything but true is off', () => {
  const both = new CallSettings({ features: { github: true, githubLive: true } });
  const readsOnly = new CallSettings({ features: { github: true, githubLive: false } });
  assert.equal(CallGitHub.on(both), true);
  assert.equal(CallGitHub.live(both), true);
  assert.equal(CallGitHub.on(readsOnly), true);
  assert.equal(CallGitHub.live(readsOnly), false);
  assert.equal(CallGitHub.live(new CallSettings({ features: { githubLive: 'true' } })), false);
  assert.equal(CallGitHub.on(CallSettings.none()), false);
  assert.equal(CallGitHub.live(null), false);
});

test('an opener registered for a kind opens its links, and unregistering gives the kind back', async () => {
  const { context, toasts } = setup();
  const seen = [];
  const off = CallGitHub.register('blob', (link, given) => seen.push({ link, given }));

  const result = await CallGitHub.open('https://github.com/ocs-demo/comm-and-cap/blob/main/src/Login.java#L40-L10', context);

  assert.equal(result.opened, true);
  assert.equal(seen[0].link.startLine, 10);
  assert.equal(seen[0].link.endLine, 40);
  assert.equal(seen[0].given, context);
  assert.deepEqual(toasts.shown, []);
  off();
  assert.equal((await CallGitHub.open('https://github.com/ocs-demo/comm-and-cap/blob/main/src/Login.java', context)).opened, false);
  assert.equal(seen.length, 1);
});

test('an older panel letting go never takes a newer panel’s opener', async () => {
  const { context } = setup();
  const calls = [];
  const first = CallGitHub.register('pull', () => calls.push('first'));
  const second = CallGitHub.register('pull', () => calls.push('second'));
  first();
  await CallGitHub.open('https://github.com/ocs-demo/comm-and-cap/pull/7/files', context);
  second();
  assert.deepEqual(calls, ['second']);
  assert.throws(() => CallGitHub.register('commit', () => {}), TypeError);
  assert.throws(() => CallGitHub.register('blob', 'not a function'), TypeError);
});

test('a link nobody opens shows one toast with Open on GitHub, which opens the link GitHub would', async () => {
  const { context, toasts, opened } = setup();

  const result = await CallGitHub.open('https://www.github.com/ocs-demo/comm-and-cap/pull/7/commits', context);

  assert.deepEqual([result.opened, result.reason], [false, 'GITHUB_NO_OPENER']);
  assert.equal(toasts.shown.length, 1);
  assert.equal(toasts.shown[0].text, 'This call can’t open that link here. Open it on GitHub instead.');
  assert.equal(toasts.shown[0].tone, 'warn');
  assert.equal(toasts.shown[0].action.label, 'Open on GitHub');
  toasts.shown[0].action.run();
  assert.deepEqual(opened, ['https://github.com/ocs-demo/comm-and-cap/pull/7']);
});

test('a link OCS refuses says so and opens nothing', async () => {
  const { context, toasts, opened } = setup();
  for (const url of ['https://evil.example/github.com/ocs-demo/nova', 'javascript:alert(1)', 'https://github.com/ocs-demo/nova.git']) {
    const result = await CallGitHub.open(url, context);
    assert.deepEqual([result.opened, result.reason, result.link], [false, 'GITHUB_LINK_NOT_ALLOWED', null], url);
  }
  assert.equal(toasts.shown.length, 3);
  assert.ok(toasts.shown.every((toast) => toast.action === null));
  assert.equal(toasts.shown[0].text, 'That isn’t a GitHub link OCS can open here. Paste a link to a file, a pull request or a repo on github.com.');
  assert.deepEqual(opened, []);
});

test('an opener that fails says why, and still offers Open on GitHub', async () => {
  const { context, toasts, opened, warnings } = setup();
  const busy = new CallGitHubError({ status: 503, reason: 'GITHUB_BUSY', text: 'GitHub’s hourly limit for this server is used up.', tone: 'warn' });
  const offRepo = CallGitHub.register('repo', async () => { throw busy; });
  const offPages = CallGitHub.register('pages', () => { throw new Error('the frame would not load'); });

  const refused = await CallGitHub.open('https://github.com/ocs-demo/nova', context);
  const broken = await CallGitHub.open('https://ocs-demo.github.io/comm-and-cap/', context);
  offRepo();
  offPages();

  assert.deepEqual([refused.opened, refused.reason], [false, 'GITHUB_BUSY']);
  assert.equal(toasts.shown[0].text, busy.text);
  assert.deepEqual([broken.opened, broken.reason], [false, 'GITHUB_NO_OPENER']);
  assert.equal(toasts.shown[1].text, 'This call can’t open that link here. Open it on GitHub instead.');
  assert.equal(warnings.length, 1, 'a failing opener is logged, not hidden');
  toasts.shown.forEach((toast) => toast.action.run());
  assert.deepEqual(opened, ['https://github.com/ocs-demo/nova', 'https://ocs-demo.github.io/comm-and-cap/']);
});

test('without a toast region or Messages’ parser, open still answers and shows nothing', async () => {
  const { context } = setup();
  const bare = { ...context, toasts: null, records: null };
  assert.deepEqual(await CallGitHub.open('https://github.com/ocs-demo/nova', bare), { opened: false, reason: 'GITHUB_LINK_NOT_ALLOWED', link: null });
});

test('every GitHub reason file has its code, a tone, one line and at most the Open on GitHub action', () => {
  for (const code of GITHUB_REASONS) {
    const reason = registry.reason(code);
    assert.ok(reason, code);
    assert.equal(reason.code, code);
    assert.ok(['warn', 'bad'].includes(reason.tone), code);
    assert.ok(typeof reason.text === 'string' && !reason.text.includes('\n') && /[.]$/.test(reason.text), code);
    assert.deepEqual([...reason.text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).filter((key) => !['time', 'asOf'].includes(key)), [], code);
    if (reason.action) assert.deepEqual(reason.action, { id: 'open-on-github', label: 'Open on GitHub' }, code);
  }
});
