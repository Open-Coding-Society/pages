// Our site on the TV: which links a room TV may frame. The page checks a link before sending it, the same
// way Spring's SiteRules does: both read this fixture, byte for byte Spring's
// src/test/resources/calls/site-urls.json, so the two can never disagree about a link.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { SiteRules } from '../js/site-rules.js';

const FIXTURE = JSON.parse(readFileSync(new URL('./fixtures/site-urls.json', import.meta.url), 'utf8'));

test('every link the fixture allows comes back rebuilt, with its host', () => {
  FIXTURE.allowed.forEach(({ link, url, host }) => {
    const site = SiteRules.check(link, FIXTURE.extraHosts);
    assert.ok(site, `allowed: ${JSON.stringify(link)}`);
    assert.equal(site.url, url, link);
    assert.equal(site.host, host, link);
  });
});

test('every link the fixture refuses is refused', () => {
  FIXTURE.refused.forEach((link) => assert.equal(SiteRules.check(link, FIXTURE.extraHosts), null, `refused: ${JSON.stringify(link)}`));
  [null, undefined, 42, {}].forEach((link) => assert.equal(SiteRules.check(link, FIXTURE.extraHosts), null));
});

test('localhost frames only when the setting lists it, and plain http only for localhost', () => {
  assert.equal(SiteRules.check('http://localhost:4600/', []), null);
  assert.equal(SiteRules.check('http://localhost:4600/', ['localhost:4600'])?.url, 'http://localhost:4600/');
  assert.equal(SiteRules.check('http://demo.school.example/', ['demo.school.example']), null);
  assert.equal(SiteRules.check('https://demo.school.example/', ['demo.school.example'])?.host, 'demo.school.example');
});

test('the setting reads as Spring reads it: comma-separated, trimmed, lower case, blanks dropped', () => {
  assert.deepEqual(SiteRules.hosts(' LocalHost:4600 , ,demo.School.example,'), ['localhost:4600', 'demo.school.example']);
  assert.deepEqual(SiteRules.hosts(''), []);
  assert.deepEqual(SiteRules.hosts(null), []);
});

test('a path on the same site is checked against the site it came from', () => {
  const site = SiteRules.check('https://nova.github.io/planner/', []);
  assert.equal(SiteRules.onSite(site, '/planner/week/')?.url, 'https://nova.github.io/planner/week/');
  assert.equal(SiteRules.onSite(site, 'week/'), null, 'a path starts with /');
  assert.equal(SiteRules.onSite(site, '//evil.example/')?.host, 'nova.github.io', 'a path never changes the host');
  assert.equal(SiteRules.onSite(site, '/<script>'), null);
});

test('the page refuses a link’s shape at once and leaves its host to Spring’s calls.sites.extra-hosts', () => {
  assert.equal(SiteRules.shape('https://demo.school.example/planner/')?.host, 'demo.school.example');
  assert.equal(SiteRules.shape('http://localhost:4600/')?.url, 'http://localhost:4600/');
  ['javascript:alert(1)', 'http://nova.github.io/', 'https://user@nova.github.io/', 'https://nova.github.io/#<b>', `https://nova.github.io/${'a'.repeat(600)}`, 'nova.github.io']
    .forEach((link) => assert.equal(SiteRules.shape(link), null, link));
});
