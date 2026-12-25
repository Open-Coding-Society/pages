// The pieces of page that Today, Students and a learner's summary share.
import { scoreText, statusOf } from './assignment-words.js';
import { fill, make } from './dom.js';
import { writeAddress } from './hub-router.js';

export const loading = (words) => make('div', { className: 'ocs__loading', role: 'status', 'aria-label': words.status.loading },
  make('div', { className: 'ocs__spinner' }));

export const text = (words) => make('p', { className: 'ocs__text' }, words);

export const heading = (level, title) => make(level, { className: 'ocs__section-title' }, title);

export const card = (...children) => make('section', { className: 'ocs__card ocs__stack' }, ...children);

export function statusPill(result, words) {
  const { text: status, pill } = statusOf(result, words);
  return make('b', { className: `ocs__status-pill ocs__status-pill--${pill}` }, status);
}

/** A result in a table's cell: its status, and its score once there is one. */
export function resultCell(result, words) {
  const score = scoreText(result, words);
  return make('div', {}, statusPill(result, words), ...(score ? [make('br'), fill(words.status.score, { score })] : []));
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
  href: writeAddress({ tab: 'students', classId, uid }), ...properties,
}, name);

/** What to show instead of a class: what is missing, what to do about it, and where. */
export const classHint = ({ title, about }, words) => card(heading('h2', title), text(about),
  make('div', { className: 'ocs__links' }, make('a', { className: 'ocs__btn accent', href: words.shell.no_classes_url }, words.today.open_classes)));
