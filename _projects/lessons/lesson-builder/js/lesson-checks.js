// Checks a lesson spec against what the converter, the AI grader and OCS lesson standards need.
// Each problem names the form field it belongs to, so the page can take the author there.
// "error" means the notebook would break or grade wrong; "warn" means it works but teaches less well.
import { normalizeSpec, splitList } from './lesson-spec.js';
import { hackPlan } from './lesson-notebook.js';

// Words the Java code runner refuses anywhere in a cell, comments included.
const JAVA_BLOCKED = /\b(File|Thread|sleep|[Ss]ocket|[Rr]eflection)\b/;
const GRADER_READS = 600; // characters of hack instructions the AI grader reads under each heading
const TECH_TALK_WORDS = 120; // about a minute out loud, so students are doing something within five
const MAX_EXAMPLES = 3;

function words(text) {
  return String(text || '').trim().split(/\s+/).filter(Boolean).length;
}

// The converter writes front matter back as `key: value` without quotes, so these break YAML there.
function frontMatterProblem(value) {
  const text = String(value || '').trim();
  if (/:(\s|$)/.test(text)) return 'a colon followed by a space';
  if (text.includes('#')) return 'a #';
  if (/^[-?[\]{}&*!|>'"%@`,]/.test(text)) return `"${text[0]}" at the start`;
  return '';
}

function markerProblem(value) {
  if (String(value).includes('|')) return 'a | (it starts the runner\'s options)';
  if (String(value).includes('-->')) return '"-->" (it ends the runner\'s comment)';
  return '';
}

// Every text field an author writes, with where it lives in the form.
function textFields(spec) {
  const fields = [];
  const add = (path, value, kind) => fields.push({ path, value: String(value || ''), kind });
  for (const key of ['title', 'description', 'author', 'topic', 'categories', 'hook', 'objective', 'success',
    'realLife', 'techTalk', 'reflection', 'apply', 'references']) add(key, spec[key], 'text');
  spec.reference.forEach((row, i) => ['term', 'meaning', 'example'].forEach((key) => add(`reference.${i}.${key}`, row[key], 'text')));
  spec.examples.forEach((example, i) => {
    add(`examples.${i}.title`, example.title, 'text');
    add(`examples.${i}.predict`, example.predict, 'marker');
    add(`examples.${i}.challenge`, example.challenge, 'marker');
    add(`examples.${i}.code`, example.code, 'code');
  });
  spec.popcorn.forEach((hack, i) => {
    add(`popcorn.${i}.title`, hack.title, 'marker');
    add(`popcorn.${i}.instructions`, hack.instructions, 'text');
    add(`popcorn.${i}.challenge`, hack.challenge, 'marker');
    add(`popcorn.${i}.code`, hack.code, 'code');
  });
  spec.mcq.forEach((question, i) => {
    add(`mcq.${i}.q`, question.q, 'text');
    add(`mcq.${i}.code`, question.code, 'code');
    add(`mcq.${i}.why`, question.why, 'text');
    question.choices.forEach((choice, c) => add(`mcq.${i}.choices.${c}`, choice, 'text'));
  });
  add('homework.instructions', spec.homework.instructions, 'text');
  add('homework.challenge', spec.homework.challenge, 'marker');
  add('homework.code', spec.homework.code, 'code');
  return fields;
}

function codeFields(spec) {
  return [
    ...spec.examples.map((example, i) => ({ path: `examples.${i}.code`, code: example.code, label: `Example ${String.fromCharCode(65 + i)}` })),
    ...spec.popcorn.map((hack, i) => ({ path: `popcorn.${i}.code`, code: hack.code, label: `${hack.level} popcorn hack` })),
    { path: 'homework.code', code: spec.homework.code, label: 'The homework' },
  ];
}

export function checkLesson(rawSpec) {
  const spec = normalizeSpec(rawSpec);
  const problems = [];
  const error = (path, message) => problems.push({ level: 'error', path, message });
  const warn = (path, message) => problems.push({ level: 'warn', path, message });

  // Basics the page and its front matter need.
  if (!spec.title.trim()) error('title', 'Give the lesson a title.');
  if (!spec.author.trim()) error('author', 'Add the author: the layouts show `author:` under the title.');
  if (!spec.objective.trim()) error('objective', 'Write one learning objective.');
  if (!spec.permalink.trim()) error('permalink', 'Give the lesson a permalink, such as /csa/your-topic/.');
  else if (!/^\/[a-z0-9_\-/]+\/?$/.test(spec.permalink.trim())) {
    error('permalink', 'Write the permalink in lowercase letters, numbers, - and /, starting with /.');
  }
  for (const key of ['title', 'description', 'author']) {
    const problem = frontMatterProblem(spec[key]);
    if (problem) error(key, `Remove ${problem} from the ${key}: the site writes it into the page's front matter without quotes.`);
  }
  if (spec.status === 'ready' && spec.course && !spec.week) error('week', 'A ready lesson needs its course week.');
  if (spec.assignment) {
    const creators = splitList(spec.creators);
    if (!creators.length) error('creators', 'An assignment needs at least one GitHub ID under assignment creators.');
    else if (creators.some((id) => !/^[A-Za-z0-9-]+$/.test(id))) error('creators', 'GitHub IDs are letters, numbers and hyphens, separated by commas.');
  }

  // Grading: the AI grader weights hacks by their headings and needs two of them.
  const weighted = hackPlan(spec).filter((hack) => hack.weight > 0);
  const total = weighted.reduce((sum, hack) => sum + hack.weight, 0);
  if (weighted.length < 2) error('weights.popcorn', 'Give at least two hacks a weight: the AI grader needs two weighted hacks.');
  else if (total !== 100) error('weights.popcorn', `The hack weights add up to ${total}%. Make them add up to 100%.`);
  if (spec.weights.mcq > 0 && !spec.mcq.some((question) => question.q.trim())) {
    warn('weights.mcq', 'The MCQ has a weight but no questions, so it is left out of the grading plan.');
  }
  if (spec.weights.reflection > 0 && !spec.reflection.trim()) {
    warn('reflection', 'The reflection has a weight but no question, so it is left out of the grading plan.');
  }

  // MCQ questions in the shape the converter accepts (2 to 4 choices, answer on a written choice).
  spec.mcq.forEach((question, i) => {
    const written = question.choices.filter((choice) => choice.trim()).length;
    const touched = question.q.trim() || written;
    if (!touched) return;
    if (!question.q.trim()) error(`mcq.${i}.q`, `Question ${i + 1} has choices but no question.`);
    if (written < 2) error(`mcq.${i}.choices.0`, `Question ${i + 1} needs at least two choices.`);
    if (!String(question.choices[question.answer] || '').trim()) error(`mcq.${i}.answer`, `Question ${i + 1}'s right answer is an empty choice.`);
    if (!question.why.trim()) warn(`mcq.${i}.why`, `Question ${i + 1} has no "why": students learn the most from why an answer is right.`);
  });

  // Text that breaks the page or a runner.
  for (const field of textFields(spec)) {
    if (/\{\{|\{%/.test(field.value)) error(field.path, 'Remove "{{" and "{%": the site reads them as Liquid tags.');
    if (field.kind === 'marker') {
      const problem = markerProblem(field.value);
      if (problem) error(field.path, `Remove ${problem}.`);
    }
    if (field.kind === 'text' && /^#\s/m.test(field.value)) warn(field.path, 'Use ## headings or smaller: OCS lessons don\'t use h1.');
    if (field.kind === 'text' && field.value.includes('```')) warn(field.path, 'Fence code with ~~~ in lesson text: ``` fences move the code runners into the wrong section.');
  }

  // Code the runners can run.
  for (const field of codeFields(spec)) {
    if (!field.code.trim()) { error(field.path, `${field.label} has no code.`); continue; }
    if (spec.language === 'java') {
      if (!/class\s+Main\b/.test(field.code) || !/static\s+void\s+main\s*\(/.test(field.code)) {
        error(field.path, `${field.label} needs a public class Main with a main method: the Java runner starts there.`);
      }
      const blocked = JAVA_BLOCKED.exec(field.code);
      if (blocked) error(field.path, `${field.label} uses "${blocked[1]}", which the Java runner refuses, even in a comment.`);
    }
  }
  if (!/PASS/.test(spec.homework.code)) warn('homework.code', 'Give the homework checks that print PASS, so students and the AI grader can tell it works.');

  // Engagement: a question in the first minutes, few ideas taught well, predict before running.
  if (!spec.hook.trim()) warn('hook', 'Add an opening question, so students are doing something in the first five minutes.');
  if (spec.examples.length > MAX_EXAMPLES) warn('examples', `Teach ${MAX_EXAMPLES} ideas well instead of ${spec.examples.length}: cut or merge an example.`);
  if (!spec.examples.length) warn('examples', 'Add a code example for students to run.');
  spec.examples.forEach((example, i) => {
    if (!example.predict.trim()) warn(`examples.${i}.predict`, `Example ${String.fromCharCode(65 + i)} has no predict question. Asking first makes students think before they run.`);
  });
  if (words(spec.techTalk) > TECH_TALK_WORDS) warn('techTalk', `The tech talk is ${words(spec.techTalk)} words. Keep it under ${TECH_TALK_WORDS} so students start doing within five minutes.`);
  if (!spec.success.trim()) warn('success', 'Add success criteria: how a student shows they met the objective.');
  if (!spec.popcorn.length) warn('popcorn', 'Add a popcorn hack: a short task students do in class.');
  const instructionFields = [['homework.instructions', spec.homework.instructions],
    ...spec.popcorn.map((hack, i) => [`popcorn.${i}.instructions`, hack.instructions])];
  for (const [path, value] of instructionFields) {
    if (value.length > GRADER_READS) warn(path, `The AI grader reads the first ${GRADER_READS} characters of a hack's instructions. Shorten these.`);
  }
  if (!spec.references.trim()) warn('references', 'List your sources in APA style.');
  if (spec.course && spec.permalink.trim() && !spec.permalink.trim().startsWith(`/${spec.course}/`)) {
    warn('permalink', `Course lessons usually live under /${spec.course}/.`);
  }
  return problems;
}

export function summarize(problems) {
  const errors = problems.filter((problem) => problem.level === 'error').length;
  return { errors, warnings: problems.length - errors, ready: errors === 0 };
}
