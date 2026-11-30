import assert from 'node:assert/strict';
import { test } from 'node:test';
import { phoneLooksValid, readPhoneFields, savePhoneForAlerts } from '../js/phone-alerts.js';

// The optional phone on /login for text alerts: what the page accepts, and saving it to Spring.

test('a phone is optional, and US or international numbers are accepted however they are written', () => {
    assert.ok(phoneLooksValid(''));
    assert.ok(phoneLooksValid('858-555-0123'));
    assert.ok(phoneLooksValid('(858) 555 0123'));
    assert.ok(phoneLooksValid('1 858 555 0123'));
    assert.ok(phoneLooksValid('+44 7911 123456'));
    assert.ok(!phoneLooksValid('555-0123'));
    assert.ok(!phoneLooksValid('call me'));
    assert.ok(!phoneLooksValid('858555012345'));
});

test('an empty phone field reads as nothing to save', () => {
    const doc = (values) => ({ getElementById: (id) => (id in values ? { value: values[id] } : null) });
    assert.equal(readPhoneFields(doc({ loginPhone: '   ' })), null);
    assert.equal(readPhoneFields(doc({})), null);
    assert.deepEqual(readPhoneFields(doc({ loginPhone: ' 858-555-0123 ', loginCarrier: 'verizon' })), { phone: '858-555-0123', carrier: 'verizon' });
});

test('saving PUTs the phone and carrier to Spring, and a refusal says why without throwing', async (t) => {
    const requests = [];
    t.mock.method(globalThis, 'fetch', async (url, options) => {
        requests.push({ url, method: options.method, body: JSON.parse(options.body), credentials: options.credentials });
        return { ok: true, json: async () => ({}) };
    });
    const saved = await savePhoneForAlerts({ javaURI: 'http://spring.test', fetchOptions: { credentials: 'include' }, phone: '858-555-0123', carrier: 'att' });
    assert.equal(saved.ok, true);
    assert.deepEqual(requests, [{ url: 'http://spring.test/api/notifications/phone', method: 'PUT', body: { phone: '858-555-0123', carrier: 'att' }, credentials: 'include' }]);

    globalThis.fetch.mock.mockImplementation(async () => ({ ok: false, status: 400, json: async () => ({ error: 'Pick your carrier from the list.' }) }));
    const refused = await savePhoneForAlerts({ javaURI: 'http://spring.test', fetchOptions: {}, phone: '858-555-0123', carrier: 'nope' });
    assert.deepEqual(refused, { ok: false, message: 'Pick your carrier from the list.' });

    globalThis.fetch.mock.mockImplementation(async () => { throw new TypeError('offline'); });
    const offline = await savePhoneForAlerts({ javaURI: 'http://spring.test', fetchOptions: {}, phone: '858-555-0123', carrier: '' });
    assert.equal(offline.ok, false);
});
