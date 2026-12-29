// Spring returns an issue's assigned groups as a list. Editing the issue must keep them selected,
// because saving sends whatever the form has selected.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const page = await readFile(new URL('../index.md', import.meta.url), 'utf8');

// The source of a function: `opening` matches its first line up to the body's `{`.
function source(opening) {
  const match = page.match(opening);
  assert.ok(match, `index.md has no ${opening}`);
  let depth = 0;
  for (let i = match.index + match[0].length - 1; i < page.length; i += 1) {
    if (page[i] === '{') depth += 1;
    if (page[i] === '}') depth -= 1;
    if (depth === 0) return page.slice(match.index, i + 1);
  }
  throw new Error(`index.md: ${opening} never closes`);
}

const optional = (opening) => (page.match(opening) ? source(opening) : '');

function groupSelect(selected) {
  const options = ['', '12', '15'].map((value) => ({ value, selected: value === selected }));
  return {
    options,
    get selectedOptions() { return options.filter((option) => option.selected); },
    set selectedIndex(index) { options.forEach((option, i) => { option.selected = i === index; }); },
  };
}

// Opens an issue in the form while the group left over from the last issue is still selected.
function groupsAfterEditing(assignedGroups, leftOver = '') {
  const select = groupSelect(leftOver);
  const setIssueForm = new Function('document', `
    let selectedIssueId = null;
    const getIssueElements = () => ({}), normalizeTags = () => [];
    const updateIssueDescriptionPreview = () => {}, switchIssuesSubtab = () => {};
    const switchDashboardTab = () => {}, renderIssueViews = () => {};
    ${optional(/function assignedGroupIds\(issue\) \{/)}
    ${source(/function setIssueForm\(issue\) \{/)}
    return setIssueForm;
  `)({ getElementById: () => select });
  setIssueForm({ id: 1, assignedGroups });
  return select.selectedOptions.map((option) => option.value);
}

test('editing an issue selects the groups it is assigned to', () => {
  assert.deepEqual(groupsAfterEditing(['12', '15']), ['12', '15']);
  assert.deepEqual(groupsAfterEditing(['12'], '15'), ['12']);
  assert.deepEqual(groupsAfterEditing('["12"]'), ['12']);
});

test('an issue with no groups does not take the last one\'s', () => {
  assert.deepEqual(groupsAfterEditing([], '15'), ['']);
});

test('an issue assigned to one of my groups is starred', async () => {
  const starred = [];
  const autoStar = new Function('fetch', `
    const calendarIssues = [{ id: 1, assignedGroups: ['12'] }, { id: 2, assignedGroups: ['15'] }, { id: 3, assignedGroups: [] }];
    const fetchUserGroups = async () => [{ id: 12 }];
    const javaURI = '', fetchOptions = {}, handleAuthError = () => false, handleRequest = async () => {};
    const console = { debug() {}, warn() {} };
    ${optional(/function assignedGroupIds\(issue\) \{/)}
    ${source(/async function autoStarIssuesForUserGroups\(\) \{/)}
    return autoStarIssuesForUserGroups;
  `)(async (url) => { starred.push(url); return { ok: true }; });
  await autoStar();
  assert.deepEqual(starred, ['/api/Comment/issue/1/star/ensure']);
});
