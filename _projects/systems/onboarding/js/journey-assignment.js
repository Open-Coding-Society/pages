// The Journey Check-in assignment as Spring sees it. Spring has no page to read for it, so
// the game sends this text as auto-create's pageContent: Spring builds the AI rubric from it
// and the weights from the "Hack #N (Weight: N%)" headings, the same way it reads a lesson.

/** Stable assignment key. Changing it would start a new assignment and orphan old submissions. */
export const JOURNEY_CONTENT_URL = 'onboarding/journey';

export const JOURNEY_TITLE = 'Onboarding Journey Check-in';

export const JOURNEY_DESCRIPTION = 'Check in after the onboarding games: your saved journey record, '
  + 'what each challenge taught you, and your next step.';

/** The written questions, shared by the check-in panel and the submitted files. */
export const JOURNEY_QUESTIONS = [
  {
    id: 'journey-learned',
    title: 'What the games taught you',
    prompt: 'For each onboarding game you played, name one thing it taught you and give one specific example from playing it.',
  },
  {
    id: 'journey-next-step',
    title: 'Your next step',
    prompt: 'Name one concrete thing you will do next in your course, and explain why the games point you there.',
  },
];

/** File name of the journey record inside the submitted Gist. */
export const JOURNEY_RECORD_FILE = 'journey-record.md';

/** What the AI grader reads in place of a lesson page. */
export const JOURNEY_PAGE_CONTENT = [
  `${JOURNEY_TITLE}. ${JOURNEY_DESCRIPTION}`,
  'The student plays the onboarding games (Identity Forge, Toolchain Trail, Wayfinding World) and then submits from the game.',
  `Hack #1 (Weight: 40%) Journey record. The file ${JOURNEY_RECORD_FILE} lists the student's saved progress: unlock games, stations and level progress. Score how much of the journey is unlocked and passed. A row marked "Not yet" was not attempted; it is not a wrong answer.`,
  `Hack #2 (Weight: 40%) ${JOURNEY_QUESTIONS[0].title}. ${JOURNEY_QUESTIONS[0].prompt} Full credit needs a specific example for each game the record shows was played.`,
  `Hack #3 (Weight: 20%) ${JOURNEY_QUESTIONS[1].title}. ${JOURNEY_QUESTIONS[1].prompt}`,
].join('\n\n');
