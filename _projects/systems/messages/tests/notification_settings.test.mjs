// The Email alerts and Text alerts switches, Pause, and their wording.
import assert from 'node:assert/strict';
import test from 'node:test';

import { installFakeDom, settle } from './fake-dom.mjs';

installFakeDom();

const { NotificationSettings, NotificationText } = await import('../js/notification-settings.js');

test('a pause until tomorrow or Monday ends at 8 AM', () => {
  const friday = new Date(2026, 10, 27, 15, 0); // Fri 27 Nov 2026, 3 PM
  assert.equal(NotificationText.minutesUntil('tomorrow', friday), 17 * 60);
  assert.equal(NotificationText.minutesUntil('monday', friday), (2 * 24 + 17) * 60);
  const monday = new Date(2026, 10, 30, 9, 0);
  assert.equal(NotificationText.minutesUntil('monday', monday), 7 * 24 * 60 - 60, 'next Monday, never today');
  assert.equal(NotificationText.minutesLeftToday(new Date(2026, 10, 27, 23, 0)), 60);
});

test('a pause that ends today says only the time', () => {
  const now = new Date(2026, 10, 27, 15, 0);
  const later = new Date(2026, 10, 27, 16, 30);
  const time = date => date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  assert.equal(NotificationText.pauseEnds(later.toISOString(), now), time(later));
  const tomorrow = new Date(2026, 10, 28, 8, 0);
  const weekday = tomorrow.toLocaleDateString(undefined, { weekday: 'short' });
  assert.equal(NotificationText.pauseEnds(tomorrow.toISOString(), now), `${weekday} ${time(tomorrow)}`);
  assert.equal(NotificationText.pauseEnds('not a date', now), '');
  assert.equal(NotificationText.fill('Texts go to {phone}.', { phone: '•••• 0123' }), 'Texts go to •••• 0123.');
});

function button() {
  const element = document.createElement('button');
  return element;
}

function setUp(prefs) {
  const calls = [];
  const api = {
    notificationPreferences: async () => ({ ...prefs }),
    smsCarriers: async () => ({ carriers: [{ key: 'verizon', label: 'Verizon' }], carrierNeeded: true }),
    setNotificationChannels: async change => {
      calls.push(change);
      Object.assign(prefs, change);
      return { ...prefs };
    },
  };
  const elements = {
    emailToggle: button(), emailState: document.createElement('small'),
    smsToggle: button(), smsState: document.createElement('small'),
  };
  const notice = document.createElement('p');
  const settings = new NotificationSettings({ api, elements, notice });
  return { settings, elements, calls, notice };
}

test('the switches show what Spring has, and each press turns its channel over', async () => {
  const { settings, elements, calls, notice } = setUp({
    emailEnabled: true, smsEnabled: true, hasPhone: true, canText: true, email: 'ada@example.org', phone: '•••• 0123',
  });
  await settings.load();
  assert.equal(elements.emailToggle.getAttribute('aria-pressed'), 'true');
  assert.equal(elements.emailState.textContent, 'On');
  assert.equal(elements.smsToggle.getAttribute('aria-pressed'), 'true');

  elements.emailToggle.click();
  await settle();
  assert.deepEqual(calls, [{ emailEnabled: false }]);
  assert.equal(elements.emailToggle.getAttribute('aria-pressed'), 'false');
  assert.equal(elements.emailState.textContent, 'Off');
  assert.equal(notice.textContent, 'Email alerts are off.');

  elements.smsToggle.click();
  await settle();
  assert.deepEqual(calls[1], { smsEnabled: false });
  assert.equal(elements.smsState.textContent, 'Off');
});

test('without a phone, Text alerts asks for one instead of switching', async () => {
  const { settings, elements, calls } = setUp({ emailEnabled: true, smsEnabled: true, hasPhone: false, email: 'ada@example.org' });
  await settings.load();
  assert.equal(elements.smsToggle.getAttribute('aria-pressed'), 'false');
  assert.equal(elements.smsState.textContent, 'Add phone');
  elements.smsToggle.click();
  await settle();
  assert.deepEqual(calls, [], 'nothing changes until a phone is saved');
});
