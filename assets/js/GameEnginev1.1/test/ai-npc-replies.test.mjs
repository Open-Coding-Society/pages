import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function setup() {
  const source = readFileSync(new URL('../essentials/AiNpc.js', import.meta.url), 'utf8')
    .replace(/^import .*;$/gm, '')
    .replace(/^export default AiNpc;$/m, '');
  const timers = [];
  const replies = [];
  const AiNpc = vm.runInNewContext(`${source}\nAiNpc`, {
    pythonURI: 'https://flask.test', fetchOptions: {}, console,
    setTimeout: callback => timers.push(callback),
    fetch: () => new Promise(resolve => replies.push(
      response => resolve({ json: async () => ({ status: 'ok', response }) }),
    )),
  });
  const area = { textContent: '', style: {}, isConnected: true };
  const npc = { spriteData: { id: 'guide', chatHistory: [] } };
  return {
    area,
    ask: message => AiNpc.sendPromptToBackend(npc, message, area),
    replies,
    typeCharacters: count => { for (let i = 0; i < count && timers.length; i += 1) timers.shift()(); },
  };
}

test('a second question replaces a reply that is still being typed', async () => {
  const { area, ask, replies, typeCharacters } = setup();
  const first = ask('one');
  replies[0]('The first answer');
  await first;
  typeCharacters(4);
  assert.equal(area.textContent, 'The f');

  const second = ask('two');
  typeCharacters(3);
  assert.equal(area.textContent, 'Thinking...');

  replies[1]('Second');
  await second;
  typeCharacters(100);
  assert.equal(area.textContent, 'Second');
});

test('two replies that arrive together are not mixed', async () => {
  const { area, ask, replies, typeCharacters } = setup();
  const asked = [ask('one'), ask('two')];
  replies[0]('AAAA');
  replies[1]('BBBB');
  await Promise.all(asked);
  typeCharacters(100);
  assert.equal(area.textContent, 'BBBB');
});
