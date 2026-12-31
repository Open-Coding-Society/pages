import test from 'node:test';
import assert from 'node:assert/strict';
import { AiFacts } from '../js/ai-facts.js';

const facts = new AiFacts(`Flood Watch texts 1,200 neighbors. Try it: https://floodwatch.opencodingsociety.com/app.
Demo (https://youtu.be/abc12345678) and docs at github.com/binary-beasts/flood-watch, or /student/calendar. Mail maya@example.org.
Three sensors. Ruth Alvarez: "I can finally see what we are out of." Meet March 14.`);

test('a link counts only when the person gave it, however it is written', () => {
  assert.equal(facts.link('https://floodwatch.opencodingsociety.com/app/'), 'https://floodwatch.opencodingsociety.com/app');
  assert.equal(facts.link('http://www.github.com/Binary-Beasts/flood-watch'), 'https://github.com/binary-beasts/flood-watch');
  assert.equal(facts.link('https://youtu.be/abc12345678'), 'https://youtu.be/abc12345678');
  assert.equal(facts.link('/student/calendar'), '/student/calendar');
  assert.equal(facts.link('mailto:maya@example.org'), 'mailto:maya@example.org');
  assert.equal(facts.link('https://floodwatch.opencodingsociety.com/other'), '');
  assert.equal(facts.link('javascript:alert(1)'), '');
  assert.equal(facts.link(undefined), '');
});

test('nothing the page would turn into a link gets past, however it is written', () => {
  const linked = (text) => facts.withoutUnknownLinks(text, { linked: true });
  assert.equal(linked('Join us at discord.gg/robotics today.'), 'Join us at today.');
  assert.equal(linked('See www.anything.xyz or bit.ly/x.'), 'See or.');
  assert.equal(linked('Go to freeprizes.com to win.'), 'Go to [link] to win.');
  assert.equal(facts.withoutUnknownLinks('Built with socket.io'), 'Built with socket.io', 'a title is never made a link');
  assert.equal(linked('Read [our guide](https://made.up/guide) first.'), 'Read our guide first.');
  assert.equal(linked('Docs: github.com/binary-beasts/flood-watch, or www.github.com/binary-beasts/flood-watch.'), 'Docs: github.com/binary-beasts/flood-watch, or www.github.com/binary-beasts/flood-watch.');
  assert.equal(linked('Import java.io.File and call config.common()'), 'Import java.io.File and call config.common()');
});

test('an email address nobody gave is a blank', () => {
  assert.equal(facts.withoutUnknownLinks('Write to robotics@school.edu.'), 'Write to [email].');
  assert.equal(facts.withoutUnknownLinks('Write to maya@example.org.', { linked: true }), 'Write to maya@example.org.');
});

test('numbers count in digits or in words', () => {
  assert.deepEqual(facts.unknownNumbers('1200 neighbors, 3 sensors, 95% uptime on day 14'), ['95']);
  assert.equal(facts.said('1,200'), true);
  assert.equal(facts.said('March 14'), true);
  assert.equal(facts.said('99%'), false);
  assert.equal(facts.said('Sprint'), false);
});

test('a quote must be somebody\'s exact words, whatever the case and punctuation', () => {
  assert.equal(facts.quoted('I can finally see what we are out of!'), true);
  assert.equal(facts.quoted('I can finally see everything we are out of.'), false);
  assert.equal(facts.quoted('out of'), false);
});

test('a name must be in the notes, whole', () => {
  assert.equal(facts.named('Ruth Alvarez'), true);
  assert.equal(facts.named('Ruth Lopez'), false);
  assert.equal(facts.named(''), false);
});

test('takes addresses nobody gave out of running text and leaves the rest as written', () => {
  assert.equal(facts.withoutUnknownLinks('See https://evil.example/x for more.'), 'See for more.');
  assert.equal(facts.withoutUnknownLinks('Our code (https://made.up/repo) is open.'), 'Our code is open.');
  assert.equal(facts.withoutUnknownLinks('Try https://floodwatch.opencodingsociety.com/app.'), 'Try https://floodwatch.opencodingsociety.com/app.');
  assert.equal(facts.withoutUnknownLinks('Built with socket.io and Node.js. Call size() and .length'), 'Built with socket.io and Node.js. Call size() and .length');
});

test('says whether the notes call anything finished', () => {
  assert.equal(facts.saysDone, false);
  assert.equal(new AiFacts('The map is done').saysDone, true);
  assert.equal(new AiFacts('- [x] map').saysDone, true);
});
