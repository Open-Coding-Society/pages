// What the room TV tests share: a clock with timers a test moves by hand, a storage like
// localStorage, Spring's TV routes answered from a script, the vendored QR encoder and a motion kit
// that records what it is asked to do. Nothing here ships.
import { readFileSync } from 'node:fs';

import { settle } from '../../messages/tests/fake-dom.mjs';
import { Poller } from '../../../../assets/js/motion/poller.js';
import { answer } from './helpers.mjs';

/** Timers on a clock that only moves when the test says: setTimeout, clearTimeout, now, advance(ms). */
export function clockTimers(start = Date.parse('2026-12-16T21:00:00Z')) {
  let now = start;
  let next = 0;
  const pending = new Map();
  const timers = {
    setTimeout: (fn, ms = 0) => { next += 1; pending.set(next, { fn, at: now + Math.max(0, Number(ms) || 0) }); return next; },
    clearTimeout: (id) => { pending.delete(id); },
    setInterval: (fn, ms) => {
      const id = timers.setTimeout(function again() { fn(); pending.set(id, { fn: again, at: now + ms }); }, ms);
      return id;
    },
    clearInterval: (id) => { pending.delete(id); },
    now: () => now,
    pending,
    /** Runs every timer due within ms, in time order, letting promises settle between them. */
    async advance(ms) {
      const end = now + ms;
      for (;;) {
        // eslint-disable-next-line no-await-in-loop -- each timer's promises settle before the next one
        await settle();
        const due = [...pending.entries()].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at || a[0] - b[0]);
        if (!due.length) break;
        const [id, timer] = due[0];
        pending.delete(id);
        now = Math.max(now, timer.at);
        timer.fn();
      }
      now = end;
      await settle();
      await settle();
    },
  };
  return timers;
}

/** A localStorage stand-in. */
export function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => { values.set(key, String(value)); },
    removeItem: (key) => { values.delete(key); },
    values,
  };
}

/**
 * Spring's room TV routes, scripted: state says what each answers. Every request is recorded with
 * its Authorization header, so a test can check the key only ever travels there.
 */
export function tvSpring(state = {}) {
  const tv = {
    pairing: true,
    codes: [{ code: 'K7Q4M2', deviceKey: 'device-key-1', codeExpiresAt: '2026-12-16T21:10:00Z', passPollSeconds: 2 }],
    pass: () => answer(200, { waiting: true, codeExpiresAt: '2026-12-16T21:10:00Z' }),
    feed: () => answer(200, tvFeed()),
    ...state,
  };
  let issued = 0;
  return {
    tv,
    route(method, path, call) {
      if (method === 'GET' && path === '/api/calls/settings/public') {
        return answer(200, { media: 'galene', features: { 'display.pairing-enabled': tv.pairing } });
      }
      if (method === 'POST' && path === '/api/calls/displays/codes') {
        if (typeof tv.codesAnswer === 'function') return tv.codesAnswer();
        const code = tv.codes[Math.min(issued, tv.codes.length - 1)];
        issued += 1;
        return answer(200, code);
      }
      if (method === 'POST' && path.startsWith('/api/calls/displays/pass')) return tv.pass(path, call);
      if (method === 'POST' && path === '/api/calls/displays/feed') return tv.feed();
      return answer(404, { reason: 'NO_ROUTE' });
    },
  };
}

/** A paired TV's feed as Spring sends it, with any key replaced. */
export function tvFeed(changes = {}) {
  return {
    serverTime: '2026-12-16T21:00:00Z',
    features: { 'display.pairing-enabled': true, 'display.max-shown': 4 },
    screen: { id: 7, name: 'Room 210 TV', expiresAt: '2026-12-17T00:00:00Z' },
    room: { id: 41, name: 'CSA', contextType: 'COURSE', live: false, media: 'galene' },
    display: { shown: [], max: 4, consent: 'ASK_FIRST', asking: [], destinations: ['room-tv'] },
    sections: { tv: { groupId: null, course: 'CSA', schoolTimezone: 'America/Los_Angeles', reloadAt: '2026-12-17T11:45:00Z', pollSeconds: 5, peopleCount: 0 } },
    pollAgainAt: null,
    ...changes,
  };
}

/** The vendored qrcode-generator (assets/js/vendor/qrcode.js), as the page's window.qrcode. */
export function vendoredQr() {
  const source = readFileSync(new URL('../../../../assets/js/vendor/qrcode.js', import.meta.url), 'utf8');
  // eslint-disable-next-line no-new-func -- the vendored classic script, run the way a <script> tag would
  return new Function(`${source}\nreturn qrcode;`)();
}

/** The motion kit, recording: Flap.set calls, leaves and transitions. reduced and tier can be set. */
export function recordingMotion({ reduced = false, tier = 'full' } = {}) {
  const flaps = [];
  const leaves = [];
  const transitions = [];
  const Motion = {
    reduced,
    tier,
    transition: (update, options = {}) => { transitions.push(options.types ?? []); update(); return Promise.resolve(); },
    leave: (element) => { leaves.push(element); element.remove(); return Promise.resolve(); },
    probe: () => { Motion.probed = (Motion.probed ?? 0) + 1; },
    firstFrame: () => Promise.resolve(),
  };
  const Flap = {
    set(element, text, options = {}) {
      flaps.push({ element, text: String(text), options });
      element.setAttribute('aria-label', options.label ?? String(text));
      element.textContent = String(text);
    },
  };
  const SyncedBeat = {
    offset: (serverTime, receivedAt = Date.now()) => (Number.isNaN(Date.parse(serverTime)) ? 0 : Date.parse(serverTime) - receivedAt),
    at: (startsAt, offset, fn) => { fn('on-time'); return () => {}; },
  };
  const Feedback = {
    pending: (button, label) => { button.setAttribute('data-state', 'pending'); button.disabled = true; const before = button.textContent; button.textContent = label; return () => { button.textContent = before; button.removeAttribute('data-state'); button.disabled = false; }; },
    done: (button) => { button.setAttribute('data-state', 'done'); return () => button.removeAttribute('data-state'); },
    failed: (control, { message, field } = {}) => { control.setAttribute('data-state', 'failed'); const small = control.ownerDocument.createElement('small'); small.textContent = message; control.appendChild(small); field?.setAttribute('aria-invalid', 'true'); field?.focus?.(); return () => {}; },
    nudge: (element) => { Feedback.nudged = element; return null; },
  };
  const haptics = [];
  const Haptics = { tap: () => haptics.push('tap'), success: () => haptics.push('success'), error: () => haptics.push('error') };
  const Toasts = { shown: [], show(text, options) { Toasts.shown.push({ text, options }); }, clear() {} };
  return { Motion, Flap, SyncedBeat, Feedback, Haptics, Toasts, Poller, flaps, leaves, transitions, haptics };
}
