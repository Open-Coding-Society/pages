// The lesson spec: the plain object the Lesson Builder form edits and the notebook is built from.
// Pure functions only (no DOM), so the form, the notebook writer and the checks share one shape.

export const SPEC_VERSION = 1;

export const LANGUAGES = {
  java: { label: 'Java', folder: 'java' },
  python: { label: 'Python', folder: 'python' },
  javascript: { label: 'JavaScript', folder: 'javascript' },
};

export const COURSES = ['csa', 'csp', 'csse'];
export const POPCORN_LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
export const DEFAULT_WEIGHTS = { popcorn: 20, mcq: 20, homework: 40, reflection: 20 };

// Starter code for each code field, so a blank lesson already runs in every language.
const STARTERS = {
  java: {
    example: [
      'public class Main {',
      '    public static void main(String[] args) {',
      '        int score = 0;',
      '        score += 10;',
      '        System.out.println("Score: " + score);',
      '    }',
      '}',
    ],
    popcorn: [
      'public class Main {',
      '    public static void main(String[] args) {',
      '        // TODO: your popcorn hack',
      '    }',
      '}',
    ],
    homework: [
      'public class Main {',
      '    static void check(String name, boolean passed) {',
      '        System.out.println((passed ? "PASS: " : "FAIL: ") + name);',
      '    }',
      '',
      '    public static void main(String[] args) {',
      '        int answer = 0; // TODO: compute the answer',
      '        check("answer is 42", answer == 42);',
      '    }',
      '}',
    ],
  },
  python: {
    example: ['score = 0', 'score += 10', 'print("Score:", score)'],
    popcorn: ['# TODO: your popcorn hack'],
    homework: [
      'def check(name, passed):',
      '    print(("PASS: " if passed else "FAIL: ") + name)',
      '',
      'answer = 0  # TODO: compute the answer',
      'check("answer is 42", answer == 42)',
    ],
  },
  javascript: {
    example: ['let score = 0;', 'score += 10;', 'console.log("Score:", score);'],
    popcorn: ['// TODO: your popcorn hack'],
    homework: [
      'function check(name, passed) {',
      '  console.log((passed ? "PASS: " : "FAIL: ") + name);',
      '}',
      '',
      'let answer = 0; // TODO: compute the answer',
      'check("answer is 42", answer === 42);',
    ],
  },
};

export function starterCode(language, kind) {
  const lines = (STARTERS[language] || STARTERS.java)[kind];
  return lines ? lines.join('\n') : '';
}

export function blankExample(language) {
  return { title: '', predict: '', challenge: 'Run it, then change one thing and run it again', code: starterCode(language, 'example') };
}

export function blankPopcorn(language, level = 'Beginner') {
  return { level, title: '', instructions: '', challenge: '', code: starterCode(language, 'popcorn') };
}

export function blankQuestion() {
  return { q: '', code: '', choices: ['', '', '', ''], answer: 0, why: '' };
}

export function blankReferenceRow() {
  return { term: '', meaning: '', example: '' };
}

export function blankSpec(language = 'java') {
  return {
    version: SPEC_VERSION,
    language,
    status: 'draft',
    title: '',
    description: '',
    author: '',
    topic: '',
    categories: '',
    course: 'csa',
    week: null,
    permalink: '',
    hook: '',
    objective: '',
    success: '',
    realLife: '',
    techTalk: '',
    reference: [blankReferenceRow()],
    examples: [blankExample(language)],
    popcorn: [blankPopcorn(language)],
    mcq: [blankQuestion()],
    homework: { instructions: '', challenge: 'Homework Hack. Make every check print PASS', code: starterCode(language, 'homework') },
    reflection: '',
    apply: '',
    weights: { ...DEFAULT_WEIGHTS },
    assignment: false,
    creators: '',
    references: '',
  };
}

// Lowercase words joined by hyphens: "Anatomy of a Class!" -> "anatomy-of-a-class".
export function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// "Anatomy of a Class" -> "Anatomy-of-a-Class", the style lesson_topic and categories use.
export function topicName(text) {
  return String(text || '')
    .trim()
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function autoPermalink(spec) {
  const slug = slugify(spec.title);
  if (!slug) return '';
  return `/${spec.course || 'lessons'}/${slug}/`;
}

// A title-derived permalink follows the title until the author types their own.
export function followsTitle(spec) {
  return !spec.permalink || spec.permalink === autoPermalink(spec);
}

// Switch languages, swapping only the code an author has not touched yet.
export function changeLanguage(spec, language) {
  const from = spec.language;
  const swap = (code, kind) => (code === starterCode(from, kind) || !code.trim() ? starterCode(language, kind) : code);
  return {
    ...spec,
    language,
    examples: spec.examples.map((example) => ({ ...example, code: swap(example.code, 'example') })),
    popcorn: spec.popcorn.map((hack) => ({ ...hack, code: swap(hack.code, 'popcorn') })),
    homework: { ...spec.homework, code: swap(spec.homework.code, 'homework') },
  };
}

function text(value) {
  return typeof value === 'string' ? value : value == null ? '' : String(value);
}

// A missing list starts with one blank item; a list the author emptied stays empty.
function list(value, makeBlank, normalizeItem) {
  const items = Array.isArray(value) ? value : [makeBlank()];
  return items.map((item) => normalizeItem({ ...makeBlank(), ...(item || {}) }));
}

function weight(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.round(number)) : fallback;
}

// Fill in anything missing from a saved or imported spec, so older drafts keep loading.
export function normalizeSpec(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const language = LANGUAGES[source.language] ? source.language : 'java';
  const base = blankSpec(language);
  const week = Number.parseInt(source.week, 10);
  const spec = {
    ...base,
    language,
    status: source.status === 'ready' ? 'ready' : 'draft',
    course: COURSES.includes(source.course) ? source.course : source.course === '' ? '' : base.course,
    week: Number.isInteger(week) && week > 0 ? week : null,
    assignment: source.assignment === true,
  };
  for (const key of ['title', 'description', 'author', 'topic', 'categories', 'permalink', 'hook', 'objective',
    'success', 'realLife', 'techTalk', 'reflection', 'apply', 'creators', 'references']) {
    spec[key] = text(source[key]);
  }
  spec.reference = list(source.reference, blankReferenceRow, (row) => ({
    term: text(row.term), meaning: text(row.meaning), example: text(row.example),
  }));
  spec.examples = list(source.examples, () => blankExample(language), (example) => ({
    title: text(example.title), predict: text(example.predict), challenge: text(example.challenge), code: text(example.code),
  }));
  spec.popcorn = list(source.popcorn, () => blankPopcorn(language), (hack) => ({
    level: POPCORN_LEVELS.includes(hack.level) ? hack.level : 'Beginner',
    title: text(hack.title), instructions: text(hack.instructions), challenge: text(hack.challenge), code: text(hack.code),
  }));
  spec.mcq = list(source.mcq, blankQuestion, (question) => {
    const choices = Array.isArray(question.choices) ? question.choices.map(text).slice(0, 4) : [];
    while (choices.length < 4) choices.push('');
    const answer = Number.parseInt(question.answer, 10);
    return { q: text(question.q), code: text(question.code), choices, answer: answer >= 0 && answer < 4 ? answer : 0, why: text(question.why) };
  });
  const homework = source.homework && typeof source.homework === 'object' ? source.homework : {};
  spec.homework = {
    instructions: text(homework.instructions),
    challenge: homework.challenge == null ? base.homework.challenge : text(homework.challenge),
    code: homework.code == null ? base.homework.code : text(homework.code),
  };
  const weights = source.weights && typeof source.weights === 'object' ? source.weights : {};
  spec.weights = Object.fromEntries(Object.entries(DEFAULT_WEIGHTS).map(([key, fallback]) => [key, weight(weights[key], fallback)]));
  return spec;
}

export function splitList(value) {
  return String(value || '').split(',').map((item) => item.trim()).filter(Boolean);
}

export function splitLines(value) {
  return String(value || '').split('\n').map((line) => line.trim()).filter(Boolean);
}
