// What the tests of changes that go wrong share: a server that loses its answers or lets a change wait, and the way a
// teacher leaves a dialog.
import { rememberingBackend, refusal, rest, words } from './class-page.mjs';
import { document, fakeEvent } from './helpers.mjs';

export const NO_ANSWER = refusal(0, 'No answer');
export const LEARNERS = '/api/vr/classes/1/learners';
export const sent = (page, method) => page.changes().filter((call) => call.startsWith(method)).length;
export const reason = (page) => page.dialog().querySelector('[role="alert"]').textContent;
export const { cancel } = words.editing;

/**
 * A server that does what it is asked, but loses the answers to `method`: `lost` is what comes instead, once for each.
 * `offline(path)` says which requests to read something it doesn't answer then.
 */
export function losing(method, lost, { offline = () => false, works = rememberingBackend() } = {}) {
  const left = [...lost];
  return async (asked, path, body) => {
    if (asked === 'GET' && offline(path)) return NO_ANSWER;
    const answer = await works(asked, path, body);
    return asked === method && left.length ? left.shift() : answer;
  };
}

/** A server whose changes wait until the test lets them go on, one by one. */
export function waiting(works = rememberingBackend()) {
  const held = [];
  const answer = (method, path, body) => (method === 'GET' ? works(method, path, body)
    : new Promise((resolve) => { held.push((instead) => resolve(instead ?? works(method, path, body))); }));
  return { answer, held, next: async (instead) => { held.shift()(instead); await rest(12); } };
}

export const openRemove = async (page, ...uids) => {
  await page.press(words.classes.remove);
  if (uids.length) uids.forEach((uid) => page.choose(uid));
  else await page.press('Select all that match', { within: page.dialog() });
};
/** Remove, and yes to the question that names who. */
export const remove = async (page, options) => {
  await page.submit();
  if (page.has(words.classes.remove_save)) await page.press(words.classes.remove_save, { within: page.dialog(), ...options });
};

/** The ways to leave a dialog. */
export const ways = {
  Cancel: (page) => page.press(cancel, { within: page.dialog() }),
  Escape: async (page) => { page.dialog().dispatchEvent(fakeEvent('keydown', { key: 'Escape' })); await rest(12); },
};

/** The teacher comes back to the page, which then asks again for what it shows. */
export const comesBack = async () => { document.dispatchEvent({ type: 'visibilitychange' }); await rest(12); };
