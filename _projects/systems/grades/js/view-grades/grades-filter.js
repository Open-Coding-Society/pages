// Search, status filter and CSV download for the View Grades table (/student/view-grades).
// The page draws the rows; this module only shows, hides and saves them.

const HEADINGS = ["Assignment", "Grade", "Feedback", "Status"];

/** A row's cells as text. The status is the badge's label, such as "Graded". */
const cellsOf = (row) => [...row.cells].map((cell) => cell.textContent.trim());

/** True when the row has the status (any when empty) and its assignment or feedback holds the search text. */
export function matchesGrade([assignment, , feedback, status], { query = "", status: wanted = "" }) {
  const text = `${assignment} ${feedback}`.toLowerCase();
  return (!wanted || status === wanted) && text.includes(query.trim().toLowerCase());
}

// The start of a formula, even after spaces; \uff1d and the rest are the full-width = + - @.
const FORMULA = /^[\t\r\n]|^\s*[=+\-@\uff1d\uff0b\uff0d\uff20]/;

/**
 * One CSV cell. Feedback and names are free text, so a value a spreadsheet would run as a formula gets a
 * leading '. Every cell is quoted: a spreadsheet whose separator is ; would split an unquoted "x;=1+1".
 */
export function csvCell(value) {
  return `"${(FORMULA.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`;
}

export function gradesCsv(rows) {
  return [HEADINGS, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

function download(csv) {
  // The byte order mark makes Excel read accented letters correctly.
  const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "my-grades.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/**
 * Wires the controls to rows the page has drawn, and shows them.
 * @param {HTMLElement} controls holds data-grades-search, -status, -download and -count
 * @param {HTMLTableRowElement[]} rows one row per submission, without the average row
 */
export function bindGradesFilter(controls, rows) {
  const part = (name) => controls.querySelector(`[data-grades-${name}]`);
  const [search, status, button, count] = ["search", "status", "download", "count"].map(part);
  let shown = rows;

  function apply() {
    const filters = { query: search.value, status: status.value };
    shown = rows.filter((row) => matchesGrade(cellsOf(row), filters));
    rows.forEach((row) => { row.hidden = !shown.includes(row); });
    count.textContent = `${shown.length} of ${rows.length} submission${rows.length === 1 ? "" : "s"}`;
    button.disabled = !shown.length;
  }

  search.addEventListener("input", apply);
  status.addEventListener("change", apply);
  button.addEventListener("click", () => download(gradesCsv(shown.map(cellsOf))));
  controls.hidden = false;
  apply();
}
