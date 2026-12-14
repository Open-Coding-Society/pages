// "Would you survive the Titanic?" GameRunner game at the top of /ml/titanic:
// its data must match the notebook's pandas results, its decision tree must be
// learned the way sklearn's is, and the level must play through on a canvas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { decodePassengers, isCleanRow, survivalStats } from '../assets/js/GameEnginev1.1/TitanicData.js';
import {
  buildDecisionTree, classifyLeaf, deepestPath, giniImpurity, isLeaf, leafFor, treeAccuracy, MAX_DEPTH,
} from '../assets/js/GameEnginev1.1/TitanicTree.js';
import GameLevelTitanic from '../assets/js/GameEnginev1.1/GameLevelTitanic.js';

const passengers = decodePassengers();
const clean = passengers.filter(isCleanRow);
const tree = buildDecisionTree(clean);

test('decoded rows match seaborn titanic and the notebook dropna()', () => {
  assert.equal(passengers.length, 891);
  assert.equal(survivalStats(passengers).survived, 342);
  assert.equal(clean.length, 712);
  assert.equal(survivalStats(clean).survived, 288);
});

test('gini impurity is 0 for a pure group and 0.5 for an even split', () => {
  assert.equal(giniImpurity([{ survived: true }, { survived: true }]), 0);
  assert.equal(giniImpurity([{ survived: true }, { survived: false }]), 0.5);
});

test('the tree first asks about sex, then class for women and age for men', () => {
  assert.equal(tree.feature.id, 'female');
  assert.equal(tree.yes.feature.id, 'third');
  assert.equal(tree.no.feature.id, 'child');
  assert.equal(deepestPath(tree), MAX_DEPTH);
});

test('each leaf classifies by its majority, and a tie does not survive', () => {
  assert.deepEqual(classifyLeaf({ count: 83, survived: 80 }).survives, true);
  assert.deepEqual(classifyLeaf({ count: 318, survived: 35 }).survives, false);
  assert.equal(classifyLeaf({ count: 10, survived: 5 }).survives, false);
});

test('the tree classifies 81.3% of the passengers it learned from', () => {
  assert.equal(Math.round(treeAccuracy(tree, clean) * 1000), 813);
  const secondClassBoy = clean.find((p) => p.sex === 'male' && p.pclass === 2 && p.age < 13);
  const leaf = leafFor(tree, secondClassBoy);
  assert.ok(isLeaf(leaf));
  assert.deepEqual([leaf.survived, leaf.count], [12, 12]);
});

/** A canvas whose 2D context accepts every drawing call. */
function fakeCanvas(width) {
  const listeners = {};
  const ctx = new Proxy({}, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'measureText') return (text) => ({ width: String(text).length * 7 });
      if (key === 'createLinearGradient') return () => ({ addColorStop() {} });
      return () => {};
    },
    set(target, key, value) { target[key] = value; return true; },
  });
  const canvas = {
    width: 0, height: 0, style: {}, listeners,
    addEventListener(type, handler) { listeners[type] = handler; },
    removeEventListener(type, handler) { if (listeners[type] === handler) delete listeners[type]; },
    getBoundingClientRect: () => ({ left: 0, top: 0, width }),
  };
  return { canvas, ctx };
}

function playLevel(width) {
  globalThis.window = { devicePixelRatio: 2 };
  const { canvas, ctx } = fakeCanvas(width);
  const level = new GameLevelTitanic({ canvas, ctx, innerWidth: width, innerHeight: 560 });
  level.initialize();
  const frames = (count) => { for (let i = 0; i < count; i++) level.update(); };
  const click = (label) => {
    const button = level.buttons.find((b) => b.label === label);
    assert.ok(button, `button "${label}" is drawn`);
    canvas.listeners.pointerdown({ clientX: button.x + button.w / 2, clientY: button.y + button.h / 2 });
    frames(5);
  };
  /** Answer whatever the tree asks, as the given passenger would. */
  const answerAs = (passenger) => {
    while (level.screen === 'question') click(level.node.feature.test(passenger) ? 'Yes' : 'No');
  };
  frames(5);
  return { level, canvas, frames, click, answerAs };
}

for (const [name, width] of [['wide', 960], ['narrow', 380]]) {
  test(`a ${name} game follows the tree to both verdicts`, () => {
    const { level, canvas, frames, click, answerAs } = playLevel(width);
    assert.equal(canvas.width, width * 2, 'canvas draws at the device pixel ratio');

    click('Board the ship ▶');
    answerAs({ sex: 'male', pclass: 3, age: 30, alone: true });
    assert.equal(level.path.length, 3);
    assert.deepEqual([level.verdict.survived, level.verdict.count, level.verdict.survives], [35, 318, false]);
    frames(120);
    assert.equal(Math.round(level.shownRate * 100), 11);

    click('Play again ↺');
    click('Board the ship ▶');
    answerAs({ sex: 'female', pclass: 1, age: 30, alone: false });
    assert.deepEqual([level.verdict.survived, level.verdict.count, level.verdict.survives], [80, 83, true]);
    frames(120);
    assert.ok(level.buttons.some((b) => b.label === 'Play again ↺'));

    level.destroy();
    assert.deepEqual(Object.keys(canvas.listeners), []);
  });
}

test('start over mid-game returns to the root of the tree', () => {
  const { level, click } = playLevel(960);
  click('Board the ship ▶');
  click('Yes');
  click('Start over');
  assert.equal(level.screen, 'intro');
  assert.equal(level.node, level.tree);
  assert.deepEqual(level.path, []);
});
