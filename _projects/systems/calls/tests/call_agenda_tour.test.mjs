// The agenda as a code tour (CallAgendaTour): when this page moves the agenda to a section whose notes
// or questions hold a GitHub file or pull request link, the person who moved it gets one button, "Open
// src/Login.java for everyone" or "Walk through #7", that opens it through CallGitHub.open. Nothing
// opens by itself; any other link offers nothing; Not now puts it away for that section. A lounge
// link's ?walk=<pull request> offers the walkthrough the same way.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fakeEvent, installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { GitHubLinks } from '../../messages/js/github-links.js';
import { CallAgendaTour } from '../js/call-agenda-tour.js';
import { CallGitHub } from '../js/call-github.js';
import { readRegistry } from './helpers.mjs';

const WORDS = readRegistry().call_panels.find((item) => item.id === 'agenda').entry.text;
const FILE = 'https://github.com/ocs-demo/comm-and-cap/blob/main/src/Login.java#L10-L20';
const PULL = 'https://github.com/ocs-demo/comm-and-cap/pull/7';
const XSS = '<img src=x onerror=alert(1)>';
const click = (element) => element.dispatchEvent(fakeEvent('click', { target: element }));
const settings = (values = { github: true }) => ({ value: (key) => values[key] });

function mount({ values, search = '' } = {}) {
  installFakeDom();
  const opened = [];
  const unregister = [
    CallGitHub.register('blob', async (link) => { opened.push(link); }),
    CallGitHub.register('pull', async (link) => { opened.push(link); }),
  ];
  const context = { settings: settings(values), records: { GitHubLinks }, toasts: { show() {} }, reason: () => null, warn: () => {} };
  const tour = new CallAgendaTour({ context, words: WORDS, search });
  return { tour, opened, done: () => unregister.forEach((off) => off()) };
}

const offer = (tour) => tour.element.querySelector('[data-call="agenda-tour-open"]');

test('a section\'s file link offers to open it for everyone, and only a press opens it', async () => {
  const { tour, opened, done } = mount();
  assert.equal(tour.element.dataset.state, 'none');
  tour.offer('blockers', [`The login breaks here: ${FILE}`, XSS]);
  assert.equal(tour.element.dataset.state, 'offered');
  assert.equal(offer(tour).textContent, 'Open src/Login.java for everyone');
  assert.deepEqual(opened, [], 'nothing opens by itself');
  click(offer(tour));
  await settle();
  assert.equal(opened.length, 1);
  assert.equal(opened[0].kind, 'blob');
  assert.equal(opened[0].path, 'src/Login.java');
  assert.equal(tour.element.dataset.state, 'none', 'pressed, it goes away');
  done();
});

test('a pull request link offers Walk through #7', () => {
  const { tour, done } = mount();
  tour.offer('asks', ['Can you look at', `${PULL}?`]);
  assert.equal(offer(tour).textContent, 'Walk through #7');
  done();
});

test('links that aren\'t a GitHub file or pull request offer nothing', () => {
  const { tour, done } = mount();
  for (const text of [
    'https://github.com/ocs-demo/comm-and-cap', 'https://github.com/ocs-demo/comm-and-cap/issues/3',
    'https://gist.github.com/ada/abc123', 'https://example.com/ocs-demo/pull/7', 'no links at all', XSS,
  ]) {
    tour.offer('wins', [text]);
    assert.equal(tour.element.dataset.state, 'none', text);
    assert.equal(offer(tour), null);
  }
  done();
});

test('Not now puts the offer away for that section, and the agenda moving on clears it', () => {
  const { tour, done } = mount();
  tour.offer('blockers', [FILE]);
  click(tour.element.querySelector('[data-call="agenda-tour-dismiss"]'));
  assert.equal(tour.element.dataset.state, 'dismissed');
  assert.equal(offer(tour), null);
  tour.offer('blockers', [FILE]);
  assert.equal(tour.element.dataset.state, 'dismissed', 'the same section doesn\'t offer again');
  tour.offer('asks', [PULL]);
  assert.equal(tour.element.dataset.state, 'offered');
  tour.moved('next-steps');
  assert.equal(tour.element.dataset.state, 'none', 'the section it was offered for has passed');
  done();
});

test('with GitHub off nothing is offered', () => {
  const { tour, done } = mount({ values: { github: false } });
  tour.offer('blockers', [FILE]);
  assert.equal(tour.element.dataset.state, 'none');
  done();
});

test('a lounge link\'s ?walk= pull request is offered once the agenda is there, and nothing else is', () => {
  const walk = mount({ search: `?group=12&purpose=board&walk=${encodeURIComponent(PULL)}` });
  assert.equal(offer(walk.tour).textContent, 'Walk through #7');
  walk.done();
  const file = mount({ search: `?walk=${encodeURIComponent(FILE)}` });
  assert.equal(file.tour.element.dataset.state, 'none', '?walk= is for pull requests');
  file.done();
});
