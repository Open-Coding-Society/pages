// js/ocsvr-backend.js, and the two OCS VR tools that use it, run from their posts: they go by the OCS account and have no form.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fakeEvent, installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { createVrBackend } from '../js/ocsvr-backend.js';

const ANA = { uid: 'ana b/2', name: 'Ana', uid_taken: false };
const fetchOptions = { method: 'GET', credentials: 'include', headers: { 'Content-Type': 'application/json' } };
const reply = (status, body) => ({ ok: status < 400, status, json: async () => (body === undefined ? JSON.parse('<') : body) });
const rest = async () => { for (let turn = 0; turn < 8; turn += 1) await settle(); };

const POSTS = {
  builds: ['2026-12-04-ocsvr-pc-builder.md', {
    '/api/pcbuild/parts': { types: ['cpu'], parts: [{ id: 'c1', type: 'cpu', name: 'A CPU' }] },
    '/api/pcbuild': [{ id: 1, name: 'My first PC', score: 90, compatible: true, parts: ['c1'], created_at: '2026-12-05' }],
    '/api/pcbuild/check': { score: 90, compatible: true, problems: [], watts_needed: 300 },
  }, '/api/pcbuild'],
  searches: ['2026-12-08-ocsvr-route-finder.md', {
    '/api/route/networks': { networks: [{ id: 'home', name: 'Home', about: '', links: [], devices: [{ id: 'pc', name: 'PC', x: 0, y: 0 }, { id: 'tv', name: 'TV', x: 9, y: 9 }] }] },
    '/api/route': [{ id: 1, network: 'home', start: 'pc', goal: 'tv', broken: [], found: true, route: ['pc', 'tv'], created_at: '2026-12-05' }],
    '/api/route/find': { found: true, route: ['pc', 'tv'], start: 'pc', goal: 'tv' },
  }, '/api/route'],
};

/** Runs a post's own script on a page that has every element it asks for. `answer(path, method)` can answer first. */
async function open(saved, answer = () => undefined) {
  const [file, routes] = POSTS[saved];
  const { document } = installFakeDom();
  document.createElementNS = (_space, tag) => document.createElement(tag);
  document.querySelectorAll = (selector) => { // "#id tag"
    const [id, tag] = selector.slice(1).split(' ');
    return elements.get(id).querySelectorAll(tag);
  };
  const source = readFileSync(new URL(`../posts/2026-2027/${file}`, import.meta.url), 'utf8');
  const elements = new Map([...source.matchAll(/<(\w+)[^>]*? id="([\w-]+)"([^>]*)>/g)].map(([, tag, id, more]) => {
    const element = document.createElement(tag);
    element.id = id;
    element.hidden = /\bhidden\b/.test(more);
    document.body.append(element);
    if (tag === 'select') { // a browser chooses the first option by itself
      const fill = element.replaceChildren.bind(element);
      element.replaceChildren = (...options) => { fill(...options); element.value = options[0]?.value ?? ''; };
    }
    if (id === 'rf-broken') element.querySelectorAll = () => []; // no cable is broken
    return [id, element];
  }));
  document.getElementById = (id) => elements.get(id) ?? null;
  const calls = [];
  const fetch = async (url, options) => {
    const path = url.replace('https://vr-backend.opencodingsociety.com', '');
    calls.push({ path, method: options.method, headers: options.headers, credentials: options.credentials });
    const said = answer(path, options.method);
    if (said) return said;
    return path === '/api/id' ? reply(200, ANA) : reply(options.method === 'POST' ? 201 : 200, routes[path] ?? {});
  };
  const script = /<script type="module">([\s\S]*?)<\/script>/.exec(source)[1].replace(/^\s*import .*$/gm, '');
  const names = { baseurl: '/preview', fetchOptions, createVrBackend: (options) => createVrBackend({ ...options, fetch, hostname: 'pages.example' }) };
  new Function(...Object.keys(names), 'window', script)(...Object.values(names), { matchMedia: () => ({ matches: true }) });
  await rest();
  const seen = () => [...elements.values()].filter(({ hidden }) => !hidden).map(({ textContent }) => textContent).join(' ');
  const links = () => document.body.querySelectorAll('a').filter((link) => !link.parentNode.hidden && !link.closest('[hidden]')).map((link) => link.getAttribute('href') ?? link.href);
  const send = async () => { document.body.querySelector('form').dispatchEvent(fakeEvent('submit')); await rest(); };
  return { calls, seen, links, send, document };
}

for (const saved of Object.keys(POSTS)) {
  const [file, routes, list] = POSTS[saved];
  const text = saved === 'builds' ? 'My first PC' : 'PC → TV';

  test(`${file}: signed in to OCS, it opens with their own ${saved} and nothing to type`, async () => {
    const page = await open(saved);
    assert.ok(page.seen().includes(text));
    assert.deepEqual(page.links(), []);
    assert.equal(page.document.body.querySelectorAll('input').filter(({ type }) => type === 'password').length, 0);
    assert.equal(page.calls[0].path, '/api/id');
    assert.equal(page.calls[0].headers['X-VR-Person'], undefined);
    await page.send();
    const later = page.calls.slice(1);
    assert.ok(later.some(({ method, path }) => method === 'POST' && routes[path]));
    for (const { headers, credentials } of page.calls) assert.deepEqual([headers['X-OCS-Account'], credentials], ['1', 'include']);
    for (const { headers } of later) assert.equal(headers['X-VR-Person'], 'ana%20b%2F2');
    assert.doesNotMatch(page.seen(), /Admin/);
  });

  test(`${file}: not signed in, one sentence and one link to /login, and nothing else is asked`, async () => {
    const page = await open(saved, () => reply(401, { message: 'No' }));
    assert.deepEqual(page.links(), ['/preview/login']);
    assert.match(page.seen(), new RegExp(`Log in to OCS to use .* and see your saved ${saved}\\.`));
    assert.deepEqual(page.calls.map(({ path }) => path), ['/api/id']);
  });

  test(`${file}: refused says the server's reason, and no answer isn't called signed out`, async () => {
    const refused = await open(saved, () => reply(403, { message: 'Switched off. Ask your teacher.' }));
    assert.ok(refused.seen().includes('Switched off. Ask your teacher.'));
    for (const answer of [() => reply(503, { message: 'Later' }), () => reply(200, {}), () => reply(502), () => { throw new TypeError('offline'); }]) {
      const page = await open(saved, answer);
      assert.match(page.seen(), /can't check your OCS sign-in/);
      assert.deepEqual(page.links(), []);
    }
    assert.deepEqual(refused.links(), []);
  });

  test(`${file}: only somebody whose user ID was taken reads that older ${saved} can be joined`, async () => {
    const page = await open(saved, (path) => (path === '/api/id' ? reply(200, { ...ANA, uid_taken: true }) : undefined));
    assert.match(page.seen(), new RegExp(`${saved} here before\\? An Admin of OCS VR can join them`));
    assert.ok(page.seen().includes(text));
  });

  test(`${file}: signed out, or somebody else, in the middle: the last person's ${saved} go`, async () => {
    for (const [status, body, said] of [[401, {}, /Log in to OCS/], [409, { changed_person: true }, /Somebody else is signed in/]]) {
      let isOver = false;
      const page = await open(saved, () => (isOver ? reply(status, body) : undefined));
      assert.ok(page.seen().includes(text));
      isOver = true;
      await page.send();
      assert.match(page.seen(), said);
      assert.ok(!page.seen().includes(text), `${list} is empty`);
      assert.equal(page.links().length, status === 401 ? 1 : 0);
    }
  });
}

test('on localhost it asks vr-backend beside OCS Flask, as the OCS VR page does', () => {
  const asked = [];
  for (const hostname of ['localhost', '127.0.0.1', 'pages.opencodingsociety.com']) {
    createVrBackend({ fetchOptions, hostname, fetch: async (url) => { asked.push(url); return reply(200, {}); } }).request('/api/id');
  }
  assert.deepEqual(asked, ['http://localhost:8650/api/id', 'http://localhost:8650/api/id', 'https://vr-backend.opencodingsociety.com/api/id']);
});

test('a page that Back brings back is emptied, and loaded again', () => {
  const { document } = installFakeDom();
  const kept = globalThis.window;
  const heard = {};
  let cleared = 0;
  let loaded = 0;
  globalThis.window = {
    addEventListener: (name, listener) => { heard[name] = listener; },
    location: { hostname: 'localhost', reload: () => { loaded += 1; } },
  };
  try {
    createVrBackend({
      fetchOptions, baseurl: '', container: document.createElement('div'), tool: 'the tool', saved: 'builds', clear: () => { cleared += 1; },
    });
    heard.pageshow({ persisted: false });
    assert.deepEqual([cleared, loaded], [0, 0]);
    heard.pageshow({ persisted: true });
    assert.deepEqual([cleared, loaded], [1, 1]);
  } finally {
    globalThis.window = kept;
  }
});
