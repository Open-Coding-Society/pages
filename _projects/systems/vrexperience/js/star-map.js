// Stars for the missions a learner has finished, by Unit 4 topic: the rules, then the drawing.
// The rule and the topics are data/progress_map.yml. The results are GET /api/learners/<uid>/progress, which has every
// run, and not an assignment's best_score, which only has the runs since it was assigned.
import { counted, showDay } from './assignment-words.js';
import { fill, make } from './dom.js';
import { listTable, PANEL, siteHref, STACK, text } from './progress-parts.js';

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
 * The map with a learner's results on it: [{topic, missions: [{id, title, adventure, line, stars, playedAt}], finished,
 * stars, most}]. `topic` is null for the last group, which has missions with no topic and played ones the map doesn't
 * know, so nothing anyone played goes missing. `titles` names those by id. `adventure` is the post about the mission.
 */
export function topicGroups(map, progress, titles = {}) {
  const rule = map?.stars ?? null;
  const left = new Map((progress?.modules ?? []).map((line) => [line.module, line]));
  const groups = new Map([...(map?.topics ?? []), null].map((topic) => [topic, { topic, missions: [] }]));
  const add = (group, id, title, adventure = null) => {
    const line = left.get(id) ?? null;
    left.delete(id);
    const playedAt = line?.completed ? lastPlayed(line, progress) : null;
    group.missions.push({ id, title, adventure, line, stars: starsFor(line, rule), playedAt });
  };
  for (const module of map?.modules ?? []) {
    for (const mission of module.missions ?? []) {
      add(groups.get(topicOf(map, module, mission)), mission.id, mission.title, module.adventure);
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

/** Stars to look at, read out as "2 of 3 stars". The earned ones are filled as well as coloured. */
export const starMarks = (stars, words) => make('b', {
  className: 'ocs__truncate', role: 'img', 'aria-label': fill(words.stars.of, { stars, most: MOST }),
}, make('b', { className: 'ocs__check' }, '★'.repeat(stars)), '☆'.repeat(MOST - stars));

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
    playedAt ? fill(words.stars.last_played, { time: showDay(playedAt) }) : null,
  ].filter(Boolean).join(' ');
}

/** A mission's title, as a link to the adventure about it when there is one. */
export const missionTitle = (title, adventure, baseurl) => (adventure
  ? make('a', { href: siteHref(baseurl, adventure) }, make('strong', {}, title)) : make('strong', {}, title));

const missionRow = (mission, words, baseurl) => [
  make('div', {}, missionTitle(mission.title, mission.adventure, baseurl), text(missionAbout(mission, words))),
  mission.stars === null ? words.stars[mission.line?.completed ? 'yes_finished' : 'not_yet'] : starMarks(mission.stars, words),
];

/** One topic: its stars, how much of it is finished, its lesson, and its missions folded away. */
function topicCard(group, { words, baseurl, level }) {
  const { topic, missions, finished, stars, most } = group;
  const title = topic?.title ?? words.stars.other;
  const count = { finished, missions: missions.length, stars, most };
  return make('div', { className: `${STACK} ocs__stack--tight ${PANEL}` },
    make(level, { className: 'ocs__hub-card-title' }, title),
    make('div', { className: 'ocs__bar-row' },
      make('strong', {}, fill(words.stars.done, count)), // no ocs__bar-name, which would cut it short in a narrow pane
      stars === null ? null : make('b', { className: 'ocs__bar-value' },
        make('b', { className: stars ? 'ocs__check' : 'ocs__text', 'aria-hidden': 'true' }, stars ? '★ ' : '☆ '), fill(words.stars.of, { stars, most })),
      make('progress', { className: 'ocs__progress', max: missions.length, value: finished, 'aria-label': `${title}: ${totalsText(count, words)}` })),
    topic?.lesson ? make('p', {}, `${words.stars.lesson} `, make('a', { href: siteHref(baseurl, topic.lesson.url) }, topic.lesson.title)) : null,
    // 30 missions are a lot to scroll past, so every list starts folded, whatever was played.
    make('details', { className: 'ocs__fold', 'data-fold': topic?.id ?? 'other' },
      make('summary', {}, counted(words.stars.show, missions.length)),
      topic?.note ? text(topic.note) : null,
      listTable(title, [words.stars.mission, words.stars.stars], missions.map((mission) => missionRow(mission, words, baseurl)))));
}

const stat = (value, label) => make('div', { className: 'ocs__readout-item' }, make('dt', {}, label), make('dd', {}, value));

/** The whole map as an element. `groups` is topicGroups(). `level` is the topics' heading, under whatever the map is in. */
export function drawStarMap({ groups, words, baseurl = '', rule = null, level = 'h3' }) {
  if (!groups.length) return text(words.stars.nothing);
  const { finished, missions, stars, most } = mapTotals(groups);
  const part = (some, all) => fill(words.stars.part, { some, all });
  return make('div', { className: 'ocs__stack' },
    make('dl', { className: 'ocs__readout' },
      stat(part(finished, missions), words.stars.missions),
      stars === null ? null : stat(part(stars, most), words.stars.stars)),
    rule ? text(fill(words.stars.rule, rule)) : null,
    make('div', { className: 'ocs__grid ocs__grid--fit cols-2' }, ...groups.map((group) => topicCard(group, { words, baseurl, level }))));
}
