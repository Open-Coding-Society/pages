import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const system = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, system), 'utf8');

test('login page starts from one module', () => {
  const page = read('pages/login.md');
  const starters = page.split('<script type="module">').length - 1;
  assert.equal(starters, 1, 'the page should have exactly one inline module script');
  const starter = page.slice(page.indexOf('<script type="module">'), page.indexOf('</script>', page.indexOf('<script type="module">')));
  assert.match(starter, /from '\{\{ ?site\.baseurl ?\}\}\/assets\/js\/login\/login-page\.js'/);
  assert.match(starter, /startLoginPage\(/);
  assert.doesNotMatch(page, /\bfunction\b/, 'the page should keep no functions of its own');
});

// `{{ site.baseurl | jsonify }}` renders null on a site whose _config.yml has no baseurl, and the
// page's redirects then go to /null/profile; config.js's baseurl is "" there, as the header uses.
test("login page takes baseurl from config.js, like the header's starter", () => {
  const page = read('pages/login.md');
  assert.match(page, /import \{[^}]*\bbaseurl\b[^}]*\} from '\{\{ ?site\.baseurl ?\}\}\/assets\/js\/api\/config\.js'/);
  assert.doesNotMatch(page, /baseurl\s*\|\s*jsonify/);
  const start = page.indexOf('startLoginPage({');
  const call = page.slice(start, page.indexOf('});', start));
  assert.match(call, /[\s,{]baseurl\s*,/, 'startLoginPage should get the baseurl imported from config.js');
  assert.doesNotMatch(call, /baseurl\s*:/);
});

test('login page module has no Liquid, since published scripts are not rendered', () => {
  assert.doesNotMatch(read('js/login-page.js'), /\{\{|\{%/);
});

test("the Google step names no school: the domains and the words are the account type's", () => {
  for (const path of ['js/login-page.js', 'js/account-types.js', 'pages/login.md']) assert.doesNotMatch(read(path), /powayusd|Poway USD/i, path);
});

test('the login page never checks springEnabled', () => {
  assert.doesNotMatch(read('js/login-page.js'), /springEnabled/);
});

test('the login page signs up, in and out only through the session', () => {
  assert.doesNotMatch(read('js/login-page.js'), /\/api\/authenticate|\/api\/person\/|\/authenticate`|\/api\/user`/);
});

test('the sign-up form follows the account type\'s own rules, never its name', () => {
  assert.doesNotMatch(read('js/login-page.js'), /['"`](student|mentor|guest)['"`]/);
  assert.doesNotMatch(read('js/session.js'), /['"`](student|mentor|guest)['"`]/);
  assert.doesNotMatch(read('pages/login.md'), /I am a /, 'the names come from data/account_types.yml');
});
