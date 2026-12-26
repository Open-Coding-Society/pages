// Shared by the hub's tests: the words from the YAML, read with Ruby's parser as Jekyll does, and a stand-in page.
// The page is Messages' fake DOM with what the hub needs on top: handler properties, dialogs, focus and connection.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { FakeEventTarget, fakeEvent, installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';

export { fakeEvent };

const read = (path) => JSON.parse(execFileSync('ruby', ['-ryaml', '-rjson', '-e', 'puts JSON.generate(YAML.load_file(ARGV[0]))', path], { encoding: 'utf8' }));
const data = (name) => fileURLToPath(new URL(`../data/${name}`, import.meta.url));

/** Every word the hub shows, from data/hub.yml. */
export const words = () => read(data('hub.yml'));

export const { document, window } = installFakeDom();
const Element = Object.getPrototypeOf(document.createElement('div'));
const plain = { type: '', name: '', href: '', htmlFor: '', required: false, checked: false, colSpan: 1, tabIndex: 0, label: '', title: '', open: false };
for (const [name, value] of Object.entries({ ...plain, onclick: null, oninput: null, onchange: null, onkeydown: null })) {
  if (!(name in Element)) Object.defineProperty(Element, name, { value, writable: true, configurable: true });
}
// When assert.equal on two elements fails, Node prints them with everything they hold. An element leads to its parent and
// its document, so that is the whole page over and over, and it once took all of a computer's memory. Hidden like this,
// those two aren't printed, and a failing test says so in a moment.
const hideLinks = (node) => {
  for (const name of ['parentNode', 'ownerDocument']) Object.defineProperty(node, name, { value: node[name], writable: true, configurable: true, enumerable: false });
  return node;
};
for (const maker of ['createElement', 'createTextNode', 'createDocumentFragment']) {
  const create = document[maker].bind(document);
  document[maker] = (...given) => hideLinks(create(...given));
}
[document.documentElement, document.head, document.body].forEach(hideLinks);
Object.defineProperty(Element, 'isConnected', { configurable: true, get() { return document.contains(this); } });
const dispatch = FakeEventTarget.prototype.dispatchEvent;
Element.dispatchEvent = function dispatchEvent(event) {
  event.currentTarget = this;
  event.target ??= this;
  this[`on${event.type}`]?.(event);
  return dispatch.call(this, event);
};
Element.replaceWith = function replaceWith(...nodes) {
  nodes.forEach((node) => this.parentNode.insertBefore(node, this));
  this.remove();
};

/** Lets the page finish what it is waiting for. */
export async function rest(turns = 6) {
  for (let turn = 0; turn < turns; turn += 1) await settle();
}

/** Every element in `root` whose own name is `name`: its aria-label, or else its text. */
export const named = (root, tag, name) => root.querySelectorAll(tag).filter((element) => (element.getAttribute('aria-label') ?? element.textContent) === name);

const called = (element) => (element?.tagName ? `<${element.tagName.toLowerCase()}> "${element.textContent.slice(0, 60)}"` : String(element));

/**
 * Checks that two elements are one and the same, or that there is none. Never use assert.equal() for this: when it
 * fails, Node prints both elements with everything they lead to, which is the whole page over and over, until the
 * computer has no memory left.
 */
export function same(actual, expected, message = 'not the same element') {
  assert.ok(actual === expected, `${message}: ${called(actual)} instead of ${called(expected)}`);
}
