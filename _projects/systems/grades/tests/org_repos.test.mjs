// The Analytics Dashboard's Open-Coding-Society Repositories card (js/analytics/org-repos.js):
// GitHub's paged list, its hour-long copy and the shared rate limit, and the student's commits per repository.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { loadOrgRepos, repoActivity, repoRowsHtml, repoStatusText } from '../js/analytics/org-repos.js';

function memoryStorage() {
    const store = new Map();
    return {
        store,
        getItem: (key) => store.get(key) ?? null,
        setItem: (key, value) => store.set(key, String(value)),
        removeItem: (key) => store.delete(key),
    };
}

const NOW = Date.parse('2026-12-18T17:00:00Z');
const repo = (name, extra = {}) => ({
    name, full_name: `Open-Coding-Society/${name}`, html_url: `https://github.com/Open-Coding-Society/${name}`,
    description: '', fork: false, archived: false, size: 10, pushed_at: '2026-12-17T00:00:00Z', ...extra,
});
const names = (count, start = 0) => Array.from({ length: count }, (_, i) => repo(`repo-${String(start + i).padStart(3, '0')}`));
const next = (page) => `<https://api.github.com/organizations/1/repos?per_page=100&page=${page}>; rel="next"`;

// fetchPage that answers from a list of pages and records what was asked.
function pages(answers) {
    const asked = [];
    return {
        asked,
        fetchPage: async (org, page) => {
            asked.push([org, page]);
            const answer = answers[page - 1];
            if (answer instanceof Error) throw answer;
            return answer;
        },
    };
}

test('every page is read by following the Link header, and repositories are listed once', async () => {
    const storage = memoryStorage();
    const { asked, fetchPage } = pages([
        { status: 200, body: names(100), headers: { link: next(2) } },
        { status: 200, body: [...names(64, 100), repo('repo-000')], headers: { link: null } },
    ]);
    const loaded = await loadOrgRepos({ fetchPage, storage, now: () => NOW });
    assert.equal(loaded.source, 'github');
    assert.equal(loaded.repos.length, 164);
    assert.deepEqual(asked, [['Open-Coding-Society', 1], ['Open-Coding-Society', 2]]);
});

test('without a Link header a full page means there is another', async () => {
    const { asked, fetchPage } = pages([
        { status: 200, body: names(100), headers: {} },
        { status: 200, body: names(3, 100), headers: {} },
    ]);
    const loaded = await loadOrgRepos({ fetchPage, storage: null, now: () => NOW });
    assert.equal(loaded.repos.length, 103);
    assert.equal(asked.length, 2);
});

test('the list is kept an hour, then asked for again', async () => {
    const storage = memoryStorage();
    const clock = { now: NOW };
    const { asked, fetchPage } = pages([{ status: 200, body: names(5), headers: {} }]);
    await loadOrgRepos({ fetchPage, storage, now: () => clock.now });
    clock.now += 59 * 60000;
    const kept = await loadOrgRepos({ fetchPage, storage, now: () => clock.now });
    assert.equal(kept.source, 'cache');
    assert.equal(kept.repos.length, 5);
    assert.equal(asked.length, 1);
    clock.now += 2 * 60000;
    await loadOrgRepos({ fetchPage, storage, now: () => clock.now });
    assert.equal(asked.length, 2);
});

test("GitHub's rate limit is saved for the site, and an older copy is shown with the reason", async () => {
    const storage = memoryStorage();
    storage.setItem('ocs-grades:org-repos:Open-Coding-Society', JSON.stringify({ at: NOW - 3 * 3600000, repos: names(64) }));
    const reset = Math.floor(NOW / 1000) + 1800;
    const { fetchPage } = pages([{ status: 403, body: { message: 'API rate limit exceeded' }, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) } }]);
    const loaded = await loadOrgRepos({ fetchPage, storage, now: () => NOW });
    assert.equal(loaded.source, 'stale');
    assert.equal(loaded.problem, 'limited');
    assert.equal(loaded.repos.length, 64);
    assert.equal(storage.getItem('ocs-github:limited-until'), String(reset * 1000));

    // While the limit lasts GitHub isn't asked at all (Messages' GitHub cards share the key).
    const again = pages([]);
    await loadOrgRepos({ fetchPage: again.fetchPage, storage, now: () => NOW + 60000 });
    assert.equal(again.asked.length, 0);
    const text = repoStatusText(loaded, repoActivity(loaded.repos, [], 'Open-Coding-Society'), { details_of_commits: [] });
    assert.match(text, /^64 Open-Coding-Society repositories/);
    assert.match(text, /hourly limit for this network is used up until .*so this is the list saved at/);
});

test("with no copy, Flask's proxy is used, and a list of exactly 30 is said to be partial", async () => {
    const { fetchPage } = pages([{ status: 429, body: null, headers: { 'retry-after': '60' } }]);
    const loaded = await loadOrgRepos({ fetchPage, storage: memoryStorage(), now: () => NOW, fallback: async () => names(30) });
    assert.equal(loaded.source, 'backend');
    assert.equal(loaded.partial, true);
    assert.equal(loaded.limitedUntil, NOW + 60000);
    assert.match(repoStatusText(loaded, repoActivity(loaded.repos, null), null), /backend's list, which stops at 30/);
});

test('with nothing to show, the card says why instead of staying blank', async () => {
    const { fetchPage } = pages([new TypeError('Failed to fetch')]);
    const loaded = await loadOrgRepos({ fetchPage, storage: memoryStorage(), now: () => NOW, fallback: async () => { throw new Error('401'); } });
    assert.equal(loaded.repos, null);
    assert.equal(repoStatusText(loaded, null, undefined), "Couldn't list the Open-Coding-Society repositories: GitHub couldn't be reached. Reload the page to try again.");

    const server = pages([{ status: 502, body: { message: 'Bad Gateway' }, headers: {} }]);
    const failed = await loadOrgRepos({ fetchPage: server.fetchPage, storage: null, now: () => NOW });
    assert.match(repoStatusText(failed, null, undefined), /GitHub answered 502/);
});

test("each repository gets the student's commits; forks, archived and empty ones stay listed", () => {
    const repos = [repo('pages'), repo('ocs_frontend', { fork: true }), repo('old', { archived: true }), repo('blank', { size: 0 }), repo('Zeta')];
    const commits = [
        { repository: 'Open-Coding-Society/pages', url: 'u1', additions: 5, deletions: 1 },
        { repository: 'open-coding-society/PAGES', url: 'u2', additions: 2, deletions: 0 },
        { repository: 'Open-Coding-Society/pages', url: 'u1', additions: 5, deletions: 1 }, // the same commit twice
        { repository: 'Open-Coding-Society/ocs_frontend', url: 'u3', additions: 1, deletions: 1 },
        { repository: 'Open-Coding-Society/secret', url: 'u4', additions: 1, deletions: 0 }, // private: not in the public list
        { repository: 'someone/own-repo', url: 'u5', additions: 9, deletions: 9 },
        { repository: 'someone/other', url: 'u6' },
    ];
    const activity = repoActivity(repos, commits);
    assert.deepEqual(activity.rows.map((row) => [row.name, row.commits]),
        [['pages', 2], ['ocs_frontend', 1], ['secret', 1], ['blank', 0], ['old', 0], ['Zeta', 0]]);
    assert.deepEqual(activity.rows[0], {
        name: 'pages', fullName: 'Open-Coding-Society/pages', url: 'https://github.com/Open-Coding-Society/pages', description: '',
        fork: false, archived: false, empty: false, pushedAt: '2026-12-17T00:00:00Z', unlisted: false, commits: 2, additions: 7, deletions: 1,
    });
    assert.equal(activity.rows[2].unlisted, true);
    assert.equal(activity.reposWithCommits, 3);
    assert.deepEqual(activity.outside, { commits: 2, repos: 2 });

    const html = repoRowsHtml(activity.rows);
    assert.match(html, /ocs_frontend<\/a> <span class="ocs__badge ocs__analytics-repo-badge">fork<\/span>/);
    assert.match(html, />archived</);
    assert.match(html, />empty</);
    assert.match(html, />private</);
    assert.match(repoStatusText({ repos, source: 'github' }, activity, { details_of_commits: commits }),
        /^6 Open-Coding-Society repositories · your commits this trimester are in 3\. 2 more commits are in 2 repositories outside Open-Coding-Society\.$/);
});

test('while commits load or when they fail, counts show a dash and the status says so', () => {
    const activity = repoActivity([repo('pages')], null);
    assert.equal(activity.rows[0].commits, null);
    assert.match(repoRowsHtml(activity.rows), /<td class="ocs__analytics-num">–<\/td>/);
    assert.match(repoStatusText({ repos: [repo('pages')], source: 'cache' }, activity, undefined), /1 Open-Coding-Society repository · loading your commits\.\.\./);
    assert.match(repoStatusText({ repos: [repo('pages')], source: 'cache' }, activity, null), /your commits are unavailable right now/);
});

test("GitHub's names and descriptions are escaped", () => {
    const html = repoRowsHtml(repoActivity([repo('x', { description: '<img src=x onerror=alert(1)>', html_url: 'https://e/"><b>' })], []).rows);
    assert.doesNotMatch(html, /<img|<b>/);
    assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
});

test('the page has the card the script fills, and loads the module', () => {
    const page = readFileSync(new URL('../pages/analytics-dashboard.md', import.meta.url), 'utf8');
    assert.match(page, /id="org-repos-status"/);
    assert.match(page, /id="org-repos-body"/);
    assert.match(page, /assets\/js\/projects\/grades\/analytics\/org-repos\.js/);
    assert.match(page, /loadOrgRepoTable\(commitsLoaded\)/);
});
