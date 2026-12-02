import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { HtmlExecutor } from '../assets/js/pages/runners/executors/HtmlExecutor.js';

class Element {
  constructor(tagName, document) {
    this.tagName = tagName;
    this.document = document;
    this.children = [];
    this.textContent = '';
    this.style = {};
  }

  set id(value) {
    this.document.elements.set(value, this);
  }

  appendChild(child) {
    this.children.push(child);
  }
}

class Output {
  constructor(document) {
    this.document = document;
  }

  set innerHTML(html) {
    this.document.elements.clear();
    const tag = html.match(/<div\s+([^>]+)><\/div>/);
    const attributes = tag[1];
    const root = new Element('div', this.document);
    root.id = attributes.match(/id="([^"]+)"/)[1];
    root.className = attributes.match(/class="([^"]+)"/)?.[1] || '';
    this.root = root;
    this.script = { textContent: html.match(/<script>([\s\S]*?)<\/script>/)[1] };
  }

  removeAttribute() {}
  querySelectorAll(selector) { return selector === 'script' ? [this.script] : []; }
  dispatchEvent() {}
}

for (const [lesson, filename] of [
  ['OCS', '2026-12-02-about-builder-lesson.ipynb'],
  ['CSS', '2025-12-30-aboutcss-builder-lesson.ipynb']
]) {
test(`${lesson} About HTML challenges render and rerun their examples`, async () => {
  const notebook = JSON.parse(await readFile(
    new URL(`../_projects/lessons/newbies/notebooks/${filename}`, import.meta.url)
  ));
  const cells = notebook.cells.filter((cell) => cell.cell_type === 'code');
  assert.equal(cells.length, 4);

  const document = {
    elements: new Map(),
    createElement(tag) { return new Element(tag, this); },
    getElementById(id) { return this.elements.get(id) || null; }
  };
  const originalDocument = globalThis.document;
  const originalCustomEvent = globalThis.CustomEvent;
  globalThis.document = document;
  globalThis.CustomEvent = class { constructor(type, options) { this.type = type; this.detail = options.detail; } };
  try {
    for (const [index, cell] of cells.entries()) {
      const source = cell.source.join('');
      assert.match(source, /^%%html\n<!-- CODE_RUNNER:/);
      const html = source.split('\n').slice(2).join('\n');
      const output = new Output(document);
      const executor = new HtmlExecutor({ editor: { getValue: () => html }, outputElement: output });
      for (let run = 0; run < 2; run++) {
        executor.run();
        if (index === 0) {
          assert.equal(output.root.children[0].textContent, 'Container for grid created!');
        } else if (index === 1) {
          assert.deepEqual(output.root.children[0].children.map((item) => item.textContent),
            ['Grid Item 1', 'Grid Item 2', 'Grid Item 3', 'Grid Item 4']);
        } else if (index === 2) {
          if (lesson === 'OCS') {
            assert.match(output.root.children[0].textContent, /commons\/\n\n\[/);
          } else {
            assert.equal(JSON.parse(output.root.children[0].textContent).length, 4);
            assert.equal(output.root.children[0].style.overflow, 'auto');
          }
          assert.match(output.root.children[0].textContent, /California - forever/);
        } else {
          assert.equal(output.root.children.length, 4);
          if (lesson === 'OCS') {
            assert.equal(output.root.className, 'ocs__grid ocs__grid--card');
          } else {
            assert.equal(output.root.style.display, 'grid');
            assert.equal(output.root.style.gridTemplateColumns, 'repeat(auto-fill, minmax(150px, 1fr))');
            assert.equal(output.root.children[0].children[0].style.objectFit, 'contain');
          }
          assert.equal(output.root.children[0].children[0].src,
            'https://upload.wikimedia.org/wikipedia/commons/0/01/Flag_of_California.svg');
        }
      }
    }
  } finally {
    globalThis.document = originalDocument;
    globalThis.CustomEvent = originalCustomEvent;
  }
});
}
