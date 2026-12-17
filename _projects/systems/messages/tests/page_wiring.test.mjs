// /dm's page script finds its elements by id in dm.md. A missing id makes byId return
// null, and whatever needed that element quietly does nothing, so these check the page
// and the script against each other.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const page = read('../pages/dm.md');
const script = read('../js/messages-page.js');
// assert.match would print the whole file when it fails; this names what is missing.
const has = (text, pattern, what) => assert.ok(pattern.test(text), what);

test('every id messages-page.js looks up is in dm.md', () => {
  const ids = [...new Set([...script.matchAll(/byId\('([^']+)'\)/g)].map(match => match[1]))];
  assert.ok(ids.length > 20, 'the script looks its elements up with byId');
  assert.deepEqual(ids.filter(id => !page.includes(`id="${id}"`)), []);
});

test('the page gives the thread a command menu and a code box, and wires /help and the shortcuts', () => {
  has(script, /commandHost: byId\('messagesCommandHost'\)/, 'the thread gets the command menu host');
  has(script, /codeHost: byId\('messagesCodeHost'\)/, 'the thread gets the code box host');
  has(script, /runCode: \(language, code\) => api\.runCode\(language, code\)/, 'code blocks run through the api');
  has(script, /new HelpDialog\(\{/, '/help has a dialog');
  has(script, /new Shortcuts\(\{/, 'the keyboard shortcuts are on');
  has(script, /showCommands: \(\) => thread\.showCommands\(\)/, 'a shortcut opens the command menu');
});

test('Shared, a folder’s Open and /files, /media, /links, /pinned open the Shared panel', () => {
  has(script, /\['files', 'media', 'links', 'pinned'\]\.includes\(name\)\) openPanel\(\{ tab: name \}\)/, 'the commands open their tab');
  has(script, /byId\('messagesSharedButton'\)\.addEventListener\('click', event => openPanel\(\{\}, event\.currentTarget\)\)/, 'the header button opens it');
  has(script, /tab: 'files', folderPath: path/, 'a folder opens at its place in Files');
  has(page, /id="conversationPanel"/, 'dm.md has the panel');
  assert.ok(!/id="filesDialog"/.test(page), 'the Files dialog is gone');
});

test('a direct message search reads a record as its line, and strips any other marker', () => {
  has(script, /cleanExcerpt: text => RecordMarkers\.excerpt\(text\)\s*\?\? \(typeof richText\.stripChatMarkers === 'function' \? richText\.stripChatMarkers\(text\) : text\),/, 'the search cleans its excerpts');
});

test('the gist command’s Profile link sits beside /dm, so a site under a base path keeps it', () => {
  has(script, /profileUrl: new URL\('profile', window\.location\.href\)\.pathname/, 'the page finds Profile beside itself');
  assert.equal(new URL('profile', 'https://student.github.io/pages/dm?group=12').pathname, '/pages/profile');
  assert.equal(new URL('profile', 'https://pages.opencodingsociety.com/dm').pathname, '/profile');
});

test('the page asks Allowances what to offer, and no shared Messages file names a role', () => {
  has(script, /Allowances\.for\(me\)/, 'messages-page.js asks Allowances.for(me) what to offer');
  has(script, /if \(allowed\.directMessages\) initNewChat\(/, 'New chat is wired only when direct messages are allowed');
  has(script, /if \(allowed\.findGroups\) initFindGroup\(/, 'Find or make is wired only when finding groups is allowed');
  has(script, /Allowances\.offer\(byId\('messagesNewChat'\), allowed\.directMessages\)/, 'New chat shows only when allowed');
  has(script, /Allowances\.offer\(byId\('messagesFindGroup'\), allowed\.findGroups\)/, 'Find or make shows only when allowed');
  has(script, /texts: \{ \.\.\.Allowances\.threadTexts\(allowed\), placeholder: /, 'the thread gets its words from Allowances, with the commands placeholder');
  assert.equal((script.match(/^\s+texts:/gm) || []).length, 1, 'the thread gets one texts object (a second one would replace the first)');
  has(script, /Allowances\.rejoinNote\(allowed\)/, 'Leave says how to come back from Allowances');
  has(script, /canManage: allowed\.manageMembers/, 'Members gets canManage from Allowances');
  has(script, /canMessage: person => Allowances\.for\(person\)\.directMessages/, 'New chat offers only people who use direct messages');
  has(script, /emptyDmText: Allowances\.emptyDirectMessagesText\(allowed\)/, 'the Direct messages list says why it is empty');
  const modules = readdirSync(new URL('../js/', import.meta.url)).filter(name => name.endsWith('.js') && name !== 'allowances.js');
  assert.ok(modules.length > 30, 'every Messages module is checked');
  for (const name of modules) {
    const source = read(`../js/${name}`);
    assert.ok(!/ROLE_MENTOR|isMentor|\.mentor\b/.test(source), `${name} checks for a mentor; ask Allowances instead`);
  }
});

test('a visitor who isn’t signed in gets the page as a guest, without what needs a real account', () => {
  has(script, /const guest = signedIn\.person \? null : GuestMode\.forBrowser\(\);/, 'no account opens the page as a guest');
  has(script, /const api = guest \? guest\.api : springApi;/, 'a guest’s api is the guest one');
  has(script, /const socket = guest \? guest\.socket : createChatSocket\(/, 'a guest’s socket is the guest one');
  has(script, /if \(guest\) calls = null;/, 'no calls for a guest');
  has(script, /if \(!guest\) initNotifyButton\(/, 'no push notifications for a guest');
  has(script, /onSchedule: guest \? null :/, 'no calendar for a guest');
  has(script, /if \(!guest\) window\.addEventListener\('dm:unread'/, 'the navbar bell’s Spring counts aren’t a guest’s');
  has(page, /id="messagesGuestBanner"[^>]*hidden/, 'the guest banner starts hidden');
  assert.ok(!/id="messagesSignedOut"/.test(page), 'the old signed-out line is gone');
});
