import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CoachCard } from '../js/coach-card.js';
import { Spotlight } from '../js/spotlight.js';
import { TourDom } from '../js/tour-dom.js';
import { TourRoute } from '../js/tour-route.js';
import { TourState } from '../js/tour-state.js';

const stop = (id, url, more = {}) => ({ id, title: id, url, targets: ['main'], why: 'why', text: 'text', ...more });
const ROUTE = {
  texts: {}, quiet: ['/login', '/signup'],
  parts: [
    { id: 'learn', title: 'Learn', stops: [stop('course', '/navigation/courses/csse/', { path: '/navigation/courses/' }), stop('topics', '/topics/')] },
    { id: 'belong', title: 'Belong', stops: [stop('messages', '/dm'), stop('events', '/events/')] },
  ],
};

class FakeStorage {
  #values = new Map();
  getItem(key) { return this.#values.get(key) ?? null; }
  setItem(key, value) { this.#values.set(key, String(value)); }
  removeItem(key) { this.#values.delete(key); }
}
const newState = () => new TourState({ tab: new FakeStorage(), browser: new FakeStorage() });

test('the stops run in order across the parts', () => {
  const route = new TourRoute(ROUTE);
  assert.deepEqual(route.stops.map(each => each.id), ['course', 'topics', 'messages', 'events']);
  assert.equal(route.next(route.stop('topics')).id, 'messages');
  assert.equal(route.previous(route.stop('messages')).id, 'topics');
  assert.equal(route.previous(route.first), null);
  assert.equal(route.next(route.stop('events')), null);
  assert.equal(route.number(route.stop('messages')), 3);
  assert.equal(route.stop('messages').part.title, 'Belong');
});

test('a page finds its stop however its address is written, on a site in a subfolder too', () => {
  for (const baseurl of ['', '/Pages-JJ']) {
    const route = new TourRoute(ROUTE, baseurl);
    const at = path => route.stopAt(baseurl + path)?.id ?? null;
    for (const path of ['/topics/', '/topics', '/topics/index.html', '/topics.html']) assert.equal(at(path), 'topics', path);
    assert.equal(at('/navigation/courses/csa/'), 'course', 'any course is the course stop');
    assert.equal(at('/navigation/courses'), 'course');
    assert.equal(at('/topics/view/'), null);
    assert.equal(at('/dm-archive'), null);
    assert.equal(at('/'), null);
  }
});

test('the running stop wins when two stops share a page', () => {
  const shared = { ...ROUTE, parts: [{ id: 'one', title: 'One', stops: [stop('first', '/grades/'), stop('second', '/grades/')] }] };
  const route = new TourRoute(shared);
  assert.equal(route.stopAt('/grades/').id, 'first');
  assert.equal(route.stopAt('/grades/', 'second').id, 'second');
});

test('the welcome stays off the sign-in pages', () => {
  const route = new TourRoute(ROUTE, '/preview');
  assert.ok(route.isQuiet('/preview/login'));
  assert.ok(route.isQuiet('/preview/signup/'));
  assert.ok(!route.isQuiet('/preview/profile'));
});

test('a tour starts, moves, ends and is remembered for the map', () => {
  const state = newState();
  state.invite('adalovelace');
  assert.equal(state.invited, 'adalovelace');
  state.moveTo('course');
  assert.equal(state.invited, null, 'starting answers the welcome');
  assert.equal(state.stopId, 'course');
  state.markSeen('course');
  state.markSeen('course');
  assert.deepEqual(state.seen, ['course']);
  state.end();
  assert.equal(state.stopId, null);
  assert.equal(new TourRoute(ROUTE).firstUnseen(state.seen).id, 'topics', 'the map picks up where they left off');
});

test('finishing is announced to the map once', () => {
  const state = newState();
  state.moveTo('events');
  state.finish();
  assert.equal(state.stopId, null, 'no stop is running on the way to the map');
  assert.ok(state.takeArrival());
  assert.ok(!state.takeArrival());
  assert.ok(state.finished);
  state.startOver();
  assert.ok(!state.finished);
  assert.deepEqual(state.seen, []);
});

test('storage that is blocked, full or broken never throws', () => {
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('full'); }, removeItem() { throw new Error('blocked'); } };
  for (const storage of [null, broken]) {
    const state = new TourState({ tab: storage, browser: storage });
    state.invite('ada'); state.moveTo('course'); state.markSeen('course'); state.finish(); state.end();
    assert.deepEqual([state.stopId, state.invited, state.seen, state.finished], [null, null, [], false]);
  }
  const odd = new FakeStorage();
  odd.setItem(TourState.SEEN, '{not json');
  assert.deepEqual(new TourState({ tab: null, browser: odd }).seen, []);
});

const VIEW = { width: 1280, height: 800 };
const box = (left, top, width, height) => ({ left, top, right: left + width, bottom: top + height, width, height });

test('the lit box has room around its part and stays inside the window', () => {
  assert.deepEqual(Spotlight.hole(box(100, 200, 300, 40), VIEW), { x: 92, y: 192, width: 316, height: 56 });
  assert.deepEqual(Spotlight.hole(box(0, 100, 1280, 5000), VIEW), { x: 2, y: 92, width: 1276, height: 706 });
  assert.equal(Spotlight.hole(box(100, 900, 300, 40), VIEW), null, 'scrolled off the screen');
  assert.equal(Spotlight.hole(box(300, 80, 700, 600), VIEW, 131).y, 131, 'the part above its panel stays dim');
});

test('the dim is cut with the window outside and the lit box inside', () => {
  const cut = Spotlight.cut({ x: 92, y: 192, width: 316, height: 56 }, VIEW);
  assert.match(cut, /^path\(evenodd, "M0 0H1280V800H0Z M102 192h296a10 10 0 0 1 10 10v36/);
  assert.match(Spotlight.cut({ x: 0, y: 0, width: 24, height: 12 }, VIEW), /a6 6/, 'corners never outgrow a small box');
});

test('the page scrolls only when the part is not already in the free space', () => {
  assert.equal(Spotlight.scrollFor(box(0, 300, 300, 100), VIEW), 0);
  assert.ok(Spotlight.scrollFor(box(0, 1500, 300, 100), VIEW) > 0);
  assert.ok(Spotlight.scrollFor(box(0, -400, 300, 100), VIEW) < 0);
  const phone = { width: 390, height: 844 };
  const moved = Spotlight.scrollFor(box(0, 500, 300, 100), phone, 400);
  assert.ok(500 - moved + 100 <= 844 - 400, 'it clears a card docked at the bottom');
  assert.equal(Spotlight.scrollFor(box(0, 500, 300, 3000), phone, 400), 500 - 80, 'a tall part starts right under the header');
  assert.equal(Spotlight.scrollFor(box(0, 500, 300, 3000), phone, 400, 166), 500 - 174, 'or at the top of its own panel');
});

test('the card sits beside the lit part and never leaves the window', () => {
  const card = { width: 368, height: 380 };
  const place = hole => CoachCard.place(hole, card, VIEW);
  assert.equal(place({ x: 10, y: 100, width: 260, height: 600 }).side, 'right');
  assert.equal(place({ x: 900, y: 100, width: 370, height: 600 }).side, 'left');
  assert.equal(place({ x: 10, y: 80, width: 1260, height: 60 }).side, 'below');
  assert.equal(place({ x: 10, y: 600, width: 1260, height: 100 }).side, 'above');
  assert.equal(place({ x: 10, y: 80, width: 1260, height: 700 }).side, 'corner');
  assert.equal(place(null).side, 'middle');
  for (const view of [VIEW, { width: 768, height: 1024 }, { width: 1024, height: 500 }]) {
    for (let x = 0; x < view.width; x += 90) for (let y = 0; y < view.height; y += 90) {
      const at = CoachCard.place({ x, y, width: 200, height: 80 }, card, view);
      assert.ok(at.x >= 12 && at.y >= 12 && at.x + card.width <= view.width && at.y + card.height <= view.height, JSON.stringify({ view, x, y, at }));
    }
  }
});

test('names go into the sentences, and an unknown one is left alone', () => {
  assert.equal(TourDom.fill('Stop {number} of {total}', { number: 2, total: 10 }), 'Stop 2 of 10');
  assert.equal(TourDom.fill('Next: {stop}', {}), 'Next: {stop}');
});
