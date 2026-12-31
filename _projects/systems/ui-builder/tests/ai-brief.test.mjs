import test from 'node:test';
import assert from 'node:assert/strict';
import { AiBrief, clipText } from '../js/ai-brief.js';
import { GitHubProject } from '../js/github-project.js';
import { loadAiRegistry, needsRuby } from './helpers.mjs';

const FLOOD = {
  prompt: 'A page for our flood alert app.',
  name: 'Maya Lopez',
  course: { value: 'csp', label: 'AP CSP' },
  team: { id: 7, name: 'Binary Beasts' },
  github: 'maya-codes',
  repo: new GitHubProject({ owner: 'binary-beasts', name: 'flood-watch', about: 'Text alerts', site: 'https://floodwatch.example.org', languages: ['Python', 'raspberry-pi'], readme: 'Three sensors.', pictures: [{ url: 'https://raw.githubusercontent.com/binary-beasts/flood-watch/main/map.png', alt: 'The map' }], hasIssues: true }),
  notes: 'Demo: https://youtu.be/dQw4w9WgXcQ',
};

test('the notes hold what the person gave, and only a first name', needsRuby, () => {
  const text = new AiBrief(loadAiRegistry(), FLOOD).text();
  for (const line of ['A page for our flood alert app.', 'First name: Maya', 'Class: AP CSP', 'Team: Binary Beasts', 'GitHub: https://github.com/maya-codes', 'Made with: Python, Raspberry Pi', 'Three sensors.', 'main/map.png (The map)', 'Demo: https://youtu.be/dQw4w9WgXcQ']) {
    assert.ok(text.includes(line), line);
  }
  assert.doesNotMatch(text, /Lopez/);
});

test('what is left off isn\'t in the notes, not even as an empty heading', needsRuby, () => {
  assert.equal(new AiBrief(loadAiRegistry(), { prompt: 'about me' }).text(), 'THE PAGE THEY WANT\nabout me');
});

test('a block that needs something is offered only when the person gave it', needsRuby, () => {
  const registry = loadAiRegistry();
  const all = new AiBrief(registry, FLOOD).blocks({ spring: true });
  for (const type of ['chat', 'members', 'kanban', 'image', 'video', 'embed', 'calendar', 'feedback']) assert.ok(all.includes(type), type);
  const few = new AiBrief(registry, { prompt: 'about me' }).blocks({ spring: true });
  for (const type of ['chat', 'members', 'kanban', 'image', 'video', 'embed', 'calendar', 'api_data']) assert.ok(!few.includes(type), type);
  assert.ok(few.includes('feedback'));
  assert.ok(!new AiBrief(registry, FLOOD).blocks({ spring: false }).includes('feedback'), 'not on a site without Spring');
  assert.ok(few.length > 12);
});

test('the instructions describe every offered block and leave no placeholder', needsRuby, () => {
  const registry = loadAiRegistry();
  const brief = new AiBrief(registry, FLOOD);
  const text = brief.instructions({ spring: true });
  for (const type of brief.blocks({ spring: true })) assert.match(text, new RegExp(`^${type}: `, 'm'));
  assert.doesNotMatch(text, /\{(?:blocks|layouts|styles|example)\}/);
  assert.match(text, /sidebar_left \(/);
  assert.ok(text.length < 12000, `instructions are ${text.length} characters; Groq's free tier takes about 8,000 tokens a minute`);
});

test('long material is cut at a word and the prompt limits are the registry\'s', needsRuby, () => {
  const registry = loadAiRegistry();
  const brief = new AiBrief(registry, { prompt: 'word '.repeat(2000), notes: 'note '.repeat(5000) });
  assert.ok(brief.prompt.length <= registry.ai.limits.prompt_max);
  assert.ok(brief.notes.length <= registry.ai.limits.notes_max);
  assert.equal(clipText('one two three', 9), 'one two');
});

test('an odd GitHub ID never becomes a link', needsRuby, () => {
  for (const github of ['a/b', 'x y', '-dash', '../x', '']) assert.equal(new AiBrief(loadAiRegistry(), { prompt: 'x', github }).github, '');
});
