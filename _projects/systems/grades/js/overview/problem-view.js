// What the Grades overview shows instead of its panels: a sign-in link, or what went wrong.

import { el } from "./dom.js";
import { SignedOutError } from "./grades-data.js";

/** A callout in place of the panels: a sign-in link, or what went wrong. */
export function renderProblem(container, error, { text, baseurl }) {
  if (error instanceof SignedOutError) {
    container.replaceChildren(el("p", { className: "ocs__callout" }, [
      document.createTextNode(`${text.signed_out} `),
      el("a", { text: text.sign_in, attrs: { href: `${baseurl}/login` } }),
    ]));
    return;
  }
  container.replaceChildren(el("p", { className: "ocs__callout", text: `${text.error} ${error.message}` }));
}
