// Every Open-Coding-Society repository on the Analytics Dashboard's GitHub section
// (/analytics-dashboard#github), with the signed-in student's commits in each.
//
// The repositories are listed by GitHub's public API, read from the browser without a token:
// GET /orgs/Open-Coding-Society/repos, 100 a page, following GitHub's Link header, so a new
// repository shows up without a code change. Forks, archived and empty repositories are listed
// too, each with a badge. GitHub allows 60 signed-out requests an hour per network (a school is
// one network), so the list is kept an hour in localStorage, and GitHub's rate limit is shared
// with Messages' GitHubSource through the same `ocs-github:limited-until` key: while it is used
// up nothing is asked, and an older copy of the list, or Flask's GitHub proxy
// (/api/analytics/github/org/<org>/repos, signed in), is shown with a note saying so.
//
// The commit counts come from Flask's /api/analytics/github/user/commits, which the page already
// reads: its details_of_commits name each commit's "owner/repo".

export const OCS_ORG = 'Open-Coding-Society';

const PER_PAGE = 100;
const MAX_PAGES = 10; // 1,000 repositories: a stop in case GitHub keeps answering "next"
const CACHE_MINUTES = 60;
const CACHE_PREFIX = 'ocs-grades:org-repos:';
// Messages' GitHubSource (assets/js/projects/messages/github-source.js) keeps the same key.
const LIMIT_KEY = 'ocs-github:limited-until';
// GitHub answers 30 repositories when no per_page is given, as Flask's proxy asks today.
const GITHUB_DEFAULT_PAGE = 30;

// GitHub says it hit a limit in its rate-limit headers, which its CORS exposes, and in the body.
const isLimit = (answer) => answer.status === 429 || (answer.status === 403 && (answer.headers?.['x-ratelimit-remaining'] === '0'
    || answer.headers?.['retry-after'] || /rate limit/i.test(answer.body?.message || '')));

/**
 * One page of an organization's repositories from GitHub's API, signed out.
 * @param {string} org like "Open-Coding-Society"
 * @param {number} page from 1
 * @returns {Promise<{status: number, body: object|null, headers: object}>}
 */
export async function fetchRepoPage(org, page) {
    const url = `https://api.github.com/orgs/${encodeURIComponent(org)}/repos?per_page=${PER_PAGE}&page=${page}&sort=full_name`;
    const response = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } });
    let body = null;
    try {
        body = await response.json();
    } catch {
        body = null;
    }
    const header = (name) => response.headers.get(name);
    return {
        status: response.status,
        body,
        headers: {
            link: header('link'),
            'x-ratelimit-remaining': header('x-ratelimit-remaining'),
            'x-ratelimit-reset': header('x-ratelimit-reset'),
            'retry-after': header('retry-after'),
        },
    };
}

/** The browser's localStorage, or null where it can't be used (a private window, storage turned off). */
export function browserStorage() {
    try {
        return globalThis.localStorage ?? null;
    } catch {
        return null;
    }
}

// The fields the table uses, so the hour's copy stays small in the site's shared localStorage.
function slim(repo) {
    return {
        name: repo.name,
        full_name: repo.full_name,
        html_url: repo.html_url,
        description: repo.description || '',
        fork: Boolean(repo.fork),
        archived: Boolean(repo.archived),
        size: Number(repo.size) || 0,
        pushed_at: repo.pushed_at || null,
    };
}

function read(storage, key) {
    try {
        return storage?.getItem(key) ?? null;
    } catch {
        return null;
    }
}

function write(storage, key, value) {
    try {
        storage?.setItem(key, value);
    } catch {
        // Without storage the list is this page's only.
    }
}

// A secondary limit says how long to wait in Retry-After; the hourly one says when it resets.
function limitUntil(headers, now) {
    const retryAfter = Number(headers?.['retry-after']);
    const reset = Number(headers?.['x-ratelimit-reset']) * 1000;
    return retryAfter > 0 ? now + retryAfter * 1000 : reset > now ? reset : now + 15 * 60000;
}

/**
 * Every repository of an organization: from this browser's copy (an hour old at most), else from
 * GitHub page by page, else an older copy, else the fallback (Flask's proxy).
 * @param {object} [options]
 * @param {string} [options.org]
 * @param {Function} [options.fetchPage] fetchPage(org, page) → { status, body, headers }
 * @param {Function|null} [options.fallback] () → Promise of GitHub's repository list
 * @param {Storage|null} [options.storage]
 * @param {Function} [options.now] the time in milliseconds
 * @returns {Promise<{repos: object[]|null, source: string, savedAt?: number, partial?: boolean,
 *   problem?: string, limitedUntil?: number}>} source is "cache", "github", "stale", "backend" or
 *   "none"; problem is "limited", "failed" or GitHub's HTTP status when GitHub wasn't read
 */
export async function loadOrgRepos({
    org = OCS_ORG,
    fetchPage = fetchRepoPage,
    fallback = null,
    storage = browserStorage(),
    now = Date.now,
} = {}) {
    const key = CACHE_PREFIX + org;
    let kept = null;
    try {
        kept = JSON.parse(read(storage, key) || 'null');
    } catch {
        kept = null; // a damaged copy is asked for again
    }
    if (!Array.isArray(kept?.repos)) kept = null;
    if (kept && now() - kept.at < CACHE_MINUTES * 60000) return { repos: kept.repos, source: 'cache', savedAt: kept.at };

    let problem = null;
    let limitedUntil = Number(read(storage, LIMIT_KEY) || 0);
    if (limitedUntil > now()) {
        problem = 'limited';
    } else {
        const repos = new Map();
        for (let page = 1; page <= MAX_PAGES; page += 1) {
            let answer;
            try {
                answer = await fetchPage(org, page);
            } catch {
                problem = 'failed';
                break;
            }
            if (isLimit(answer)) {
                limitedUntil = limitUntil(answer.headers, now());
                write(storage, LIMIT_KEY, String(limitedUntil));
                problem = 'limited';
                break;
            }
            if (answer.status !== 200 || !Array.isArray(answer.body)) {
                problem = answer.status === 200 ? 'failed' : answer.status;
                break;
            }
            answer.body.forEach((repo) => repos.set(repo.full_name, slim(repo)));
            const link = answer.headers?.link;
            const hasNext = link ? /rel="next"/.test(link) : answer.body.length === PER_PAGE;
            if (!hasNext) break;
        }
        if (!problem) {
            const list = [...repos.values()];
            const at = now();
            write(storage, key, JSON.stringify({ at, repos: list }));
            return { repos: list, source: 'github', savedAt: at };
        }
    }

    const missed = { problem, ...(problem === 'limited' ? { limitedUntil } : {}) };
    if (kept) return { repos: kept.repos, source: 'stale', savedAt: kept.at, ...missed };
    if (fallback) {
        try {
            const list = await fallback();
            if (Array.isArray(list) && list.length) {
                return { repos: list.map(slim), source: 'backend', partial: list.length === GITHUB_DEFAULT_PAGE, ...missed };
            }
        } catch {
            // The backend couldn't list them either: the message below says GitHub's reason.
        }
    }
    return { repos: null, source: 'none', ...missed };
}

/**
 * The table's rows: every listed repository with this student's commits in it, plus any
 * repository of the organization the student committed to that the list doesn't have (a
 * private one, which a signed-out list can't see). A commit counts once per repository.
 * @param {object[]} repos from loadOrgRepos
 * @param {object[]|null} commits Flask's details_of_commits; null when they couldn't be read
 * @param {string} [org]
 * @returns {{rows: object[], reposWithCommits: number, outside: {commits: number, repos: number}}}
 *   rows are sorted by commits, most first, then by name; commits is null when unknown
 */
export function repoActivity(repos, commits, org = OCS_ORG) {
    const prefix = `${org.toLowerCase()}/`;
    const rows = new Map();
    (repos || []).forEach((repo) => {
        const fullName = repo.full_name || `${org}/${repo.name}`;
        rows.set(fullName.toLowerCase(), {
            name: repo.name,
            fullName,
            url: repo.html_url || `https://github.com/${fullName}`,
            description: repo.description || '',
            fork: Boolean(repo.fork),
            archived: Boolean(repo.archived),
            empty: !repo.size,
            pushedAt: repo.pushed_at || null,
            unlisted: false,
            commits: commits ? 0 : null,
            additions: 0,
            deletions: 0,
        });
    });

    const seen = new Set();
    const outsideRepos = new Set();
    let outsideCommits = 0;
    (commits || []).forEach((commit) => {
        const fullName = String(commit.repository || '');
        const lower = fullName.toLowerCase();
        if (!lower.startsWith(prefix)) {
            outsideCommits += 1;
            outsideRepos.add(lower);
            return;
        }
        const id = `${lower} ${commit.url || `${commit.date} ${commit.message}`}`;
        if (seen.has(id)) return;
        seen.add(id);
        if (!rows.has(lower)) {
            rows.set(lower, {
                name: fullName.slice(prefix.length), fullName, url: `https://github.com/${fullName}`, description: '',
                fork: false, archived: false, empty: false, pushedAt: null, unlisted: true, commits: 0, additions: 0, deletions: 0,
            });
        }
        const row = rows.get(lower);
        row.commits += 1;
        row.additions += Number(commit.additions) || 0;
        row.deletions += Number(commit.deletions) || 0;
    });

    const sorted = [...rows.values()].sort((a, b) => (b.commits || 0) - (a.commits || 0)
        || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    return {
        rows: sorted,
        reposWithCommits: sorted.filter((row) => row.commits > 0).length,
        outside: { commits: outsideCommits, repos: outsideRepos.size },
    };
}

/** Text made safe to put in HTML. */
export function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const timeOf = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/**
 * The line above the table: how many repositories, where the list came from, and why when it
 * isn't GitHub's current one.
 * @param {object} loaded loadOrgRepos' answer
 * @param {object|null} activity repoActivity's answer, null while there are no repositories
 * @param {object|null|undefined} commitsData Flask's commits answer; undefined while loading, null if it failed
 * @param {string} [org]
 * @returns {string}
 */
export function repoStatusText(loaded, activity, commitsData, org = OCS_ORG) {
    const why = loaded.problem === 'limited'
        ? `GitHub's hourly limit for this network is used up${loaded.limitedUntil ? ` until ${timeOf(loaded.limitedUntil)}` : ''}`
        : loaded.problem === 'failed' ? "GitHub couldn't be reached"
            : loaded.problem ? `GitHub answered ${loaded.problem}` : '';
    if (!loaded.repos) return `Couldn't list the ${org} repositories: ${why}. Reload the page to try again.`;

    const parts = [`${activity.rows.length} ${org} repositor${activity.rows.length === 1 ? 'y' : 'ies'}`];
    if (commitsData === undefined) parts.push('loading your commits...');
    else if (commitsData === null) parts.push('your commits are unavailable right now');
    else parts.push(`your commits this trimester are in ${activity.reposWithCommits}`);
    let text = parts.join(' · ') + '.';
    if (loaded.source === 'stale') text += ` ${why}, so this is the list saved at ${timeOf(loaded.savedAt)}.`;
    if (loaded.source === 'backend') {
        text += ` ${why}, so this is the backend's list${loaded.partial ? `, which stops at ${GITHUB_DEFAULT_PAGE} and may be missing some` : ''}.`;
    }
    if (activity.outside.commits) {
        text += ` ${activity.outside.commits} more commit${activity.outside.commits === 1 ? ' is' : 's are'} in ${activity.outside.repos} repositor${activity.outside.repos === 1 ? 'y' : 'ies'} outside ${org}.`;
    }
    return text;
}

function badge(text) {
    return ` <span class="ocs__badge ocs__analytics-repo-badge">${text}</span>`;
}

/**
 * The table body's rows as HTML. Names and descriptions are escaped: they are GitHub text.
 * @param {object[]} rows repoActivity's rows
 * @returns {string}
 */
export function repoRowsHtml(rows) {
    return rows.map((row) => {
        const badges = (row.fork ? badge('fork') : '') + (row.archived ? badge('archived') : '')
            + (row.empty ? badge('empty') : '') + (row.unlisted ? badge('private') : '');
        const commits = row.commits === null ? '–' : row.commits;
        const lines = row.commits ? `<span class="ocs__analytics-plus">+${row.additions}</span> / <span class="ocs__analytics-minus">-${row.deletions}</span>` : '';
        const pushed = row.pushedAt ? new Date(row.pushedAt).toLocaleDateString() : '';
        return `<tr>
            <td><a href="${escapeHtml(row.url)}" target="_blank" rel="noopener">${escapeHtml(row.name)}</a>${badges}${row.description ? `<div class="ocs__analytics-fineprint">${escapeHtml(row.description)}</div>` : ''}</td>
            <td class="ocs__analytics-num">${commits}</td>
            <td class="ocs__analytics-num">${lines}</td>
            <td>${escapeHtml(pushed)}</td>
        </tr>`;
    }).join('');
}
