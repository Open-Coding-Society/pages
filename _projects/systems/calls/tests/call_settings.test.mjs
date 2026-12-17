// CallSettings: what this school's calls can do, from Spring's settings answer. Anything but a good
// answer is "every feature off", so pages work before Spring's calls settings are deployed.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CallsApi } from '../js/calls-api.js';
import { CallSettings } from '../js/call-settings.js';
import { CONFIG, answer, scriptedFetch } from './helpers.mjs';

const GOOD = { media: 'galene', mediaConfigured: true, feed: { minPollSeconds: 5 }, features: { 'display.pairing-enabled': true, 'display.max-shown': 4, 'relay.hand-per-second': 2 } };

const apiAnswering = (route) => {
  const scripted = scriptedFetch(CONFIG.javaURI, route);
  return { api: new CallsApi({ javaURI: CONFIG.javaURI, fetchOptions: CONFIG.fetchOptions, fetch: scripted.fetch }), calls: scripted.calls };
};

test('a good answer gives its features, media and feed pace', async () => {
  const { api, calls } = apiAnswering(() => answer(200, GOOD));
  const settings = await CallSettings.load(api);
  assert.equal(settings.media, 'galene');
  assert.equal(settings.value('display.max-shown'), 4);
  assert.equal(settings.value('display.pairing-enabled'), true);
  assert.equal(settings.has('relay.hand-per-second'), true);
  assert.equal(settings.value('nope'), null);
  assert.equal(settings.has('nope'), false);
  assert.equal(settings.minPollSeconds, 5);
  assert.deepEqual(calls.map((c) => c.path), ['/api/calls/settings']);
});

for (const [name, route] of [
  ['401', () => answer(401, { reason: 'UNAUTHORIZED' })],
  ['404 (an older Spring)', () => answer(404)],
  ['500', () => answer(500, 'Internal error')],
  ['503', () => answer(503, { reason: 'MEDIA_UNAVAILABLE' }, { 'Retry-After': 5 })],
  ['a network error', () => { throw new Error('offline'); }],
  ['bad JSON', () => answer(200, '{"media": "mesh", ')],
  ['an answer that is not an object', () => answer(200, [1, 2])],
  ['features that are not an object', () => answer(200, { media: 'mesh', features: 'on' })],
]) {
  test(`${name} means every feature is off`, async () => {
    const { api } = apiAnswering(route);
    const settings = await CallSettings.load(api, { warn: () => {} });
    assert.equal(settings.value('display.pairing-enabled'), null);
    assert.equal(settings.has('display.pairing-enabled'), false);
    assert.equal(settings.media, 'mesh');
    assert.equal(settings.off, true);
  });
}

test('an unknown media is mesh, and a feature value keeps only plain types', async () => {
  const { api } = apiAnswering(() => answer(200, { media: 'zoom', features: { a: true, b: 3, c: 'x', d: { nested: true }, e: null } }));
  const settings = await CallSettings.load(api);
  assert.equal(settings.media, 'mesh');
  assert.deepEqual([settings.value('a'), settings.value('b'), settings.value('c'), settings.value('d'), settings.has('e')], [true, 3, 'x', null, false]);
});

test('a page asks once, however many parts want the settings', async () => {
  const { api, calls } = apiAnswering(() => answer(200, GOOD));
  const [a, b] = await Promise.all([CallSettings.load(api), CallSettings.load(api)]);
  assert.equal(a, b);
  assert.equal(calls.length, 1);
});

test('a signed-out page reads the public settings, Booleans only', async () => {
  const { api, calls } = apiAnswering(() => answer(200, { media: 'mesh', features: { 'display.pairing-enabled': true, 'display.max-shown': 4 } }));
  const settings = await CallSettings.loadPublic(api);
  assert.deepEqual(calls.map((c) => c.path), ['/api/calls/settings/public']);
  assert.equal(settings.value('display.pairing-enabled'), true);
  assert.equal(settings.has('display.max-shown'), false);
  const off = await CallSettings.loadPublic(apiAnswering(() => answer(404)).api, { warn: () => {} });
  assert.equal(off.off, true);
});
