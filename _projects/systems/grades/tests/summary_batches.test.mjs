// "Summarize" on the Submissions page asks the AI for each missing summary once per click.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const page = await readFile(new URL('../pages/submissions.md', import.meta.url), 'utf8');

function source(opening) {
  const match = page.match(opening);
  assert.ok(match, `submissions.md has no ${opening}`);
  let depth = 0;
  for (let i = match.index + match[0].length - 1; i < page.length; i += 1) {
    if (page[i] === '{') depth += 1;
    if (page[i] === '}') depth -= 1;
    if (depth === 0) return page.slice(match.index, i + 1);
  }
  throw new Error(`submissions.md: ${opening} never closes`);
}

test('a submission whose summary cannot be saved is tried once, then reported', async () => {
  const submissions = Array.from({ length: 12 }, (_, i) => ({ id: i + 1 }));
  const batches = [];
  const statuses = [];
  // Submission 3 never gets a summary; the others do.
  const summarizeOneBatch = async (batch) => {
    batches.push(batch.map(({ id }) => id));
    if (batches.length > 5) throw new Error('still asking');
    const saved = batch.filter(({ id }) => id !== 3);
    saved.forEach((submission) => { submission.aiSummary = 'done'; });
    return { savedCount: saved.length, skippedForSize: [] };
  };
  const run = new Function('allSubmissions', 'summarizeOneBatch', 'statuses', `
    const MAX_SUMMARY_BATCH_ITEMS = 10;
    const document = { getElementById: () => ({}) }, applyFilters = () => {}, console = { error() {} };
    const setSummarizeStatus = (text) => statuses.push(text);
    ${source(/function getNextSummaryBatch\(\w*\) \{/)}
    ${source(/async function runSummarizeBatch\(\) \{/)}
    return runSummarizeBatch;
  `)(submissions, summarizeOneBatch, statuses);
  await run();
  assert.deepEqual(batches, [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10], [11, 12]]);
  assert.match(statuses.at(-1), /^Summarized 11\/12\. 1 could not be saved/);
});
