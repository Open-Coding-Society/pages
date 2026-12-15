// The Security card: the student's own sign-ins from Spring (GET /api/login-activity), newest
// first, and whether any failed ones are new. Opening the card marks them seen, so the navbar stops
// warning. The card stays hidden when Spring has no such route yet, so the page works before the
// Spring side is deployed.
const OUTCOMES = {
  success: { label: 'Signed in', tone: 'good' },
  failure: { label: 'Wrong password', tone: 'bad' },
  locked: { label: 'Locked out', tone: 'warn' },
};

export function describeOutcome(outcome) {
  return OUTCOMES[outcome] || { label: String(outcome), tone: 'neutral' };
}

// "Chrome on Windows" from a User-Agent: enough to tell your own computers apart. Edge and Opera
// also say Chrome, and Chrome also says Safari, so the order matters.
export function browserName(userAgent) {
  if (!userAgent) return 'Unknown browser';
  const ua = String(userAgent);
  const browser = [[/Edg\//, 'Edge'], [/OPR\//, 'Opera'], [/Firefox\//, 'Firefox'], [/Chrome\//, 'Chrome'], [/Safari\//, 'Safari']]
    .find(([pattern]) => pattern.test(ua))?.[1];
  const system = [[/iPhone|iPad/, 'iOS'], [/Android/, 'Android'], [/CrOS/, 'ChromeOS'], [/Windows/, 'Windows'], [/Mac OS X|Macintosh/, 'macOS'], [/Linux/, 'Linux']]
    .find(([pattern]) => pattern.test(ua))?.[1];
  if (browser && system) return `${browser} on ${system}`;
  return browser || system || 'Other';
}

export function formatWhen(at) {
  const date = new Date(at);
  return Number.isNaN(date.getTime()) ? String(at) : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

// What the state pill says for this many failures the student hasn't seen.
export function describeUnseen(count) {
  if (!count) return { text: 'No new failed sign-ins', tone: 'good' };
  return { text: `${count} new failed sign-in${count === 1 ? '' : 's'}`, tone: 'bad' };
}

// What the student reads after Sign out everywhere else, from each backend's result: true when it
// signed the other browsers out, otherwise the BackendError.
export function describeRevoke(flask, spring) {
  if (flask === true && spring === true) return 'Signed out everywhere else. This browser is still signed in.';
  if (flask === true) {
    return spring?.status === 404
      ? 'Signed out of the site everywhere else. This server does not support ending Spring sign-ins yet.'
      : 'Signed out of the site everywhere else, but Spring did not answer, so DMs, calendar and announcements may still be signed in. Try again.';
  }
  return 'Nothing was signed out: the site did not answer. Try again in a minute.';
}

export async function initSecurity(root, {
  flask, spring, doc = globalThis.document, confirm = (text) => globalThis.window.confirm(text),
} = {}) {
  if (!root || !spring) return;
  const el = (name) => root.querySelector(`[data-security-${name}]`);
  const state = el('state');
  const events = el('events');
  const message = el('message');
  const revoke = el('revoke');
  const revokeStatus = el('revoke-status');

  // Flask first: it is the sign-in the whole site uses. Spring only when Flask succeeded, so the
  // two never disagree about which browsers are signed in.
  revoke?.addEventListener('click', async () => {
    if (revoke.disabled || !flask) return;
    if (!confirm('Sign out on every other computer and browser? This one stays signed in.')) return;
    revoke.disabled = true;
    revokeStatus.textContent = 'Signing out everywhere else…';
    const attempt = (backend, path) => backend.request(path, { method: 'POST' }).then(() => true, (error) => error);
    const flaskResult = await attempt(flask, '/api/user/sessions/revoke');
    const springResult = flaskResult === true ? await attempt(spring, '/api/sessions/revoke') : null;
    revokeStatus.textContent = describeRevoke(flaskResult, springResult);
    revoke.disabled = false;
  });

  const setState = ({ text, tone }) => {
    state.textContent = text;
    state.className = `ocs__status-pill ocs__status-pill--${tone}`;
  };
  const cell = (child) => {
    const td = doc.createElement('td');
    td.append(child);
    return td;
  };

  let activity;
  try {
    activity = await spring.request('/api/login-activity');
  } catch (error) {
    // 404: this Spring has no sign-in history yet. 0: Spring can't be reached. Either way there
    // is nothing to show, so the card stays hidden.
    if (error.status === 404 || error.status === 0) return;
    root.hidden = false;
    setState({ text: 'Not available', tone: 'neutral' });
    message.textContent = error.status === 401 ? 'Sign in again to see your sign-ins.' : `Your sign-ins could not be loaded (HTTP ${error.status}).`;
    return;
  }
  root.hidden = false;
  const list = Array.isArray(activity?.events) ? activity.events : [];
  events.replaceChildren(...list.map((event) => {
    const row = doc.createElement('tr');
    const { label, tone } = describeOutcome(event.outcome);
    const pill = doc.createElement('span');
    pill.className = `ocs__status-pill ocs__status-pill--${tone}`;
    pill.textContent = label;
    row.append(cell(formatWhen(event.at)), cell(pill), cell(browserName(event.userAgent)));
    return row;
  }));
  message.textContent = list.length ? '' : 'No sign-ins recorded yet. They show here from your next sign-in.';
  const unseen = Number(activity?.unseenFailures) || 0;
  setState(describeUnseen(unseen));
  if (unseen) {
    try {
      await spring.request('/api/login-activity/seen', { method: 'POST' });
    } catch (error) {
      console.warn('Could not mark failed sign-ins as seen:', error.status);
    }
  }
}
