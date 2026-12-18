// ShipModel (js/ship-model.js): what a ship moment says and when it shows (docs/github-showcase.md,
// MOTION-DIRECTION 5.10). Spring folds bursts and keeps one banner per 20 seconds; the pages show each
// new seq once, never an old one on the first read, with words from the registry files, links only to
// github.com, and beats that add up to under 600ms (none under reduced motion).
import assert from 'node:assert/strict';
import test from 'node:test';

import { ShipModel } from '../js/ship-model.js';
import { XSS, burst, checks, merge, push, readData, shipState } from './showcase_fixtures.mjs';

const WORDS = readData('call_panels/ship').text;
const TV_WORDS = readData('display_modules/ship').text;

test('the call banner and the TV banner say the same words for a moment', () => {
  const { open, ...shared } = WORDS;
  assert.equal(typeof open, 'string');
  assert.deepEqual(shared, TV_WORDS);
});

test('a merge reads "Merged · #42 · its title", with the number apart so it can flap', () => {
  const line = ShipModel.line(merge(42, 'Split the login form'), WORDS);
  assert.deepEqual(line, { lead: 'Merged', number: '#42', title: 'Split the login form', text: 'Merged · #42 · Split the login form' });
});

test('a burst is one line: two merges say "2 pull requests merged", with no number or title', () => {
  assert.deepEqual(ShipModel.line(burst(2), WORDS), { lead: '2 pull requests merged', number: null, title: null, text: '2 pull requests merged' });
});

test('a push counts its commits to the branch, one or many', () => {
  assert.equal(ShipModel.line(push(3), WORDS).text, '3 commits pushed to main');
  assert.equal(ShipModel.line(push(1, 'dev'), WORDS).text, '1 commit pushed to dev');
});

test('checks say passing again, or failing on the branch', () => {
  assert.equal(ShipModel.line(checks('passing'), WORDS).text, 'Checks passing again');
  assert.equal(ShipModel.line(checks('failing', 'main'), WORDS).text, 'Checks failing on main');
});

test('a title is kept as the characters it is: the page sets it as text, never as markup', () => {
  const line = ShipModel.line(merge(7, XSS), WORDS);
  assert.equal(line.title, XSS);
  assert.ok(line.text.endsWith(XSS));
});

test('read keeps a well-formed section and drops what is not one', () => {
  assert.equal(ShipModel.read(null), null);
  assert.equal(ShipModel.read('ship'), null);
  assert.equal(ShipModel.read({ seq: 'two' }), null);
  const section = ShipModel.read({ ...shipState(3, merge(42, 'Split the login form')), events: [merge(42, 'x'), { kind: 'deploy' }, null, push(2)] });
  assert.equal(section.seq, 3);
  assert.equal(section.banner.number, 42);
  assert.deepEqual(section.events.map(event => event.kind), ['merge', 'push']);
});

test('a link opens only on github.com over https; anything else is no link', () => {
  assert.equal(ShipModel.safeUrl('https://github.com/ocs-demo/comm-and-cap/pull/7'), 'https://github.com/ocs-demo/comm-and-cap/pull/7');
  ['javascript:alert(1)', 'http://github.com/o/r', 'https://github.com.evil.example/o/r', 'https://evil.example/https://github.com/',
    '//github.com/o/r', 'https://user@github.com/o/r', '', null, 42].forEach(url => assert.equal(ShipModel.safeUrl(url), null, String(url)));
  const read = ShipModel.read(shipState(1, merge(7, 't', { url: 'javascript:alert(1)' })));
  assert.equal(read.banner.url, null);
});

test('each new seq shows once; the first read only sets where the page starts', () => {
  const first = shipState(4, merge(42, 'Split the login form'));
  assert.equal(ShipModel.fresh(null, ShipModel.read(first)), null, 'a page that joins late never replays an old moment');
  assert.equal(ShipModel.fresh(4, ShipModel.read(first)), null, 'the same seq again is nothing new');
  const next = ShipModel.read(shipState(5, push(3)));
  assert.equal(ShipModel.fresh(4, next).kind, 'push');
  assert.equal(ShipModel.fresh(4, ShipModel.read(shipState(5, null))), null, 'no banner, nothing to show');
  assert.equal(ShipModel.fresh(9, ShipModel.read(shipState(1, merge(7, 'after a restart')))).number, 7,
    'Spring counts again from 1 after a restart: a different seq is new');
});

test('the hold is the section\'s holdSeconds, kept between 2 and 30 seconds', () => {
  assert.equal(ShipModel.holdMs({ holdSeconds: 6 }), 6000);
  assert.equal(ShipModel.holdMs({ holdSeconds: 0 }), 2000);
  assert.equal(ShipModel.holdMs({ holdSeconds: 300 }), 30000);
  assert.equal(ShipModel.holdMs({}), 6000);
});

test('the beats end under 600ms; reduced motion has none, so the banner appears and goes still', () => {
  const ends = Object.values(ShipModel.BEATS).map(([start, length]) => start + length);
  assert.ok(Math.max(...ends) < 600, `the moment moves for ${Math.max(...ends)}ms`);
  assert.deepEqual(ShipModel.beats({ reduced: false }), { rise: true, edge: true, flap: true });
  assert.deepEqual(ShipModel.beats({ reduced: true }), { rise: false, edge: false, flap: false });
  assert.equal(ShipModel.BEATS.flap[0], 120, 'the number flaps 120ms in');
});

test('a classroom TV reads which teams shipped, newest first, and how long a row says so', () => {
  const feed = {
    kind: 'paired',
    sections: {
      ship: {
        rowSeconds: 60,
        teams: [
          { team: 'OCS Comm and Cap', number: 7, title: XSS, at: '2026-12-17T18:42:00Z' },
          { team: '', number: 8, title: 'nameless', at: '2026-12-17T18:41:00Z' },
          { team: 'Jarvis3000', number: 'x', title: 'no number', at: '2026-12-17T18:41:00Z' },
        ],
      },
    },
  };
  const rows = ShipModel.shippedTeams(feed);
  assert.deepEqual([...rows.keys()], ['OCS Comm and Cap']);
  assert.equal(rows.get('OCS Comm and Cap').number, 7);
  assert.equal(ShipModel.rowMs(feed), 60000);
  assert.equal(ShipModel.rowMs({ sections: { ship: { rowSeconds: 1 } } }), 10000);
  assert.equal(ShipModel.shippedTeams({ kind: 'paired', sections: {} }).size, 0);
  assert.equal(ShipModel.shippedTeams({ kind: 'idle' }).size, 0);
});

test('the TV row word is the pulse board\'s "SHIPPED · #42"', () => {
  assert.equal(ShipModel.rowWord({ number: 42 }, { shipped: 'SHIPPED · #{number}' }), 'SHIPPED · #42');
  assert.equal(ShipModel.rowWord({ number: 42 }, {}), null, 'without the word the row stays as it is');
});
