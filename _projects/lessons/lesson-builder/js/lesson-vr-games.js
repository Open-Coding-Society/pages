// The lesson VR games. playRecipe(host, recipe) builds one A-Frame scene and plays the recipe's games
// (js/lesson-vr-recipe.js) one round at a time. Every round is new: random numbers, layouts, rules and
// colors, and the games take turns. Click on a laptop; on a Quest, point a controller and pull the trigger.
//
//   Crate Sort     sorting: swap crates until the numbers are in order, in as few swaps as you can.
//   Loop Launcher  loops: set a loop's start, end and step so the robot lands on every gem and nothing else.
//   Index Lockers  arrays: open the locker an index expression names (arr[3], the last one, ...).
//   Logic Gate     conditions: send each number through the TRUE or FALSE gate of an if condition.
//   Bit Lights     binary: switch bits on until they add up to the number.
//   Code Builder   the lesson's own code: pick its lines in order to rebuild it.
import { GAMES } from './lesson-vr-recipe.js';
import { prepareAframe } from './lesson-vr.js';

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const between = (low, high) => low + Math.floor(Math.random() * (high - low + 1));
function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
function distinctNumbers(count, low, high) {
  const set = new Set();
  while (set.size < count) set.add(between(low, high));
  return [...set];
}

const WORLDS = [
  { sky: '#dfe9f3', ground: '#7bc8a4' },
  { sky: '#1f2a44', ground: '#3d5a80' },
  { sky: '#fde2c8', ground: '#c08552' },
  { sky: '#e8e1f5', ground: '#8e7cc3' },
  { sky: '#d9f2e6', ground: '#5f9e6e' },
];

function make(tag, attributes = {}, parent = null) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  parent?.append(node);
  return node;
}

/** Writes text on an entity (A-Frame's text component, set as an object so ; and : stay text). */
function write(entity, value, { width = 2, color = '#111111', wrap = 24, font = 'roboto', align = 'center' } = {}) {
  entity.setAttribute('text', { value: String(value), width, color, wrapCount: wrap, font, align, baseline: 'center' });
}

/** A box you can hit, with a label on its front. */
function block(parent, { position, size = [0.5, 0.5, 0.5], color = '#c8a165', text = '', textColor = '#111111', textWidth = 2, font = 'roboto', wrap = 12, onHit }) {
  const box = make('a-box', { position, width: size[0], height: size[1], depth: size[2], color, class: 'hit' }, parent);
  const face = make('a-entity', { position: `0 0 ${size[2] / 2 + 0.01}` }, box);
  write(face, text, { width: textWidth, color: textColor, wrap, font });
  box.face = face;
  box.baseColor = color;
  if (onHit) box.addEventListener('click', onHit);
  return box;
}

function flash(entity, color, ms = 500) {
  entity.setAttribute('color', color);
  setTimeout(() => entity.isConnected && entity.setAttribute('color', entity.baseColor), ms);
}

function moveTo(entity, position, ms = 350) {
  entity.setAttribute('animation__move', { property: 'position', to: position, dur: ms, easing: 'easeInOutQuad' });
}

// ---- Syntax in the lesson's language ----

const SYNTAX = {
  java: {
    loop: (s, e, k) => `for (int i = ${s}; i < ${e}; i += ${k})`,
    last: 'arr[arr.length - 1]',
    fromEnd: (d) => `arr[arr.length - ${d}]`,
    and: '&&', or: '||', not: (x) => `!(${x})`, eq: '==',
    cond: (rule) => `if (${rule})`,
  },
  javascript: {
    loop: (s, e, k) => `for (let i = ${s}; i < ${e}; i += ${k})`,
    last: 'arr[arr.length - 1]',
    fromEnd: (d) => `arr[arr.length - ${d}]`,
    and: '&&', or: '||', not: (x) => `!(${x})`, eq: '===',
    cond: (rule) => `if (${rule})`,
  },
  python: {
    loop: (s, e, k) => `for i in range(${s}, ${e}, ${k}):`,
    last: 'arr[-1]',
    fromEnd: (d) => pick([`arr[-${d}]`, `arr[len(arr) - ${d}]`]),
    and: 'and', or: 'or', not: (x) => `not (${x})`, eq: '==',
    cond: (rule) => `if ${rule}:`,
  },
};

// ---- The games ----

function crateSort(ctx) {
  const count = between(5, 6);
  const values = distinctNumbers(count, 1, 99);
  const descending = Math.random() < 0.3;
  const sorted = [...values].sort((a, b) => (descending ? b - a : a - b));
  const slot = (i) => `${((i - (count - 1) / 2) * 0.72).toFixed(2)} 1.3 -2.6`;
  let crates = [];
  let chosen = null;
  let swaps = 0;
  const order = descending ? 'largest to smallest' : 'smallest to largest';
  const status = () => ctx.board(`Sort the crates ${order}. Hit two crates to swap them.\nSwaps: ${swaps}`);

  // The fewest swaps: the crate count minus the cycles of the permutation to sorted order.
  const target = values.map((value) => sorted.indexOf(value));
  const seen = new Set();
  let cycles = 0;
  target.forEach((_, start) => {
    if (seen.has(start)) return;
    cycles += 1;
    for (let i = start; !seen.has(i); i = target[i]) seen.add(i);
  });
  const fewest = count - cycles;

  crates = values.map((value, i) => block(ctx.root, {
    position: slot(i), color: '#c8a165', text: value, textWidth: 3,
    onHit: (event) => hit(event.currentTarget),
  }));
  crates.forEach((crate, i) => { crate.value = values[i]; });

  function hit(crate) {
    if (ctx.over) return;
    if (!chosen) {
      chosen = crate;
      crate.setAttribute('color', '#f5d90a');
      return;
    }
    if (chosen === crate) {
      crate.setAttribute('color', crate.baseColor);
      chosen = null;
      return;
    }
    const a = crates.indexOf(chosen);
    const b = crates.indexOf(crate);
    [crates[a], crates[b]] = [crates[b], crates[a]];
    moveTo(crates[a], slot(a));
    moveTo(crates[b], slot(b));
    chosen.setAttribute('color', chosen.baseColor);
    chosen = null;
    swaps += 1;
    status();
    if (crates.every((c, i) => c.value === sorted[i])) {
      ctx.finish(swaps === fewest
        ? `Sorted in ${swaps} swaps, the fewest possible!`
        : `Sorted in ${swaps} swaps. The fewest possible was ${fewest}: try to spot it next time.`);
    }
  }
  if (crates.every((c, i) => c.value === sorted[i])) ctx.finish('Already sorted! Next round.');
  else status();
}

function loopLauncher(ctx) {
  const tiles = 12;
  const step = between(1, 3);
  const start = between(0, 3);
  const end = between(start + step * 3, tiles);
  const gems = new Set();
  for (let i = start; i < end; i += step) gems.add(i);
  const x = (i) => ((i - (tiles - 1) / 2) * 0.4).toFixed(2);
  const syntax = SYNTAX[ctx.language];
  const guess = { s: 0, e: tiles, k: 1 };
  let tries = 0;
  let running = false;
  const alive = ctx.alive;

  const tileBoxes = [];
  const gemEntities = new Map();
  for (let i = 0; i < tiles; i += 1) {
    const tile = make('a-box', { position: `${x(i)} 0.9 -3`, width: 0.34, height: 0.06, depth: 0.5, color: '#8d99ae' }, ctx.root);
    tile.baseColor = '#8d99ae';
    tileBoxes.push(tile);
    write(make('a-entity', { position: `${x(i)} 0.75 -2.7` }, ctx.root), i, { width: 1.6 });
    if (gems.has(i)) gemEntities.set(i, make('a-octahedron', { position: `${x(i)} 1.15 -3`, radius: 0.1, color: '#00b4d8', animation: 'property: rotation; to: 0 360 0; loop: true; dur: 2500; easing: linear' }, ctx.root));
  }
  const robot = make('a-sphere', { position: `${x(0)} 1.1 -3.4`, radius: 0.12, color: '#e63946' }, ctx.root);

  const code = make('a-entity', { position: '0 2.05 -2.5' }, ctx.root);
  const show = () => write(code, syntax.loop(guess.s, guess.e, guess.k), { width: 3.2, font: 'sourcecodepro', wrap: 40 });
  show();
  const controls = [['s', 'start', -1.2, 0, tiles - 1], ['e', 'end', 0, 1, tiles], ['k', 'step', 1.2, 1, 4]];
  for (const [key, name, at, low, high] of controls) {
    write(make('a-entity', { position: `${at} 1.78 -2.5` }, ctx.root), name, { width: 1.6 });
    block(ctx.root, { position: `${at - 0.22} 1.55 -2.5`, size: [0.3, 0.22, 0.08], color: '#495057', textColor: '#ffffff', text: '-', textWidth: 2.4,
      onHit: () => { if (!running && guess[key] > low) { guess[key] -= 1; show(); } } });
    block(ctx.root, { position: `${at + 0.22} 1.55 -2.5`, size: [0.3, 0.22, 0.08], color: '#495057', textColor: '#ffffff', text: '+', textWidth: 2.4,
      onHit: () => { if (!running && guess[key] < high) { guess[key] += 1; show(); } } });
  }
  block(ctx.root, { position: '2.2 1.55 -2.5', size: [0.6, 0.28, 0.08], color: '#2b9348', textColor: '#ffffff', text: 'Run', textWidth: 2.4, onHit: run });
  ctx.board('Set the loop so the robot lands on every gem and on no empty tile, then hit Run.\nThe loop visits each i, and i is a tile number.');

  function run() {
    if (running || ctx.over) return;
    running = true;
    tries += 1;
    const visits = [];
    for (let i = guess.s; i < guess.e && visits.length < 40; i += guess.k) visits.push(i);
    tileBoxes.forEach((tile) => tile.setAttribute('color', tile.baseColor));
    gemEntities.forEach((gem) => gem.setAttribute('visible', true));
    let collected = 0;
    let wasted = 0;
    visits.forEach((i, n) => setTimeout(() => {
      if (!alive()) return;
      moveTo(robot, `${x(i)} 1.1 -3`, 250);
      if (gems.has(i)) {
        collected += 1;
        gemEntities.get(i).setAttribute('visible', false);
        tileBoxes[i].setAttribute('color', '#2b9348');
      } else {
        wasted += 1;
        tileBoxes[i].setAttribute('color', '#e63946');
      }
    }, 400 * (n + 1)));
    setTimeout(() => {
      running = false;
      if (!alive()) return;
      if (collected === gems.size && wasted === 0) {
        ctx.finish(`Every gem, no wasted steps, in ${tries} ${tries === 1 ? 'try' : 'tries'}! The loop was ${syntax.loop(start, end, step)}`);
      } else {
        ctx.board(`Got ${collected} of ${gems.size} gems and landed on ${wasted} empty ${wasted === 1 ? 'tile' : 'tiles'}.\nChange start, end or step and Run again.`);
        moveTo(robot, `${x(0)} 1.1 -3.4`, 300);
      }
    }, 400 * (visits.length + 1) + 300);
  }
}

function indexLockers(ctx) {
  const count = between(6, 8);
  const values = distinctNumbers(count, 10, 99);
  const syntax = SYNTAX[ctx.language];
  const x = (i) => ((i - (count - 1) / 2) * 0.55).toFixed(2);
  const tasks = shuffle([
    () => { const k = between(0, count - 1); return { text: `arr[${k}]`, index: k }; },
    () => ({ text: syntax.last, index: count - 1 }),
    () => { const d = between(2, 3); return { text: syntax.fromEnd(d), index: count - d }; },
    () => ({ text: 'arr[0]', index: 0 }),
    () => { const i = between(0, count - 2); return { text: `arr[i + 1], when i is ${i}`, index: i + 1 }; },
    () => { const k = between(0, count - 1); return { text: `the locker holding ${values[k]}`, index: k }; },
  ]).map((task) => task())
    // Two templates can name the same locker the same way (arr[0]); keep each wording once.
    .filter((task, i, all) => all.findIndex((other) => other.text === task.text) === i)
    .slice(0, 5);
  let current = 0;
  let mistakes = 0;
  const alive = ctx.alive;

  write(make('a-entity', { position: '0 2.05 -2.6' }, ctx.root), `arr has ${count} elements`, { width: 2.4 });
  const lockers = values.map((value, i) => {
    write(make('a-entity', { position: `${x(i)} 0.85 -2.5` }, ctx.root), i, { width: 1.8 });
    const locker = block(ctx.root, { position: `${x(i)} 1.35 -2.6`, size: [0.45, 0.7, 0.3], color: '#577590', textColor: '#ffffff', text: '?', textWidth: 2.4,
      onHit: () => open(i) });
    return locker;
  });
  const ask = () => ctx.board(`Open ${tasks[current].text}\nLocker ${current + 1} of ${tasks.length}. Numbers under the lockers are indexes.`);

  function open(i) {
    if (ctx.over) return;
    const locker = lockers[i];
    write(locker.face, values[i], { width: 2.4, color: '#ffffff' });
    setTimeout(() => alive() && write(locker.face, '?', { width: 2.4, color: '#ffffff' }), 900);
    if (i === tasks[current].index) {
      flash(locker, '#2b9348');
      current += 1;
      if (current === tasks.length) ctx.finish(mistakes ? `All ${tasks.length} lockers, with ${mistakes} wrong ${mistakes === 1 ? 'try' : 'tries'}. Watch for off-by-one!` : `All ${tasks.length} lockers with no mistakes!`);
      else ask();
    } else {
      flash(locker, '#e63946');
      mistakes += 1;
      ctx.board(`That was arr[${i}]. Open ${tasks[current].text}\nLocker ${current + 1} of ${tasks.length}.`);
    }
  }
  ask();
}

function logicGate(ctx) {
  const s = SYNTAX[ctx.language];
  const a = between(3, 12);
  const b = a + between(3, 6);
  const rules = [
    { text: `x > ${a}`, test: (x) => x > a },
    { text: `x % 2 ${s.eq} 0`, test: (x) => x % 2 === 0 },
    { text: `x > ${a} ${s.and} x < ${b}`, test: (x) => x > a && x < b },
    { text: `x < ${a} ${s.or} x > ${b}`, test: (x) => x < a || x > b },
    { text: s.not(`x ${s.eq} ${a}`), test: (x) => x !== a },
    { text: `x % 3 ${s.eq} 0 ${s.or} x > ${b}`, test: (x) => x % 3 === 0 || x > b },
    { text: `x >= ${a} ${s.and} x % 2 ${s.eq} 1`, test: (x) => x >= a && x % 2 === 1 },
  ];
  const rule = pick(rules);
  const rounds = 8;
  let done = 0;
  let right = 0;
  let ball = null;
  let timer = null;
  const alive = ctx.alive;

  write(make('a-entity', { position: '0 2.1 -2.6' }, ctx.root), s.cond(rule.text), { width: 3.4, font: 'sourcecodepro', wrap: 34 });
  const gate = (label, color, at, answer) => block(ctx.root, { position: `${at} 1.0 -2.4`, size: [0.9, 0.5, 0.12], color, textColor: '#ffffff', text: label, textWidth: 2.6,
    onHit: () => choose(answer) });
  gate('TRUE', '#2b9348', -0.9, true);
  gate('FALSE', '#c1121f', 0.9, false);

  function next() {
    if (done === rounds) {
      ctx.finish(`${right} of ${rounds} right for ${s.cond(rule.text)}`);
      return;
    }
    // Numbers near the edges of the rule teach the most, so pick around a and b half the time.
    const x = Math.random() < 0.5 ? pick([a - 1, a, a + 1, b - 1, b, b + 1]) : between(0, 24);
    ball = make('a-sphere', { position: '0 1.6 -4.2', radius: 0.22, color: '#ffd166' }, ctx.root);
    ball.x = Math.max(0, x);
    write(make('a-entity', { position: '0 0 0.23' }, ball), `x = ${ball.x}`, { width: 1.6 });
    moveTo(ball, '0 1.6 -2.6', 6000);
    ctx.board(`Is it true for x = ${ball.x}? Hit TRUE or FALSE before the ball reaches you.\n${right} right of ${done}.`);
    clearTimeout(timer);
    timer = setTimeout(() => choose(null), 6000);
  }

  function choose(answer) {
    if (!ball || ctx.over || !alive()) return;
    clearTimeout(timer);
    const truth = rule.test(ball.x);
    const current = ball;
    ball = null;
    done += 1;
    if (answer === truth) {
      right += 1;
      moveTo(current, truth ? '-0.9 1.0 -2.4' : '0.9 1.0 -2.4', 300);
    } else {
      current.setAttribute('color', '#e63946');
      ctx.board(`x = ${current.x} makes it ${truth ? 'TRUE' : 'FALSE'}.\n${right} right of ${done}.`);
    }
    setTimeout(() => { current.remove(); if (alive()) next(); }, answer === truth ? 500 : 1600);
  }
  next();
}

function bitLights(ctx) {
  const bits = [128, 64, 32, 16, 8, 4, 2, 1];
  const goals = 5;
  const on = new Array(8).fill(false);
  let goal = between(1, 255);
  let made = 0;
  const started = Date.now();
  const alive = ctx.alive;
  const x = (i) => ((i - 3.5) * 0.45).toFixed(2);

  const bulbs = bits.map((value, i) => {
    write(make('a-entity', { position: `${x(i)} 0.95 -2.6` }, ctx.root), value, { width: 1.6 });
    const bulb = make('a-sphere', { position: `${x(i)} 1.3 -2.6`, radius: 0.17, color: '#6c757d', class: 'hit' }, ctx.root);
    bulb.addEventListener('click', () => toggle(i));
    return bulb;
  });
  const total = () => bits.reduce((sum, value, i) => sum + (on[i] ? value : 0), 0);
  const binary = () => on.map((bit) => (bit ? 1 : 0)).join('');
  const show = () => ctx.board(`Light up bits that add up to ${goal}.\nNow: ${total()} (${binary()})   Number ${made + 1} of ${goals}`);

  function toggle(i) {
    if (ctx.over) return;
    on[i] = !on[i];
    bulbs[i].setAttribute('color', on[i] ? '#ffd60a' : '#6c757d');
    if (total() === goal) {
      made += 1;
      if (made === goals) {
        ctx.finish(`${goals} numbers in ${Math.round((Date.now() - started) / 1000)} seconds. ${goal} is ${binary()} in binary.`);
        return;
      }
      ctx.board(`${goal} is ${binary()} in binary!`);
      setTimeout(() => {
        if (!alive()) return;
        on.fill(false);
        bulbs.forEach((bulb) => bulb.isConnected && bulb.setAttribute('color', '#6c757d'));
        goal = between(1, 255);
        show();
      }, 1200);
    } else {
      show();
    }
  }
  show();
}

function codeBuilder(ctx) {
  const lines = ctx.code;
  let order = shuffle(lines.map((_, i) => i));
  while (lines.length > 1 && order.every((value, i) => lines[value] === lines[i])) order = shuffle(order);
  let next = 0;
  let mistakes = 0;
  // Scrambled lines in a column on the right; the program builds up on the left, top to bottom.
  const row = (n) => (2.15 - n * 0.27).toFixed(2);
  const widthOf = (text) => Math.min(2.1, Math.max(0.7, text.length * 0.045 + 0.1));

  write(make('a-entity', { position: '-1.15 2.38 -2.6' }, ctx.root), 'Your program', { width: 1.8 });
  write(make('a-entity', { position: '1.15 2.38 -2.6' }, ctx.root), 'Scrambled lines', { width: 1.8 });
  order.forEach((lineIndex, n) => {
    const text = lines[lineIndex];
    const width = widthOf(text);
    const piece = block(ctx.root, {
      position: `1.15 ${row(n)} -2.6`, size: [width, 0.22, 0.05], color: '#212529', textColor: '#e9ecef', text,
      // A-Frame's text width is the width of wrapCount characters, so this fits the line in its block.
      textWidth: width - 0.08, wrap: Math.max(8, text.length + 1), font: 'sourcecodepro',
      onHit: () => place(piece, lineIndex),
    });
    write(piece.face, text, { width: width - 0.08, wrap: Math.max(8, text.length + 1), font: 'sourcecodepro', color: '#e9ecef', align: 'left' });
  });
  const ask = () => ctx.board(`Rebuild the lesson's code: hit its lines in order, top to bottom.\nLine ${next + 1} of ${lines.length}`);

  function place(piece, lineIndex) {
    if (ctx.over || piece.placed) return;
    // Two lines can be the same text (a closing brace), so either one counts.
    if (lines[lineIndex] === lines[next]) {
      piece.placed = true;
      piece.classList.remove('hit');
      piece.baseColor = '#1b4332';
      piece.setAttribute('color', piece.baseColor);
      moveTo(piece, `${(-1.15 - (2.1 - Number(piece.getAttribute('width'))) / 2).toFixed(2)} ${row(next)} -2.6`);
      next += 1;
      if (next === lines.length) ctx.finish(mistakes ? `Rebuilt with ${mistakes} wrong ${mistakes === 1 ? 'pick' : 'picks'}.` : 'Rebuilt perfectly!');
      else ask();
    } else {
      flash(piece, '#c1121f');
      mistakes += 1;
    }
  }
  ask();
}

const PLAYS = { sort: crateSort, loop: loopLauncher, array: indexLockers, logic: logicGate, binary: bitLights, code: codeBuilder };

/**
 * Builds the scene in host and starts the first round. Resolves to {scene, nextRound, game()} once
 * it has loaded; game() is the key of the round being played.
 */
export async function playRecipe(host, recipe, { height = '420px', onRound = () => {} } = {}) {
  await prepareAframe();
  host.replaceChildren();
  const scene = make('a-scene', { embedded: '', 'vr-mode-ui': 'enabled: true', 'ocs-spectator': '', renderer: 'antialias: true' });
  scene.style.height = height;
  scene.style.display = 'block';
  const sky = make('a-sky', {}, scene);
  const ground = make('a-plane', { rotation: '-90 0 0', width: '30', height: '30' }, scene);
  make('a-plane', { position: '0 2.95 -3.1', width: '4.6', height: '0.75', color: '#ffffff', opacity: '0.92' }, scene);
  const board = make('a-entity', { position: '0 2.95 -3.08' }, scene);
  const root = make('a-entity', {}, scene);
  const rig = make('a-entity', { camera: '', 'look-controls': '', 'wasd-controls': 'enabled: false', position: '0 1.6 0' }, scene);
  make('a-entity', { cursor: 'rayOrigin: mouse', raycaster: 'objects: .hit' }, rig);
  make('a-entity', { 'laser-controls': 'hand: right', raycaster: 'objects: .hit' }, scene);
  make('a-entity', { 'laser-controls': 'hand: left', raycaster: 'objects: .hit' }, scene);
  host.append(scene);
  await new Promise((resolve) => (scene.hasLoaded ? resolve() : scene.addEventListener('loaded', resolve, { once: true })));

  let queue = [];
  let current = null;
  let round = 0;
  let token = { on: true };
  const ctx = {
    root,
    language: recipe.language,
    code: recipe.code,
    over: false,
    alive: () => false,
    board: (text) => write(board, text, { width: 4.3, wrap: 52 }),
    finish(message) {
      ctx.over = true;
      ctx.board(`${message}\nHit Next round for a new game.`);
      block(root, { position: '0 0.55 -2.2', size: [1, 0.3, 0.1], color: '#3a86ff', textColor: '#ffffff', text: 'Next round', textWidth: 2.2, onHit: nextRound });
    },
  };

  function nextRound() {
    if (!queue.length) queue = shuffle(recipe.games);
    // Don't play the same game twice in a row when there is another.
    if (recipe.games.length > 1 && queue[0] === current) queue.push(queue.shift());
    current = queue.shift();
    round += 1;
    const world = pick(WORLDS);
    sky.setAttribute('color', world.sky);
    ground.setAttribute('color', world.ground);
    root.replaceChildren();
    ctx.over = false;
    // A timer left over from the last round checks its own round's alive() and stops.
    token.on = false;
    const mine = { on: true };
    token = mine;
    ctx.alive = () => mine.on;
    PLAYS[current](ctx);
    onRound({ game: current, name: GAMES[current].name, round });
  }

  nextRound();
  return { scene, nextRound, game: () => current };
}
