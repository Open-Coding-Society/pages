// The row of grade stats (ocs__stats) shared by the Grades landing page and View Grades.

import { el, fill } from "./dom.js";
import { formatPercent, formatScore } from "./grade-summary.js";

function tile(value, label, title = null) {
  return el("div", { className: "ocs__stat", attrs: { title } }, [
    el("strong", { className: "ocs__stat-value", text: value }),
    el("small", { className: "ocs__stat-label", text: label }),
  ]);
}

/**
 * Fills `container` with Overall, Graded and Awaiting tiles, plus Due soon when `dueSoon`
 * is a number (the landing page knows deadlines; View Grades does not).
 */
export function renderStats(container, { totals, dueSoon = null }, settings) {
  const text = settings.text.stats;
  const tiles = [
    tile(formatPercent(totals.percent), text.overall, totals.possible > 0 ? formatScore(totals.earned, Math.round(totals.possible * 100) / 100) : null),
    tile(String(totals.graded), text.graded),
    tile(String(totals.awaitingGrade), text.awaiting),
  ];
  if (dueSoon != null) tiles.push(tile(String(dueSoon), fill(text.due_soon, { days: settings.soon_days })));
  container.replaceChildren(...tiles);
}
