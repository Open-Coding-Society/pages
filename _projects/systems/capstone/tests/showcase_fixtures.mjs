// Shared stand-ins for the GitHub showcase's tests (docs/github-showcase.md): its registry files read the
// way Jekyll reads them (Ruby's YAML), Spring's answers in their real shapes, and a motion kit and timers
// the tests drive.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DATA = fileURLToPath(new URL('../data/', import.meta.url));

/** A capstone data file (data/<path>.yml), parsed by Ruby's YAML as Jekyll parses it. */
export function readData(path) {
  const script = 'puts JSON.generate(YAML.load_file(File.join(ARGV[0], ARGV[1] + ".yml")))';
  return JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e', script, DATA, path], { encoding: 'utf8' }));
}

export const XSS = '<img src=x onerror="alert(1)">Split the <b>login</b> form';

export const merge = (number, title, overrides = {}) => ({
  kind: 'merge', count: 1, number, title, url: `https://github.com/ocs-demo/comm-and-cap/pull/${number}`,
  branch: null, state: null, at: '2026-12-17T18:40:00Z', ...overrides,
});
export const push = (count, branch = 'main') => ({
  kind: 'push', count, number: null, title: null, url: 'https://github.com/ocs-demo/comm-and-cap/commits/main',
  branch, state: null, at: '2026-12-17T18:41:00Z',
});
export const checks = (state, branch = 'main') => ({
  kind: 'checks', count: 1, number: null, title: null, url: null, branch, state, at: '2026-12-17T18:42:00Z',
});
export const burst = count => ({ kind: 'merge', count, number: null, title: null, url: null, branch: null, state: null, at: '2026-12-17T18:42:00Z' });

/** The room state's "ship" section, as GitHubShipWatcher.stateOf answers it. */
export const shipState = (seq, banner, events = banner ? [banner] : []) => ({ seq, holdSeconds: 6, banner, events });

/** setTimeout and clearTimeout on a clock the test moves with tick(ms). */
export function fakeTimers() {
  let now = 0;
  let nextId = 1;
  const pending = new Map();
  return {
    setTimeout(callback, ms = 0) {
      const id = nextId++;
      pending.set(id, { at: now + ms, callback });
      return id;
    },
    clearTimeout(id) { pending.delete(id); },
    tick(ms) {
      const until = now + ms;
      for (;;) {
        const due = [...pending.entries()].filter(([, timer]) => timer.at <= until).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        pending.delete(due[0]);
        now = due[1].at;
        due[1].callback();
      }
      now = until;
    },
    get now() { return now; },
    get pending() { return pending.size; },
  };
}

/**
 * The motion kit's shape, recording what it was asked: Flap.set writes the text, Motion.leave marks the
 * element and removes it, Motion.transition runs its update at once, and SoundCues plays only when on.
 */
export function showcaseMotion({ reduced = false, sounds = false } = {}) {
  const calls = { flap: [], leave: [], transition: [], played: [], pending: [], done: [], failed: [] };
  const Motion = {
    get reduced() { return reduced; },
    tier: 'full',
    leave(element, { instant = false } = {}) {
      calls.leave.push({ element, instant });
      element.setAttribute('data-leaving', '');
      element.remove();
      return Promise.resolve();
    },
    transition(update, { types = [] } = {}) {
      calls.transition.push(types);
      update();
      return Promise.resolve();
    },
    move(parent, node, before = null) { parent.insertBefore(node, before); },
  };
  const Flap = {
    set(element, text, options = {}) {
      calls.flap.push({ text: String(text), element, options });
      element.setAttribute('aria-label', options.label ?? String(text));
      element.classList.add('ocs__flap');
      element.textContent = String(text);
    },
  };
  const SoundCues = {
    get enabled() { return sounds; },
    play(name) {
      calls.played.push(name);
      return true;
    },
  };
  const Feedback = {
    pending(button, label) {
      calls.pending.push(label);
      button.disabled = true;
      return () => { button.disabled = false; };
    },
    done(button, label) { calls.done.push(label); },
    failed(field, { message } = {}) {
      calls.failed.push(message);
      return () => {};
    },
  };
  return { Motion, Flap, SoundCues, Feedback, Toasts: { show() {}, clear() {} }, calls };
}

/** A CallState-like holder for the "ship" section: set(section) tells its subscribers. */
export function shipRoomState(section = null) {
  let current = section;
  const listeners = new Set();
  return {
    section: name => (name === 'ship' ? current : null),
    get: () => ({ ship: current }),
    subscribe(name, fn) {
      if (name !== 'ship') return () => {};
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    set(next) {
      current = next;
      listeners.forEach(fn => fn(next));
    },
    get listeners() { return listeners.size; },
  };
}

/** The text a node shows, with runs of space made one. */
export const shown = node => node.textContent.replace(/\s+/g, ' ').trim();

export const JAVA = 'http://spring.test';

/**
 * A Spring the test scripts: route(method, path, body) answers [status, body] (a body of undefined is
 * none), or throws to act like a network failure. calls records each request.
 */
export function fakeSpring(route) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    const method = init.method ?? 'GET';
    const path = String(url).slice(JAVA.length);
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ method, path, body });
    const [status, data] = await route(method, path, body);
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => {
        if (data === undefined) throw new SyntaxError('no body');
        return data;
      },
    };
  };
  return { api: { javaURI: JAVA, fetchOptions: { credentials: 'include' }, fetch }, calls };
}

export const SETTINGS = (features = {}) => ({ media: 'mesh', features: { githubReady: true, githubShip: true, githubTimelapse: true, ...features } });

/** Spring's Ready answer: 4 of 6 by default, the website missing and PR #7 open 16 days. */
export const READY = (items = {}) => {
  const all = {
    readme: { ok: true, detail: {} },
    description: { ok: true, detail: {} },
    homepage: { ok: false, detail: {} },
    checks: { ok: true, detail: { state: 'passing', branch: 'main', failing: [] } },
    pushed: { ok: true, detail: { days: 2 } },
    pulls: { ok: false, detail: { count: 1, number: 7, days: 16 } },
    ...items,
  };
  const list = Object.entries(all).map(([id, item]) => ({ id, ...item }));
  return { groupId: 7, repo: 'ocs-demo/comm-and-cap', passed: list.filter(item => item.ok).length, total: 6, items: list, asOf: '2026-12-16T19:58:00Z', stale: false };
};

export const TIMELAPSE = (overrides = {}) => ({
  groupId: 7, team: 'OCS Comm and Cap', since: '2026-09-02', from: '2026-08-31',
  weeks: [{ start: '2026-08-31', commits: 4 }, { start: '2026-09-07', commits: 0 }, { start: '2026-09-14', commits: 16 }, { start: '2026-09-21', commits: 8 }],
  commits: 28, merged: 5, partial: false, asOf: '2026-12-16T19:58:00Z', stale: false, ...overrides,
});
