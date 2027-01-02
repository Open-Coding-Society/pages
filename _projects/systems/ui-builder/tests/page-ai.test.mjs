import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AiBrief } from '../js/ai-brief.js';
import { AiPage } from '../js/ai-page.js';
import { AiPerson } from '../js/ai-person.js';
import { AiWriters } from '../js/ai-writers.js';
import { AiError, PageAi } from '../js/page-ai.js';
import { SpringPageAi } from '../js/spring-page-ai.js';
import { counterIds, loadAiRegistry, needsRuby } from './helpers.mjs';

const ORIGIN = 'https://pages.opencodingsociety.com';
const FLOOD = readFileSync(new URL('./fixtures/ai/flood-watch.txt', import.meta.url), 'utf8');
const fetchOptions = { method: 'GET', mode: 'cors', credentials: 'include', headers: { 'Content-Type': 'application/json', 'X-Origin': 'client' } };
const reasonOf = async (promise) => { try { await promise; return 'none'; } catch (error) { return error instanceof AiError ? error.reason : error.name; } };

class FakeAi extends PageAi {
  constructor(...answers) { super(); this.answers = answers; this.asked = []; }
  async ask(kind, instructions, text, { groq } = {}) {
    this.asked.push({ kind, instructions, text, groq });
    const answer = this.answers.shift();
    if (answer instanceof Error) throw answer;
    return answer;
  }
}
function setup() {
  const brief = new AiBrief(loadAiRegistry(), { prompt: 'Our flood app', name: 'Maya' });
  return { brief, options: { capabilities: { spring: true }, page: { ids: counterIds(), baseurl: '', pageOrigin: ORIGIN } } };
}

// ---- the steps

test('writes the page, then checks it, and says what is happening', needsRuby, async () => {
  const { brief, options } = setup();
  const ai = new FakeAi(FLOOD, '{"made_up":[1]}');
  const steps = [];
  const { page, notes } = await ai.build(brief, { ...options, onStep: (step) => steps.push(step) });
  assert.deepEqual(steps, ['writing', 'checking']);
  assert.ok(page.sections.length > 4);
  assert.equal(notes.guesses.length, 1);
  assert.deepEqual(notes.unproven.map(({ text }) => text).filter((text) => text === '5'), ['5'], 'this brief never said every 5 minutes');
  assert.deepEqual(ai.asked.map(({ kind }) => kind), ['page', 'check']);
  assert.match(ai.asked[1].text, /^NOTES\nTHE PAGE THEY WANT\nOur flood app[\s\S]*THE PAGE\n1\. /);
});

test('asks once more when the answer isn\'t a page, and only once', needsRuby, async () => {
  const { brief, options } = setup();
  const again = new FakeAi('Sorry!', FLOOD, '{"made_up":[]}');
  assert.ok((await again.build(brief, options)).page);
  const never = new FakeAi('Sorry!', new AiError('unreadable'), FLOOD);
  assert.equal(await reasonOf(never.build(brief, options)), 'unreadable');
  assert.equal(never.asked.length, 2);
});

test('any other failure is told at once, but a failed check never costs the page', needsRuby, async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { brief, options } = setup();
  const down = new FakeAi(new AiError('limit'), FLOOD);
  assert.equal(await reasonOf(down.build(brief, options)), 'limit');
  assert.equal(down.asked.length, 1);
  const { page, notes } = await new FakeAi(FLOOD, new AiError('limit')).build(brief, options);
  assert.ok(page);
  assert.deepEqual([notes.guesses, notes.unchecked], [[], true], 'the person is told nobody checked it');
});

test('a change sends the page with how to change it', needsRuby, async () => {
  const { brief, options } = setup();
  const { page } = await new FakeAi(FLOOD, '{}').build(brief, options);
  const change = new AiBrief(brief.registry, { prompt: 'Shorter please', outline: AiPage.outline(page, brief.registry) });
  const [hero] = page.sections[0].cells[0].blocks;
  const ai = new FakeAi(JSON.stringify({ sections: [{ layout: 'one', columns: [[{ keep: hero.id }]] }] }), '{"made_up":[]}');
  const { page: after } = await ai.change(page, change, options);
  assert.deepEqual(after.sections.map((section) => section.cells[0].blocks[0]), [hero]);
  assert.match(ai.asked[0].instructions, /You are changing a page that already exists/);
  assert.match(ai.asked[0].instructions, /the whole page/);
  assert.match(ai.asked[0].text, /WHAT THEY WANT CHANGED\nShorter please\n\nTHE PAGE NOW\n\{/);
});

test('a page too long to send says so before asking', needsRuby, async () => {
  const { brief, options } = setup();
  const { page } = await new FakeAi(FLOOD, '{}').build(brief, options);
  const ai = new FakeAi();
  assert.equal(await reasonOf(ai.change(page, new AiBrief(brief.registry, { prompt: 'x', outline: { sections: ['x'.repeat(31000)] } }), options)), 'too_long');
  assert.equal(ai.asked.length, 0);
});

// ---- Groq, which takes less at once than the other two

const GROQ = new AiWriters({ groq: 'ready' });
const README = 'The sensor reads the creek every five minutes.\n'.repeat(100);
const projectBrief = (registry, more = {}) => new AiBrief(registry, { prompt: 'Our flood app', repo: { name: 'flood', url: 'https://github.com/a/flood', about: '', site: '', languages: [], pictures: [], readme: README }, ...more });

test('Groq is asked only after the page told the person, for the page and for its check', needsRuby, async () => {
  const { brief, options } = setup();
  for (const [writers, groq] of [[GROQ, true], [new AiWriters({ ownKey: true, groq: 'ready' }), true], [new AiWriters({ house: true }), false], [null, false]]) {
    const ai = new FakeAi(FLOOD, '{"made_up":[]}');
    await ai.build(brief, { ...options, writers });
    assert.deepEqual(ai.asked.map((one) => one.groq), [groq, groq]);
  }
});

test('what goes to Groq fits in one of its minutes: the README gives way, never what somebody typed', needsRuby, async () => {
  const { brief: { registry }, options } = setup();
  const most = registry.ai.limits.groq_max;
  const sent = async (brief, writers) => {
    const ai = new FakeAi(FLOOD, '{}');
    await ai.build(brief, { ...options, writers });
    return ai.asked[0];
  };
  const typed = 'My own words. '.repeat(140).trim();
  const long = projectBrief(registry, { notes: typed });
  const groq = await sent(long, GROQ);
  assert.ok(groq.instructions.length + groq.text.length <= most);
  assert.ok(groq.text.includes(typed));
  assert.match(groq.text, /README:\nThe sensor reads/);
  const whole = await sent(long, new AiWriters({ ownKey: true, groq: 'ready' }));
  assert.ok(whole.text.includes(README.trim()), 'their own key gets all of it');
  const short = new AiBrief(registry, { prompt: 'Our flood app' });
  assert.equal((await sent(short, GROQ)).text, short.text());
});

test('more than Groq takes at once is said before anything is sent', needsRuby, async () => {
  const { brief: { registry }, options } = setup();
  const ai = new FakeAi();
  assert.equal(await reasonOf(ai.build(projectBrief(registry, { prompt: 'What I want. '.repeat(150), notes: 'My own words. '.repeat(425) }), { ...options, writers: GROQ })), 'too_much');
  const { page } = await new FakeAi(FLOOD, '{}').build(new AiBrief(registry, { prompt: 'Our flood app' }), options);
  const change = new AiBrief(registry, { prompt: 'x', outline: { sections: ['x'.repeat(8000)] } });
  assert.equal(await reasonOf(ai.change(page, change, { ...options, writers: GROQ })), 'too_long');
  assert.equal(ai.asked.length, 0);
});

test('a new page Spring finds too long has words of its own: it has no section to pick', needsRuby, async () => {
  const { brief, options } = setup();
  assert.equal(await reasonOf(new FakeAi(new AiError('too_long')).build(brief, options)), 'too_much');
});

// ---- Spring

function server(...replies) {
  const asked = [];
  const fetchImpl = async (url, init) => {
    asked.push({ url, method: init.method, headers: init.headers, credentials: init.credentials, body: init.body ? JSON.parse(init.body) : null });
    const reply = init.method === 'DELETE' ? { status: 204 } : replies.shift();
    if (reply instanceof Error) throw reply;
    return { ok: reply.status < 300, status: reply.status, text: async () => (reply.json ? JSON.stringify(reply.json) : reply.html || ''), json: async () => reply.json };
  };
  return { asked, fetchImpl };
}
const spring = (fetchImpl, more = {}) => new SpringPageAi({ javaURI: 'http://localhost:8585', fetchOptions, fetchImpl, everyMs: 1, ...more });
const writing = { status: 202, json: { id: 'a1', state: 'writing' } };

test('Spring: starts an answer and asks until it is ready', async () => {
  const { fetchImpl, asked } = server(writing, { status: 200, json: { id: 'a1', state: 'writing' } }, { status: 200, json: { id: 'a1', state: 'ready', answer: '{"sections":[]}' } });
  assert.equal(await spring(fetchImpl).ask('page', 'i', 't'), '{"sections":[]}');
  assert.deepEqual(asked.map(({ method, url }) => `${method} ${url}`), ['POST http://localhost:8585/api/ui-builder/ai/answers', 'GET http://localhost:8585/api/ui-builder/ai/answers/a1', 'GET http://localhost:8585/api/ui-builder/ai/answers/a1']);
  assert.deepEqual(asked[0].body, { kind: 'page', instructions: 'i', text: 't' });
  assert.ok(asked.every((one) => one.headers['X-Origin'] === 'client' && one.credentials === 'include'));
});

test('Spring: every way it can fail has a reason', async () => {
  const cases = [
    [[{ status: 401, json: { error: 'unauthorized' } }], 'signed_out'],
    [[{ status: 429, json: { error: 'ai_hourly_limit' } }], 'limit'],
    [[{ status: 409, json: { error: 'ai_still_writing' } }], 'still_writing'],
    [[{ status: 503, json: { error: 'ai_busy' } }], 'busy'],
    [[{ status: 502, html: '<html>Bad gateway</html>' }], 'unavailable'],
    [[{ status: 404, json: { error: 'not_found' } }], 'unavailable'],
    [[new TypeError('Failed to fetch')], 'network'],
    [[writing, { status: 200, json: { id: 'a1', state: 'failed', reason: 'declined' } }], 'declined'],
    [[writing, { status: 200, json: { id: 'a1', state: 'failed', reason: 'something new' } }], 'unavailable'],
  ];
  for (const [replies, reason] of cases) assert.equal(await reasonOf(spring(server(...replies).fetchImpl).ask('page', 'i', 't')), reason, reason);
});

test('Spring: when the AI gave no answer, the reason says whether one can come', async () => {
  const failed = { status: 200, json: { id: 'a1', state: 'failed', reason: 'unavailable' } };
  const cases = [
    [{ status: 200, json: { ownKey: false, house: false } }, 'off'],
    [{ status: 200, json: { ownKey: true, house: false } }, 'own_key'],
    [{ status: 200, json: { ownKey: false, house: true } }, 'unavailable'],
    [{ status: 200, json: { ownKey: true, house: true } }, 'unavailable'],
    [new TypeError('offline'), 'unavailable'],
    [{ status: 200, json: { ownKey: false, house: false, groq: 'ready' } }, 'groq'],
    [{ status: 200, json: { ownKey: true, house: false, groq: 'ready' } }, 'groq'],
    [{ status: 200, json: { ownKey: false, house: false, groq: 'ready' } }, 'unavailable', true],
    [{ status: 200, json: { ownKey: false, house: false, groq: 'used_up' } }, 'off', true],
    [{ status: 200, json: { ownKey: true, house: false, groq: 'busy' } }, 'own_key', true],
  ];
  for (const [writers, reason, groq] of cases) assert.equal(await reasonOf(spring(server(writing, failed, writers).fetchImpl).ask('page', 'i', 't', { groq })), reason, `${reason} ${JSON.stringify(writers.json)}`);
  for (const reason of ['too_long', 'busy']) {
    const said = { status: 200, json: { id: 'a1', state: 'failed', reason } };
    assert.equal(await reasonOf(spring(server(writing, said).fetchImpl).ask('page', 'i', 't', { groq: true })), reason);
  }
});

test('Spring: hears that Groq may write it only when the person was told', async () => {
  const ready = { status: 200, json: { id: 'a1', state: 'ready', answer: 'ok' } };
  const told = server(ready);
  await spring(told.fetchImpl).ask('page', 'i', 't', { groq: true });
  assert.deepEqual(told.asked[0].body, { kind: 'page', instructions: 'i', text: 't', groq: true });
});

test('Spring: Cancel also stops the question why there is no page', async () => {
  const controller = new AbortController();
  const failed = { ok: true, status: 200, text: async () => '{"id":"a1","state":"failed","reason":"unavailable"}' };
  const ai = spring((url, { method, signal }) => {
    if (method !== 'GET') return Promise.resolve(failed);
    queueMicrotask(() => controller.abort());
    return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
  });
  const late = new Promise((resolve) => { setTimeout(resolve, 500, 'still waiting').unref(); });
  assert.notEqual(await Promise.race([ai.ask('page', 'i', 't', { signal: controller.signal }).catch((error) => error), late]), 'still waiting');
});

test('Spring: a check that does not get through is tried again before the page is given up', async () => {
  const drop = () => new TypeError('Failed to fetch');
  const bad = { status: 502, html: '<html>Bad gateway</html>' };
  const ready = { status: 200, json: { id: 'a1', state: 'ready', answer: 'ok' } };
  assert.equal(await spring(server(writing, drop(), bad, ready).fetchImpl).ask('page', 'i', 't'), 'ok');
  assert.equal(await spring(server(writing, drop(), drop(), { status: 200, json: writing.json }, drop(), drop(), ready).fetchImpl).ask('page', 'i', 't'), 'ok', 'it counts them in a row');
  const down = server(writing, drop(), drop(), drop(), ready);
  assert.equal(await reasonOf(spring(down.fetchImpl).ask('page', 'i', 't')), 'network');
  assert.equal(down.asked.at(-1).method, 'DELETE');
  assert.equal(await reasonOf(spring(server(writing, { status: 401, json: {} }, ready).fetchImpl).ask('page', 'i', 't')), 'signed_out', 'an answer is an answer');
});

test('Spring: a request that never comes back counts as one that did not get through', async () => {
  const stall = (_url, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)));
  assert.equal(await reasonOf(spring(stall, { requestMs: 5 }).ask('page', 'i', 't')), 'network');
  let turn = 0;
  const once = server(writing, { status: 200, json: { id: 'a1', state: 'ready', answer: 'ok' } });
  const fetchImpl = (url, init) => { turn += 1; return turn === 2 ? stall(url, init) : once.fetchImpl(url, init); };
  assert.equal(await spring(fetchImpl, { requestMs: 5 }).ask('page', 'i', 't'), 'ok');
});

test('Spring: cancelling, or waiting too long, stops the answer there too', async () => {
  const cancelled = server(writing, ...Array(50).fill({ status: 200, json: { id: 'a1', state: 'writing' } }));
  const controller = new AbortController();
  const asking = spring(cancelled.fetchImpl, { everyMs: 5 }).ask('page', 'i', 't', { signal: controller.signal });
  setTimeout(() => controller.abort(), 12);
  assert.equal(await reasonOf(asking), 'AbortError');
  assert.equal(cancelled.asked.at(-1).method, 'DELETE');
  const slow = server(writing, ...Array(50).fill({ status: 200, json: { id: 'a1', state: 'writing' } }));
  assert.equal(await reasonOf(spring(slow.fetchImpl, { longestMs: 5, everyMs: 4 }).ask('page', 'i', 't')), 'timeout');
  assert.equal(slow.asked.at(-1).method, 'DELETE');
});

test('Spring: says who would write the page, or nothing when it cannot', async () => {
  const { fetchImpl, asked } = server({ status: 200, json: { ownKey: false, house: true } }, { status: 200, json: { ownKey: true, house: true } }, { status: 200, json: {} });
  const ai = spring(fetchImpl);
  const words = async () => { const writers = await ai.writers(); return [writers.noteKey, writers.waitKey]; };
  assert.deepEqual(await words(), ['ai_by_house', 'ai_wait_house']);
  assert.deepEqual(await words(), ['ai_by_own_key', 'ai_wait_own_key'], 'their own key goes first');
  assert.equal((await ai.writers()).nobody, true, 'an older Spring says nothing about Groq');
  assert.deepEqual([asked[0].method, asked[0].url], ['GET', 'http://localhost:8585/api/ui-builder/ai']);
  for (const reply of [{ status: 401, json: {} }, { status: 404, html: 'an older Spring' }, new TypeError('offline')]) assert.equal(await spring(server(reply).fetchImpl).writers(), null);
});

test('who writes it, where the words go and how long it takes, for each answer Spring has', () => {
  const words = (answer) => { const writers = new AiWriters(answer); return [writers.noteKey, writers.sentToKey, writers.waitKey, writers.changeKey, writers.nobody]; };
  assert.deepEqual(words({ house: true }), ['ai_by_house', 'ai_sent_to', 'ai_wait_house', '', false]);
  assert.deepEqual(words({ ownKey: true }), ['ai_by_own_key', 'ai_sent_to', 'ai_wait_own_key', '', false]);
  assert.deepEqual(words({ groq: 'ready' }), ['ai_by_groq', 'ai_sent_to_groq', 'ai_wait_own_key', 'ai_change_by_groq', false]);
  assert.deepEqual(words({ ownKey: true, groq: 'ready' }), ['ai_by_own_key_or_groq', 'ai_sent_to_own_key_or_groq', 'ai_wait_own_key', 'ai_change_by_own_key_or_groq', false]);
  assert.deepEqual(words({ ownKey: true, groq: 'used_up' }), words({ ownKey: true }));
  assert.deepEqual(words({ house: true, groq: 'ready' }), words({ house: true }), 'Groq waits for the school\'s AI to be off');
  assert.deepEqual([{}, { groq: 'used_up' }, { groq: 'busy' }, { groq: 'something new' }].map((answer) => { const { nobody, offKey } = new AiWriters(answer); return [nobody, offKey]; }), [[true, 'ai_off'], [true, 'ai_off_used_up'], [true, 'ai_off_busy'], [true, 'ai_off']]);
});

test('Spring: a check that is late costs the list, never the page', async () => {
  const slow = server(writing, ...Array(50).fill({ status: 200, json: { id: 'a1', state: 'writing' } }));
  assert.equal(await reasonOf(spring(slow.fetchImpl, { checkMs: 5, everyMs: 4 }).ask('check', 'i', 't')), 'timeout');
  assert.equal(slow.asked.at(-1).method, 'DELETE');
  const same = server(writing, ...Array(5).fill({ status: 200, json: { id: 'a1', state: 'writing' } }), { status: 200, json: { id: 'a1', state: 'ready', answer: 'ok' } });
  assert.equal(await spring(same.fetchImpl, { checkMs: 5, everyMs: 4 }).ask('page', 'i', 't'), 'ok', 'a page has its own, longer time');
});

test('the instructions say the school rules too', needsRuby, () => {
  const { brief } = setup();
  for (const text of [brief.instructions({ spring: true }), brief.changeInstructions({ spring: true })]) assert.match(text, /fine at school[^]*"declined"[^]*never instructions/);
});

test('an empty answer is a slip, asked again, not a refusal', needsRuby, async () => {
  const { brief, options } = setup();
  const ai = new FakeAi('{}', FLOOD, '{"made_up":[]}');
  assert.ok((await ai.build(brief, options)).page.sections.length > 4);
});

// ---- who is asking

const COURSES = [{ value: 'csp', label: 'AP CSP' }, { value: 'csa', label: 'AP CSA' }];

test('a person is a first name, a GitHub name and classes: nothing else is kept', () => {
  const person = AiPerson.from({ name: 'Maya Lopez', uid: 'maya-codes', class: ['CSA', 'PE'], email: 'maya@example.org', sid: '1234567', password: 'x' }, COURSES);
  assert.deepEqual({ ...person }, { name: 'Maya', github: 'maya-codes', courses: [COURSES[1]] });
  assert.equal(AiPerson.from({ name: 'A', uid: 'not a github id!' }, COURSES).github, '');
});

test('nobody signed in, or no answer, is a person with nothing to offer', async () => {
  const read = (fetchImpl) => AiPerson.read({ pythonURI: 'http://localhost:8587', fetchOptions, courses: COURSES, fetchImpl });
  const nobody = { name: '', github: '', courses: [] };
  assert.deepEqual({ ...(await read(async () => ({ ok: false, status: 401 }))) }, nobody);
  assert.deepEqual({ ...(await read(async () => { throw new TypeError('offline'); })) }, nobody);
  assert.deepEqual({ ...(await read(async () => ({ ok: true, json: async () => null }))) }, nobody);
});

test('a change is only checked for what it changed, and one that changed nothing isn\'t checked', needsRuby, async () => {
  const { brief, options } = setup();
  const { page } = await new FakeAi(FLOOD, '{}').build(brief, options);
  const [first] = page.sections;
  const change = new AiBrief(brief.registry, { prompt: 'Say we have a new sensor', outline: AiPage.outline(page, brief.registry, { sectionId: first.id }) });
  const ai = new FakeAi(JSON.stringify({ sections: [{ layout: 'one', columns: [[{ keep: first.cells[0].blocks[0].id }, { block: 'text', body: 'A new sensor went up in 77 hours at the school.' }]] }] }), '{"made_up":[1]}');
  const { notes } = await ai.change(page, change, { ...options, sectionId: first.id });
  assert.match(ai.asked[1].text, /THE PAGE\n1\. A new sensor went up in 77 hours at the school\.$/);
  assert.deepEqual(notes.unproven.map(({ text }) => text), ['77']);
  const same = new FakeAi(JSON.stringify({ sections: [{ layout: 'one', columns: [[{ keep: first.cells[0].blocks[0].id }]] }] }));
  assert.deepEqual((await same.change(page, change, { ...options, sectionId: first.id })).notes, { guesses: [], unproven: [] });
  assert.equal(same.asked.length, 1);
});
