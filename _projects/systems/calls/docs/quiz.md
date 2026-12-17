# The class quiz: phones and paper cards play the room TV

A teacher runs a quiz in a class's call. The room TV shows each question at room scale with a ring of
time. Students answer on their phones at `/calls/play/?course=CSA`, or hold up a printed answer card
that the teacher's phone or laptop reads. After each question the TV shows the right answer and how
many chose each one, and at the end each team's total for a minute. It is practice: nothing is graded,
and the TV never shows a name or ranks a student.

Spring keeps the sets, the run and the cards (`com.open.spring.mvc.calls.quiz`, its
`docs/calls-quiz.md`). These pages only show them and send what a teacher or student does.

## The parts

| Part | Where | Module | Who sees it |
|---|---|---|---|
| Quiz sets page | `/calls/quiz-sets/?course=CSA` (`pages/quiz-sets.md`), and a Quiz sets card on the Calls home for moderators (`data/calls_home/quiz-sets.yml`) | `quiz-sets.js` (`QuizSetsPage`) | Teachers make, edit and approve sets; students propose them and see the approved ones |
| Quiz panel | the call page's Tools in a class call (`data/call_panels/quiz.yml`, order 64) | `panel-quiz.js` (`QuizPanel`) | Moderators |
| Phone page | `/calls/play/?course=CSA` (`pages/play.md`, screen layout) | `play-page.js` (`PlayPage`) | Students in the class |
| TV quiz | the room TV's takeover layer (`data/display_modules/quiz.yml`, order 20) | `display-quiz.js` (`DisplayQuiz`) | Everyone in the room |
| Answer cards | `/calls/cards/?course=CSA` (`pages/cards.md`) | `answer-cards.js` (`AnswerCardsPage`), `card-scanner.js` (`CardScanner`) | Teachers and admins; a student gets one line |
| Cards to print | `/calls/cards/print/?course=CSA&count=30` (`pages/cards-print.md`, screen layout) | `answer-card-sheet.js` (`AnswerCardSheet`) | Whoever prints them; it sends no request |

Two helpers hold what the pages read with no page or network:

- `quiz-model.js` (`QuizModel`): a set checked the way Spring checks it (1 to `max-questions`
  questions, 2 to 4 choices, one right answer, 5 to `max-seconds` seconds), a set file read in
  `tests/fixtures/quiz-3.json`'s shape, each answer's letter and shape, and a person's class from
  their groups or the address.
- `card-model.js` (`CardModel`): a card's code (`OCS1:<class>:<card>`), which edge a card is held up
  by, the class list a teacher gives cards to, and the card numbers Spring would refuse.

Words are in `data/quiz.yml`: `choices`, `classes`, `sets`, `play` and `cards`. The panel and the TV
module keep theirs in their registry files.

## Settings

| Setting | Default | What it does |
|---|---|---|
| `calls.quiz.poll-ms` | `1500` | How often a phone asks for the quiz. It waits longer while Spring is busy. |
| `calls.quiz.max-questions` | `30` | The most questions in a set. The editor's Add question stops there. |
| `calls.quiz.max-seconds` | `120` | The longest a question stays open. |

The pages read them from `GET /api/calls/settings` (`quiz.poll-ms`, `quiz.max-questions`,
`quiz.max-seconds`). The quiz needs no switch of its own: it runs only in a class's call, for its
moderators.

## Answers by shape, not colour

Every answer has a letter and a shape: A a triangle, B a diamond, C a circle, D a square
(`data/quiz.yml` `choices`). The phone's keys, the TV's question and reveal, and the paper cards all
use them, so nobody needs to tell colours apart. The TV page doesn't load `data/quiz.yml`, so
`data/display_modules/quiz.yml` keeps its own copy; `tests/display_quiz.test.mjs` checks the two
match.

## Making a set

1. Open Quiz sets (the Calls home card, or Quiz sets in a class call's Quiz panel). The page uses your
   class, or asks which when you're in several.
2. New set: a title, then each question's text, optional code (shown as code), 2 to 4 choices and the
   right one, and its seconds. Import a file reads a set in `quiz-3.json`'s shape into the editor.
3. A teacher saves a set as approved, or as a draft. A student saves a draft or proposes it; a teacher
   approves it from the list, and then only staff can change it. In the list each set shows its name
   and count, then where it stands and its buttons on a line of their own, which wraps on a phone.
4. The editor checks the set before it's sent and says what's wrong on the field it's on.

## Running a quiz

1. In a class call, open Tools, then Quiz, and Start an approved set. The TV wipes the quiz over its
   board and shows the code for phones and the address to type until the first question. The panel
   shows the same link with Copy.
2. Show the first question. The TV shows it with its ring of time and a live count of answers and
   teams that answered (numbers that turn over, never names). The panel shows the time left on
   Spring's clock and the same count.
3. Reveal the answer. The TV rings the right answer and names it, steps the others back, stops the
   ring at zero and puts a bar per answer under it with how many chose it. The ring stays so the
   question and the pad keep their places: in a screen the side column is as wide as what it holds.
4. Next question, until the last one, where the button is Show team totals. End quiz ends it early
   and asks first.
5. The TV shows each team's total, largest first, for a minute, then wipes back to its board. A team
   is a student's capstone team in the class; everyone else plays as Class.

### On a phone

`/calls/play/?course=CSA` finds the class's call and follows its quiz with the motion kit's `Poller`
and the last ETag (Spring answers 304 when nothing changed). A question shows four big keys with the
letter, the shape and the answer, one under another (`ocs__pad--column`), so a sentence or a line of code
fits on its key and A is always on top. The TV keeps its keys two across unless an answer has a word
longer than a key's line there (a line of code) or runs past two lines; then they sit one under another
too (`DisplayQuiz.stacked`). A tap (or keys 1 to 4 and A to D) answers with a haptic tap, and the keys lock. The first answer stands. After the reveal the phone
says whether that was right, and at the end it shows the team totals.

### Paper answer cards

For students without a phone:

1. Open Answer cards (Answer cards in the Quiz panel). Give each student a number from 1 to 99, or
   press Number them in order, and Save. The list is the class's students by name: no teacher, no
   mentors and never an email.
2. Open the cards to print. Each card has its number, A to D on its edges and a QR code. They print two
   across on each page; cut along the dashed lines.
3. During a question, students hold up their card with their answer's letter at the top. On Answer
   cards, Read the cards shows a row for each card with a small letter button per answer, so a row
   fits a phone: tap what each card shows (the tapped letter fills), then Send. Where the browser has
   `BarcodeDetector`, Scan with the camera fills the rows in from the cards' codes, each by the edge
   held up, and a tap fixes any row. The camera starts only on that tap, and nothing is recorded or
   sent but the letters.
4. A card counts as its student's answer. A student who already answered on a phone keeps that answer,
   and Spring says which cards nobody holds.

## Both call setups

Nothing in the quiz goes through the media server: the panel reads the room's `quiz` section, the TV
reads its feed's `quiz` section, and phones and cards use the quiz routes. It works the same under
Galène and under Akhil's mesh.

## What it never shows

- No name or uid on the TV or the panel: answer counts, team counts and team totals only.
- No ranking of students. Team totals are the only end result.
- A student never sees another student's draft or an answer before the reveal.
- Quiz titles, questions, choices, team names and students' names are set as text, never as markup.

Tests: `tests/quiz_model.test.mjs`, `tests/quiz_sets.test.mjs`, `tests/panel_quiz.test.mjs`,
`tests/play_page.test.mjs`, `tests/display_quiz.test.mjs`, `tests/card_model.test.mjs`,
`tests/card_scanner.test.mjs`, `tests/answer_cards.test.mjs`, `tests/test_guest_pages.rb`, and Spring's
`CallQuizHttpTest` and `CallQuizCardsTest`.
