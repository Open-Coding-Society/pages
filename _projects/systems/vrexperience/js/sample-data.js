// The people, classes and runs of the hub's sample mode. Everyone here is invented, and named so that it shows.
// These are the rows vr-backend would keep in its tables; js/sample-source.js works the answers out from them, as the
// server does. Every date is a number of days from today, so the sample never gets old.

const UNBOX = 'setup_pc.unbox';
const CABLES = 'setup_pc.connect_peripherals';
const POWER = 'setup_pc.power_on';
const RAM = 'build_computer.install_ram';
const PARTS = 'build_computer.identify_components';
const SSD = 'build_computer.swap_ssd';
const TWO_PCS = 'build_network.connect_two';
const PACKETS = 'build_network.send_packets';
const CHEAPEST = 'build_challenges.cheapest';
const FOLLOW = 'cloud_internet.follow_a_packet';
const REROUTE = 'cloud_parallel.rebuild_route';

const TEACHER = 'sample-teacher';
/** Who `?sample=student` is. They have an assignment in every state there is. */
const STUDENT = 'sample-ada';

const PEOPLE = [
  [TEACHER, 'Ms. Sample Teacher'],
  [STUDENT, 'Ada Example'],
  ['sample-ben', 'Ben Pretend'],
  ['sample-cleo', 'Cleo Madeup'],
  ['sample-dot', 'Dot Notreal'],
  ['sample-eli', 'Eli Invented'],
  ['sample-fay', 'Fay Fictional'],
  ['sample-gus', 'Gus Imaginary'],
  ['sample-hana', 'Hana Makebelieve'],
  ['sample-ivo', 'Ivo Placeholder'],
  ['sample-june', 'June Testperson'],
  ['sample-kit', 'Kit Nobody'],
];
const INACTIVE = 'sample-fay';

/** Course sections, to filter the list with when adding students to a class. */
const SECTIONS = [{ id: 1, name: 'Sample CSP', abbreviation: 'CSP' }, { id: 2, name: 'Sample CSA', abbreviation: 'CSA' }];
const IN_CSA = ['sample-gus', 'sample-ivo', 'sample-june', 'sample-kit'];

const CLASSES = [
  { id: 1, name: 'Sample Period 1', learners: ['ada', 'ben', 'cleo', 'dot', 'eli', 'fay', 'gus', 'hana'] },
  { id: 2, name: 'Sample Period 4', learners: ['gus', 'ivo', 'june', 'kit'] }, // Gus is in both, Kit has nothing assigned
  { id: 3, name: 'Sample Period 6', learners: [] },
];

// made: days ago. due: [days from today, hour, minute], a day found by dueDays() below, or null.
const ASSIGNMENTS = [
  { id: 1, class_id: 1, mission_id: UNBOX, made: 28, due: [-21, 23, 59], note: 'Start here if the game is new to you.' },
  { id: 2, class_id: 1, mission_id: CABLES, made: 28, due: [-10, 23, 59], min_score: 80 },
  { id: 3, class_id: 1, mission_id: POWER, made: 14, due: [-2, 23, 59], min_score: 70, note: 'Plug in the power strip last.' },
  { id: 4, class_id: 1, mission_id: RAM, made: 5, due: ['sunday', 23, 59], min_score: 80 },
  { id: 5, class_id: 1, mission_id: PARTS, made: 5, due: ['thursday', 15, 0] },
  { id: 6, class_id: 1, mission_id: TWO_PCS, made: 5, due: ['thursday', 23, 59], min_score: 70 },
  { id: 7, class_id: 1, mission_id: PACKETS, made: 5, due: ['break', 23, 59], min_score: 80, note: 'For the break.\nPlay it at home if you have a laptop for it.' },
  { id: 8, class_id: 1, mission_id: FOLLOW, made: 5, due: null, note: 'Extra practice, whenever you like.' },
  { id: 9, class_id: 2, mission_id: SSD, made: 12, due: [-4, 23, 59], min_score: 80, learners: ['gus', 'ivo'] },
  { id: 10, class_id: 2, mission_id: REROUTE, made: 5, due: [8, 23, 59], learners: ['june'] },
];

// [who, mission, days ago, score, more]. No score means it was started and never finished. A mission takes 10 points
// for each mistake, so every score is a round ten.
const RUNS = [
  ['ada', UNBOX, 24, 100],
  ['ada', CABLES, 12, 60],
  ['ada', RAM, 9, 100, { mode: 'free_play' }], // before it was assigned: it counts for the stars, not for the assignment
  ['ada', CABLES, 8, 90],
  ['ada', CHEAPEST, 6, 70, { mode: 'free_play', device: 'desktop' }],
  ['ada', RAM, 3, 60],
  ['ada', PARTS, 1, null],
  ['ben', UNBOX, 25, 90],
  ['ben', CABLES, 13, 100],
  ['ben', REROUTE, 7, 80, { mode: 'free_play' }],
  ['ben', POWER, 4, 90],
  ['ben', RAM, 3, 100],
  ['ben', PARTS, 2, 80],
  ['ben', TWO_PCS, 1, 90],
  ['ben', FOLLOW, 1, 100],
  ['cleo', UNBOX, 22, 70],
  ['cleo', CABLES, 11, 50],
  ['cleo', CABLES, 9, 60],
  ['eli', UNBOX, 19, 80],
  ['eli', CABLES, 7, 80],
  ['eli', POWER, 3, null],
  ['fay', UNBOX, 23, 100],
  ['gus', UNBOX, 24, 100],
  ['gus', CABLES, 15, 90],
  ['gus', SSD, 6, 100],
  ['gus', POWER, 5, 100],
  ['gus', RAM, 4, 90],
  ['hana', UNBOX, 22, 90, { old: true }],
  ['hana', CABLES, 11, 80],
  ['hana', POWER, 6, 40, { sentLater: 2 }], // played with no internet, so the server got it two days later
  ['hana', FOLLOW, 2, 80],
  ['june', UNBOX, 10, 100],
  ['june', REROUTE, 2, null],
  ['kit', CHEAPEST, 3, 100, { mode: 'free_play' }],
];

// The school breaks of _data/school_calendar.yml, first and last weekday. After the last one, "break" is a Tuesday.
const BREAKS = [['2026-11-23', '2026-11-27'], ['2026-12-21', '2027-01-01'], ['2027-02-15', '2027-02-19'], ['2027-04-12', '2027-04-16'], ['2027-06-07', '2027-08-06']];

/** How many days from `today` the days with a name are. They are days of the reader's own calendar, as the page shows them. */
function dueDays(today) {
  const dayIn = (days) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + days);
  const first = (wanted) => {
    for (let days = 2; days <= 366; days += 1) if (wanted(dayIn(days))) return days;
    return null;
  };
  const two = (number) => String(number).padStart(2, '0');
  const inBreak = (day) => {
    const date = `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}`;
    return BREAKS.some(([start, end]) => date >= start && date <= end);
  };
  const [SUNDAY, TUESDAY, THURSDAY, SATURDAY] = [0, 2, 4, 6];
  return {
    sunday: first((day) => day.getDay() === SUNDAY),
    thursday: first((day) => day.getDay() === THURSDAY),
    // Not the Thursday, which already has two.
    break: first((day) => inBreak(day) && ![SUNDAY, THURSDAY, SATURDAY].includes(day.getDay())) ?? first((day) => day.getDay() === TUESDAY),
  };
}

/** The missions of data/progress_map.yml as GET /api/vr/missions lists them. The map has no description or difficulty. */
function missionsOf(map) {
  const topics = new Map((map?.topics ?? []).map((topic) => [topic.id, topic.title]));
  const missions = (map?.modules ?? []).flatMap((module) => (module.missions ?? []).map((mission) => ({
    id: mission.id,
    title: mission.title,
    description: '',
    module: module.id,
    module_title: module.title,
    chapter: '',
    topic: topics.get(mission.topic ?? module.topic) ?? '',
    difficulty: '',
  })));
  return missions.length ? missions : missionsWithoutMap();
}

/** With no map, only the missions played here, named by their ids: "setup_pc.unbox" is "unbox". */
function missionsWithoutMap() {
  const words = (id) => id.replaceAll('_', ' ');
  return [...new Set([...ASSIGNMENTS.map((assignment) => assignment.mission_id), ...RUNS.map(([, mission]) => mission)])].map((id) => {
    const [module, name] = id.split('.');
    return { id, title: words(name), description: '', module, module_title: words(module), chapter: '', topic: '', difficulty: '' };
  });
}

/**
 * The sample's rows, with times as Dates.
 * @param {object} map data/progress_map.yml, which has the missions
 * @param {Date} now
 */
export function sampleRows(map, now) {
  const at = (days, hour, minute = 0) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour, minute);
  const named = dueDays(now);
  const uid = (name) => `sample-${name}`;
  const after = (moment, seconds) => new Date(moment.getTime() + seconds * 1000);

  const accounts = PEOPLE.map(([id, name], index) => ({
    id: index + 1, uid: id, name, role: id === TEACHER ? 'Teacher' : 'User', active: id !== INACTIVE,
    sections: id === TEACHER ? [] : [IN_CSA.includes(id) ? 'CSA' : 'CSP'],
  }));
  const classes = CLASSES.map((row) => ({ ...row, owner: TEACHER, learners: row.learners.map(uid) }));
  const assignments = ASSIGNMENTS.map(({ made, due, learners, ...row }) => ({
    note: '',
    min_score: 0,
    ...row,
    created_at: at(-made, 8),
    due_at: due && at(named[due[0]] ?? due[0], due[1], due[2]),
    whole_class: !learners,
    learners: (learners ?? []).map(uid),
  }));
  const sessions = RUNS.map(([name, module, daysAgo, score, { mode = 'story', device = 'quest3', sentLater = 0, old = false } = {}], index) => {
    const finished = score !== null;
    const mistakes = finished ? (100 - score) / 10 : 0;
    const duration = 95 + 40 * mistakes + 7 * (index % 9);
    const played = at(-daysAgo, 15, index % 50);
    return {
      id: index + 1,
      session_id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
      uid: uid(name),
      module,
      status: finished ? 'completed' : 'started',
      attempts: finished ? mistakes + 1 : null,
      duration_s: finished ? duration : null,
      score,
      device,
      started_at: after(played, -duration),
      completed_at: finished ? at(sentLater - daysAgo, 15, index % 50) : null,
      // The first copies of the game sent neither of these.
      played_at: finished && !old ? played : null,
      mode: finished && !old ? mode : null,
    };
  });
  return { accounts, sections: SECTIONS, classes, assignments, sessions, missions: missionsOf(map), signedIn: { teacher: TEACHER, student: STUDENT } };
}
