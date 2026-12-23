// The Locked accounts card, for teachers and admins: accounts Spring's wrong-password cap has
// locked (GET /api/login-locks), each with the time left and an Unlock button
// (DELETE /api/login-locks/{uid}), for a student locked out in class. Spring refuses anyone
// else, and this Spring may not have the route yet, so the card shows only when the list loads.

export function formatLeft(seconds) {
  const left = Math.max(0, Math.ceil(Number(seconds) || 0));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}

export function describeCount(count) {
  if (!count) return { text: 'No locked accounts', tone: 'good' };
  return { text: `${count} locked account${count === 1 ? '' : 's'}`, tone: 'warn' };
}

export async function initLoginLocks(root, { spring, doc = globalThis.document } = {}) {
  if (!root || !spring) return;
  const el = (name) => root.querySelector(`[data-locks-${name}]`);
  const state = el('state');
  const list = el('list');
  const message = el('message');
  const refresh = el('refresh');

  const setState = ({ text, tone }) => {
    state.textContent = text;
    state.className = `ocs__status-pill ocs__status-pill--${tone}`;
  };
  const cell = (child) => {
    const td = doc.createElement('td');
    td.append(child);
    return td;
  };

  function render(locks) {
    list.replaceChildren(...locks.map(({ uid, retryAfterSeconds }) => {
      const row = doc.createElement('tr');
      const unlock = doc.createElement('button');
      unlock.type = 'button';
      unlock.className = 'ocs__btn small';
      unlock.textContent = 'Unlock';
      unlock.addEventListener('click', () => unlockAccount(uid, unlock));
      row.append(cell(uid), cell(formatLeft(retryAfterSeconds)), cell(unlock));
      return row;
    }));
    setState(describeCount(locks.length));
  }

  async function load() {
    const locks = await spring.request('/api/login-locks');
    render(Array.isArray(locks) ? locks : []);
  }

  async function unlockAccount(uid, button) {
    button.disabled = true;
    try {
      await spring.request(`/api/login-locks/${encodeURIComponent(uid)}`, { method: 'DELETE' });
      message.textContent = `${uid} is unlocked and can sign in now.`;
    } catch (error) {
      // 404: the lock already ended by itself.
      message.textContent = error.status === 404 ? `${uid} was no longer locked.` : `Could not unlock ${uid} (HTTP ${error.status}).`;
    }
    try {
      await load();
    } catch {
      button.disabled = false;
    }
  }

  refresh?.addEventListener('click', async () => {
    refresh.disabled = true;
    message.textContent = '';
    try {
      await load();
    } catch (error) {
      message.textContent = `The list could not be loaded (HTTP ${error.status}).`;
    } finally {
      refresh.disabled = false;
    }
  });

  try {
    await load();
  } catch {
    // Not staff (401, 403), no such route on this Spring (404), or no answer: the card stays hidden.
    return;
  }
  root.hidden = false;
}
