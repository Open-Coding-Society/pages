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
import { AiPreview } from '../js/editor-ai-preview.js';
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
  async ask(kind, instructions, notes, { signal, groq } = {}) {
    this.asked.push({ kind, instructions, notes, groq });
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
    repo: { readProject: async () => { throw new Error('no project was linked'); }, listProjects: async () => [] },
    renderRich: (holder, raw) => { holder.textContent = raw; }, ...more,
  });
  doc.body.appendChild(composer.element);
  return { composer, built, kept, doc };
}

// ---- the form

const give = (composer, about = 'Our flood app') => composer.choices.set({ kind: 'museum', about });
const step = (composer) => composer.element.getAttribute('data-step');
const pill = (composer, key) => composer.partsStep.pills.querySelector(`[data-part="${key}"]`);
const press = (composer) => fire(composer.form, 'submit');

test('one step at a time: picking a kind goes on, Back comes back, and nothing is lost', needsRuby, async () => {
  const { composer, kept } = composerWith(new FakeAi());
  const stage = [];
  composer.onStage = (open) => stage.push(open);
  await composer.ready;
  assert.equal(step(composer), 'kind');
  assert.equal(composer.aside.hidden, true, 'no page beside the first step');
  composer.kindStep.grid.querySelector('[data-kind="spring"]').click();
  assert.equal(step(composer), 'about');
  assert.deepEqual([text(composer.aboutStep.aboutLabel), composer.aside.hidden, stage.at(-1)], [composer.choices.kind.about, false, true]);
  press(composer);
  assert.equal(step(composer), 'about', 'it needs words before it goes on');
  assert.equal(text(composer.aboutStep.words), say('ai_prompt_empty'));
  composer.aboutStep.about.value = 'Snack orders for the student store';
  fire(composer.aboutStep.about, 'input');
  for (const next of ['look', 'color', 'parts']) { press(composer); assert.equal(step(composer), next); }
  assert.equal(text(composer.count), say('ai_step', { step: 5, steps: 5 }));
  composer.back.click();
  assert.equal(step(composer), 'color');
  assert.deepEqual([kept.at(-1).kind, kept.at(-1).about], ['spring', 'Snack orders for the student store']);
});

test('the kinds of their own classes come first, and the box finds one by any word for it', needsRuby, async () => {
  const { composer } = composerWith(new FakeAi());
  await composer.ready;
  const shown = () => composer.kindStep.grid.children.map((tile) => tile.getAttribute('data-kind'));
  assert.ok(shown().indexOf('spring') < shown().indexOf('game'), 'Maya is in CSA, not CSSE');
  assert.equal(shown().at(-1), 'other');
  const { search } = composer.kindStep;
  for (const [words, kind] of [['n@tm', 'museum'], ['popcorn', 'teach'], ['nonprofit', 'capstone'], ['csse', 'game']]) {
    search.value = words;
    fire(search, 'input');
    assert.equal(shown()[0], kind, words);
  }
  search.value = 'recipe book';
  fire(search, 'input');
  assert.deepEqual(shown(), ['other']);
  assert.match(text(composer.kindStep.grid), /recipe book/);
  composer.kindStep.grid.children[0].click();
  assert.deepEqual([composer.choices.values.kind, composer.choices.kindLabel], ['other', 'recipe book']);
});

test('a color under the mouse shows on the page and the card, and is gone with the mouse', needsRuby, async () => {
  const { composer } = composerWith(new FakeAi());
  give(composer);
  composer.go(3);
  const page = () => composer.preview.sheet.querySelector('article').className;
  const violet = composer.colorStep.element.querySelector('[data-color="violet"]');
  assert.match(page(), /ocs__accent--gold/, 'Night at the Museum starts out gold');
  fire(violet, 'mouseenter');
  assert.match(page(), /ocs__accent--violet/);
  assert.match(composer.element.className, /ocs__accent--violet/);
  fire(violet, 'mouseleave');
  assert.match(page(), /ocs__accent--gold/);
  assert.equal(composer.choices.values.accent, '');
  violet.click();
  assert.equal(violet.getAttribute('aria-pressed'), 'true');
  assert.match(composer.element.className, /ocs__accent--violet/);
});

test('every look is their own page, and a picked look brings its own color', needsRuby, async () => {
  const { composer } = composerWith(new FakeAi());
  composer.choices.set({ kind: 'museum', title: 'Creek Watch', about: 'It texts neighbors', accent: 'rose' });
  composer.go(2);
  const cards = composer.lookStep.element.children;
  assert.equal(cards.length, editorRegistry().looks.length);
  for (const card of cards) assert.match(text(card.querySelector('h1')), /Creek Watch/);
  assert.match(text(composer.next), new RegExp(say('ai_skip')));
  composer.lookStep.element.querySelector('[data-look="blueprint"]').querySelector('button').click();
  assert.deepEqual([composer.choices.look, composer.choices.accent], ['blueprint', 'sky']);
  assert.match(text(composer.next), new RegExp(say('ai_continue')));
});

test('the line under "Pick a look" says what the look under the mouse is like, and stays out of the next step', needsRuby, async () => {
  const { composer } = composerWith(new FakeAi());
  composer.choices.set({ kind: 'museum', about: 'It texts neighbors' });
  composer.go(2);
  const look = editorRegistry().looks.find(({ key }) => key === 'arcade');
  const button = composer.lookStep.element.querySelector('[data-look="arcade"]').querySelector('button');
  fire(button, 'focus');
  assert.equal(text(composer.help), look.help);
  composer.go(3);
  fire(button, 'blur');
  assert.equal(text(composer.help), say('ai_color_help'));
});

test('a page that moves as it is scrolled is drawn still beside the steps, where nothing scrolls', needsRuby, () => {
  const preview = new AiPreview({ doc: createDocument(), registry: editorRegistry() });
  const page = normalizePage(JSON.parse(readFileSync(new URL('./fixtures/specs/valid/all-blocks.json', import.meta.url), 'utf8')), editorRegistry(), { ids: counterIds() });
  assert.equal(page.page.motion, 'gentle');
  preview.show(page);
  const { className } = preview.sheet.children[0];
  assert.match(className, /ocs__accent--teal/);
  assert.doesNotMatch(className, /ocs__reveal/);
});

test('the page beside the steps is fitted once it has a width, never drawn tiny while its step is closed', needsRuby, () => {
  const doc = createDocument();
  let resized;
  doc.defaultView = { ResizeObserver: class { constructor(tell) { resized = tell; } observe() {} disconnect() {} } };
  const { element } = new AiPreview({ doc, registry: editorRegistry() });
  Object.defineProperty(element, 'clientWidth', { value: 0, configurable: true });
  resized();
  assert.equal(element.style.getPropertyValue('--ui-ai-scale'), '');
  Object.defineProperty(element, 'clientWidth', { value: 480 });
  resized();
  assert.equal(element.style.getPropertyValue('--ui-ai-scale'), '0.5');
});

test('a part goes on the page beside the steps, and off it, in the order the kind has', needsRuby, async () => {
  const { composer } = composerWith(new FakeAi());
  give(composer);
  composer.go(4);
  const sections = () => composer.preview.sheet.querySelectorAll('[data-ui-kind="section"]').length;
  const start = sections();
  assert.equal(pill(composer, 'try').getAttribute('aria-pressed'), 'true');
  pill(composer, 'try').click();
  assert.equal(sections(), start - 1);
  assert.equal(pill(composer, 'try').getAttribute('aria-pressed'), 'false');
  pill(composer, 'code').click();
  pill(composer, 'try').click();
  assert.deepEqual(composer.choices.parts, ['try', 'how', 'built', 'team', 'questions', 'feedback', 'code']);
});

test('the AI is told the kind, the answers and the parts, and the look is put on by code', needsRuby, async () => {
  const ai = new FakeAi(FLOOD, '{"made_up":[]}');
  const { composer, built } = composerWith(ai);
  await composer.ready;
  composer.choices.set({ kind: 'museum', title: 'Creek Watch', about: 'It texts neighbors before a flood', answers: { try: 'Tip water into the tray' }, tools: ['Flask'], look: 'arcade', accent: 'teal', parts: ['try', 'team'] });
  await composer.build();
  const [{ instructions, notes }] = ai.asked;
  for (const words of ['Night at the Museum', 'Creek Watch', 'It texts neighbors', 'Tip water into the tray', 'Built with: Flask']) assert.ok(notes.includes(words), words);
  assert.match(instructions, /THIS PAGE\n[^]*N@tM[^]*- Try it yourself: [^]*- Who did what: /);
  assert.doesNotMatch(instructions, /- Feedback box|\{\w+\}/);
  const [{ page }] = built;
  assert.deepEqual([page.page.accent, page.page.backdrop], ['teal', 'dots']);
  assert.equal(page.sections[0].settings.style, 'bold');
});

test('shows what it can use about you, picks your class but never a team, and sends just that', needsRuby, async () => {
  const ai = new FakeAi(FLOOD, '{"made_up":[]}');
  const { composer, built } = composerWith(ai);
  await composer.ready;
  const { partsStep } = composer;
  assert.match(text(partsStep.name.element), /First name: Maya/);
  assert.match(text(partsStep.github.element), /GitHub: maya-codes/);
  assert.equal(partsStep.course.value, 'csa');
  assert.equal(partsStep.team.value, '', 'its members could edit the page, so it is only theirs to pick');
  assert.match(text(partsStep.teamField), /members can edit/);
  partsStep.team.value = '7';
  fire(partsStep.team, 'change');
  give(composer);
  await composer.build();
  assert.equal(built.length, 1);
  assert.ok(built[0].page.sections.length > 4);
  assert.deepEqual(built[0].team, { id: 7, name: 'Creek Team' }, 'the page is made for that team');
  const [{ notes }] = ai.asked;
  for (const word of ['Our flood app', 'Maya', 'maya-codes', editorRegistry().courses.find((course) => course.value === 'csa').label, 'Creek Team']) assert.ok(notes.includes(word), word);
});

test('what is switched off is not sent', needsRuby, async () => {
  const ai = new FakeAi(FLOOD, '{"made_up":[]}');
  const { composer } = composerWith(ai);
  await composer.ready;
  give(composer);
  const { name, github, course } = composer.partsStep;
  for (const { input } of [name, github]) { input.checked = false; fire(input, 'change'); }
  course.value = '';
  fire(course, 'change');
  await composer.build();
  for (const word of ['Maya', 'maya-codes', editorRegistry().courses.find((one) => one.value === 'csa').label, 'Creek Team']) assert.ok(!ai.asked[0].notes.includes(word), word);
});

test('building with nothing said goes back for words', needsRuby, async () => {
  const ai = new FakeAi();
  const { composer, doc } = composerWith(ai);
  composer.go(4);
  await composer.build();
  assert.equal(ai.asked.length, 0);
  assert.equal(step(composer), 'about');
  assert.equal(text(composer.aboutStep.words), say('ai_prompt_empty'));
  assert.equal(doc.activeElement, composer.aboutStep.about);
});

test('a failure says why, with everything still there', needsRuby, async (t) => {
  t.mock.method(console, 'error', () => {});
  for (const [error, key] of [[new AiError('limit'), 'ai_failed_limit'], [new AiError('declined'), 'ai_failed_declined'], [new TypeError('a bug'), 'ai_failed_unavailable']]) {
    const { composer, built, doc } = composerWith(new FakeAi(error));
    give(composer);
    composer.go(4);
    await composer.build();
    assert.equal(built.length, 0);
    assert.equal(text(composer.problem), say(key));
    assert.equal(composer.choices.values.about, 'Our flood app');
    assert.equal(composer.form.hidden, false);
    assert.equal(doc.activeElement, composer.next, 'ready to try again');
  }
});

test('an answer that says to sign in comes with the link', needsRuby, async () => {
  const { composer } = composerWith(new FakeAi(new AiError('signed_out')));
  give(composer);
  await composer.build();
  assert.equal(composer.problem.querySelector('a').getAttribute('href'), '/login');
});

test('signed out, every step can be tried, the last one signs in and nothing is built', needsRuby, async () => {
  const ai = new FakeAi(FLOOD);
  const { composer } = composerWith(ai, { signedIn: false });
  give(composer);
  composer.go(4);
  assert.deepEqual([composer.next.hidden, composer.signIn.hidden, composer.signIn.getAttribute('href')], [true, false, '/login']);
  await composer.build();
  assert.equal(ai.asked.length, 0);
});

test('Cancel stops the answer and brings the step back without a complaint', needsRuby, async () => {
  let stopped = false;
  const ai = new FakeAi((signal) => new Promise((_, reject) => signal.addEventListener('abort', () => { stopped = true; reject(new DOMException('stopped', 'AbortError')); })));
  const { composer, built } = composerWith(ai);
  give(composer);
  composer.go(4);
  const building = composer.build();
  await settle();
  assert.equal(composer.form.hidden, true);
  assert.match(text(composer.working), /Writing your page/);
  assert.ok(composer.element.hasAttribute('data-writing'));
  button(composer.working, say('cancel')).click();
  await building;
  assert.ok(stopped);
  assert.equal(built.length, 0);
  assert.equal(composer.form.hidden, false);
  assert.equal(composer.element.hasAttribute('data-writing'), false);
  assert.equal(text(composer.problem), '');
});

test('a project is read once, fills in what is empty and is used; a bad link stops with words under its field', needsRuby, async () => {
  let reads = 0;
  const project = new GitHubProject({ owner: 'creek', name: 'flood-watch', about: 'Texts neighbors before a flood', languages: ['JavaScript', 'flask'], readme: 'We used Leaflet for the map.' });
  const ai = new FakeAi(FLOOD, '{"made_up":[]}');
  const { composer } = composerWith(ai, { repo: { readProject: async () => { reads += 1; return project; }, listProjects: async () => [{ name: 'flood-watch', url: 'https://github.com/creek/flood-watch' }] } });
  await composer.ready;
  composer.choices.set({ kind: 'museum' });
  composer.go(1);
  await settle();
  const [mine] = composer.aboutStep.repo.own.children;
  assert.match(text(mine), /flood-watch/);
  mine.click();
  await settle();
  const { title, about, tools } = composer.choices.values;
  assert.deepEqual([title, about, tools], ['Flood Watch', 'Texts neighbors before a flood', ['JavaScript', 'Flask']]);
  assert.equal(composer.aboutStep.title.value, 'Flood Watch');
  await composer.build();
  assert.equal(reads, 1);
  assert.match(ai.asked[0].notes, /Leaflet for the map/);

  const bad = new FakeAi(FLOOD);
  const { composer: second, doc } = composerWith(bad, { repo: { readProject: async () => { throw Object.assign(new Error('x'), { reason: 'not_found' }); }, listProjects: async () => [] } });
  give(second);
  second.aboutStep.repo.input.value = 'https://github.com/creek/typo';
  fire(second.aboutStep.repo.input, 'input');
  second.go(4);
  await second.build();
  assert.equal(bad.asked.length, 0);
  assert.equal(step(second), 'about', 'back where the link is');
  assert.equal(text(second.aboutStep.repo.status), say('ai_repo_missing'));
  assert.equal(doc.activeElement, second.aboutStep.repo.input);
});

test('when GitHub is busy the link alone is used', needsRuby, async () => {
  const ai = new FakeAi(FLOOD, '{"made_up":[]}');
  const { composer, built } = composerWith(ai, { repo: { readProject: async () => { throw Object.assign(new Error('x'), { reason: 'busy' }); }, listProjects: async () => { throw new Error('busy'); } } });
  give(composer);
  composer.aboutStep.repo.input.value = 'https://github.com/creek/flood';
  fire(composer.aboutStep.repo.input, 'input');
  await composer.build();
  assert.equal(built.length, 1);
  assert.match(ai.asked[0].notes, /github\.com\/creek\/flood/);
});

test('what was kept from last time is in the boxes once it is known who this is', needsRuby, async () => {
  let known;
  const kept = { kind: 'other', other: 'Recycling drive', title: 'Bins', about: 'We collect bottles.', notes: 'Fridays.', repo: '', answers: {}, name: false };
  const person = new Promise((resolve) => { known = resolve; });
  let mine = {};
  const { composer } = composerWith(new FakeAi(), { person, given: () => mine });
  mine = kept;
  known(new AiPerson({ name: 'Maya', github: 'maya-codes', courses: [] }));
  await composer.ready;
  composer.go(1);
  const { title, about, notes } = composer.aboutStep;
  assert.deepEqual([title.value, about.value, notes.value], ['Bins', 'We collect bottles.', 'Fridays.']);
  assert.equal(composer.partsStep.name.input.checked, false);
  composer.go(0);
  assert.equal(composer.kindStep.search.value, 'Recycling drive');
  composer.kindStep.element.querySelector('[data-kind="other"]').click();
  assert.equal(composer.choices.kindLabel, 'Recycling drive', 'picking it again keeps its name');
});

test('Enter in the search box goes on one step, with Ctrl or Cmd held too', needsRuby, async () => {
  const { composer } = composerWith(new FakeAi());
  await composer.ready;
  composer.choices.set({ about: 'Our flood app' });
  composer.kindStep.search.value = 'night';
  composer.kindStep.search.dispatchEvent(createEvent('keydown', { key: 'Enter', metaKey: true }));
  assert.equal(step(composer), 'about');
});

test('what GitHub says about a link that is no longer in the box is not shown', needsRuby, async () => {
  const waits = new Map();
  const readProject = (address) => new Promise((resolve, reject) => { waits.set(address, { resolve, reject }); });
  const { composer } = composerWith(new FakeAi(), { repo: { readProject, listProjects: async () => [] } });
  await composer.ready;
  const { repo } = composer.aboutStep;
  const [one, two] = ['https://github.com/ada/one', 'https://github.com/ada/two'];
  const type = (address) => { repo.input.value = address; fire(repo.input, 'input'); const read = repo.read().catch(() => {}); return read; };
  const said = (name) => say('ai_repo_read_no_readme', { name });
  const first = type(one);
  const second = type(two);
  waits.get(two).resolve(new GitHubProject({ owner: 'ada', name: 'two' }));
  await second;
  waits.get(one).reject(Object.assign(new Error('gone'), { reason: 'not_found' }));
  await first;
  assert.equal(text(repo.status), said('two'));
  const broken = type(one);
  waits.get(one).reject(Object.assign(new Error('gone'), { reason: 'not_found' }));
  await broken;
  assert.equal(repo.element.getAttribute('data-state'), 'failed');
  await type(two);
  assert.deepEqual([text(repo.status), repo.element.getAttribute('data-state')], [said('two'), null], 'the one read before has its own words back');
});

test('wherever the page can be built, the form names what is sent', needsRuby, async () => {
  const { composer } = composerWith(new FakeAi());
  await composer.ready;
  give(composer);
  const said = () => text(composer.sends);
  const all = ['ai_sends_name', 'ai_sends_github', 'ai_sends_course'].map((key) => say(key));
  composer.go(1);
  assert.equal(composer.foot.hidden, true, 'nothing builds from here');
  for (const at of [2, 3]) {
    composer.go(at);
    assert.deepEqual([composer.now.hidden, composer.foot.hidden], [false, false]);
    assert.equal(said(), say('ai_sends_early', { to: say('ai_sent_to'), things: `${all[0]}, ${all[1]}, and ${all[2]}`, step: 5 }));
  }
  composer.go(4);
  composer.choices.set({ name: false, github: false, course: '', team: '7' });
  assert.equal(said(), say('ai_sends_with', { to: say('ai_sent_to'), things: say('ai_sends_team') }));
  composer.choices.set({ team: '' });
  assert.equal(said(), say('ai_sends', { to: say('ai_sent_to') }));
});

test('leaving the start screen stops the answer', needsRuby, async () => {
  let stopped = false;
  const ai = new FakeAi((signal) => new Promise((_, reject) => signal.addEventListener('abort', () => { stopped = true; reject(new DOMException('stopped', 'AbortError')); })));
  const { composer } = composerWith(ai);
  give(composer);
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

// Through the steps the way a person goes, to the button that builds.
function fillAndBuild(root) {
  root.querySelector('[data-kind="museum"]').click();
  const about = root.querySelector('#ui-ai-about');
  about.value = 'Our flood app';
  fire(about, 'input');
  for (let step = 0; step < 4; step += 1) fire(root.querySelector('.ui-builder-ai form'), 'submit');
}

test('the start screen has Build with AI only on a site that has an AI', needsRuby, async () => {
  const without = appWith();
  without.app.showStart();
  assert.equal(without.root.querySelector('.ui-builder-ai'), null);
  const { app, root, opened } = appWith({ ai: new FakeAi(FLOOD, '{"made_up":[1]}') });
  app.showStart();
  fillAndBuild(root);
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
  fillAndBuild(root);
  await settle();
  assert.equal(ai.asked.length, 0, 'nothing was written that would be thrown away');
  assert.equal(root.querySelector('.ui-builder-ai form').hidden, false);
  sure = true;
  app.deps.draftStore.clear = () => { app.deps.draftStore.read = () => null; };
  button(root, say('ai_build')).click();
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
    give(composer);
    composer.go(4);
    composer.build();
    for (let turn = 0; turn < 5; turn += 1) await settle();
    const link = composer.writer.querySelector('a');
    return { said: text(composer.writer), link: link && link.getAttribute('href'), waiting: text(composer.working) };
  };
  const house = await note(new AiWriters({ house: true }));
  assert.ok(house.said.startsWith(say('ai_by_house')) && house.waiting.includes(say('ai_wait_house')));
  assert.equal(house.link, '/profile#ai-connections');
  const own = await note(new AiWriters({ ownKey: true, house: true }));
  assert.equal(own.said, say('ai_by_own_key'));
  assert.equal(own.link, null);
  assert.ok(own.waiting.includes(say('ai_wait_own_key')));
  assert.equal((await note(null)).said, '', 'Spring did not say');
  assert.equal((await note(new AiWriters({ house: true }), { signedIn: false })).said, '', 'nobody is asked about before signing in');
});

// ---- when nothing can write a page: no key of their own, and OCS Intelligence is off

function withWriters(writers, ...answers) {
  const ai = new FakeAi(...answers);
  ai.now = writers;
  ai.writers = async () => ai.now;
  return { ai, ...composerWith(ai, { keyUrl: '/profile#ai-connections' }) };
}

test('the first step says it when the school\'s AI is off, and what still works', needsRuby, async () => {
  const { composer } = withWriters(new AiWriters());
  assert.equal(composer.off.element.hidden, true, 'not before it is known');
  await composer.ready;
  assert.equal(step(composer), 'kind');
  assert.equal(composer.off.element.hidden, false);
  assert.ok(text(composer.off.element).includes(say('ai_off')) && text(composer.off.element).includes(say('ai_off_start')));
  assert.equal(composer.off.element.querySelector('a').getAttribute('href'), '/profile#ai-connections');
  composer.go(1);
  assert.equal(composer.off.element.hidden, false);
  assert.equal(composer.off.also.hidden, true, 'the rest is said once');
  for (const writers of [new AiWriters({ house: true }), new AiWriters({ ownKey: true }), null]) {
    const other = withWriters(writers);
    await other.composer.ready;
    assert.equal(other.composer.off.element.hidden, true);
    assert.equal(text(other.composer.beside), say('ai_preview'));
  }
});

test('with the AI off the steps end in their own page, and nothing is sent to an AI', needsRuby, async () => {
  const { ai, composer, built } = withWriters(new AiWriters());
  await composer.ready;
  composer.choices.set({ kind: 'museum', title: 'Creek Watch', about: 'It texts neighbors', answers: { try: 'Tip water into the tray' }, tools: ['Java', 'SQLite'], repo: 'github.com/creek/watch', look: 'arcade', accent: 'teal', parts: ['try', 'team'], team: '7' });
  composer.go(3);
  assert.equal(text(composer.now), say('ai_open_now'));
  assert.equal(text(composer.beside), say('ai_preview_off'));
  assert.equal(composer.foot.hidden, true, 'no word about what is sent to an AI');
  composer.go(4);
  assert.equal(text(composer.next), say('ai_open'));
  const beside = composer.preview.sheet;
  assert.match(text(beside), /Tip water into the tray/, 'what opens is what stood there');
  press(composer);
  await settle();
  assert.equal(ai.asked.length, 0);
  const [{ page, notes, team }] = built;
  assert.deepEqual([page.page.title, page.page.accent, notes, team], ['Creek Watch', 'teal', null, { id: 7, name: 'Creek Team' }]);
  const words = JSON.stringify(page.sections);
  for (const word of ['It texts neighbors', 'Tip water into the tray', 'Java, SQLite', 'github.com/creek/watch', 'Try it yourself', 'Who did what']) assert.ok(words.includes(word), word);
});

test('the AI goes off while they wait: it says so, keeps every word and opens the page without it', needsRuby, async () => {
  const { ai, composer, built, kept } = withWriters(new AiWriters({ house: true }), () => { ai.now = new AiWriters(); return new AiError('off'); });
  await composer.ready;
  give(composer);
  composer.go(4);
  assert.match(text(composer.next), new RegExp(say('ai_build')));
  await composer.build();
  assert.equal(text(composer.problem), say('ai_failed_off'));
  assert.equal(composer.off.element.hidden, false);
  assert.deepEqual([composer.choices.values.about, kept.at(-1).about], ['Our flood app', 'Our flood app']);
  assert.equal(composer.asIs.hidden, true, 'one button for it is enough');
  press(composer);
  await settle();
  assert.equal(ai.asked.length, 1);
  assert.equal(built.length, 1);
  assert.equal(text(composer.problem), '');
});

test('the message that it went off is gone once the AI is back', needsRuby, async () => {
  const { ai, composer, doc } = withWriters(new AiWriters({ house: true }), () => { ai.now = new AiWriters(); return new AiError('off'); });
  await composer.ready;
  give(composer);
  composer.go(4);
  await composer.build();
  assert.equal(composer.problem.hidden, false);
  ai.now = new AiWriters({ house: true });
  fire(doc, 'visibilitychange');
  await settle();
  assert.equal(composer.problem.hidden, true);
  assert.equal(composer.off.element.hidden, true);
});

test('any other failure offers the page without the AI next to another try', needsRuby, async () => {
  const { ai, composer, built } = withWriters(new AiWriters({ house: true }), new AiError('unavailable'), new AiError('signed_out'));
  await composer.ready;
  give(composer);
  composer.go(4);
  assert.equal(composer.asIs.hidden, true);
  await composer.build();
  assert.match(text(composer.next), new RegExp(say('ai_build')));
  assert.equal(composer.asIs.hidden, false);
  composer.go(3);
  assert.equal(composer.asIs.hidden, true, 'gone with its message');
  composer.go(4);
  await composer.build();
  assert.equal(composer.asIs.hidden, true, 'signed out, nothing can be made here');
  ai.answers.push(new AiError('busy'));
  await composer.build();
  composer.asIs.click();
  await settle();
  assert.equal(built.length, 1);
});

test('back from Profile with a key, the AI writes again', needsRuby, async () => {
  const { ai, composer, doc } = withWriters(new AiWriters());
  await composer.ready;
  give(composer);
  composer.go(4);
  ai.now = new AiWriters({ ownKey: true });
  fire(doc, 'visibilitychange');
  await settle();
  assert.equal(composer.off.element.hidden, true);
  assert.match(text(composer.next), new RegExp(say('ai_build')));
  assert.equal(text(composer.writer), say('ai_by_own_key'));
  composer.destroy();
  ai.now = new AiWriters();
  fire(doc, 'visibilitychange');
  await settle();
  assert.equal(composer.off.element.hidden, true, 'a screen that was left asks nothing');
});

test('a slow answer about who can write never replaces a newer one', needsRuby, async () => {
  const { ai, composer, doc } = withWriters(new AiWriters({ house: true }));
  await composer.ready;
  const waiting = [];
  ai.writers = () => new Promise((resolve) => waiting.push(resolve));
  fire(doc, 'visibilitychange');
  fire(doc, 'visibilitychange');
  waiting[1](new AiWriters({ ownKey: true }));
  await settle();
  waiting[0](new AiWriters());
  await settle();
  assert.equal(composer.off.element.hidden, true);
});

test('the page waits for what the site knows: who signs it, and whether an AI can write', needsRuby, async () => {
  let arrive;
  const late = { person: new Promise((resolve) => { arrive = resolve; }) };
  const signed = withWriters(new AiWriters());
  const unsigned = composerWith(signed.ai, late);
  await settle();
  give(unsigned.composer);
  unsigned.composer.go(4);
  press(unsigned.composer);
  await settle();
  assert.equal(unsigned.built.length, 0);
  arrive(new AiPerson({ name: 'Maya' }));
  await settle();
  assert.equal(unsigned.built[0].page.page.byline, 'Maya');

  const ai = new FakeAi();
  let answer;
  ai.writers = () => new Promise((resolve) => { answer = resolve; });
  const { composer } = composerWith(ai);
  give(composer);
  composer.go(4);
  press(composer);
  await settle();
  answer(new AiWriters());
  await settle();
  assert.equal(ai.asked.length, 0, 'nothing is sent when it turns out to be off');
  assert.equal(text(composer.problem), say('ai_failed_off'));
});

// ---- when OCS Intelligence is off and the server's Groq key writes

const GROQ = new AiWriters({ groq: 'ready' });

test('with Groq writing, the form says so, names where the words go and builds', needsRuby, async () => {
  const { ai, composer, built } = withWriters(GROQ, FLOOD, '{"made_up":[]}');
  await composer.ready;
  assert.equal(composer.off.element.hidden, true);
  give(composer);
  composer.go(4);
  composer.choices.set({ name: false, github: false, course: '' });
  assert.ok(text(composer.writer).startsWith(say('ai_by_groq')));
  assert.equal(composer.writer.querySelector('a').getAttribute('href'), '/profile#ai-connections');
  assert.equal(text(composer.sends), say('ai_sends', { to: say('ai_sent_to_groq') }));
  assert.match(text(composer.next), new RegExp(say('ai_build')));
  await composer.build();
  assert.deepEqual(ai.asked.map(({ kind, groq }) => [kind, groq]), [['page', true], ['check', true]]);
  assert.equal(built.length, 1);
});

test('with their own key too, the form says Groq only steps in', needsRuby, async () => {
  const { composer } = withWriters(new AiWriters({ ownKey: true, groq: 'ready' }));
  await composer.ready;
  give(composer);
  composer.go(4);
  composer.choices.set({ name: false, github: false, course: '' });
  assert.equal(text(composer.writer), say('ai_by_own_key_or_groq'));
  assert.equal(text(composer.sends), say('ai_sends', { to: say('ai_sent_to_own_key_or_groq') }));
});

test('when Groq can\'t either, the AI is off and the note says which', needsRuby, async () => {
  for (const [groq, words] of [['used_up', 'ai_off_used_up'], ['busy', 'ai_off_busy']]) {
    const { ai, composer, built } = withWriters(new AiWriters({ groq }));
    await composer.ready;
    assert.equal(composer.off.element.hidden, false);
    assert.ok(text(composer.off.element).startsWith(say(words)), words);
    give(composer);
    composer.go(4);
    press(composer);
    await settle();
    assert.deepEqual([ai.asked.length, built.length], [0, 1], 'their own page opens');
  }
});

test('the school\'s AI goes off while they wait: nothing goes to Groq before they have read that it would', needsRuby, async () => {
  const { ai, composer, built } = withWriters(new AiWriters({ house: true }), () => { ai.now = GROQ; return new AiError('groq'); }, FLOOD, '{}');
  await composer.ready;
  give(composer);
  composer.go(4);
  await composer.build();
  assert.equal(text(composer.problem), say('ai_failed_groq'));
  assert.ok(text(composer.writer).startsWith(say('ai_by_groq')));
  assert.ok(text(composer.sends).includes(say('ai_sent_to_groq')));
  await composer.build();
  assert.deepEqual(ai.asked.map(({ groq }) => groq), [false, true, true]);
  assert.equal(built.length, 1);
});

test('pressing Build before the form knew it is Groq sends nothing either', needsRuby, async () => {
  const ai = new FakeAi();
  let answer;
  ai.writers = () => new Promise((resolve) => { answer = resolve; });
  const { composer } = composerWith(ai);
  give(composer);
  composer.go(4);
  press(composer);
  await settle();
  ai.writers = async () => GROQ;
  answer(GROQ);
  await settle();
  assert.equal(ai.asked.length, 0);
  assert.equal(text(composer.problem), say('ai_failed_groq'));
});

test('what they read when they pressed Build holds, whatever arrives while their project is read', needsRuby, async () => {
  const ai = new FakeAi(new AiError('groq'));
  ai.writers = async () => new AiWriters({ house: true });
  let read;
  const readProject = () => new Promise((resolve, reject) => { read = () => reject(Object.assign(new Error('x'), { reason: 'busy' })); });
  const { composer, doc } = composerWith(ai, { repo: { readProject, listProjects: async () => [] } });
  await composer.ready;
  give(composer);
  composer.aboutStep.repo.input.value = 'https://github.com/creek/flood';
  fire(composer.aboutStep.repo.input, 'input');
  composer.go(4);
  let answer;
  ai.writers = () => new Promise((resolve) => { answer = resolve; });
  fire(doc, 'visibilitychange'); // back in this tab, which asks again who writes
  const building = composer.build();
  await settle();
  answer(GROQ);
  await settle();
  ai.writers = async () => GROQ;
  read();
  await building;
  assert.deepEqual(ai.asked.map(({ groq }) => groq), [false]);
  assert.equal(text(composer.problem), say('ai_failed_groq'));
});

test('once neither their key nor Groq can, the form stops naming Groq', needsRuby, async () => {
  const both = new AiWriters({ ownKey: true, groq: 'ready' });
  const { ai, composer } = withWriters(both, () => { ai.now = new AiWriters({ ownKey: true, groq: 'busy' }); return new AiError('own_key'); });
  await composer.ready;
  give(composer);
  composer.go(4);
  await composer.build();
  assert.equal(text(composer.problem), say('ai_failed_own_key'));
  assert.equal(text(composer.writer), say('ai_by_own_key'));
  assert.ok(!text(composer.sends).includes('Groq'));
});

test('the school\'s AI is back while they waited for Groq: the form says who writes the next try', needsRuby, async () => {
  const { ai, composer } = withWriters(GROQ, () => { ai.now = new AiWriters({ house: true }); return new AiError('unavailable'); });
  await composer.ready;
  give(composer);
  composer.go(4);
  await composer.build();
  assert.equal(text(composer.problem), say('ai_failed_unavailable'));
  assert.ok(text(composer.writer).startsWith(say('ai_by_house')));
  assert.ok(!text(composer.sends).includes('Groq'));
});

test('Change with AI says when the page goes to Groq, and asks it only then', needsRuby, async () => {
  const ask = async (writers, then = writers) => {
    const doc = createDocument();
    const root = doc.createElement('div');
    doc.body.appendChild(root);
    const ai = new FakeAi(() => { ai.writers = async () => then; return new AiError(then === writers ? 'unavailable' : 'own_key'); });
    ai.writers = async () => writers;
    const options = { capabilities: { spring: true, flask: true }, page: { ids: counterIds(), baseurl: '', pageOrigin: ORIGIN } };
    const asking = new AiChange({ doc, registry: editorRegistry(), say, dialogs: createDialogs({ root, doc, say, text: (key) => key }), ai, keyUrl: '/profile', options }).ask(pageWith(['text', { body: 'Hello.' }]));
    await settle();
    const note = root.querySelector('#ui-ai-change-writer');
    const said = note.hidden ? '' : text(note);
    root.querySelector('#ui-ai-change').value = 'Shorter';
    button(root, say('ai_change_go')).click();
    await settle();
    const after = note.hidden ? '' : text(note);
    button(root, say('cancel')).click();
    await asking;
    return then === writers ? [said, ai.asked[0].groq] : [said, after];
  };
  assert.deepEqual(await ask(GROQ), [say('ai_change_by_groq'), true]);
  assert.deepEqual(await ask(new AiWriters({ ownKey: true, groq: 'ready' })), [say('ai_change_by_own_key_or_groq'), true]);
  assert.deepEqual(await ask(new AiWriters({ house: true })), ['', false]);
  assert.deepEqual(await ask(null), ['', false]);
  const both = new AiWriters({ ownKey: true, groq: 'ready' });
  assert.deepEqual(await ask(both, new AiWriters({ ownKey: true, groq: 'busy' })), [say('ai_change_by_own_key_or_groq'), '']);
});

test('Change with AI says it too, before anything is typed', needsRuby, async () => {
  const change = async (writers) => {
    const doc = createDocument();
    const root = doc.createElement('div');
    doc.body.appendChild(root);
    const ai = new FakeAi();
    ai.writers = async () => writers;
    const dialogs = createDialogs({ root, doc, say, text: (key) => key });
    const page = pageWith(['text', { body: 'Hello.' }]);
    const asking = new AiChange({ doc, registry: editorRegistry(), say, dialogs, ai, keyUrl: '/profile#ai-connections', options: {} }).ask(page);
    await settle();
    const callout = root.querySelector('.ocs__callout');
    button(root, say('cancel')).click();
    await asking;
    return callout;
  };
  const off = await change(new AiWriters());
  assert.ok(text(off).includes(say('ai_off')));
  assert.equal(off.querySelector('a').getAttribute('href'), '/profile#ai-connections');
  assert.equal(off.hidden, false);
  assert.equal((await change(new AiWriters({ ownKey: true }))).hidden, true);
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
  assert.deepEqual(memory.notes('spring-12'), { hidden: false, unchecked: false, lines: [{ nodeId: 'b-1', text: 'line 12' }] });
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
  assert.deepEqual(log.saved.at(-1), { lines: [], hidden: true, unchecked: false });
});

test('a page nothing could check says to read it, until somebody did', needsRuby, () => {
  const { card, log } = cardFor(pageWith(['image', { src: '/images/a.png', alt: 'A' }], ['text', { body: 'It reads the creek.' }], ['buttons', { items: [{ label: 'Code', url: 'https://github.com/a/b' }] }]));
  card.add({ guesses: [], unproven: [], unchecked: true });
  assert.ok(text(card.element).includes(say('ai_unchecked_help')));
  assert.equal(log.saved.at(-1).unchecked, true, 'also after a reload');
  card.add({ guesses: [], unproven: [] });
  assert.ok(text(card.element).includes(say('ai_unchecked_help')), 'a checked change says nothing about the rest of the page');
  button(card.element, say('ai_unchecked_done')).click();
  assert.equal(card.element.hidden, true);
  assert.equal(log.saved.at(-1).unchecked, false);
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
