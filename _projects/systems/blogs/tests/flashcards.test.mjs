// Flashcard progress is saved in the browser; the lesson's cards can change after that.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const file = await readFile(new URL('../js/lessonbase.js', import.meta.url), 'utf8');
const flashcards = file.slice(0, file.indexOf('// -------------------- TIME TRACKER'));

function open(cardCount, saved) {
  const elements = { 'next-btn': {}, 'prev-btn': {} };
  const cards = Array.from({ length: cardCount }, (_, i) => {
    const shown = { hidden: true };
    return (elements[`card-${i + 1}`] = {
      shown, querySelector: () => null,
      classList: { add: () => { shown.hidden = true; }, remove: () => { shown.hidden = false; } },
    });
  });
  const window = { location: { pathname: '/lesson' } };
  const document = {
    addEventListener: (type, handler) => { if (type === 'DOMContentLoaded') handler(); },
    querySelector: () => ({}),
    querySelectorAll: () => cards,
    getElementById: (id) => elements[id] ?? null,
  };
  new Function('window', 'document', 'localStorage', 'console', flashcards)(window, document,
    { getItem: () => JSON.stringify(saved), setItem() {} }, { log() {}, error() {}, warn() {} });
  return { window, next: elements['next-btn'], shown: () => cards.findIndex((card) => !card.shown.hidden) + 1 };
}

test('cards added to a lesson after a first visit can be reached', () => {
  const page = open(5, { knownCards: [], reviewCards: [], currentIndex: 3, totalCards: 3 });
  assert.equal(page.next.disabled, false);
  page.window.navigateCards('next');
  assert.equal(page.shown(), 4);
});

test('a lesson that lost cards opens on one it still has', () => {
  assert.equal(open(2, { knownCards: [], reviewCards: [], currentIndex: 5, totalCards: 5 }).shown(), 2);
});
