// The My Scrapes page says how many scrapes are saved, also after one is deleted.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const script = await readFile(new URL('../js/my-scrapes.js', import.meta.url), 'utf8');

function element() {
  const actions = {};
  return {
    children: [], textContent: '', innerHTML: '', listeners: {},
    appendChild(child) { this.children.push(child); child.remove = () => this.children.splice(this.children.indexOf(child), 1); },
    addEventListener(type, handler) { this.listeners[type] = handler; },
    querySelector: (selector) => (actions[selector] ??= element()),
  };
}

test('deleting a scrape updates the count', async () => {
  const elements = {};
  let start;
  const document = {
    getElementById: (id) => (elements[id] ??= element()),
    createElement: element,
    head: element(),
    addEventListener: (type, handler) => { start = handler; },
  };
  const saved = [1, 2].map((id) => ({ id, label: `Scrape ${id}`, itemCount: 1 }));
  const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
  new Function('document', 'window', 'fetch', script)(document, { confirm: () => true, alert() {} },
    async () => ({ ok: true, status: 200, json: async () => saved }));
  start();
  await settle();
  const status = elements['my-scrapes-status'];
  const list = elements['my-scrapes-list'];
  assert.equal(status.textContent, '2 saved scrapes.');
  const removeFirst = async () => {
    list.children[0].querySelector('[data-action="delete"]').listeners.click();
    await settle();
  };
  await removeFirst();
  assert.equal(status.textContent, '1 saved scrape.');
  await removeFirst();
  assert.equal(status.textContent, 'You have not saved any scrapes yet.');
});
