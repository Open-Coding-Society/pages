// The OCS AI card: the student's personal API key for the OCS models, made automatically by the
// OCS AI service the first time they open their profile, plus a button that opens the chat site.
// The service checks the same OCS sign-in cookie as Flask, so this sends credentials and nothing else.
// Service side: Open-Coding-Society/OCS-Intelligence, webui_auth/keys.py (decision 0018).
const MESSAGES = {
  401: 'Sign in again to see your OCS AI key.',
  403: "Guest accounts don't include OCS AI.",
};
const UNREACHABLE = 'The OCS AI service could not be reached. Try again in a minute.';

export function describeFailure(status) {
  return MESSAGES[status] || UNREACHABLE;
}

// What a student pastes into a coding agent. The key itself stays out of it, so it is only
// visible after Show.
export function setupSnippet(baseUrl) {
  return `export OPENAI_BASE_URL=${baseUrl}\nexport OPENAI_API_KEY=<your key from above>`;
}

export function initOcsAi(root, {
  request = (...args) => fetch(...args),
  aiURI,
  confirm = (message) => window.confirm(message),
  clipboard = globalThis.navigator?.clipboard,
} = {}) {
  if (!root || !aiURI) return Promise.resolve();
  const el = (name) => root.querySelector(`[data-ocs-ai-${name}]`);
  const state = el('state');
  const key = el('key');
  const reveal = el('reveal');
  const copy = el('copy');
  const regenerate = el('regenerate');
  const base = el('base');
  const models = el('models');
  const snippet = el('snippet');
  const message = el('message');
  const chat = el('chat');
  const service = aiURI.replace(/\/+$/, '');
  let current = null;
  let pending = false;

  function setState(text, tone) {
    state.textContent = text;
    state.className = `ocs__status-pill ocs__status-pill--${tone}`;
  }
  function updateControls() {
    reveal.disabled = copy.disabled = !current;
    regenerate.disabled = pending || !current;
  }
  function render(data) {
    current = data;
    key.value = data.key;
    key.type = 'password';
    reveal.textContent = 'Show';
    base.value = data.base_url;
    if (data.chat_url) chat.href = data.chat_url;
    models.textContent = data.models?.length ? `Models: ${data.models.join(', ')}` : '';
    snippet.textContent = setupSnippet(data.base_url);
    setState('Key ready', 'good');
    updateControls();
  }
  async function call(path, method) {
    let response;
    try {
      response = await request(`${service}${path}`, { method, mode: 'cors', credentials: 'include', cache: 'no-store' });
    } catch {
      throw new Error(UNREACHABLE);
    }
    const data = await response.json().catch(() => null);
    if (!response.ok || typeof data?.key !== 'string') {
      const error = new Error(describeFailure(response.status));
      error.status = response.status;
      throw error;
    }
    return data;
  }

  reveal.addEventListener('click', () => {
    if (!current) return;
    const showing = key.type === 'text';
    key.type = showing ? 'password' : 'text';
    reveal.textContent = showing ? 'Show' : 'Hide';
  });
  copy.addEventListener('click', async () => {
    if (!current) return;
    try {
      await clipboard.writeText(current.key);
      message.textContent = 'Key copied.';
    } catch {
      message.textContent = 'Copy failed. Select Show and copy the key by hand.';
    }
  });
  regenerate.addEventListener('click', async () => {
    if (pending || !current) return;
    if (!confirm('Make a new key? Your current key stops working right away, so update any tool that uses it.')) return;
    pending = true; updateControls(); message.textContent = '';
    try {
      render(await call('/ocs/key/regenerate', 'POST'));
      message.textContent = 'New key made. The old one no longer works.';
    } catch (error) {
      message.textContent = error.message;
    } finally {
      pending = false; updateControls();
    }
  });

  setState('Getting your key…', 'neutral');
  updateControls();
  return call('/ocs/key', 'GET').then(render).catch((error) => {
    setState(error.status === 403 ? 'Not available' : 'No key yet', error.status === 403 ? 'neutral' : 'bad');
    message.textContent = error.message;
  });
}
