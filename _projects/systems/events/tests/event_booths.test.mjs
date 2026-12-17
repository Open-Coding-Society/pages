// Booth cards (js/event-booths.js): "Open the team page" when the Capstone system lists the team (by
// its exact group name), "Watch this booth" only where calls are on and Spring's public settings say
// guest watching is on, and the printed QR cards, drawn as SVG elements when a teacher opens them,
// each opening the passport at its booth. Team names stay text.
import assert from 'node:assert/strict';
import test from 'node:test';
import { installFakeDom, settle } from '../../messages/tests/fake-dom.mjs';
import { vendoredQr } from '../../calls/tests/room-tv-harness.mjs';
import { EventBooths } from '../js/event-booths.js';

const TEXTS = { table: 'Table {table}', watch: 'Watch this booth', team_page: 'Open the team page', code_label: 'QR code for booth {n}' };
const EVIL = '<img src=x onerror=alert(1)>';

function page(teams = ['OCS Comm and Cap', 'Jarvis3000', EVIL]) {
  const { document, window } = installFakeDom();
  const article = document.createElement('article');
  // As event-body.html: a card grid that says it is a list (a <ul> would take the theme's bullets).
  const list = document.createElement('div');
  list.setAttribute('role', 'list');
  list.setAttribute('data-event-booths', '');
  teams.forEach((team, index) => {
    const li = document.createElement('div');
    li.setAttribute('role', 'listitem');
    li.setAttribute('data-booth', String(index + 1));
    li.setAttribute('data-booth-team', team);
    // As event-body.html: a plain wrapper takes [hidden] (an ocs__links row's display beats it).
    const links = document.createElement('div');
    links.setAttribute('data-booth-links', '');
    links.hidden = true;
    const row = document.createElement('p');
    row.className = 'ocs__links';
    links.appendChild(row);
    li.appendChild(links);
    list.appendChild(li);
  });
  const details = document.createElement('details');
  details.setAttribute('data-booth-print', '');
  teams.forEach((team, index) => {
    const card = document.createElement('article');
    card.setAttribute('data-booth-card', String(index + 1));
    card.setAttribute('data-booth-path', `/base/events/passport/?event=booth-night#booth=${index + 1}`);
    const qr = document.createElement('span');
    qr.setAttribute('data-booth-qr', '');
    card.appendChild(qr);
    details.appendChild(card);
  });
  const button = document.createElement('button');
  button.setAttribute('data-booth-print-button', '');
  details.appendChild(button);
  article.append(list, details);
  document.body.appendChild(article);
  return { document, window, article, details, button };
}

function fetcher({ teams = [{ group: 'OCS Comm and Cap', title: 'Calls', url: '/capstone/calls/#team-room' }], watch = true } = {}) {
  const urls = [];
  const fetch = async (url) => {
    urls.push(url);
    if (url.endsWith('/capstone/teams.json')) return { ok: true, json: async () => teams };
    if (url.endsWith('/api/calls/settings/public')) return { ok: true, json: async () => ({ media: 'galene', features: { 'guests.watch-enabled': watch } }) };
    return { ok: false, json: async () => null };
  };
  return { fetch, urls };
}

const links = (article, n) => article.querySelectorAll('[data-booth]')[n - 1].querySelector('[data-booth-links]');

test('a team the Capstone system lists gets its team page; others get none', async () => {
  const dom = page();
  const { fetch } = fetcher({ watch: false });
  await EventBooths.start(dom.article, { texts: TEXTS, baseurl: '/base', slug: 'booth-night', teamsUrl: '/base/capstone/teams.json', watch: null, fetch, origin: 'https://ocs.test' }).ready;
  const first = links(dom.article, 1);
  assert.equal(first.hidden, false);
  assert.deepEqual(first.querySelector('.ocs__links').querySelectorAll('a').map((a) => [a.textContent, a.getAttribute('href')]),
    [['Open the team page', '/capstone/calls/#team-room']]);
  assert.equal(links(dom.article, 2).hidden, true);
});

test('only plain wrappers are hidden: no link row or button carries [hidden]', async () => {
  const dom = page();
  const { fetch } = fetcher({ watch: false });
  await EventBooths.start(dom.article, { texts: TEXTS, baseurl: '/base', slug: 'booth-night', teamsUrl: '/base/capstone/teams.json', watch: null, fetch }).ready;
  const hidden = (node) => [node, ...node.children.flatMap(hidden)].filter((el) => el.hasAttribute('hidden'));
  assert.deepEqual(hidden(dom.article).map((el) => el.className), ['', ''], 'the two booths with no links keep their plain wrapper hidden');
});

test('Watch this booth only when guest watching is on, and never without calls', async () => {
  const on = page();
  const spring = fetcher({ teams: [] });
  await EventBooths.start(on.article, { texts: TEXTS, baseurl: '/base', slug: 'booth-night', teamsUrl: null, watch: { javaURI: 'http://spring.test', fetchOptions: {} }, fetch: spring.fetch }).ready;
  assert.deepEqual(links(on.article, 2).querySelectorAll('a').map((a) => [a.textContent, a.getAttribute('href')]), [['Watch this booth', '/base/calls/watch/?event=booth-night']]);
  assert.deepEqual(spring.urls, ['http://spring.test/api/calls/settings/public']);

  const off = page();
  const quiet = fetcher({ teams: [], watch: false });
  await EventBooths.start(off.article, { texts: TEXTS, baseurl: '/base', slug: 'booth-night', teamsUrl: null, watch: { javaURI: 'http://spring.test', fetchOptions: {} }, fetch: quiet.fetch }).ready;
  assert.equal(off.article.querySelectorAll('a').length, 0);

  const flask = page();
  const none = fetcher();
  await EventBooths.start(flask.article, { texts: TEXTS, baseurl: '/base', slug: 'booth-night', teamsUrl: null, watch: null, fetch: none.fetch }).ready;
  assert.deepEqual(none.urls, [], 'a Flask-only page asks Spring nothing');
});

test('a team name with markup only ever reaches an attribute and text', async () => {
  const dom = page();
  const { fetch } = fetcher({ teams: [{ group: EVIL, title: 'x', url: '/capstone/x/#team-room' }], watch: false });
  await EventBooths.start(dom.article, { texts: TEXTS, baseurl: '', slug: 'booth-night', teamsUrl: '/capstone/teams.json', watch: null, fetch }).ready;
  assert.equal(dom.article.querySelectorAll('img').length, 0);
  assert.equal(links(dom.article, 3).querySelector('a').getAttribute('href'), '/capstone/x/#team-room');
});

test('a team page link must be a path on this site', async () => {
  const dom = page();
  const { fetch } = fetcher({ teams: [{ group: 'OCS Comm and Cap', title: 'x', url: '//evil.example/' }], watch: false });
  await EventBooths.start(dom.article, { texts: TEXTS, baseurl: '', slug: 'booth-night', teamsUrl: '/capstone/teams.json', watch: null, fetch }).ready;
  assert.equal(links(dom.article, 1).hidden, true);
});

test('opening the print cards draws each booth\'s QR as SVG elements for the passport at that booth', async () => {
  const dom = page(['OCS Comm and Cap']);
  const { fetch } = fetcher({ teams: [], watch: false });
  const qrcode = vendoredQr();
  const booths = EventBooths.start(dom.article, { texts: TEXTS, baseurl: '/base', slug: 'booth-night', teamsUrl: null, watch: null, fetch, origin: 'https://ocs.test', loadQr: async () => qrcode });
  await booths.ready;
  assert.equal(dom.article.querySelector('svg'), null, 'nothing is drawn until the cards are opened');
  dom.details.open = true;
  dom.details.dispatchEvent({ type: 'toggle' });
  await booths.drawn;
  const svg = dom.article.querySelector('[data-booth-qr]').querySelector('svg');
  assert.equal(svg.getAttribute('aria-label'), 'QR code for booth 1');
  assert.ok(svg.querySelector('path').getAttribute('d').length > 100);
  assert.equal(booths.urlFor(dom.article.querySelector('[data-booth-card]')), 'https://ocs.test/base/events/passport/?event=booth-night#booth=1');
  let printed = 0;
  dom.window.print = () => { printed += 1; };
  dom.button.dispatchEvent({ type: 'click' });
  await settle();
  assert.equal(printed, 1);
});
