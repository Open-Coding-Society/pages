import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Just enough of an element for the tracker's selectors: tag, .class, [attr="v"], [attr*="v"].
class Element {
  constructor(tag, { text = '', parent = null, ...attrs } = {}) {
    Object.assign(this, { tagName: tag.toUpperCase(), textContent: text, parent, attrs });
    this.id = attrs.id || '';
    // An SVG element's className is an object, not a string.
    this.className = tag === 'svg' ? { baseVal: attrs.class || '' } : attrs.class || '';
  }
  matches(selectors) {
    return selectors.split(',').map(s => s.trim()).some(selector => {
      if (selector[0] === '.') return (this.attrs.class || '').split(' ').includes(selector.slice(1));
      const attr = selector.match(/^\[([\w-]+)(?:(\*?)="(.*)")?\]$/);
      if (!attr) return selector.toUpperCase() === this.tagName;
      const value = this.attrs[attr[1]];
      if (value === undefined || attr[3] === undefined) return value !== undefined;
      return attr[2] ? value.includes(attr[3]) : value === attr[3];
    });
  }
  closest(selectors) {
    for (let el = this; el; el = el.parent) if (el.matches(selectors)) return el;
    return null;
  }
  querySelector() { return null; }
}

function startTracker() {
  const listeners = {};
  const document = {
    title: 'Lesson', referrer: '', readyState: 'complete',
    addEventListener: (type, listener) => { listeners[type] = listener; },
    getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  };
  const window = { location: { href: 'https://example.test/', pathname: '/' }, addEventListener() {} };
  const source = readFileSync(new URL('../assets/js/ocs-analytics-tracker.js', import.meta.url), 'utf8');
  vm.runInNewContext(source, { window, document, navigator: { userAgent: '' }, setInterval() {}, console });
  return { click: target => listeners.click({ target }), state: window.OCSAnalytics.getState() };
}

test('a code runner Run button and a lesson\'s own run buttons count as code runs', () => {
  const { click, state } = startTracker();
  click(new Element('button', { class: 'ocs__btn utility run', 'data-hook': 'run' }));
  click(new Element('button', { text: '▶ Run Code' }));
  click(new Element('span', { parent: new Element('button', { onclick: 'runSightingsSQL()' }) }));
  assert.equal(state.codeExecutions, 3);
});

test('clicking lesson text, editors and runner controls is not a code run', () => {
  const { click, state } = startTracker();
  click(new Element('p', { text: 'Press Run to see the output.' }));
  click(new Element('div', { class: 'code-runner-container', text: 'Run' }));
  click(new Element('button', { class: 'ocs__btn runner-submit-toggle', text: '➕ Add to submission' }));
  assert.equal(state.codeExecutions, 0);
});

test('clicking an icon still tracks the exercise it is in', () => {
  const { click, state } = startTracker();
  click(new Element('svg', { class: 'icon', parent: new Element('div', { class: 'exercise' }) }));
  assert.equal(state.exercisesAttempted, 1);
});
