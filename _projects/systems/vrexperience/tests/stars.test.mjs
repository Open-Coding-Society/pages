import test from 'node:test';
import assert from 'node:assert/strict';
import { words } from './helpers.mjs';
import { HTML, line, map, progress, realMap } from './progress-fixtures.mjs';
import { drawStarMap, findMission, mapTotals, starsFor, topicGroups } from '../js/star-map.js';

const WORDS = words();
const draw = (theMap, answer, options = {}) => drawStarMap({ groups: topicGroups(theMap, answer), words: WORDS, rule: theMap?.stars, ...options });
const marks = (element) => element.querySelectorAll('b[role="img"]').map((mark) => mark.getAttribute('aria-label'));

test('stars follow the game: 1 for finishing, 2 from 80 and 3 from 100', () => {
  const stars = (best_score, more) => starsFor(line('net.switch', { best_score, ...more }), map.stars);
  assert.deepEqual([0, 79, 80, 99, 100].map((score) => stars(score)), [1, 1, 2, 2, 3]);
  assert.equal(stars(null), 1, 'an old import can be finished with no score');
  assert.equal(stars(null, { completed: false }), 0, 'started is not finished, even though the first star needs 0');
  assert.equal(stars(100, { completed: false }), 0);
  assert.equal(starsFor(undefined, map.stars), 0);
  assert.equal(starsFor(line('net.switch'), undefined), null, 'no rule, so nothing can be said');
});

test('a mission counts for its own topic before its module\'s, and each topic has its totals', () => {
  const [internet, faults, ...rest] = topicGroups(map, progress([line('net.switch', { best_score: 100 }), line('net.redundancy', { best_score: 80 })]));
  assert.deepEqual(rest, []);
  assert.deepEqual(internet.missions.map(({ id }) => id), ['net.switch', 'net.router']);
  assert.deepEqual([internet.finished, internet.stars, internet.most], [1, 3, 6]);
  assert.deepEqual(faults.missions.map(({ id }) => id), ['net.redundancy']);
  assert.deepEqual([faults.finished, faults.stars, faults.most], [1, 2, 3]);
  assert.deepEqual(mapTotals([internet, faults]), { finished: 2, missions: 3, stars: 5, most: 9 });
  assert.equal(findMission(map, 'net.redundancy').topic.id, 'faults');
  assert.equal(findMission(map, 'net.gone'), null);
  assert.equal(findMission(null, 'net.switch'), null);
});

test('stars are read out, and each topic links to its lesson and adventure under the site\'s baseurl', () => {
  const element = draw(map, progress([line('net.switch', { best_score: 85 })]), { baseurl: '/pages' });
  assert.deepEqual(marks(element), ['2 of 3 stars', '0 of 3 stars', '0 of 3 stars']);
  const links = element.querySelectorAll('a').map(({ href }) => href);
  assert.deepEqual(links, ['/pages/network/stack', '/pages/vrexperience/adventures/build-a-network', '/pages/vrexperience/adventures/build-a-network']);
  assert.match(element.textContent, /A loose fit\./);
  assert.match(element.textContent, /1 of 3 missions finished, 2 of 9 stars/);
});

test('without a map, and for a mission the map does not know, what was played still shows', () => {
  const answer = progress([line('net.switch'), line('old.mission', { best_score: null })]);
  for (const none of [null, undefined, {}]) {
    const element = draw(none, answer);
    assert.match(element.textContent, /net\.switch/);
    assert.match(element.textContent, /Best score 90/);
    assert.deepEqual(marks(element), []);
  }
  const known = drawStarMap({ groups: topicGroups(map, answer, { 'old.mission': HTML }), words: WORDS, rule: map.stars });
  assert.ok(known.textContent.includes(WORDS.stars.other));
  assert.ok(known.textContent.includes(HTML), 'a title is shown as text');
  assert.equal(known.querySelector('img'), null);
  assert.equal(draw(null, progress()).textContent, WORDS.stars.nothing);
});

test('last played is when the run was played, not when the headset sent it', () => {
  const recent = [
    { module: 'net.switch', status: 'started', played_at: null, completed_at: null },
    { module: 'net.switch', status: 'completed', played_at: '2026-12-01T18:00:00Z', completed_at: '2026-12-05T18:00:00Z' },
  ];
  const sent = '2026-12-05T18:00:00Z';
  const playedAt = (...args) => topicGroups(map, progress(...args))[0].missions[0].playedAt;
  assert.equal(playedAt([line('net.switch', { last_completed_at: sent })], recent), '2026-12-01T18:00:00Z');
  assert.equal(playedAt([line('net.switch', { last_completed_at: sent })]), sent, 'too old for the recent runs');
  assert.equal(playedAt([line('net.switch', { completed: false, last_completed_at: null })], recent.slice(0, 1)), null);
});

test('the real map: all 30 missions under the four topics, with every address as it is written', () => {
  const real = realMap();
  const groups = topicGroups(real, progress([line('build_network.redundancy', { best_score: 100 })]));
  assert.deepEqual(groups.map(({ topic }) => topic.id), ['hardware', 'internet', 'fault_tolerance', 'parallel']);
  assert.deepEqual(mapTotals(groups), { finished: 1, missions: 30, stars: 3, most: 90 });
  assert.equal(groups[2].stars, 3);
  const element = drawStarMap({ groups, words: WORDS, rule: real.stars, baseurl: '' });
  const links = element.querySelectorAll('a').map(({ href }) => href);
  for (const { lesson } of real.topics) assert.ok(links.includes(lesson.url), lesson.url);
  for (const { adventure } of real.modules) assert.ok(links.includes(adventure), adventure);
  assert.ok(element.textContent.includes(real.topics[0].note));
  assert.doesNotMatch(element.textContent, /\{\w+\}|undefined|null/);
});
