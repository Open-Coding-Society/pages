import test from 'node:test';
import assert from 'node:assert/strict';
import GameObject from '../essentials/GameObject.js';

function object(id, x, reactions = []) {
  const result = Object.create(GameObject.prototype);
  const rect = { x };
  Object.assign(result, {
    rect, hitbox: {}, transform: {}, velocity: { x: 0, y: 0 },
    state: { collisionEvents: [], movement: {} },
    spriteData: { id, reaction: () => reactions.push(id) },
    canvas: {
      id,
      getBoundingClientRect: () => ({
        left: rect.x, right: rect.x + 20, top: 0, bottom: 20, width: 20, height: 20,
      }),
    },
  });
  return result;
}

test('leaving one object while still touching another ends only that collision', () => {
  const reactions = [];
  const player = object('player', 0);
  const wall = object('wall', -10);
  const npc = object('npc', 10, reactions);
  player.gameEnv = { gameObjects: [player, wall, npc] };

  player.collisionChecks();
  assert.deepEqual(player.state.collisionEvents, ['wall', 'npc']);

  npc.rect.x = 500;
  player.collisionChecks();
  assert.deepEqual(player.state.collisionEvents, ['wall']);

  npc.rect.x = 10;
  player.collisionChecks();
  assert.deepEqual(player.state.collisionEvents, ['wall', 'npc']);
  assert.deepEqual(reactions, ['npc', 'npc'], 'touching it again reacts again');

  wall.rect.x = npc.rect.x = 500;
  player.collisionChecks();
  assert.deepEqual(player.state.collisionEvents, []);
});
