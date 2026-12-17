import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeDocUrl,
  splitLinkedDoc,
  joinLinkedDoc,
  readDocLaunchParams,
  pickLaunchGroup
} from '../js/CalendarDocLinks.js';

const origin = 'https://pages.opencodingsociety.com';

test('a site path or web link becomes an absolute doc URL', () => {
  assert.equal(normalizeDocUrl('/csa/calendar-card', origin), `${origin}/csa/calendar-card`);
  assert.equal(normalizeDocUrl(' https://example.com/doc ', origin), 'https://example.com/doc');
});

test('text that is not a web link is rejected', () => {
  assert.equal(normalizeDocUrl('', origin), '');
  assert.equal(normalizeDocUrl('Calendar smart card', origin), '');
  assert.equal(normalizeDocUrl('javascript:alert(1)', origin), '');
  assert.equal(normalizeDocUrl('data:text/html,hi', origin), '');
});

test('a linked doc round-trips through the event description', () => {
  const description = joinLinkedDoc('Read before class', `${origin}/csa/x`);
  assert.equal(description, `Read before class\nLinked doc: ${origin}/csa/x`);
  assert.deepEqual(splitLinkedDoc(description, origin), { body: 'Read before class', docUrl: `${origin}/csa/x` });
});

test('an event can hold only a linked doc', () => {
  const description = joinLinkedDoc('', `${origin}/csa/x`);
  assert.deepEqual(splitLinkedDoc(description, origin), { body: '', docUrl: `${origin}/csa/x` });
});

test('removing the doc leaves the description text alone', () => {
  assert.equal(joinLinkedDoc('Notes<br>', ''), 'Notes<br>');
  assert.deepEqual(splitLinkedDoc('Notes', origin), { body: 'Notes', docUrl: '' });
});

test('the doc line is found after HTML line breaks from the editor', () => {
  const description = `Notes<br><br>Linked doc: ${origin}/csa/x`;
  assert.deepEqual(splitLinkedDoc(description, origin), { body: 'Notes', docUrl: `${origin}/csa/x` });
});

test('the doc line is found after <br/>, <br /> and <BR> tags too', () => {
  const description = `Notes<br/><br /><BR>Linked doc: ${origin}/csa/x`;
  assert.deepEqual(splitLinkedDoc(description, origin), { body: 'Notes', docUrl: `${origin}/csa/x` });
});

// Any signed-in account can save a description, and every signed-in visitor's ticker splits it.
const BLANK_LINES = '\n'.repeat(200000);
const BLANK_BREAKS = '<br>'.repeat(50000);

function millisecondsToSplit(description) {
  const started = performance.now();
  splitLinkedDoc(description, origin);
  return performance.now() - started;
}

test('a long run of blank lines splits quickly', () => {
  const descriptions = [
    `Notes${BLANK_LINES}More notes`,
    `Notes${BLANK_BREAKS}More notes`,
    `Notes${BLANK_LINES}More notes\nLinked doc: ${origin}/csa/x`,
    `Notes${BLANK_BREAKS}Linked doc: ${origin}/csa/x`
  ];
  for (const description of descriptions) {
    const milliseconds = millisecondsToSplit(description);
    assert.ok(milliseconds < 100, `took ${Math.round(milliseconds)} ms`);
  }
});

test('the doc line is still found after a long run of blank lines', () => {
  const docUrl = `${origin}/csa/x`;
  assert.deepEqual(splitLinkedDoc(`Notes${BLANK_LINES}Linked doc: ${docUrl}`, origin), { body: 'Notes', docUrl });
  assert.deepEqual(splitLinkedDoc(`Notes${BLANK_BREAKS}Linked doc: ${docUrl}`, origin), { body: 'Notes', docUrl });
});

test('a sprint-synced lesson URL counts as the linked doc and is not added twice', () => {
  const synced = `Formative - Week 3\n${origin}/csa/lesson`;
  const { body, docUrl } = splitLinkedDoc(synced, origin);
  assert.equal(body, synced);
  assert.equal(docUrl, `${origin}/csa/lesson`);
  assert.equal(joinLinkedDoc(body, docUrl), synced);
});

test('outside links in the text are not taken as the linked doc', () => {
  assert.equal(splitLinkedDoc('See https://example.com/page', origin).docUrl, '');
});

test('a doc page launch reads the doc and title', () => {
  assert.deepEqual(readDocLaunchParams('?doc=%2Fcsa%2Fcalendar-card&title=Calendar+smart+card', origin), {
    docUrl: `${origin}/csa/calendar-card`,
    title: 'Calendar smart card',
    groupName: '',
    groupId: ''
  });
});

test('a launch can name the event\'s group, which the Group box picks only when it offers that group', () => {
  // The Group box's options, each with its group's id: -- Select Group --, then the groups.
  const box = [{ value: '', groupId: '' }, { value: 'CSA', groupId: '9' }, { value: 'Demo Team', groupId: '54' }];
  // A course's call names its class group, picked by its exact name.
  const course = readDocLaunchParams('?doc=%2Fcalls%2F%3Fcourse%3DCSA&title=CSA+call&group=CSA', origin);
  assert.equal(course.groupName, 'CSA');
  assert.equal(pickLaunchGroup(course, box), 1);
  assert.equal(pickLaunchGroup(readDocLaunchParams('?doc=%2Fx&group=+CSA+', origin), box), -1, 'names match exactly, spaces too');
  assert.equal(pickLaunchGroup({ groupName: 'csa', groupId: '' }, box), -1, 'and case');
  // A group's call names its group by id.
  const team = readDocLaunchParams('?doc=%2Fcalls%2F%3Fgroup%3D54&title=Demo+Team+call&groupId=54', origin);
  assert.equal(team.groupId, '54');
  assert.equal(pickLaunchGroup(team, box), 2);
  // An id is a positive whole number, or the launch has none.
  for (const groupId of ['0', '-3', '5a', '1e3', ' 54']) {
    assert.equal(readDocLaunchParams(`?doc=%2Fx&groupId=${encodeURIComponent(groupId)}`, origin).groupId, '', groupId);
  }
  // A link can't add a group to the box: one it doesn't list leaves it as it is.
  assert.equal(pickLaunchGroup({ groupName: '', groupId: '7' }, box), -1);
  assert.equal(pickLaunchGroup({ groupName: 'Nobody', groupId: '' }, box), -1);
  // A doc page sends no group, so the box stays on its first choice, as before.
  assert.equal(pickLaunchGroup({ groupName: '', groupId: '' }, box), -1);
});

test('a launch without a doc, or with an outside doc, is ignored', () => {
  assert.equal(readDocLaunchParams('?issue=4', origin), null);
  assert.equal(readDocLaunchParams('?doc=https%3A%2F%2Fevil.example%2Fx', origin), null);
});
