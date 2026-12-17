// "Show on the room TV" in People: asks through the one ask path, reads Stop asking while asked and
// Take off the room TV while shown, and is never offered for yourself, under mesh or to non-moderators.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ShowOnTvAction } from '../js/person-action-show-on-tv.js';

const TEXT = { show: 'Show on the room TV', stop_asking: 'Stop asking', hide: 'Take off the room TV' };
const state = (display) => ({ section: (name) => (name === 'display' ? display : null) });

function context({ media = 'galene', canModerate = true, display = { shown: [], asking: [] } } = {}) {
  const calls = [];
  return {
    calls,
    text: TEXT,
    room: { id: 41, media, canModerate },
    state: state(display),
    api: { show: async (id, who) => calls.push(['show', id, who]), hide: async (id, who) => calls.push(['hide', id, who]) },
  };
}

test('Show on the room TV asks that person', async () => {
  const ctx = context();
  const [action] = ShowOnTvAction.actionsFor({ identity: 'ada', name: 'Ada' }, ctx);
  assert.equal(action.label, 'Show on the room TV');
  await action.run();
  assert.deepEqual(ctx.calls, [['show', 41, 'ada']]);
});

test('while asked it reads Stop asking, and while shown Take off the room TV; both hide', async () => {
  const asked = context({ display: { shown: [{ identity: 'ada', allowed: false }], asking: ['ada'] } });
  const [stop] = ShowOnTvAction.actionsFor({ identity: 'ada' }, asked);
  assert.equal(stop.label, 'Stop asking');
  await stop.run();
  assert.deepEqual(asked.calls, [['hide', 41, 'ada']]);
  const shown = context({ display: { shown: [{ identity: 'ada', allowed: true }], asking: [] } });
  assert.equal(ShowOnTvAction.actionsFor({ identity: 'ada' }, shown)[0].label, 'Take off the room TV');
});

test('never for yourself, under mesh, for someone who can\'t moderate, or without words', () => {
  assert.deepEqual(ShowOnTvAction.actionsFor({ identity: 'me', isSelf: true }, context()), []);
  assert.deepEqual(ShowOnTvAction.actionsFor({ identity: 'ada' }, context({ media: 'mesh' })), []);
  assert.deepEqual(ShowOnTvAction.actionsFor({ identity: 'ada' }, context({ canModerate: false })), []);
  assert.deepEqual(ShowOnTvAction.actionsFor({ identity: 'ada' }, { ...context(), text: {} }), []);
});
