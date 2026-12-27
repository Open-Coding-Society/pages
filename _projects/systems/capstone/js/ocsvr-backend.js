// This code was generated using Claude (Anthropic).
/**
 * The OCS VR tools (PC Build Checker, Route Finder) save on the team's own server, vr-backend, for whoever is signed in to
 * OCS in this browser. There is no sign-in here: somebody who isn't signed in gets a link to the site's own /login, and
 * the site's header adds the way back to it when it is pressed.
 */
const PROBLEMS = {
  unknown: "We can't check your OCS sign-in right now. Reload the page to try again.",
  somebodyElse: 'Somebody else is signed in to OCS now. Reload the page to go on.',
};

/**
 * @param {object} options
 * @param {object} options.fetchOptions the site's own (assets/js/api/config.js), which send the OCS sign-in cookie
 * @param {string} options.baseurl the site's baseurl, for the link to /login
 * @param {Element} options.container an empty, hidden element for what there is to say about the account
 * @param {string} options.tool the tool's name in a sentence, such as "the Route Finder"
 * @param {string} options.saved what it saves, such as "searches"
 * @param {Function} options.clear takes the last person's saved work off the page
 */
export function createVrBackend({
  fetchOptions, baseurl, container, tool, saved, clear,
  fetch = (...request) => globalThis.fetch(...request), hostname = window.location.hostname,
}) {
  // On localhost vr-backend runs beside OCS Flask, on the port its docker-compose.yml gives it.
  const vrURI = ['localhost', '127.0.0.1'].includes(hostname) ? 'http://localhost:8650' : 'https://vr-backend.opencodingsociety.com';
  let person = null;

  function say(text, link = null) {
    const line = document.createElement('p');
    line.className = 'ocs__text';
    line.append(text);
    if (link) line.append(' ', link);
    container.replaceChildren(line);
    container.hidden = false;
  }

  function askToLogIn() {
    const link = document.createElement('a');
    link.href = `${baseurl}/login`;
    link.textContent = 'Log in';
    say(`Log in to OCS to use ${tool} and see your saved ${saved}.`, link);
  }

  /** One request. X-OCS-Account: go by the OCS cookie and no other sign-in. X-VR-Person: refuse when it is somebody else's by now. */
  function request(path, options = {}) {
    const headers = { ...fetchOptions.headers, 'X-OCS-Account': '1', ...(person ? { 'X-VR-Person': encodeURIComponent(person.uid) } : {}) };
    return fetch(`${vrURI}${path}`, { ...fetchOptions, ...options, headers });
  }

  /** True when this answer says that the person the page was for isn't signed in any more. Then their work is off the page. */
  function isOver({ status }) {
    if (status !== 401 && status !== 409) return false;
    person = null;
    clear();
    if (status === 401) askToLogIn();
    else say(PROBLEMS.somebodyElse);
    return true;
  }

  /** Finds out who is signed in. False when there is nobody to go on with, and the page says why. */
  async function open() {
    let res;
    let body;
    try {
      res = await request('/api/id');
      body = await res.json().catch(() => null);
    } catch (_) { /* no answer came */ }
    if (res?.ok && body?.uid) {
      person = body;
      if (person.uid_taken) say(`Did you save ${saved} here before? An Admin of OCS VR can join them to this account.`);
      return true;
    }
    if (res?.status === 401) askToLogIn();
    else say((res?.status === 403 && body?.message) || PROBLEMS.unknown);
    return false;
  }

  // Back can show the page as it was before somebody signed out, without asking the server.
  window.addEventListener?.('pageshow', ({ persisted }) => {
    if (!persisted) return;
    person = null;
    clear();
    window.location.reload();
  });

  return { request, isOver, open, isGuest: () => Boolean(person?.limited) };
}
