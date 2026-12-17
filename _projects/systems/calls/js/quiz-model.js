// What the quiz's pages check and read, with no page or network: a quiz set checked the way Spring's
// CallQuizSets checks it (so a page can say what's wrong, on the field it's on, before Spring answers
// QUIZ_NOT_VALID), a quiz set file read in fixtures/quiz-3.json's shape, and each choice's letter and
// shape (data/quiz.yml choices). Used by js/quiz-sets.js, js/play-page.js, js/panel-quiz.js,
// js/display-quiz.js and js/answer-cards.js.

// CallQuizSets' limits; the question count and seconds come from Spring's settings.
const MAX_TITLE = 80;
const MAX_TEXT = 300;
const MAX_CODE = 600;
const MAX_CHOICE = 80;
const MIN_SECONDS = 5;
const DEFAULT_SECONDS = 20;
// Java's \p{Cntrl}: what Spring takes out of every line.
const CONTROL = /[\u0000-\u001f\u007f]/g;
const CONTROL_BUT_LINES = /[\u0000-\u0008\u000b-\u001f\u007f]/g;
// A class group's name, as CallsApi.live checks it.
const COURSE = /^[A-Za-z0-9]{1,32}$/;

export class QuizModel {
  static MAX_CHOICES = 4;
  static MIN_CHOICES = 2;
  static DEFAULT_SECONDS = DEFAULT_SECONDS;
  static MIN_SECONDS = MIN_SECONDS;

  /** A line as Spring keeps it: control characters out, ends trimmed. */
  static clean(text) {
    return String(text ?? '').replace(CONTROL, '').trim();
  }

  /** A code snippet as Spring keeps it: its lines and tabs stay. */
  static cleanCode(text) {
    return String(text ?? '').replace(CONTROL_BUT_LINES, '').trim();
  }

  /**
   * Everything wrong with a set, in reading order: {question (index or null), field, choice?, key},
   * where key names the words in data/quiz.yml sets. Empty when Spring will take it.
   */
  static problems(set, { maxQuestions, maxSeconds }) {
    const problems = [];
    const title = QuizModel.clean(set?.title);
    if (!title || title.length > MAX_TITLE) problems.push({ question: null, field: 'title', key: 'needs_title' });
    const questions = Array.isArray(set?.questions) ? set.questions : [];
    if (!questions.length) problems.push({ question: null, field: 'questions', key: 'needs_questions' });
    if (questions.length > maxQuestions) problems.push({ question: null, field: 'questions', key: 'too_many' });
    questions.forEach((question, index) => {
      const text = QuizModel.clean(question?.text);
      if (!text) problems.push({ question: index, field: 'text', key: 'needs_text' });
      else if (text.length > MAX_TEXT) problems.push({ question: index, field: 'text', key: 'text_long' });
      if (QuizModel.cleanCode(question?.code).length > MAX_CODE) problems.push({ question: index, field: 'code', key: 'code_long' });
      const choices = Array.isArray(question?.choices) ? question.choices.map((choice) => QuizModel.clean(choice)) : [];
      if (choices.length < QuizModel.MIN_CHOICES || choices.length > QuizModel.MAX_CHOICES) {
        problems.push({ question: index, field: 'choices', key: 'needs_choice' });
      }
      choices.forEach((choice, at) => {
        if (!choice) problems.push({ question: index, field: 'choice', choice: at, key: 'needs_choice' });
        else if (choice.length > MAX_CHOICE) problems.push({ question: index, field: 'choice', choice: at, key: 'choice_long' });
      });
      const answer = question?.answer;
      if (!Number.isInteger(answer) || answer < 0 || answer >= choices.length) problems.push({ question: index, field: 'answer', key: 'needs_right' });
      const seconds = question?.seconds ?? DEFAULT_SECONDS;
      if (!Number.isInteger(seconds) || seconds < MIN_SECONDS || seconds > maxSeconds) problems.push({ question: index, field: 'seconds', key: 'seconds_range' });
    });
    return problems;
  }

  /**
   * A quiz set file ({title, questions: [{text, code?, choices, answer, seconds?}]}) as a set to edit,
   * or null when it isn't one. It is checked again, field by field, before it is saved.
   */
  static fromFile(text) {
    let data;
    try {
      data = JSON.parse(String(text));
    } catch {
      return null;
    }
    if (data === null || typeof data !== 'object' || Array.isArray(data) || !Array.isArray(data.questions)) return null;
    const questions = [];
    for (const question of data.questions) {
      if (question === null || typeof question !== 'object' || !Array.isArray(question.choices)) return null;
      if (!question.choices.every((choice) => typeof choice === 'string' || typeof choice === 'number')) return null;
      questions.push({
        text: QuizModel.clean(question.text),
        code: typeof question.code === 'string' && QuizModel.cleanCode(question.code) ? QuizModel.cleanCode(question.code) : null,
        choices: question.choices.map((choice) => QuizModel.clean(choice)),
        answer: Number.isInteger(question.answer) ? question.answer : null,
        seconds: Number.isInteger(question.seconds) ? question.seconds : DEFAULT_SECONDS,
      });
    }
    return { title: QuizModel.clean(data.title), questions };
  }

  /** Choice index's {letter, shape, icon} from data/quiz.yml, or null past D. */
  static choice(index, words) {
    const choice = Array.isArray(words?.choices) ? words.choices[index] : null;
    return choice ? { letter: choice.letter, shape: choice.shape, icon: choice.icon } : null;
  }

  /** The quiz classes among a person's groups (GET /api/groups/person/{id}), each once, in capitals. */
  static classesOf(groups, classes) {
    const known = (Array.isArray(classes) ? classes : []).map((name) => String(name).toUpperCase());
    const names = (Array.isArray(groups) ? groups : []).map((group) => String(group?.name ?? '').trim().toUpperCase());
    return [...new Set(names.filter((name) => known.includes(name)))];
  }

  /** ?course=csa as "CSA"; null for anything that isn't a class group's name. */
  static courseIn(search) {
    const course = new URLSearchParams(search ?? '').get('course');
    return course && COURSE.test(course) ? course.toUpperCase() : null;
  }
}
