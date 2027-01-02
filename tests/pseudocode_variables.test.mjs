import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const path = '../_projects/systems/runners/js/executors/Pseudosystem_Executors/PseudocodeExecutor.js';
const source = readFileSync(new URL(path, import.meta.url), 'utf8');
const { PseudocodeExecutor } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);

function run(code) {
  const outputElement = { textContent: '' };
  new PseudocodeExecutor({ outputElement }).run(code);
  return outputElement.textContent;
}

test('a variable first assigned inside IF / ELSE can be used after it', () => {
  assert.equal(run(`
    score <-- 85
    IF (score >= 60) { result <-- "pass" } ELSE { result <-- "fail" }
    DISPLAY(result)`), 'pass');
});

test('a variable first assigned inside a loop keeps its last value', () => {
  assert.equal(run('n <-- 0  REPEAT 3 TIMES { n <-- n + 1  last <-- n }  DISPLAY(last)'), '3');
  assert.equal(run('n <-- 0  REPEAT UNTIL (n = 2) { n <-- n + 1  last <-- n }  DISPLAY(last)'), '2');
  assert.equal(run('FOR EACH x IN [4, 9] { IF (x > 5) { big <-- x } }  DISPLAY(big)'), '9');
});

test('a variable assigned in a block of a procedure stays in that procedure', () => {
  const grade = 'PROCEDURE grade(s) { IF (s > 59) { g <-- "P" } ELSE { g <-- "F" }  RETURN g }';
  assert.equal(run(`${grade}  DISPLAY(grade(70))  DISPLAY(grade(10))`), 'P\nF');
  assert.match(run(`${grade}  DISPLAY(grade(70))  DISPLAY(g)`), /g is not defined/);
});

test('variables assigned outside blocks work as before', () => {
  assert.equal(run('a <-- 1  IF (TRUE) { a <-- 2 }  DISPLAY(a)'), '2');
  assert.match(run('DISPLAY(missing)'), /missing is not defined/);
});
