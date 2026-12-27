import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function pageScript(file) {
  const page = readFileSync(new URL(`../pages/${file}`, import.meta.url), 'utf8');
  return page.match(/<script type="module">([\s\S]*?)<\/script>/)[1]
    .replace(/^\s*import .*;$/gm, '')
    .replace(/\{% if site\.profile_enabled == false %\}.*?\{% else %\}.*?\{% endif %\}/g, "'/preview/'")
    .replace(/\{\{\s*site\.baseurl\s*\}\}/g, '/preview');
}

function legacyPage(file, springEnabled, answer = {}) {
  const elements = new Map();
  const get = (id) => {
    if (!elements.has(id)) elements.set(id, {
      value: id === 'signupPassword' ? 'Secure-Password-1!' : 'example',
      innerText: '', textContent: '', style: {}, classList: { add() {}, remove() {}, contains: () => false },
      addEventListener() {}, querySelector: () => ({ textContent: '' }), checkValidity: () => true,
    });
    return elements.get(id);
  };
  const calls = [];
  const window = { addEventListener() {}, location: {} };
  const context = vm.createContext({
    window, document: { getElementById: get, querySelector: get },
    pythonURI: 'https://flask.test', javaURI: 'https://spring.test', fetchOptions: {}, springEnabled,
    meetsSpringPasswordRules: () => true, attachPasswordChecklist() {}, SPRING_PASSWORD_RULES: '',
    login: (options) => calls.push(options.URL),
    fetch: async (url) => { calls.push(url); return { ok: true, text: async () => JSON.stringify(answer), json: async () => answer }; },
    console, setTimeout: () => 0, clearTimeout() {},
  });
  vm.runInContext(pageScript(file), context);
  return { window, calls, get };
}

test('legacy signup uses only Flask when Spring is disabled', async () => {
  const page = legacyPage('signup.md', false);
  await page.window.signup();
  assert.deepEqual(page.calls, ['https://flask.test/api/user']);
  const dual = legacyPage('signup.md', true);
  await dual.window.signup();
  assert.deepEqual(dual.calls, ['https://flask.test/api/user', 'https://spring.test/api/person/create']);
});

test('legacy signup says when an admin has to approve the account first', async () => {
  const waiting = legacyPage('signup.md', false, { active: false });
  await waiting.window.signup();
  assert.match(waiting.get('signupMessage').innerText, /An admin of this site has to approve it/);
  const active = legacyPage('signup.md', false, { active: true });
  await active.window.signup();
  assert.equal(active.get('signupMessage').innerText, 'Sign up successful!');
});

test('legacy guest login never calls Spring when it is disabled', () => {
  const page = legacyPage('guestlogin.md', false);
  page.window.loginBoth();
  page.window.javaLogin();
  assert.deepEqual(page.calls, ['https://flask.test/api/authenticate']);
});
