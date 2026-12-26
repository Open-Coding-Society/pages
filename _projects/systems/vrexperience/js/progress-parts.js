// The pieces of page that Today, Students, the calendar and a learner's summary share.
import { scoreText, statusesOf } from './assignment-words.js';
import { fill, make } from './dom.js';
import { writeAddress } from './hub-router.js';

// Classes for what only a wide window or only a phone has room for. sass/_tables.scss takes the other one away with
// display: none, so a screen reader doesn't hear the same thing from both.
export const WIDE = 'vr-hub__when-wide';
export const NARROW = 'vr-hub__when-narrow';
// The same for a table that needs the room there is only beside both side panes, on a laptop.
export const ROOMY = 'vr-hub__when-roomy';
export const TIGHT = 'vr-hub__when-tight';

export const loading = (words) => make('div', { className: 'ocs__loading', role: 'status', 'aria-label': words.status.loading },
  make('div', { className: 'ocs__spinner' }));

export const text = (words) => make('p', { className: 'ocs__text' }, words);

export const heading = (level, title) => make(level, { className: 'ocs__section-title' }, title);

/** A view's own title. On a phone a class's name is hidden here, because the button that changes the class has it. */
export const pageTitle = (title, { ofClass = false } = {}) => make('h2', {
  className: `ocs__section-title ocs__section-title--page${ofClass ? ` ${WIDE}` : ''}`,
}, title);

/** Even space between its children, whatever margins they bring. */
export const STACK = 'ocs__stack ocs__stack--flush';
/** A framed panel. The accent colour of a link reads on it in every theme, which it doesn't on an ocs__callout. */
export const PANEL = 'ocs__band ocs__band--card';

export const card = (...children) => make('section', { className: `${STACK} ${PANEL}` }, ...children);

/**
 * `tone` is good, warn, bad or neutral. The words always say it too, so the colour is never the only sign. `wrap` is for
 * a phrase, or a place narrower than a few words. In a grid or a stack a pill needs a box round it, or it is stretched.
 */
export const pill = (words, tone, { wrap = false } = {}) => make('b', {
  className: `ocs__status-pill ocs__status-pill--${tone}${wrap ? ' ocs__status-pill--wrap' : ''}`,
}, words);

/** Pills beside each other, or under each other where there is no room. One pill never breaks in two. */
export const pills = (...each) => make('div', { className: 'ocs__links ocs__links--tight' }, ...each);

/** `options` are statusesOf's: the score that is `needed`, and `own` for the student who reads it. */
export const statusPills = (result, words, options) => pills(...statusesOf(result, words, options).map(({ text: said, pill: tone }) => pill(said, tone)));

/** A number of late or low results: a pill, or a quiet 0, so that what needs a look stands out. */
export const countPill = (count, tone) => (count ? pill(String(count), tone) : make('em', { className: 'ocs__text' }, '0'));

/** Why somebody needs a look, as pills. `calm` is for an account that is switched off: nothing waits for them. */
export function needPills({ overdue, low }, words, { calm = false } = {}) {
  return [
    overdue ? pill(fill(words.today.overdue, { count: overdue }), calm ? 'neutral' : 'bad') : null,
    low ? pill(fill(words.today.low, { count: low }), calm ? 'neutral' : 'warn') : null,
  ].filter(Boolean);
}

/** A result in a table's cell: its status, and its score once there is one. */
export function resultCell(result, words, options) {
  const score = scoreText(result, words);
  return make('div', {}, statusPills(result, words, options), score ? make('div', { className: 'vr-hub__result-score' }, fill(words.status.score, { score })) : null);
}

/** A small table that fits a phone and the details pane. `label` names it, and each row is a list of cells. */
export const listTable = (label, headings, rows) => make('div', { className: 'ocs__table-wrap' },
  make('table', { className: 'ocs__table ocs__table--list', 'aria-label': label },
    make('thead', {}, make('tr', {}, ...headings.map((title) => make('th', { scope: 'col' }, title)))),
    make('tbody', {}, ...rows.map((cells) => make('tr', {}, ...cells.map((cell) => make('td', {}, cell)))))));

/** An address in our own files: a path on this site gets the site's baseurl, and is otherwise kept exactly. */
export const siteHref = (baseurl, url) => (url.startsWith('/') ? `${baseurl}${url}` : url);

/** A learner's name, as a link to their summary. */
export const learnerLink = (classId, { uid, name }, properties = {}) => make('a', {
  className: 'ocs__btn ocs__btn--link', href: writeAddress({ tab: 'students', classId, uid }), ...properties,
}, name);

/**
 * Which folded parts (details with a data-fold name) are open in something, and the same ones opened after it is drawn
 * again. New results shouldn't fold what somebody is reading.
 */
export const openFolds = (element) => [...element.querySelectorAll('details')].filter(({ open }) => open).map(({ dataset }) => dataset.fold);
export const unfold = (element, names) => element.querySelectorAll('details').forEach((fold) => { if (names.includes(fold.dataset.fold)) fold.open = true; });

/**
 * "Show all 21" for a list that starts short. The button stays the same one while it opens and closes the rest, so it
 * keeps the focus, and it says which it is. `fold(shut)` hides the rest or shows it, `onChange(open)` hears the choice so
 * that a view can keep it when it is drawn again, and `look` is a class for the button's row.
 */
export function showAll({ count, words, open = false, fold, onChange, look = '' }) {
  const button = make('button', { type: 'button', className: 'ocs__btn' });
  const set = (isOpen) => {
    fold(!isOpen);
    button.setAttribute('aria-expanded', String(isOpen));
    button.textContent = isOpen ? words.today.show_fewer : fill(words.today.show_all, { count });
  };
  button.onclick = () => {
    const isOpen = button.getAttribute('aria-expanded') !== 'true';
    set(isOpen);
    onChange(isOpen);
  };
  set(open);
  return make('div', { className: `ocs__links ${look}`.trim() }, button);
}

/** For a "Try again" button inside `view`: it goes away when it is pressed, so the focus waits on the view's title. */
export const trying = (view, again) => () => {
  // The view first: it may have no title yet, or one that doesn't show on a phone and so can't take the focus.
  for (const place of [view, view.querySelector('h2')].filter(Boolean)) {
    place.tabIndex = -1;
    place.focus({ preventScroll: true });
  }
  again();
};

/** What to show instead of a class: what is missing, what to do about it, and the button that does it. */
export const classHint = ({ title, about }, action = null) => card(heading('h2', title), text(about),
  action && make('div', { className: 'ocs__links' }, action));
