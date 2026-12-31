// Build with AI in the editor, on the small fake DOM with a fake AI: the form on the start screen,
// what is sent, failures that keep the words, the "Finish your page" card, Change with AI and the
// question before a page with blanks is published.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AiMemory } from '../js/ai-memory.js';
import { AiNotes } from '../js/ai-notes.js';
import { AiPerson } from '../js/ai-person.js';
import { AiWriters } from '../js/ai-writers.js';
import { AiComposer } from '../js/editor-ai-composer.js';
import { AiChange } from '../js/editor-ai-change.js';
import { AiFinishCard } from '../js/editor-ai-finish.js';
import { UiBuilderEditor } from '../js/editor-app.js';
import { createDialogs } from '../js/editor-dialogs.js';
import { EditSession } from '../js/editor-edit.js';
import { GitHubProject } from '../js/github-project.js';
import { AiError, PageAi } from '../js/page-ai.js';
import { normalizePage, updateSettings } from '../js/page-model.js';
import { textOf } from '../js/registry.js';
import { createDocument, createEvent, createWindow, settle, text } from './fixtures/live/dom.mjs';
import { counterIds, loadAiRegistry, needsRuby, readYaml } from './helpers.mjs';

const FLOOD = readFileSync(new URL('./fixtures/ai/flood-watch.txt', import.meta.url), 'utf8');
const ORIGIN = 'https://pages.opencodingsociety.com';

let registry = null;
function editorRegistry() {
  if (!registry) {
    const base = loadAiRegistry();
    registry = { ...base, text: { ...base.text, editor: readYaml('ui_builder_editor.yml') } };
  }
  return registry;
}
const say = (key, vars) => textOf(editorRegistry(), `editor.${key}`, vars);
const button = (root, label) => [...root.querySelectorAll('button')].find((one) => text(one).trim() === label || one.getAttribute('aria-label') === label);
const fire = (target, type) => target.dispatchEvent(createEvent(type));

class FakeAi extends PageAi {
  constructor(...answers) { super(); this.answers = answers; this.asked = []; }
  async ask(kind, instructions, notes, { signal } = {}) {
    this.asked.push({ kind, instructions, notes });
    let answer = this.answers.shift();
    if (typeof answer === 'function') answer = await answer(signal);
    if (answer instanceof Error) throw answer;
    return answer;
  }
}

function storage() {
  const map = new Map();
  return { map, getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, value) };
}

function composerWith(ai, more = {}) {
  const doc = createDocument();
  createWindow(doc, { href: `${ORIGIN}/ui-builder/` });
  const built = [];
  const kept = [];
  const composer = new AiComposer({
    doc, registry: editorRegistry(), say, ai, person: Promise.resolve(new AiPerson({ name: 'Maya', github: 'maya-codes', courses: [editorRegistry().courses.find((course) => course.value === 'csa')] })),
    groups: { available: true, list: async () => [{ id: 7, name: 'Creek Team' }] }, signInUrl: '/login',
    makeOptions: () => ({ capabilities: { spring: true, flask: true }, page: { ids: counterIds(), baseurl: '', pageOrigin: ORIGIN } }),
    onBuild: async (made) => { built.push(made); }, onChange: (values) => kept.push(values),
    readProject: async () => { throw new Error('no project was linked'); }, ...more,
  });
  doc.body.appendChild(composer.element);
  return { composer, built, kept, doc };
}

// ---- the form

test('shows what it can use about you, picks your class but never a team, and sends just that', needsRuby, async () => {
  const ai = new FakeAi(FLOOD, '{"made_up":[]}');
  const { composer, built } = composerWith(ai);
  await composer.ready;
  assert.match(text(composer.nameToggle.element), /First name: Maya/);
  assert.match(text(composer.githubToggle.element), /GitHub: maya-codes/);
  assert.equal(composer.course.value, 'csa');
  assert.equal(composer.team.value, '', 'its members could edit the page, so it is only theirs to pick');
  assert.match(text(composer.teamField), /members can edit/);
  composer.team.value = '7';
  composer.prompt.value = 'Our flood app for showcase night';
  await composer.build();
  assert.equal(built.length, 1);
  assert.ok(built[0].page.sections.length > 4);
  assert.deepEqual(built[0].team, { id: 7, name: 'Creek Team' }, 'the page is made for that team');
  const [{ notes }] = ai.asked;
  assert.match(notes, /Our flood app for showcase night/);
  for (const word of ['Maya', 'maya-codes', editorRegistry().courses.find((course) => course.value === 'csa').label, 'Creek Team']) assert.ok(notes.includes(word), word);
});

test('what is switched off is not sent', needsRuby, async () => {
  const ai = new FakeAi(FLOOD, '{"made_up":[]}');
  const { composer } = composerWith(ai);
  await composer.ready;
  composer.prompt.value = 'Our flood app';
  composer.name.checked = false;
  composer.github.checked = false;
  composer.course.value = '';
  composer.team.value = '';
  await composer.build();
  for (const word of ['Maya', 'maya-codes', editorRegistry().courses.find((course) => course.value === 'csa').label, 'Creek Team']) assert.ok(!ai.asked[0].notes.includes(word), word);
});

test('an empty form asks for words instead of building', needsRuby, async () => {
  const ai = new FakeAi();
  const { composer, doc } = composerWith(ai);
  await composer.build();
  assert.equal(ai.asked.length, 0);
  assert.equal(text(composer.problem), say('ai_prompt_empty'));
  assert.equal(doc.activeElement, composer.prompt);
});

test('a starter fills the box, and what is typed is kept', needsRuby, async () => {
  const { composer, kept } = composerWith(new FakeAi());
  button(composer.element, say('ai_start_booth')).click();
  assert.equal(composer.prompt.value, say('ai_start_booth_text'));
  assert.equal(kept.at(-1).prompt, say('ai_start_booth_text'));
});

test('a failure says why, in the form, with the words still there', needsRuby, async (t) => {
  t.mock.method(console, 'error', () => {});
  for (const [error, key] of [[new AiError('limit'), 'ai_failed_limit'], [new AiError('declined'), 'ai_failed_declined'], [new TypeError('a bug'), 'ai_failed_unavailable']]) {
    const { composer, built, doc } = composerWith(new FakeAi(error));
    composer.prompt.value = 'Our flood app';
    await composer.build();
    assert.equal(built.length, 0);
    assert.equal(text(composer.problem), say(key));
    assert.equal(composer.prompt.value, 'Our flood app');
    assert.equal(composer.form.hidden, false);
    assert.equal(doc.activeElement, composer.go, 'ready to try again');
  }
});

test('an answer that says to sign in comes with the link', needsRuby, async () => {
  const { composer } = composerWith(new FakeAi(new AiError('signed_out')));
  composer.prompt.value = 'Our flood app';
  await composer.build();
  assert.equal(composer.problem.querySelector('a').getAttribute('href'), '/login');
});

test('signed out, the button signs in and nothing is built', needsRuby, async () => {
  const ai = new FakeAi(FLOOD);
  const { composer } = composerWith(ai, { signedIn: false });
  composer.prompt.value = 'Our flood app';
  await composer.build();
  assert.equal(ai.asked.length, 0);
  assert.equal(composer.go.getAttribute('href'), '/login');
});

test('Cancel stops the answer and brings the form back without a complaint', needsRuby, async () => {
  let stopped = false;
  const ai = new FakeAi((signal) => new Promise((_, reject) => signal.addEventListener('abort', () => { stopped = true; reject(new DOMException('stopped', 'AbortError')); })));
  const { composer, built } = composerWith(ai);
  composer.prompt.value = 'Our flood app';
  const building = composer.build();
  await settle();
  assert.equal(composer.form.hidden, true);
  assert.match(text(composer.working), /Writing your page/);
  button(composer.working, say('cancel')).click();
  await building;
  assert.ok(stopped);
  assert.equal(built.length, 0);
  assert.equal(composer.form.hidden, false);
  assert.equal(text(composer.problem), '');
});

test('a project is read once and used; a bad link stops with words under its field', needsRuby, async () => {
  let reads = 0;
  const project = new GitHubProject({ owner: 'creek', repo: 'flood' });
  Object.assign(project, { readme: 'We used Leaflet for the map.', pictures: [] });
  const ai = new FakeAi(FLOOD, '{"made_up":[]}');
  const { composer } = composerWith(ai, { readProject: async () => { reads += 1; return project; } });
  composer.prompt.value = 'Our flood app';
  composer.repo.value = 'https://github.com/creek/flood';
  fire(composer.repo, 'change');
  await settle();
  await composer.build();
  assert.equal(reads, 1);
  assert.match(ai.asked[0].notes, /Leaflet for the map/);

  const bad = new FakeAi(FLOOD);
  const { composer: second, doc } = composerWith(bad, { readProject: async () => { throw Object.assign(new Error('x'), { reason: 'not_found' }); } });
  second.prompt.value = 'Our flood app';
  second.repo.value = 'https://github.com/creek/typo';
  await second.build();
  assert.equal(bad.asked.length, 0);
  assert.equal(text(second.repoStatus), say('ai_repo_missing'));
  assert.equal(doc.activeElement, second.repo);
});

test('when GitHub is busy the link alone is used', needsRuby, async () => {
  const ai = new FakeAi(FLOOD, '{"made_up":[]}');
  const { composer, built } = composerWith(ai, { readProject: async () => { throw Object.assign(new Error('x'), { reason: 'busy' }); } });
  composer.prompt.value = 'Our flood app';
  composer.repo.value = 'https://github.com/creek/flood';
  await composer.build();
  assert.equal(built.length, 1);
  assert.match(ai.asked[0].notes, /github\.com\/creek\/flood/);
});

test('leaving the start screen stops the answer', needsRuby, async () => {
  let stopped = false;
  const ai = new FakeAi((signal) => new Promise((_, reject) => signal.addEventListener('abort', () => { stopped = true; reject(new DOMException('stopped', 'AbortError')); })));
  const { composer } = composerWith(ai);
  composer.prompt.value = 'Our flood app';
  const building = composer.build();
  await settle();
  composer.destroy();
  await building;
  assert.ok(stopped);
});

// ---- the app

function appWith({ ai = null, store = {}, aiMemory } = {}) {
  const doc = createDocument();
  const win = createWindow(doc, { href: `${ORIGIN}/ui-builder/` });
  win.history.pushState = () => {};
  const root = doc.createElement('div');
  doc.body.appendChild(root);
  const drafts = { keyFor: (ref) => (ref ? `${ref.kind}-${ref.id}` : 'new'), read: () => null, write() {}, clear() {} };
  const app = new UiBuilderEditor(root, {
    win, doc, registry: editorRegistry(), store: { capabilities: { cloud: true }, list: async () => [], create: async () => ({ ref: { kind: 'spring', id: 4 }, base: 0, meta: null }), ...store },
    draftStore: drafts, config: { baseurl: '' }, ids: counterIds(), ai, aiMemory, readPerson: async () => new AiPerson(), richText: { renderRichMessage() {} },
  });
  const opened = [];
  app.openEditor = (args) => opened.push(args);
  return { app, root, opened };
}

test('the start screen has Build with AI only on a site that has an AI', needsRuby, async () => {
  const without = appWith();
  without.app.showStart();
  assert.equal(without.root.querySelector('.ui-builder-ai'), null);
  const { app, root, opened } = appWith({ ai: new FakeAi(FLOOD, '{"made_up":[1]}') });
  app.showStart();
  root.querySelector('#ui-ai-prompt').value = 'Our flood app';
  fire(root.querySelector('.ui-builder-ai form'), 'submit');
  for (let turn = 0; turn < 20 && !opened.length; turn += 1) await settle();
  assert.equal(opened.length, 1);
  assert.deepEqual(opened[0].ref, { kind: 'spring', id: 4 });
  assert.equal(opened[0].aiNotes.guesses.length, 1);
});

test('an unsaved page is asked about before the AI writes, not after', needsRuby, async () => {
  const ai = new FakeAi(FLOOD, '{"made_up":[]}');
  const { app, root, opened } = appWith({ ai });
  app.deps.draftStore.read = () => ({ dirty: true, page: {}, savedAt: 1 });
  let sure = false;
  app.dialogs = { confirm: async () => sure };
  app.showStart();
  root.querySelector('#ui-ai-prompt').value = 'Our flood app';
  fire(root.querySelector('.ui-builder-ai form'), 'submit');
  await settle();
  assert.equal(ai.asked.length, 0, 'nothing was written that would be thrown away');
  assert.equal(root.querySelector('.ui-builder-ai form').hidden, false);
  sure = true;
  app.deps.draftStore.clear = () => { app.deps.draftStore.read = () => null; };
  fire(root.querySelector('.ui-builder-ai form'), 'submit');
  for (let turn = 0; turn < 20 && !opened.length; turn += 1) await settle();
  assert.equal(opened.length, 1);
});

test('the form says who writes the page and how long it takes, with a way to a faster key', needsRuby, async () => {
  const note = async (writers, more = {}) => {
    const ai = new FakeAi(() => new Promise(() => {}));
    ai.writers = async () => writers;
    const { composer } = composerWith(ai, { keyUrl: '/profile#ai-connections', ...more });
    await composer.ready;
    composer.prompt.value = 'Our flood app';
    composer.build();
    for (let turn = 0; turn < 5; turn += 1) await settle();
    const link = composer.writer.querySelector('a');
    return { shown: !composer.writer.hidden, said: text(composer.writer), link: link && link.getAttribute('href'), waiting: text(composer.working) };
  };
  const house = await note(new AiWriters({ house: true }));
  assert.ok(house.said.startsWith(say('ai_by_house')) && house.waiting.includes(say('ai_wait_house')));
  assert.equal(house.link, '/profile#ai-connections');
  const own = await note(new AiWriters({ ownKey: true, house: true }));
  assert.equal(own.said, say('ai_by_own_key'));
  assert.equal(own.link, null);
  assert.ok(own.waiting.includes(say('ai_wait_own_key')));
  assert.ok((await note(new AiWriters())).said.startsWith(say('ai_by_nobody')));
  assert.equal((await note(null)).shown, false, 'Spring did not say');
  assert.equal((await note(new AiWriters({ house: true }), { signedIn: false })).shown, false, 'nobody is asked about before signing in');
});

test('the form comes back in this tab, but never for the next person', () => {
  const memory = new AiMemory({ session: storage(), local: storage() });
  assert.deepEqual(memory.form(1), {});
  memory.keepForm({ prompt: 'mine' }, 1);
  assert.deepEqual(memory.form(1), { prompt: 'mine' });
  assert.deepEqual(memory.form(2), {});
  memory.keepForm({ prompt: 'typed before signing in' }, null);
  assert.deepEqual(memory.form(2), { prompt: 'typed before signing in' });
});

test('notes are kept for the newest pages, and blocked storage only means nothing is kept', () => {
  let now = 0;
  const memory = new AiMemory({ local: storage(), now: () => (now += 1) });
  for (let id = 1; id <= 12; id += 1) memory.keepNotes(`spring-${id}`, { lines: [{ nodeId: 'b-1', text: `line ${id}` }] });
  assert.equal(memory.notes('spring-1'), null);
  assert.deepEqual(memory.notes('spring-12'), { hidden: false, lines: [{ nodeId: 'b-1', text: 'line 12' }] });
  assert.equal(memory.notes('toString'), null);
  const blocked = new AiMemory({ session: { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } } });
  blocked.keepForm({ prompt: 'x' });
  assert.deepEqual(blocked.form(), {});
  blocked.keepNotes('spring-1', { lines: [] });
  assert.equal(blocked.notes('spring-1'), null);
});

// ---- Finish your page

const pageWith = (...blocks) => ({ page: { title: 'x' }, sections: [{ id: 's-1', type: 'stack', settings: {}, cells: [{ blocks: blocks.map(([type, settings], index) => ({ id: `b-${index + 1}`, type, settings })) }] }] });

function cardFor(page) {
  const doc = createDocument();
  const root = doc.createElement('div');
  doc.body.appendChild(root);
  const log = { selected: [], edited: [], saved: [], added: [], done: 0 };
  const now = { page };
  const card = new AiFinishCard({ root, doc, say, save: (notes) => log.saved.push(notes), actions: {
    page: () => now.page, select: (id) => log.selected.push(id), edit: (id, field) => log.edited.push([id, field]), add: (type) => log.added.push(type), done: () => { log.done += 1; },
    fill: (next) => { now.page = next; card.update(); },
  } });
  return { card, log, now, doc };
}

test('one box for each blank; filling them in changes the page everywhere and the card goes', needsRuby, () => {
  const { card, log, now } = cardFor(pageWith(['text', { body: '<p>Meet in [room].</p>' }], ['faq', { items: [{ question: 'Where?', answer: '[Room]' }] }], ['image', { src: '/a.png' }], ['buttons', { links: [{ label: 'Try', url: 'https://x.example' }] }]));
  card.add({ guesses: [], unproven: [] });
  const [box] = card.element.querySelectorAll('input');
  fire(box, 'focus');
  assert.deepEqual(log.selected, ['b-1'], 'the block with the blank is shown');
  box.value = 'A&B <1>';
  fire(card.element.querySelector('form'), 'submit');
  assert.equal(now.page.sections[0].cells[0].blocks[0].settings.body, '<p>Meet in A&amp;B &lt;1&gt;.</p>');
  assert.equal(now.page.sections[0].cells[0].blocks[1].settings.items[0].answer, 'A&B <1>');
  assert.equal(card.element.hidden, true);
  assert.equal(log.done, 1);
});

test('a line leaves when it is right, or when somebody changed it', needsRuby, () => {
  const { card, log, now } = cardFor(pageWith(['text', { body: 'We started in Java last fall. It texts in 5 seconds.' }]));
  card.add({ guesses: [{ nodeId: 'b-1', text: 'We started in Java last fall.' }], unproven: [{ nodeId: 'b-1', text: 'Java' }, { nodeId: 'b-1', text: '5' }] });
  const lines = () => [...card.element.querySelectorAll('.ui-builder-ai-line')].map((line) => text(line));
  assert.deepEqual(lines(), ['We started in Java last fall.', 'It texts in 5 seconds.'], 'one row each, however many reasons');
  card.element.querySelector('.ui-builder-ai-line').click();
  assert.deepEqual(log.edited, [['b-1', 'body']], 'a line opens the field it stands in');
  button(card.element, say('ai_line_right', { line: 'It texts in 5 seconds.' })).click();
  assert.deepEqual(lines(), ['We started in Java last fall.']);
  now.page = pageWith(['text', { body: 'We started in Python last fall.' }]);
  card.update();
  assert.deepEqual(lines(), []);
  assert.deepEqual(log.saved.at(-1).lines, []);
});

test('a blank with a value in it is called a guess, and a table is read cell by cell', needsRuby, () => {
  const { card } = cardFor(pageWith(['table', { data: 'Service | Time | Price\nLong walk | 60 minutes | [$25]' }], ['text', { body: 'Write to [email].' }]));
  card.add({ guesses: [], unproven: [{ nodeId: 'b-1', text: '60' }] });
  assert.deepEqual([...card.element.querySelectorAll('.ui-builder-ai-blanks label')].map((label) => text(label)), ['$25 (a guess)', 'Email']);
  assert.deepEqual([...card.element.querySelectorAll('.ui-builder-ai-line')].map((line) => text(line)), ['60 minutes']);
});

test('words being typed survive a change somewhere else', needsRuby, () => {
  const { card, now } = cardFor(pageWith(['text', { body: '[room] and [date]' }]));
  card.add({ guesses: [], unproven: [] });
  card.element.querySelectorAll('input')[0].value = 'B12';
  now.page = pageWith(['text', { body: '[room] on Friday' }]);
  card.update();
  assert.deepEqual([...card.element.querySelectorAll('input')].map((input) => input.value), ['B12']);
});

test('hidden stays hidden after a reload, and ideas add their block', needsRuby, () => {
  const { card, log } = cardFor(pageWith(['text', { body: 'Hello.' }]));
  card.add({ guesses: [], unproven: [] });
  button(card.element, say('ai_idea_picture')).click();
  assert.deepEqual(log.added, ['image']);
  button(card.element, say('ai_finish_hide')).click();
  assert.equal(card.element.hidden, true);
  assert.equal(log.done, 0, 'hiding is not finishing');
  assert.deepEqual(log.saved.at(-1), { lines: [], hidden: true });
});

test('filling nothing in leaves the page alone', () => {
  const page = pageWith(['text', { body: 'In [room].' }]);
  assert.equal(AiNotes.fill(page, {}), page);
  assert.equal(AiNotes.fill(page, { room: '   ', other: 'x' }), page);
});

// ---- Change with AI, and publishing

function editWith(page, { ai, dialogs = {}, store = {} } = {}) {
  const doc = createDocument();
  createWindow(doc, { href: `${ORIGIN}/ui-builder/?page=1` });
  const win = { addEventListener() {}, removeEventListener() {}, requestAnimationFrame() {}, location: { hostname: 'x', protocol: 'https:' } };
  const caps = { cloud: true, publish: true, leases: false };
  const root = doc.createElement('div');
  doc.body.appendChild(root);
  const real = createDialogs({ root, doc, say, text: (path, vars) => textOf(editorRegistry(), path, vars) });
  const app = {
    doc, win, registry: editorRegistry(), caps, say, text: (path, vars) => textOf(editorRegistry(), path, vars), errorText: () => 'failed', ai, aiMemory: new AiMemory({ local: storage() }),
    store: { save: async (_ref, _page, { base }) => ({ base: base + 1, meta: null }), ...store, capabilities: caps }, dialogs: { ...real, ...dialogs }, ids: counterIds(), validators: {}, baseurl: '', pageOrigin: ORIGIN,
    deps: { draftStore: { keyFor: (ref) => (ref ? `${ref.kind}-${ref.id}` : 'new'), read: () => null, write() {}, clear() {} } }, navigate() {}, viewerUrl: () => '/x',
    aiOptions: () => ({ capabilities: { spring: true, flask: true }, page: { ids: counterIds(), baseurl: '', pageOrigin: ORIGIN } }),
  };
  const inspectorPane = doc.createElement('div');
  root.appendChild(inspectorPane);
  const shell = { inspectorPane, setPane() {}, ai: doc.createElement('button'), aiWrap: doc.createElement('span'), feedbackText: doc.createElement('span'), feedback: { toggleAttribute() {} }, dismissWrap: { hidden: true }, outlinePane: { contains: () => false } };
  const edit = new EditSession(app, shell, { ref: { kind: 'spring', id: '1' }, page, base: 1, meta: null });
  Object.assign(edit, { outline: { update() {}, focusSelected() {} }, inspector: { update() {} }, bridge: { select() {}, scrollTo() {}, render() {} }, updateBar() {} });
  return { edit, app, doc, root, shell };
}
const starting = () => normalizePage({
  schemaVersion: 1, kind: 'ocs-ui-page', page: { title: 'Flood Watch' },
  sections: ['The creek floods twice a year here.', 'Our sensor reads the water level.'].map((body, index) => ({ id: `s-start${index}aa`, type: 'stack', settings: {}, cells: [{ blocks: [{ id: `b-start${index}aa`, type: 'text', settings: { body: `<p>${body}</p>` } }] }] })),
}, editorRegistry(), { ids: counterIds() });

test('Change with AI: one undo step for the section that was picked', needsRuby, async () => {
  const page = starting();
  const section = page.sections[1];
  const ai = new FakeAi(JSON.stringify({ sections: [{ layout: 'one', columns: [[{ block: 'text', text: 'Shorter words.' }]] }] }), '{"made_up":[1]}');
  const { edit, root } = editWith(page, { ai });
  edit.startAi(null);
  edit.select(section.cells[0].blocks[0].id);
  const changing = edit.changeWithAi();
  await settle();
  assert.equal(root.querySelector('#ui-ai-scope').value, section.id, 'the selected section is what changes');
  root.querySelector('#ui-ai-change').value = 'Shorter';
  button(root, say('ai_change_go')).click();
  assert.equal(root.querySelector('.ocs__modal-actions').hidden, true, 'one Cancel while it works');
  await changing;
  assert.equal(edit.page.sections.length, page.sections.length);
  assert.deepEqual(edit.page.sections[0], page.sections[0]);
  assert.match(JSON.stringify(edit.page.sections[1]), /Shorter words/);
  edit.undo();
  assert.deepEqual(edit.page, page);
});

test('filling in the blanks leaves nothing picked, so the next change is for the whole page', needsRuby, async () => {
  const page = starting();
  const block = page.sections[1].cells[0].blocks[0];
  const { edit, root } = editWith(updateSettings(page, editorRegistry(), block.id, { body: '<p>Come to [room].</p>' }), { ai: new FakeAi() });
  edit.startAi({ guesses: [], unproven: [] });
  const box = root.querySelector('#ui-ai-blank-0');
  box.dispatchEvent(createEvent('focus'));
  assert.equal(edit.state.selectedId, block.id, 'the box shows where its blank is');
  box.value = 'A101';
  root.querySelector('.ui-builder-ai-finish form').dispatchEvent(createEvent('submit'));
  assert.match(JSON.stringify(edit.page), /Come to A101/);
  assert.equal(edit.state.selectedId, null);
  edit.changeWithAi();
  await settle();
  assert.equal(root.querySelector('#ui-ai-scope'), null);
});

test('Change with AI: when somebody took over the page, that is what it says', needsRuby, async () => {
  const page = starting();
  const { edit, app } = editWith(page, { ai: new FakeAi() });
  edit.startAi(null);
  const said = [];
  edit.notify = (words) => said.push(words);
  app.dialogs.open = () => { edit.state.readOnly = true; return { result: Promise.resolve({ page: { ...page }, notes: {} }) }; };
  await edit.changeWithAi();
  assert.deepEqual(said, [say('ai_change_taken')]);
  assert.equal(edit.page, page);
});

test('Change with AI: it says how much is gone', needsRuby, async () => {
  const page = starting();
  const { edit, app } = editWith(page, { ai: new FakeAi() });
  edit.startAi(null);
  const said = [];
  edit.notify = (words) => said.push(words);
  app.dialogs.open = () => ({ result: Promise.resolve({ page: { ...page, sections: page.sections.slice(0, 1) }, notes: { guesses: [], unproven: [] } }) });
  await edit.changeWithAi();
  assert.equal(said[0], say('ai_changed_less', { count: 1 }));
});

test('Change with AI: a failure stays in the dialog with the words, and closing it stops the answer', needsRuby, async () => {
  const page = starting();
  const doc = createDocument();
  createWindow(doc, { href: ORIGIN });
  const root = doc.createElement('div');
  doc.body.appendChild(root);
  const dialogs = createDialogs({ root, doc, say, text: (path) => path });
  let stopped = false;
  const ai = new FakeAi(new AiError('busy'), (signal) => new Promise((_, reject) => signal.addEventListener('abort', () => { stopped = true; reject(new DOMException('x', 'AbortError')); })));
  const options = { capabilities: { spring: true, flask: true }, page: { ids: counterIds(), baseurl: '', pageOrigin: ORIGIN } };
  const asking = new AiChange({ doc, registry: editorRegistry(), say, dialogs, ai, options }).ask(page);
  assert.equal(root.querySelector('#ui-ai-scope'), null, 'nothing is selected: the whole page changes');
  button(root, say('ai_change_go')).click();
  assert.equal(text(root.querySelector('#ui-ai-change-problem')), say('ai_change_empty'));
  root.querySelector('#ui-ai-change').value = 'Shorter';
  button(root, say('ai_change_go')).click();
  await settle();
  assert.equal(text(root.querySelector('#ui-ai-change-problem')), say('ai_failed_busy'));
  assert.equal(root.querySelector('#ui-ai-change').value, 'Shorter');
  button(root, say('ai_change_go')).click();
  await settle();
  button(root, say('close')).click();
  assert.equal(await asking, null);
  await settle();
  assert.ok(stopped);
});

test('publishing a page AI wrote asks about blanks first; any other page is never asked', needsRuby, async () => {
  const page = starting();
  const block = page.sections.flatMap((section) => section.cells.flatMap((cell) => cell.blocks)).find((one) => one.type === 'text');
  const blank = updateSettings(page, editorRegistry(), block.id, { body: '<p>Come to [room].</p>' });
  const questions = [];
  let answer = false;
  const dialogs = { confirm: async (question) => { questions.push(question); return answer; } };
  const { edit } = editWith(blank, { ai: new FakeAi(), dialogs });
  assert.equal(await edit.blanksAreFine(), true, 'not written by AI: brackets are the person\'s own');
  edit.startAi({ guesses: [], unproven: [] });
  assert.equal(await edit.blanksAreFine(), false);
  assert.match(questions[0].body, /\[room\]/);
  assert.equal(edit.state.selectedId, block.id, 'and shows the first one');
  answer = true;
  assert.equal(await edit.blanksAreFine(), true);
});

test('a page AI wrote has its card again after a reload', needsRuby, () => {
  const page = starting();
  const { edit, app, shell } = editWith(page, { ai: new FakeAi() });
  const block = page.sections.flatMap((section) => section.cells.flatMap((cell) => cell.blocks)).find((one) => one.type === 'text');
  const [line] = AiNotes.sentences(page).filter((one) => one.nodeId === block.id);
  app.aiMemory.keepNotes('spring-1', { lines: [line] });
  edit.startAi(null);
  edit.refreshPanels();
  assert.ok(text(shell.inspectorPane).includes(line.text));
  const other = editWith(page, { ai: new FakeAi() });
  other.edit.startAi(null);
  assert.equal(other.shell.inspectorPane.children.length, 0, 'a page people made has no card');
});
