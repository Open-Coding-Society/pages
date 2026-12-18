// Calls' one hook in /dm (the calls system's CallEntry, _projects/systems/calls/js/call-entry.js):
// dm.md loads it only when the site runs Spring and _config.yml's calls.enabled is true, and
// messages-page.js tells it which conversation is open and hands it call frames. The behavior
// is tested in the calls system; this pins the wiring, which later Messages changes rewrite.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('dm.md loads CallEntry only when calls are on, and passes it as calls', () => {
  const page = read('../pages/dm.md');
  assert.match(page, /\{%- if site\.spring != false and site\.calls\.enabled == true -%\}\{%- assign calls_text = site\.data\.projects\.calls\.calls\.text -%\}\{%- endif -%\}/);
  const callsBlock = page.match(/\{%- if calls_text %\}\s*import \{ CallEntry \} from '\{\{ site\.baseurl \}\}\/assets\/js\/projects\/calls\/call-entry\.js';([\s\S]*?)\{%- endif %\}/);
  assert.ok(callsBlock, 'CallEntry is imported only inside the calls block');
  // The only other lines in that block register the calls system's record lines with RecordMarkers: the room
  // notes line, and a walkthrough's review note (code together).
  assert.match(callsBlock[1], /^\s*import \{ CallNotesLine \} from '\{\{ site\.baseurl \}\}\/assets\/js\/projects\/calls\/call-notes-line\.js';\s*import \{ CallReviewLine \} from '\{\{ site\.baseurl \}\}\/assets\/js\/projects\/calls\/call-review-line\.js';\s*import \{ RecordMarkers \} from '\{\{ site\.baseurl \}\}\/assets\/js\/projects\/messages\/record-markers\.js';\s*\/\/[^\n]*\n\s*CallNotesLine\.register\(RecordMarkers, \{ baseurl: \{\{ site\.baseurl \| jsonify \}\}, label: \{\{ site\.data\.projects\.calls\.in_call\.notes_line\.label \| jsonify \}\} \}\);\s*\/\/[^\n]*\n\s*CallReviewLine\.register\(RecordMarkers, \{\{ site\.data\.projects\.calls\.code_together\.review_line \| jsonify \}\}\);\s*$/);
  assert.match(page, /\{% if calls_text %\}, baseurl: \{\{ site\.baseurl \| jsonify \}\}, calls: new CallEntry\(\{ javaURI, fetchOptions, baseurl: \{\{ site\.baseurl \| jsonify \}\}, text: \{\{ calls_text \| jsonify \}\} \}\)\{% endif %\}/);
  assert.match(page, /<a class="dm__action hidden" id="messagesCall"><\/a>/);
  assert.match(page, /<p class="dm__notice" id="messagesCallNotice" role="status"><\/p>/);
});

test('messages-page.js attaches calls, opens it with each conversation and passes call frames', () => {
  const source = read('../js/messages-page.js');
  assert.match(source, /export async function startMessagesPage\(\{[^}]*\bcalls = null\b[^}]*\}\)/);
  assert.match(source, /calls\?\.attach\(\{ link: byId\('messagesCall'\), notice: byId\('messagesCallNotice'\) \}\);/);
  assert.match(source, /calls\?\.open\(kind, id\);/);
  assert.match(source, /onCall: \(kind, id, change\) => calls\?\.frame\(kind, id, change\)/);
});

test('a call\'s start line offers Join only when calls are on, linked under the site\'s baseurl', () => {
  const page = read('../pages/dm.md');
  assert.match(page, /\{% if calls_text %\}, baseurl: \{\{ site\.baseurl \| jsonify \}\}, calls: new CallEntry\(/);
  const source = read('../js/messages-page.js');
  assert.match(source, /export async function startMessagesPage\(\{[^}]*\bbaseurl = ''[^}]*\}\)/);
  assert.match(source, /joinCalls: Boolean\(calls\),\s*baseurl,/);
});

test('the sidebar\'s Calls entry opens the calls page, only where calls are on and never for a guest', () => {
  const page = read('../pages/dm.md');
  assert.match(page, /\{%- if calls_text %\}\s*<a class="dm__nav-item" id="messagesCallsLink" href="\{\{ site\.baseurl \}\}\/calls\/"><i class="fas fa-video" aria-hidden="true"><\/i> Calls<\/a>\s*\{%- endif %\}/);
  const source = read('../js/messages-page.js');
  assert.match(source, /if \(guest\) byId\('messagesCallsLink'\)\?\.remove\(\);/);
});

test('a capstone team\'s group links to its Team room, from teams.json passed only when the capstone system is built', () => {
  const page = read('../pages/dm.md');
  assert.match(page, /\{%- if site\.data\.projects\.capstone -%\}\{%- assign teams_url = site\.baseurl \| append: '\/capstone\/teams\.json' -%\}\{%- endif -%\}/);
  assert.match(page, /\{%- if teams_url %\}\s*<a class="dm__action hidden" id="messagesTeamRoom">/);
  // With the group's actions, which take a line of their own on a phone, so the group's name keeps its room.
  assert.match(page, /<div class="dm__thread-actions hidden" id="messagesGroupActions">\s*\{%- if teams_url %\}\s*<a class="dm__action hidden" id="messagesTeamRoom">/);
  assert.match(page, /push\{% if teams_url %\}, teamsUrl: \{\{ teams_url \| jsonify \}\}\{% endif %\}/);
  const source = read('../js/messages-page.js');
  assert.match(source, /new TeamRoomLink\(\{ link: byId\('messagesTeamRoom'\), teamsUrl \}\)/);
  assert.match(source, /teamRoom\.show\(kind, kind === 'group' \? item\.name : ''\);/);
  assert.match(source, /teamRoom\.hide\(\);/);
});

test('messages-page.js gives the chat\'s call records a Join call link only when calls are on', () => {
  const source = read('../js/messages-page.js');
  assert.match(source, /callLink: calls \? record => calls\.linkFor\(record\.contextType, record\.contextKey\) : null/);
});
