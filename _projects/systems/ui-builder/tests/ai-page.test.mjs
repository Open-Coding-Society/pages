import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { AiBrief } from '../js/ai-brief.js';
import { AiNotes } from '../js/ai-notes.js';
import { AiAnswerError, AiPage } from '../js/ai-page.js';
import { GitHubProject } from '../js/github-project.js';
import { normalizePage, validatePage } from '../js/page-model.js';
import { counterIds, loadAiRegistry, needsRuby } from './helpers.mjs';

const ORIGIN = 'https://pages.opencodingsociety.com';
const FIXTURES = fileURLToPath(new URL('./fixtures/ai/', import.meta.url));
const REPO = new GitHubProject({ owner: 'binary-beasts', name: 'flood-watch', site: 'https://floodwatch.opencodingsociety.com', readme: 'Maya Diego Priya Sam. 42 neighbors. 3 spots. 1.2 meters. Sprint 1 Sprint 2 Sprint 3.', pictures: [{ url: 'https://raw.githubusercontent.com/binary-beasts/flood-watch/main/docs/map.png', alt: 'The map' }], hasIssues: true });

function setup(given = {}) {
  const registry = loadAiRegistry();
  const brief = new AiBrief(registry, { prompt: 'A page for our flood app', name: 'Maya', course: { value: 'csp', label: 'AP CSP' }, team: { id: 7, name: 'Binary Beasts' }, repo: REPO, ...given });
  const options = { ids: counterIds(), types: brief.blocks({ spring: true }), baseurl: '', pageOrigin: ORIGIN };
  return { registry, brief, options, create: (sections, rest = {}) => AiPage.create({ title: 'Flood Watch', description: 'Text alerts', sections, ...rest }, brief, options) };
}
const blocks = (page) => page.sections.flatMap((section) => section.cells.flatMap((cell) => cell.blocks));
const types = (page) => blocks(page).map((block) => block.type);
const only = (page, type) => blocks(page).find((block) => block.type === type);
const column = (...list) => [{ layout: 'one', style: 'plain', columns: [list] }];

test('every real answer becomes a page that saves, header first', needsRuby, async (t) => {
  for (const name of readdirSync(FIXTURES)) {
    await t.test(name, () => {
      const { registry, brief, options } = setup({ notes: 'chess clock app in java, discord bot, cello, robotics, spring boot https://github.com/jordan-dev' });
      const page = AiPage.create(readFileSync(`${FIXTURES}${name}`, 'utf8'), brief, options);
      assert.deepEqual(validatePage(page, registry, { pageOrigin: ORIGIN }), []);
      assert.equal(types(page)[0], 'hero');
      assert.equal(types(page).filter((type) => type === 'hero').length, 1);
      assert.ok(page.sections.length >= 3, `${page.sections.length} sections`);
      assert.deepEqual(normalizePage(page, registry, { ids: counterIds() }), page, 'already in the shape the editor saves');
      for (const section of page.sections) assert.ok(section.cells.every((cell) => cell.blocks.length), 'no empty column');
    });
  }
});

test('an answer that isn\'t a page is an AiAnswerError', needsRuby, () => {
  const { brief, options } = setup();
  for (const answer of ['No.', '{}', '{"sections":[]}', '{"sections":"none"}', null]) assert.throws(() => AiPage.create(answer, brief, options), AiAnswerError);
});

test('code in the words of a study guide survives', needsRuby, () => {
  const page = setup({ repo: null, prompt: 'Study guide for java ArrayList', notes: '' }).create(column(
    { block: 'heading', text: 'Reading scores[0]' },
    { block: 'text', body: 'An ArrayList<String> has no scores[10]. Open the doors at [5:00] and ask [name].' },
    { block: 'keypoints', items: [{ title: 'ArrayList<Integer>', text: 'Call nums.get(0), never nums[index].' }] },
  ));
  assert.equal(only(page, 'heading').settings.text, 'Reading scores[0]');
  assert.equal(only(page, 'text').settings.body, 'An ArrayList&lt;String&gt; has no scores[10]. Open the doors at 5:00 and ask [name].');
  assert.equal(only(page, 'keypoints').settings.items[0].title, 'ArrayList<Integer>');
  assert.deepEqual(AiNotes.blanks(page).map(({ text }) => text), ['name'], 'only the blank is a blank');
});

test('a link hidden in character codes is still a link nobody gave', needsRuby, () => {
  const { create } = setup();
  const body = (text) => only(create(column({ block: 'heading', text: 'x' }, { block: 'text', body: `Look here: ${text} now.` })), 'text').settings.body;
  assert.equal(body('&#104;ttps://evil.com/a'), 'Look here: now.');
  assert.equal(body('<a href="&#104;ttps://evil.com/a">this</a>'), 'Look here: this now.');
  const card = only(create(column({ block: 'heading', text: 'x' }, { block: 'link_cards', items: [{ title: 'Site', text: '&amp;lt;a href="&amp;amp;#104;ttps://evil.com"&amp;gt;', url: 'https://floodwatch.opencodingsociety.com' }] })), 'card');
  assert.doesNotMatch(card.settings.body, /<a|&#/);
});

test('links, pictures and stats nobody gave are left out', needsRuby, () => {
  const { create } = setup();
  const page = create(column(
    { block: 'heading', text: 'Try it' },
    { block: 'buttons', links: [{ label: 'Open', url: 'https://floodwatch.opencodingsociety.com' }, { label: 'Made up', url: 'https://made.up' }] },
    { block: 'image', src: 'https://made.up/a.png', alt: 'x' },
    { block: 'image', src: 'https://raw.githubusercontent.com/binary-beasts/flood-watch/main/docs/map.png' },
    { block: 'stats', items: [{ value: '42', label: 'Neighbors' }, { value: '99%', label: 'Accuracy' }] },
  ));
  assert.deepEqual(only(page, 'buttons').settings.links, [{ label: 'Open', url: 'https://floodwatch.opencodingsociety.com' }]);
  assert.equal(types(page).filter((type) => type === 'image').length, 1);
  assert.equal(only(page, 'image').settings.alt, 'The map');
  assert.deepEqual(only(page, 'stats').settings.items.map((item) => item.value), ['42']);
});

test('a quote or a teammate has to be in the notes', needsRuby, () => {
  const { create } = setup({ notes: 'Ruth said "I can finally see what we are out of."' });
  const page = create(column(
    { block: 'heading', text: 'People' },
    { block: 'quote', quote: 'This changed our lives forever.', name: 'A user' },
    { block: 'quote', quote: 'I can finally see what we are out of.', name: 'Ruth Lopez' },
    { block: 'team', items: [{ name: 'Maya', role: 'Frontend' }, { name: 'Alex', role: 'Design' }, { name: 'Priya Shah', role: 'Backend' }] },
  ));
  assert.equal(types(page).filter((type) => type === 'quote').length, 1);
  assert.equal(only(page, 'quote').settings.name, '', 'Lopez was never mentioned');
  assert.deepEqual(only(page, 'team').settings.items.map((item) => item.name), ['Maya']);
});

test('the team, the class and the board come from what the person picked, not from the AI', needsRuby, () => {
  const { create } = setup();
  const page = create(column({ block: 'heading', text: 'Live' }, { block: 'members', group: { id: 99, name: 'Someone else' } }, { block: 'calendar', course: 'csa' }, { block: 'kanban', url: 'https://github.com/evil/repo/issues' }));
  assert.deepEqual(only(page, 'members').settings.group, { id: 7, name: 'Binary Beasts' });
  assert.equal(only(page, 'calendar').settings.course, 'csp');
  assert.equal(only(page, 'kanban').settings.url, 'https://github.com/binary-beasts/flood-watch/issues');
});

test('a block that wasn\'t offered, or is unknown, is left out', needsRuby, () => {
  const { create } = setup({ team: null });
  const page = create(column({ block: 'text', body: 'Kept.' }, { block: 'chat', title: 'Chat' }, { block: 'api_data' }, { block: 'iframe', src: 'https://x.example' }, 'words', null));
  assert.deepEqual(types(page), ['hero', 'heading', 'text']);
});

test('reads the shapes models use instead of the one they were shown', needsRuby, () => {
  const { create } = setup();
  const page = create(column(
    { block: 'heading', text: 'Shapes' },
    { faq: [{ question: 'Is it free?', answer: 'Yes.' }] },
    { text: 'A short text.' },
    { type: 'keypoints', settings: { items: ['Live map', { title: 'Texts', text: 'To your phone.' }] } },
    { block: 'table', data: [['Sensor', 'Where'], ['1', 'Bridge | north']] },
  ));
  assert.deepEqual(types(page).slice(2), ['faq', 'text', 'keypoints', 'table']);
  assert.equal(only(page, 'keypoints').settings.items[0].title, 'Live map');
  assert.equal(only(page, 'table').settings.data, 'Sensor | Where\n1 | Bridge / north');
});

test('cards without real links become key points, and nothing is ticked off unless the notes say so', needsRuby, () => {
  const { create } = setup();
  const page = create(column(
    { block: 'heading', text: 'More' },
    { block: 'link_cards', items: [{ title: 'Docs', text: 'Read them.', url: 'https://made.up' }] },
    { block: 'checklist', items: [{ text: 'Map', done: true }] },
  ));
  assert.deepEqual(only(page, 'keypoints').settings.items, [{ title: 'Docs', text: 'Read them.' }]);
  assert.equal(only(page, 'checklist').settings.items[0].done, false);
  const done = setup({ notes: 'The map is done.' }).create(column({ block: 'heading', text: 'More' }, { block: 'checklist', items: [{ text: 'Map', done: true }] }));
  assert.equal(only(done, 'checklist').settings.items[0].done, true);
});

test('text is cut to its field, and a blank around something they said is opened', needsRuby, () => {
  const { registry, create } = setup();
  const page = create(column({ block: 'heading', text: 'x '.repeat(400) }, { block: 'text', body: 'We meet at [5:00] in [room].' }));
  const max = registry.blocks.heading.fields.find((field) => field.id === 'text').max || registry.limits.text_max;
  assert.ok(only(page, 'heading').settings.text.length <= max);
  assert.equal(only(page, 'text').settings.body, 'We meet at 5:00 in [room].');
});

test('the page\'s own details: the team signs it, the class is theirs, and a picture is its cover', needsRuby, () => {
  const { page } = setup().create(column({ block: 'text', body: 'Hello there.' }), { byline: 'The Other Team' });
  assert.equal(page.byline, 'Binary Beasts');
  assert.equal(page.course, 'csp');
  assert.match(page.image, /map\.png$/);
  assert.equal(page.title, 'Flood Watch');
});

// ---- changing a page

function current(registry) {
  return normalizePage({
    page: { title: 'Flood Watch', description: 'Alerts', byline: 'Binary Beasts' },
    sections: [
      { id: 's-000001', type: 'stack', settings: { style: 'plain' }, cells: [{ blocks: [{ id: 'b-000001', type: 'hero', settings: { title: 'Flood Watch' } }] }] },
      { id: 's-000002', type: 'stack', settings: { style: 'tint' }, cells: [{ blocks: [{ id: 'b-000002', type: 'heading', settings: { text: 'How it works' } }, { id: 'b-000003', type: 'text', settings: { body: 'A sensor reads the water.' } }] }] },
    ],
  }, registry, { ids: counterIds() });
}

test('a change keeps what it is told to keep, exactly, with its ids', needsRuby, () => {
  const { registry, brief, options } = setup();
  const before = current(registry);
  const after = AiPage.change({ sections: [
    { layout: 'one', style: 'plain', columns: [[{ keep: 'b-000001' }]] },
    { layout: 'one', style: 'tint', columns: [[{ keep: 'b-000002' }, { id: 'b-000003', block: 'text', body: 'A sensor reads the water every 5 minutes.' }, { block: 'callout', body: 'New.' }]] },
  ] }, before, brief, options);
  assert.deepEqual(after.sections[0], before.sections[0]);
  assert.equal(after.sections[1].id, 's-000002');
  assert.deepEqual(after.sections[1].cells[0].blocks.map((block) => block.id).slice(0, 2), ['b-000002', 'b-000003']);
  assert.match(after.sections[1].cells[0].blocks[1].settings.body, /every 5 minutes/);
  assert.equal(after.page.title, 'Flood Watch');
  assert.deepEqual(validatePage(after, registry, { pageOrigin: ORIGIN }), []);
});

test('a change to one section leaves the rest of the page alone', needsRuby, () => {
  const { registry, brief, options } = setup();
  const before = current(registry);
  const after = AiPage.change({ title: 'Renamed', sections: [{ layout: 'one', style: 'card', columns: [[{ block: 'heading', text: 'How' }, { block: 'keypoints', items: [{ title: 'Sensor', text: 'Reads.' }] }]] }] }, before, brief, { ...options, sectionId: 's-000002' });
  assert.deepEqual(after.sections[0], before.sections[0]);
  assert.equal(after.sections.length, 2);
  assert.deepEqual(after.sections[1].cells[0].blocks.map((block) => block.type), ['heading', 'keypoints']);
  assert.equal(after.page.title, 'Flood Watch');
});

test('a changed block keeps what the answer doesn\'t mention, and its team', needsRuby, () => {
  const { registry, brief, options } = setup({ team: null });
  const before = normalizePage({ page: { title: 'T' }, sections: [{ id: 's-000001', type: 'stack', cells: [{ blocks: [{ id: 'b-000001', type: 'heading', settings: { text: 'Team' } }, { id: 'b-000002', type: 'chat', settings: { group: { id: 40, name: 'Binary Beasts' }, title: 'Old' } }] }] }] }, registry, { ids: counterIds() });
  const after = AiPage.change({ sections: [{ columns: [[{ keep: 'b-000001' }, { id: 'b-000002', block: 'chat', title: 'Talk' }]] }] }, before, brief, { ...options, types: [...options.types, 'chat'] });
  assert.deepEqual(after.sections[0].cells[0].blocks[1].settings, { ...before.sections[0].cells[0].blocks[1].settings, title: 'Talk' });
});

test('the outline is the page with nothing that is empty or a default', needsRuby, () => {
  const { registry } = setup();
  const outline = AiPage.outline(current(registry), registry);
  assert.deepEqual(outline.sections[1], { layout: 'one', style: 'tint', columns: [[{ id: 'b-000002', block: 'heading', text: 'How it works' }, { id: 'b-000003', block: 'text', body: 'A sensor reads the water.' }]] });
  assert.equal(outline.title, 'Flood Watch');
  const one = AiPage.outline(current(registry), registry, { sectionId: 's-000002' });
  assert.deepEqual(Object.keys(one), ['sections']);
  assert.equal(one.sections.length, 1);
});

test('a change with nothing usable in it is refused instead of deleting the section', needsRuby, () => {
  const { registry, brief, options } = setup();
  const before = current(registry);
  for (const sections of [[{ columns: [[]] }], [{ columns: [[{ block: 'nonsense', words: 'x' }]] }]]) {
    assert.throws(() => AiPage.change({ sections }, before, brief, { ...options, sectionId: 's-000002' }), AiAnswerError);
  }
});

test('words under the wrong name still land in the block', needsRuby, () => {
  const { create } = setup();
  assert.match(only(create(column({ block: 'text', text: 'It reads the water.' })), 'text').settings.body, /It reads the water/);
  assert.match(only(create(column({ block: 'text', content: 'It reads the water.' })), 'text').settings.body, /It reads the water/);
});

test('nothing an answer says is lost to a stray bracket: every section and block is on the page', needsRuby, () => {
  const { brief, options } = setup({ repo: null, prompt: 'website for my dog walking business', name: 'Eli', course: null });
  const answer = readFileSync(`${FIXTURES}stray-bracket.txt`, 'utf8');
  assert.throws(() => JSON.parse(answer), 'the answer is broken');
  const page = AiPage.create(answer, brief, options);
  assert.equal(page.sections.length, 6, 'all six of its sections');
  for (const type of ['faq', 'message_me', 'checklist', 'keypoints']) assert.ok(types(page).includes(type), type);
});

test('columns written as one plain list keep every block, headings too', needsRuby, () => {
  const { registry, brief, options, create } = setup();
  const one = create([{ layout: 'one', columns: [{ block: 'heading', text: 'How' }, { block: 'text', body: 'It reads the water.' }] }]);
  assert.deepEqual(types(one).slice(-2), ['heading', 'text']);
  const before = normalizePage({ page: { title: 'T' }, sections: [{ id: 's-000001', type: 'columns', settings: { layout: 'sidebar_left' }, cells: [{ blocks: [{ id: 'b-000001', type: 'text', settings: { body: 'Left.' } }] }, { blocks: [{ id: 'b-000002', type: 'heading', settings: { text: 'Right' } }, { id: 'b-000003', type: 'text', settings: { body: 'Right.' } }] }] }] }, registry, { ids: counterIds() });
  const after = AiPage.change({ sections: [{ layout: 'sidebar_left', columns: [{ keep: 'b-000001' }, { keep: 'b-000002' }, { keep: 'b-000003' }] }, { layout: 'one', columns: [{ block: 'text', body: 'Next.' }] }] }, before, brief, options);
  assert.deepEqual(after.sections[0], before.sections[0], 'both columns as they were');
  assert.equal(after.sections.length, 2);
});

test('the name, look and color they picked win over the answer\'s', needsRuby, () => {
  const { registry, create } = setup({ title: 'Creek Watch', look: 'museum', accent: 'teal' });
  const page = create([...column({ block: 'hero', title: 'Text alerts when the creek rises' }), ...column({ block: 'text', body: 'It reads the water.' }), ...column({ block: 'text', body: 'It texts you.' })]);
  assert.equal(page.page.title, 'Creek Watch');
  assert.equal(only(page, 'hero').settings.title, 'Text alerts when the creek rises', 'the header is the AI\'s to write');
  assert.equal(page.page.accent, 'teal');
  const look = registry.looks.find(({ key }) => key === 'museum');
  assert.deepEqual([page.page.backdrop, page.sections[0].settings.style, page.sections.at(-1).settings.style], [look.backdrop, look.header, look.ending]);
});
