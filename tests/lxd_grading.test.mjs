// The grading view in _includes/lxd.html (CSA lessons) lists every student's submission from
// Spring's /api/grades. The assignment name and the submission link are typed by students, so
// they must reach the reviewer's page as text. The script is inline, so this reads the
// functions out of the include and runs them as they are there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const include = await readFile(new URL('../_includes/lxd.html', import.meta.url), 'utf8');

function source(opening) {
  const match = include.match(opening);
  assert.ok(match, `lxd.html has no ${opening}`);
  let depth = 0;
  for (let i = match.index + match[0].length - 1; i < include.length; i += 1) {
    if (include[i] === '{') depth += 1;
    if (include[i] === '}') depth -= 1;
    if (depth === 0) return include.slice(match.index, i + 1);
  }
  throw new Error(`lxd.html: ${opening} never closes`);
}

const helpers = [/function escapeHtml\(value\) \{/, /function webUrl\(value\) \{/]
  .filter((opening) => include.match(opening))
  .map(source)
  .join('\n');

function render(assignment) {
  const container = { innerHTML: '' };
  const document = { getElementById: () => container };
  const run = new Function('document', 'gradingAssignments', 'selectedAssignmentId',
    `${helpers}\n${source(/function renderGradingAssignments\(\) \{/)}\nrenderGradingAssignments();`);
  run(document, [assignment], assignment.id);
  return container.innerHTML;
}

const PAYLOAD = '<img src=x onerror=alert(1)>';

test('a student-chosen assignment name and submission text stay text', () => {
  const html = render({
    id: 'x', title: PAYLOAD, date: '2026-12-01',
    submissions: [{ id: '1', student: 'stu', submitted_at: 0, status: 'pending', score: 0,
      submission_link: `"><svg onload=alert(1)>${PAYLOAD}` }],
  });
  assert.ok(!html.includes('<img'), html);
  assert.ok(!html.includes('<svg'), html);
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
});

test('only http(s) submissions become links', () => {
  const sub = (link) => ({ id: 'x', title: 'Snake', date: '2026-12-01',
    submissions: [{ id: '1', student: 'stu', submitted_at: 0, status: 'pending', score: 0, submission_link: link }] });
  assert.ok(!/href="javascript:/i.test(render(sub('javascript:alert(1)'))));
  assert.match(render(sub('https://github.com/a/b')), /<a href="https:\/\/github\.com\/a\/b"/);
});
