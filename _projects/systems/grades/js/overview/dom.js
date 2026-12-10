// Small DOM helpers for the Grades overview. Text always goes in as text, never as HTML:
// assignment titles and feedback come from other people's input.

/** An element with a class, text and attributes; `children` are appended in order (falsy ones skipped). */
export function el(tag, { className = "", text = null, attrs = {} } = {}, children = []) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  for (const [name, value] of Object.entries(attrs)) {
    if (value != null && value !== false) node.setAttribute(name, value === true ? "" : String(value));
  }
  for (const child of children) if (child) node.append(child);
  return node;
}

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character]));
}

/** Replaces "{days}"-style names in a text from grades_overview.yml. */
export function fill(text, values) {
  return String(text ?? "").replace(/\{(\w+)\}/g, (match, name) => (name in values ? String(values[name]) : match));
}

/** A lesson link: the site's baseurl before a path, or an absolute URL as is. */
export function lessonHref(url, baseurl) {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  const base = String(baseurl || "").replace(/\/+$/, "");
  return url.startsWith(base + "/") && base ? url : `${base}${url.startsWith("/") ? "" : "/"}${url}`;
}

/** Inline nodes such as pills with a space between each, since ocs__status-pill has no margin. */
export function spaced(nodes) {
  return nodes.filter(Boolean).flatMap((node, index) => (index ? [document.createTextNode(" "), node] : [node]));
}

export function coursePill(course) {
  return el("small", { className: "ocs__status-pill ocs__status-pill--neutral", text: course.toUpperCase() });
}
