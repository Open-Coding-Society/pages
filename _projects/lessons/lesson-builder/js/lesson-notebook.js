// Turns a lesson spec into a Jupyter notebook laid out like the Lesson Builder templates, with
// every runner marker written the way scripts/convert_notebooks.py reads it. Pure: no DOM.
import { LANGUAGES, SPEC_VERSION, normalizeSpec, slugify, splitLines, topicName, splitList } from './lesson-spec.js';

const HACK_RULES = {
  popcorn: 'Each popcorn runner runs and does what its instructions ask.',
  mcq: 'Correct answers in the last saved MCQ.',
  homework: 'The homework runner runs and every check prints PASS.',
  reflection: 'Answers the question in your own words, using the lesson\'s terms.',
};

// Marker text must stay on one line: the converter reads only the marker's line.
function oneLine(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function toSource(text) {
  const lines = String(text).split('\n');
  return lines.map((line, index) => (index < lines.length - 1 ? `${line}\n` : line));
}

function markdown(text) {
  return { cell_type: 'markdown', metadata: {}, source: toSource(text) };
}

function code(text) {
  return { cell_type: 'code', execution_count: null, metadata: {}, outputs: [], source: toSource(text) };
}

// A code runner cell: the marker line the converter looks for, then the author's code.
export function runnerCell(language, challenge, body) {
  const marker = oneLine(challenge) || 'Run it';
  const trimmed = String(body || '').replace(/\s+$/, '');
  if (language === 'javascript') return code(`%%js\n// CODE_RUNNER: ${marker}\n${trimmed}`);
  if (language === 'python') return code(`# CODE_RUNNER: ${marker}\n${trimmed}`);
  // The converter knows a Java cell by its last line, Main.main(null);
  const java = /\w+\.main\s*\(\s*null\s*\)\s*;?\s*$/.test(trimmed) ? trimmed : `${trimmed}\nMain.main(null);`;
  return code(`// CODE_RUNNER: ${marker}\n${java}`);
}

function reflectionCell(question, id) {
  return markdown(`<!-- REFLECTION_RUNNER: ${oneLine(question)} | id: ${id} -->`);
}

function mcqQuestions(spec) {
  return spec.mcq.filter((item) => item.q.trim()).map((item) => {
    const kept = item.choices.map((choice, index) => ({ choice: choice.trim(), index })).filter((entry) => entry.choice);
    const question = { q: item.q.trim() };
    if (item.code.trim()) question.code = item.code.replace(/\s+$/, '');
    question.choices = kept.map((entry) => entry.choice);
    question.answer = Math.max(0, kept.findIndex((entry) => entry.index === item.answer));
    if (item.why.trim()) question.why = item.why.trim();
    return question;
  });
}

function tableCell(value) {
  return oneLine(value).replace(/\|/g, '\\|');
}

function exampleCell(value) {
  const cell = oneLine(value);
  if (!cell) return '';
  return cell.includes('`') ? tableCell(cell) : `\`${cell.replace(/\|/g, '\\|')}\``;
}

export function categoryList(spec) {
  const names = [LANGUAGES[spec.language].label, topicName(spec.topic), ...splitList(spec.categories).map(topicName)];
  return [...new Set(names.filter(Boolean))];
}

// Plain YAML on purpose: the converter re-writes each key as `key: value` without quoting, so the
// checks keep values to text that reads the same in both places (no ": ", no "#").
export function frontMatter(spec) {
  const lines = ['---', 'layout: post', `title: ${oneLine(spec.title)}`];
  if (spec.description.trim()) lines.push(`description: ${oneLine(spec.description)}`);
  lines.push(`categories: [${categoryList(spec).join(', ')}]`);
  if (spec.status === 'ready' && spec.course && spec.week) {
    lines.push(`courses: { ${spec.course}: {week: ${spec.week}} }`);
  }
  lines.push(
    `permalink: ${spec.permalink.trim()}`,
    `author: ${oneLine(spec.author)}`,
    `lesson_language: ${LANGUAGES[spec.language].label}`,
    `lesson_topic: ${topicName(spec.topic) || topicName(spec.title)}`,
    'lesson_source: OCS',
    'lesson_type: lesson',
  );
  // Drafts stay out of the course timeline until they are ready (_projects/REGISTRATION.md).
  if (spec.status !== 'ready') {
    lines.push('lesson_status: draft');
    if (spec.week) lines.push(`planned_week: ${spec.week}`);
  }
  lines.push('codemirror: true', 'microblog: true', `assignment: ${spec.assignment ? 'true' : 'false'}`,
    'assignment_submission_type: code');
  const creators = splitList(spec.creators);
  if (spec.assignment && creators.length) lines.push(`assignment_creator_uids: [${creators.join(', ')}]`);
  lines.push('points: 1', '---');
  return lines.join('\n');
}

// The hacks in page order. Only hacks with a weight are numbered, since the AI grader reads
// "Hack #N (Weight: N%)" headings and needs at least two of them.
export function hackPlan(spec) {
  const present = {
    popcorn: spec.popcorn.length > 0,
    mcq: mcqQuestions(spec).length > 0,
    homework: true,
    reflection: Boolean(spec.reflection.trim()),
  };
  const names = { popcorn: 'Popcorn Hacks', mcq: 'MCQ Check', homework: 'Homework Hack', reflection: 'Reflection' };
  let number = 0;
  return Object.keys(names).filter((key) => present[key]).map((key) => {
    const weight = spec.weights[key] || 0;
    const heading = weight > 0 ? `Hack #${++number} (Weight: ${weight}%): ${names[key]}` : `Practice: ${names[key]}`;
    return { key, name: names[key], weight, heading };
  });
}

function sections(spec) {
  const slug = slugify(spec.title) || 'lesson';
  const language = spec.language;
  const out = [];
  let part = 0;
  const section = (title) => `## ${++part}. ${title}`;

  if (spec.hook.trim()) {
    out.push(markdown(`${section('Opening Question (In-Class)')}\n\nAnswer before you read on. A guess is fine: you will come back to it at the end of the lesson.`));
    out.push(reflectionCell(spec.hook, `${slug}-opening`));
  }

  const plan = [section('Lesson Plan'), '', `**Learning Objective:** ${spec.objective.trim()}`];
  if (spec.success.trim()) plan.push('', `**Success Criteria:** ${spec.success.trim()}`);
  if (spec.realLife.trim()) plan.push('', '### Real-Life Application', '', spec.realLife.trim());
  if (spec.techTalk.trim()) plan.push('', '### Tech Talk (5 minutes)', '', spec.techTalk.trim());
  out.push(markdown(plan.join('\n')));

  const rows = spec.reference.filter((row) => row.term.trim());
  if (rows.length) {
    const table = ['| Term | What it means | Example |', '| :--- | :--- | :--- |',
      ...rows.map((row) => `| ${tableCell(row.term)} | ${tableCell(row.meaning)} | ${exampleCell(row.example)} |`)];
    out.push(markdown(`${section('Reference Guide (On Your Own)')}\n\n${table.join('\n')}`));
  }

  if (spec.examples.length) {
    out.push(markdown(`${section('Code Examples (In-Class)')}\n\nFor each example: predict what it does, run it, then change one thing and run it again.`));
    spec.examples.forEach((example, index) => {
      const letter = String.fromCharCode(65 + index);
      out.push(markdown(`### ${letter}. ${oneLine(example.title) || `Example ${letter}`}${example.predict.trim() ? '\n\n**Predict first.** Write your guess, then run the code to check it.' : ''}`));
      if (example.predict.trim()) out.push(reflectionCell(example.predict, `${slug}-predict-${index + 1}`));
      out.push(runnerCell(language, example.challenge, example.code));
    });
  }

  const hacks = hackPlan(spec);
  const weighted = hacks.filter((hack) => hack.weight > 0);
  const grading = [section('Hacks & Practice Tasks'), '', '### Grading Plan (1 Point Total)', '',
    '| Hack | Weight | What earns it |', '| :--- | :--- | :--- |',
    ...weighted.map((hack, index) => `| Hack #${index + 1}: ${hack.name} | ${hack.weight}% | ${HACK_RULES[hack.key]} |`),
    '', '### How to Submit', '',
    '1. Click 💾 on every runner after your last change.',
    '2. Click **➕ Add to submission** on each runner you want graded. The button appears once the page has `assignment: true`.',
    '3. Check your MCQ answers, and click 📤 on each reflection.',
    '4. Click **Submit Code** at the bottom of the page. Your runners go into one Gist, which the AI grader reads.'];
  out.push(markdown(grading.join('\n')));

  for (const hack of hacks) {
    if (hack.key === 'popcorn') {
      out.push(markdown(`### ${hack.heading}\n\nIn class. Start with the first hack and go as far as you can: each one builds on the last.`));
      spec.popcorn.forEach((popcorn, index) => {
        const title = oneLine(popcorn.title) || `Popcorn Hack ${index + 1}`;
        out.push(markdown(`#### ${popcorn.level}: ${title}${popcorn.instructions.trim() ? `\n\n${popcorn.instructions.trim()}` : ''}`));
        out.push(runnerCell(language, popcorn.challenge || `Popcorn Hack (${popcorn.level}). ${title}`, popcorn.code));
      });
    } else if (hack.key === 'mcq') {
      const questions = JSON.stringify(mcqQuestions(spec), null, 2);
      out.push(markdown(`### ${hack.heading}\n\nAnswer every question. Check as often as you like: your last saved answers are the ones sent.`));
      out.push(markdown(`<!-- MCQ_RUNNER: ${oneLine(spec.title) || 'Lesson'} Check | id: ${slug}-mcq -->\n\`\`\`json\n${questions}\n\`\`\``));
    } else if (hack.key === 'homework') {
      out.push(markdown(`### ${hack.heading}\n\n${spec.homework.instructions.trim() || 'Make every check print PASS.'}`));
      out.push(runnerCell(language, spec.homework.challenge || 'Homework Hack. Make every check print PASS', spec.homework.code));
    } else if (hack.key === 'reflection') {
      out.push(markdown(`### ${hack.heading}\n\nAnswer in your own words, then click 📤.`));
      out.push(reflectionCell(spec.reflection, `${slug}-reflection`));
    }
  }

  if (spec.apply.trim()) {
    out.push(markdown(`${section('Apply It to Your Project (On Your Own)')}\n\nConnect today's idea to the project your team is building.`));
    out.push(reflectionCell(spec.apply, `${slug}-apply`));
  }

  out.push(markdown(`${section('Lesson Revisions')}\n\n✏️ *After you teach the lesson, write what you changed and why.*\n\n**Revision Made:**`));
  out.push(markdown(`${section('Feedback Evidence')}\n\n✏️ *Quote or sum up the feedback that led to your revisions: from classmates, your teacher, or the AI grader.*\n\n**Feedback Received:**`));
  out.push(markdown([section('LxD Cycle Process'), '',
    `**Empathize:** What do learners already know about ${oneLine(spec.title) || 'this topic'}, and where do they get stuck?`, '',
    '**Define:**', '', '- **POV:** Who are your learners, and what do they need?', '- **Learning Issue:** What gets in the way?',
    `- **Learning Goal:** ${spec.objective.trim()}`, '', '**Ideate:**', '', '- **HMW Question:** How might we ...?',
    '- **Activity:** Which activity answers that question?', '',
    '**Prototype:** The opening question, predict-first examples and tiered popcorn hacks on this page.', '',
    '**Test:** What did you learn when you taught it?'].join('\n')));

  const references = splitLines(spec.references);
  out.push(markdown(`${section('References')}\n\n${references.length ? references.join('\n\n') : '✏️ *List every source you used, in APA style.*'}`));
  return out;
}

export function buildNotebook(rawSpec) {
  const spec = normalizeSpec(rawSpec);
  return {
    cells: [{ cell_type: 'raw', metadata: {}, source: toSource(frontMatter(spec)) }, ...sections(spec)],
    metadata: {
      kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' },
      language_info: { name: 'python' },
      // Lets the Lesson Builder reopen the notebook it made.
      lesson_builder: { version: SPEC_VERSION, spec },
    },
    nbformat: 4,
    nbformat_minor: 4,
  };
}

// Jupyter's own layout: one-space indent and a final newline, so a later save in Jupyter is a small diff.
export function serializeNotebook(notebook) {
  return `${JSON.stringify(notebook, null, 1)}\n`;
}

export function notebookFileName(spec, date) {
  return `${date}-${slugify(spec.title) || 'lesson'}.ipynb`;
}

export function notebookFolder(spec) {
  return `_projects/lessons/${(LANGUAGES[spec.language] || LANGUAGES.java).folder}/notebooks/`;
}

export class NotLessonBuilderNotebook extends Error {}

export function readSpecFromNotebook(text) {
  let notebook;
  try {
    notebook = JSON.parse(text);
  } catch (error) {
    throw new NotLessonBuilderNotebook('The file is not a notebook (.ipynb).');
  }
  const saved = notebook && notebook.metadata && notebook.metadata.lesson_builder;
  if (!saved || typeof saved.spec !== 'object') {
    throw new NotLessonBuilderNotebook('This notebook was not made by the Lesson Builder, so it has no form data to open.');
  }
  return normalizeSpec(saved.spec);
}

const RUNNER_NAMES = [
  [/^<!--\s*REFLECTION_RUNNER:/, 'Reflection'],
  [/^<!--\s*MCQ_RUNNER:/, 'MCQ'],
  [/^(%%js\s*\n)?(\/\/|#)\s*CODE_RUNNER:/, 'Code'],
];

// The page as a reader will meet it: each heading, with the runners under it.
export function outline(notebook) {
  const items = [];
  for (const cell of notebook.cells) {
    const source = cell.source.join('');
    if (cell.cell_type === 'raw') continue;
    const runner = RUNNER_NAMES.find(([pattern]) => pattern.test(source));
    if (runner) {
      if (items.length) items[items.length - 1].runners.push(runner[1]);
      continue;
    }
    for (const line of source.split('\n')) {
      const heading = /^(#{2,4})\s+(.*)$/.exec(line);
      if (heading) items.push({ level: heading[1].length, text: heading[2], runners: [] });
    }
  }
  return items;
}
