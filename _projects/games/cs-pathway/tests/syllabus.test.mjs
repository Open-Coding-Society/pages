import assert from 'node:assert/strict';
import test from 'node:test';
import { gameLevelClasses } from '../js/syllabus-game.js';

function setup(width = 350) {
  const root = new EventTarget();
  const codes = ['csse', 'csp', 'csa', 'csh'];
  root.querySelectorAll = () => codes.map(code => ({
    dataset: { syllabus: code, courseTitle: `${code.toUpperCase()} course` },
  }));
  const control = {
    isPaused: false,
    pauses: 0,
    resumes: 0,
    pause() { this.isPaused = true; this.pauses++; },
    resume() { this.isPaused = false; this.resumes++; },
  };
  const level = new gameLevelClasses[0]({
    gameContainer: { closest: () => root },
    gameControl: control,
    path: '/preview',
    innerWidth: width,
    innerHeight: 360,
  });
  return { root, control, level, codes };
}

test('each course character opens its own syllabus through the real click handler', () => {
  const { root, level, codes } = setup();
  const selections = [];
  root.addEventListener('ocs:course-syllabus', event => selections.push(event.detail.code));
  const guides = level.classes.slice(1);
  guides.forEach(guide => {
    const npc = Object.create(guide.class.prototype);
    npc.interact = guide.data.interact;
    npc.handleClick();
  });
  assert.deepEqual(selections, codes);
  assert(guides.every(guide => guide.data.INIT_POSITION.x < 350));
  assert(guides.every(guide => guide.data.src.startsWith('/preview/images/')));
  level.destroy();
});

test('syllabuses pause a running game and resume only what they paused', () => {
  const { root, control, level } = setup();
  root.dispatchEvent(new Event('ocs:syllabus-opened'));
  assert.equal(control.isPaused, true);
  root.dispatchEvent(new Event('ocs:syllabus-closed'));
  assert.equal(control.isPaused, false);
  control.pause();
  root.dispatchEvent(new Event('ocs:syllabus-opened'));
  root.dispatchEvent(new Event('ocs:syllabus-closed'));
  assert.equal(control.isPaused, true);
  assert.equal(control.resumes, 1);
  level.destroy();
});

test('paused characters do not open syllabuses and keyboard interaction can be repeated after closing', () => {
  const { root, control, level } = setup();
  let selections = 0;
  root.addEventListener('ocs:course-syllabus', () => {
    selections++;
    root.dispatchEvent(new Event('ocs:syllabus-opened'));
  });
  const guide = level.classes[1];
  const npc = Object.create(guide.class.prototype);
  npc.interact = guide.data.interact;
  npc.isInteracting = true;
  npc.interact();
  assert.equal(npc.isInteracting, false);
  assert.equal(control.isPaused, true);
  npc.handleClick();
  assert.equal(selections, 1);
  root.dispatchEvent(new Event('ocs:syllabus-closed'));
  npc.interact();
  assert.equal(selections, 2);
  level.destroy();
});

test('stopping a game removes its dialog lifecycle listeners before replay', () => {
  const { root, control, level } = setup();
  level.destroy();
  root.dispatchEvent(new Event('ocs:syllabus-opened'));
  root.dispatchEvent(new Event('ocs:syllabus-closed'));
  assert.equal(control.pauses, 0);
  assert.equal(control.resumes, 0);
});

test('phone-width course characters remain separated and fully inside the play area', () => {
  const { level } = setup(244);
  const guides = level.classes.slice(1).map(guide => guide.data);
  for (const [index, guide] of guides.entries()) {
    const size = 360 / guide.SCALE_FACTOR;
    const position = guide.INIT_POSITION;
    assert(position.x >= 0 && position.x + size <= 244);
    assert(position.y >= 0 && position.y + size <= 360);
    for (const other of guides.slice(index + 1)) {
      const next = other.INIT_POSITION;
      assert(Math.abs(position.x - next.x) >= size || Math.abs(position.y - next.y) >= size);
    }
  }
  level.destroy();
});
