// Stars for the missions a learner has finished, by Unit 4 topic: the rules, then the drawing.
// The rule and the topics are data/progress_map.yml. The results are GET /api/learners/<uid>/progress, which has every
// run, and not an assignment's best_score, which only has the runs since it was assigned.
import { counted, showTime } from './assignment-words.js';
import { fill, make } from './dom.js';
import { heading, listTable, siteHref, text } from './progress-parts.js';

const MOST = 3; // stars for one mission

/**
 * 0 to 3 stars for one module of the progress answer, by the game's rule. Finishing is one star whatever the score,
 * even with no score (an old import), and with no finished run there is none. null when there is no rule.
 */
export function starsFor(line, rule) {
  if (!rule) return null;
  if (!line?.completed) return 0;
  const best = line.best_score ?? -1;
  if (best >= rule.three) return 3;
  return best >= rule.two ? 2 : 1;
}

/** {mission, module, topic} for a mission on the map, or null. A mission's own topic goes before its module's. */
export function findMission(map, missionId) {
  for (const module of map?.modules ?? []) {
    const mission = (module.missions ?? []).find(({ id }) => id === missionId);
    if (mission) return { mission, module, topic: topicOf(map, module, mission) };
  }
  return null;
}

const topicOf = (map, module, mission) => (map.topics ?? []).find(({ id }) => id === (mission.topic ?? module.topic)) ?? null;

/** When a mission was last finished. The recent runs know when they were played; older ones only when they were sent. */
function lastPlayed(line, progress) {
  const run = (progress?.recent_sessions ?? []).find(({ module, status }) => module === line.module && status === 'completed');
  return run?.played_at ?? run?.completed_at ?? line.last_completed_at ?? null;
}

/**
 * The map with a learner's results on it: [{topic, missions: [{id, title, line, stars, playedAt}], adventures, finished,
 * stars, most}]. `topic` is null for the last group, which has missions with no topic and played ones the map doesn't
 * know, so nothing anyone played goes missing. `titles` names those by id.
 */
export function topicGroups(map, progress, titles = {}) {
  const rule = map?.stars ?? null;
  const left = new Map((progress?.modules ?? []).map((line) => [line.module, line]));
  const groups = new Map([...(map?.topics ?? []), null].map((topic) => [topic, { topic, missions: [], adventures: [] }]));
  const add = (group, id, title) => {
    const line = left.get(id) ?? null;
    left.delete(id);
    group.missions.push({ id, title, line, stars: starsFor(line, rule), playedAt: line?.completed ? lastPlayed(line, progress) : null });
  };
  for (const module of map?.modules ?? []) {
    for (const mission of module.missions ?? []) {
      const group = groups.get(topicOf(map, module, mission));
      add(group, mission.id, mission.title);
      if (module.adventure && !group.adventures.includes(module)) group.adventures.push(module);
    }
  }
  for (const id of [...left.keys()]) add(groups.get(null), id, titles[id] ?? id);
  return [...groups.values()].filter(({ missions }) => missions.length).map((group) => ({ ...group, ...totals(group.missions, rule) }));
}

function totals(missions, rule) {
  return {
    finished: missions.filter(({ line }) => line?.completed).length,
    stars: rule ? missions.reduce((sum, { stars }) => sum + stars, 0) : null,
    most: rule ? missions.length * MOST : null,
  };
}

/** The totals of every topic together: {finished, missions, stars, most}. */
export function mapTotals(groups) {
  const sum = (count) => groups.reduce((total, group) => total + count(group), 0);
  const starred = groups.length > 0 && groups[0].stars !== null;
  return {
    finished: sum(({ finished }) => finished),
    missions: sum(({ missions }) => missions.length),
    stars: starred ? sum(({ stars }) => stars) : null,
    most: starred ? sum(({ most }) => most) : null,
  };
}

/** Stars to look at, read out as "2 of 3 stars". */
export const starMarks = (stars, words) => make('b', {
  className: 'vr-hub__stars', role: 'img', 'aria-label': fill(words.stars.of, { stars, most: MOST }),
}, '★'.repeat(stars) + '☆'.repeat(MOST - stars));

/** "3 of 8 missions finished, 7 of 24 stars", without the stars when there is no rule for them. */
export function totalsText({ finished, missions, stars, most }, words) {
  return fill(stars === null ? words.stars.finished : words.stars.totals, { finished, missions, stars, most });
}

function missionAbout({ line, playedAt }, words) {
  if (!line) return words.stars.not_tried;
  if (!line.completed) return words.stars.not_finished;
  return [
    line.best_score === null || line.best_score === undefined ? words.stars.no_score : fill(words.stars.best, { score: line.best_score }),
    counted(words.stars.runs, line.sessions_completed),
    playedAt ? fill(words.stars.last_played, { time: showTime(playedAt) }) : null,
  ].filter(Boolean).join(' ');
}

const missionRow = (mission, words) => [
  make('div', {}, make('strong', {}, mission.title), make('br'), make('small', {}, missionAbout(mission, words))),
  mission.stars === null ? words.stars[mission.line?.completed ? 'yes_finished' : 'not_yet'] : starMarks(mission.stars, words),
];

/** Links in a sentence: "Read about these adventures: Build a Computer, Build a Network". */
const linkLine = (label, links, baseurl) => make('p', { className: 'ocs__text' }, `${label} `,
  ...links.flatMap(({ title, url }, index) => [index ? ', ' : null, make('a', { href: siteHref(baseurl, url) }, title)]));

function topicSection(group, words, baseurl) {
  const { topic, missions, adventures, finished } = group;
  const title = topic?.title ?? words.stars.other;
  const summary = totalsText({ ...group, missions: missions.length }, words);
  return make('section', { className: 'ocs__stack' },
    heading('h3', title),
    topic?.note ? text(topic.note) : null,
    text(summary),
    make('progress', { className: 'ocs__progress', max: missions.length, value: finished, 'aria-label': `${title}: ${summary}` }),
    topic?.lesson ? linkLine(words.stars.lesson, [topic.lesson], baseurl) : null,
    adventures.length ? linkLine(words.stars.adventures, adventures.map((module) => ({ title: module.title, url: module.adventure })), baseurl) : null,
    // 30 missions are a lot to scroll past, so a topic nobody has started yet stays folded.
    make('details', { open: missions.some(({ line }) => line) },
      make('summary', {}, counted(words.stars.show, missions.length)),
      listTable(title, [words.stars.mission, words.stars.stars], missions.map((mission) => missionRow(mission, words)))));
}

/** The whole map as an element. `groups` is topicGroups(). */
export function drawStarMap({ groups, words, baseurl = '', rule = null }) {
  if (!groups.length) return text(words.stars.nothing);
  return make('div', { className: 'ocs__stack ocs__stack--wide' },
    make('p', {}, make('strong', {}, totalsText(mapTotals(groups), words))),
    rule ? text(fill(words.stars.rule, rule)) : null,
    ...groups.map((group) => topicSection(group, words, baseurl)));
}
