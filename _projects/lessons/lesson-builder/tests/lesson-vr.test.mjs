// A lesson's VR game recipe: which games fit what it teaches, its own code lines, and the QR link.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newCell } from '../js/lesson-cells.js';
import { blankSpec } from '../js/lesson-spec.js';
import { blankCell } from '../js/lesson-editor-model.js';
import { cleanRecipe, codeLinesFrom, gamesFor, packedRecipeLink, readPackedRecipe, readRecipe, recipeFromNotebook, recipeFromSpec, recipeFromTopic, recipeLink } from '../js/lesson-vr-recipe.js';
import { SPECTATOR } from '../js/lesson-vr.js';

test('games follow what the lesson teaches, best fit first', () => {
  assert.equal(gamesFor('Bubble sort swaps neighbors until the list is sorted. sort sort', false)[0], 'sort');
  assert.equal(gamesFor('for (int i = 0; i < n; i++) is a loop. while (x) loops too.', false)[0], 'loop');
  assert.equal(gamesFor('An array stores elements; arr[0] is the first index and arr.length the size.', false)[0], 'array');
  assert.equal(gamesFor('Boolean expressions: if (x > 3 && y < 2) ... else ...', false)[0], 'logic');
  assert.equal(gamesFor('Binary numbers: each bit is a power of 2, eight bits make a byte.', false)[0], 'binary');
});

test('ordinary English words alone do not pick a game', () => {
  assert.deepEqual(gamesFor('This lesson is for students. If you list your ideas, the elements of a story...', false), ['loop', 'logic', 'array']);
});

test('Code Builder joins when the lesson has code, and uses real statements only', () => {
  assert.deepEqual(gamesFor('nothing special', true), ['code']);
  assert.deepEqual(codeLinesFrom('%%js\n// CODE_RUNNER: x\nlet total = 0;\n\nfor (let i = 0; i < 3; i++) {\n  total += i; // TODO later\n  total += i;\n}\nconsole.log(total);'),
    ['let total = 0;', 'for (let i = 0; i < 3; i++) {', '  total += i;', '}', 'console.log(total);']);
  assert.deepEqual(codeLinesFrom('x = 1\ny = 2'), []); // too short to be a game
});

test("a lesson in the form becomes a recipe from its title, topic, terms and code", () => {
  const spec = blankSpec('python');
  spec.title = 'Loops in Python';
  spec.topic = 'Iteration';
  spec.course = 'csp';
  spec.examples[0].code = 'total = 0\nfor n in range(1, 4):\n    total += n\nprint(total)';
  const recipe = recipeFromSpec(spec);
  assert.equal(recipe.title, 'Loops in Python');
  assert.equal(recipe.language, 'python');
  assert.equal(recipe.games[0], 'loop');
  assert.ok(recipe.games.includes('code'));
  assert.deepEqual(recipe.code, ['total = 0', 'for n in range(1, 4):', '    total += n', 'print(total)']);
  assert.equal(recipe.course, 'csp');
});

test('a lesson open in the editor becomes a recipe from its cells', () => {
  const lesson = { rest: {}, cells: [
    newCell('raw', '---\ntitle: Arrays\npermalink: /csa/unit6/arrays/\n---'),
    newCell('markdown', '## Arrays\n\nAn array holds elements; arr[0] is the first index.'),
    newCell('code', '// CODE_RUNNER: Print them\npublic class Main {\n  public static void main(String[] args) {\n    int[] arr = {3, 5, 7};\n    for (int i = 0; i < arr.length; i++) {\n      System.out.println(arr[i]);\n    }\n  }\n}\nMain.main(null);'),
    blankCell('mcq', 'java', 'arrays-mcq'),
  ] };
  const recipe = recipeFromNotebook(lesson);
  assert.equal(recipe.title, 'Arrays');
  assert.equal(recipe.language, 'java');
  assert.equal(recipe.games[0], 'array');
  assert.ok(recipe.games.includes('code'));
  assert.equal(recipe.course, 'csa');
});

test('a typed topic works when there is no lesson', () => {
  assert.equal(recipeFromTopic('binary and bits', 'javascript').games[0], 'binary');
  assert.deepEqual(recipeFromTopic('', 'java').games, ['loop', 'logic', 'array']);
});

test('the QR link carries the recipe and the play page reads back the same one', () => {
  const recipe = cleanRecipe({ title: 'Loops in Python', language: 'python', games: ['loop', 'code'], code: ['total = 0', 'for n in range(1, 4):', '    total += n', 'print(total)'], course: 'csp' });
  const link = recipeLink('https://pages.opencodingsociety.com', '', recipe);
  assert.equal(new URL(link).pathname, '/lesson-builder/vr/play/');
  assert.deepEqual(readRecipe(new URL(link).search), recipe);
  assert.ok(link.length < 320, `${link.length}: ${link}`);
});

test('a hand-made link can only ask for known games, languages and short code', () => {
  const recipe = readRecipe('?t=<b>x</b>&g=sort.hack.code&l=cobol&c=a%0Ab&course=../x');
  assert.equal(recipe.title, '<b>x</b>'); // shown as text, never as HTML
  assert.deepEqual(recipe.games, ['sort']); // code needs 3 lines
  assert.equal(recipe.language, 'java');
  assert.deepEqual(recipe.code, []);
  assert.equal(recipe.course, '');
  assert.deepEqual(readRecipe('').games, ['loop', 'logic', 'array']);
});

test('the class view is a 16:9 video at a frame rate a Quest can draw twice', () => {
  assert.equal(SPECTATOR.width / SPECTATOR.height, 16 / 9);
  assert.ok(SPECTATOR.fps <= 30);
});

test('a packed link is much shorter and reads back the same recipe', async () => {
  const recipe = cleanRecipe({ title: 'Bubble Sort in Java', language: 'java', games: ['sort', 'array', 'loop', 'code'], course: 'csa', code: [
    'int[] nums = {5, 2, 9, 1};', 'for (int i = 0; i < nums.length - 1; i++) {', '    if (nums[i] > nums[i + 1]) {',
    '        int temp = nums[i];', '        nums[i] = nums[i + 1];', '        nums[i + 1] = temp;'] });
  const plain = recipeLink('https://pages.opencodingsociety.com', '', recipe);
  const packed = await packedRecipeLink('https://pages.opencodingsociety.com', '', recipe);
  assert.ok(packed.length < plain.length * 0.7, `${packed.length} vs ${plain.length}`);
  assert.deepEqual(await readPackedRecipe(new URL(packed).search), recipe);
  assert.deepEqual((await readPackedRecipe('?g=code.sort&z=not-deflate')).games, ['sort']);
});
