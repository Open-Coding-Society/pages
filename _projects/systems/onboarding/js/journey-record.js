// The Journey Check-in record: what the onboarding games saved for one student, as table
// rows for the check-in panel and as Markdown for the AI-graded submission.
// Pure functions: the caller loads the data (Flask game profile, OnboardingStore unlocks,
// Spring /api/cs-pathway/scores) and passes it in.
import { CHALLENGES } from './onboarding-data.js';
import { pathwayEvidence } from './profile-evidence.js';

const UNLOCKED = 'Unlocked';
const NOT_UNLOCKED = 'Not yet unlocked';
const NO_PROGRESS = 'No progress saved';

/**
 * Challenges that are games, in card order. Builders (`direct`) have no saved
 * progress, and the check-in (`checkIn`) is where this record is submitted.
 */
const GAMES = CHALLENGES.filter(challenge => !challenge.direct && !challenge.checkIn);

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function checkInputs({ gameProfile, unlocked, scores }) {
  if (gameProfile !== null && !isObject(gameProfile)) {
    throw new Error('The game profile must be an object or null.');
  }
  if (!Array.isArray(unlocked) || !unlocked.every(id => typeof id === 'string')) {
    throw new Error('Unlocked challenges must be a list of challenge IDs.');
  }
  if (!Array.isArray(scores)) {
    throw new Error('Level scores must be a list.');
  }
}

/** One game's saved percent, e.g. "60% complete", or "Finished" at 100. */
function scoreResult(score) {
  const percent = score.percentComplete;
  if (typeof percent !== 'number' || !Number.isFinite(percent) || percent < 0 || percent > 100) {
    throw new Error(`The saved score for ${score.levelKey} is not a percentage from 0 to 100.`);
  }
  return score.finished === true || percent === 100 ? 'Finished' : `${Math.round(percent)}% complete`;
}

function levelRows(scores) {
  const byKey = new Map();
  for (const score of scores) {
    if (!isObject(score) || typeof score.levelKey !== 'string') {
      throw new Error('Each level score needs a levelKey.');
    }
    byKey.set(score.levelKey, score);
  }
  return GAMES.map(game => ({
    name: game.title,
    result: byKey.has(game.id) ? scoreResult(byKey.get(game.id)) : NO_PROGRESS,
  }));
}

/**
 * Builds the journey record from saved progress.
 *
 * @param {Object} saved
 * @param {Object|null} saved.gameProfile the Flask game profile (null before the first save)
 * @param {string[]} saved.unlocked challenge IDs from OnboardingStore.read()
 * @param {Array<{levelKey: string, percentComplete: number, finished: boolean}>} saved.scores
 *        Spring's per-level scores; [] when they could not be loaded
 * @returns {{sections: Array<{title: string, rows: Array<{name: string, result: string}>}>, passed: number, total: number}}
 */
export function buildJourneyRecord({ gameProfile = null, unlocked = [], scores = [] } = {}) {
  checkInputs({ gameProfile, unlocked, scores });
  const sections = [
    {
      title: 'Unlock games',
      rows: GAMES.filter(game => game.gate).map(game => ({
        name: game.title,
        result: unlocked.includes(game.id) ? UNLOCKED : NOT_UNLOCKED,
      })),
    },
    {
      title: 'Stations',
      // An empty object, not null: a student who never played still gets every station listed.
      rows: pathwayEvidence({ game_profile: gameProfile?.game_profile ?? {} }).map(([name, result]) => ({ name, result })),
    },
    { title: 'Level progress', rows: levelRows(scores) },
  ];
  // Only yes/no rows count toward the summary; level percentages are shown as they are.
  const checks = sections.slice(0, 2).flatMap(section => section.rows);
  const passed = checks.filter(row => row.result === UNLOCKED || row.result === 'Passed').length;
  return { sections, passed, total: checks.length };
}

/** Table cells are plain text; a "|" would split a Markdown cell. */
function cell(text) {
  return String(text).replace(/\|/g, '\\|');
}

/**
 * The record as the Markdown file submitted for AI grading.
 *
 * @param {ReturnType<typeof buildJourneyRecord>} record
 * @param {string} recordedAt ISO date of the check-in, passed in so output is repeatable
 * @returns {string}
 */
export function journeyRecordMarkdown(record, recordedAt) {
  if (!record || !Array.isArray(record.sections)) throw new Error('A journey record is required.');
  if (typeof recordedAt !== 'string' || !recordedAt) throw new Error('The check-in date is required.');
  const lines = [
    '# Onboarding Journey Record',
    '',
    `Recorded ${recordedAt} from the student's saved game progress.`,
    `Passed ${record.passed} of ${record.total} unlocks and stations.`,
    'A row that is not passed may not have been attempted yet.',
  ];
  for (const section of record.sections) {
    lines.push('', `## ${section.title}`, '', '| Item | Result |', '| :--- | :--- |');
    for (const row of section.rows) lines.push(`| ${cell(row.name)} | ${cell(row.result)} |`);
  }
  return `${lines.join('\n')}\n`;
}
