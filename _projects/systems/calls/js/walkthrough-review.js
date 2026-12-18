// Pull request walkthrough's review notes (docs/code-together.md). Copy as GitHub review: Markdown with one bullet
// per note, grouped by file in the pull request's order, each linking to its line at headSha, for the team to paste
// into one review on GitHub (OCS posts nothing there). A note's chat line links its line the way Spring writes it
// (CallReviews.permalink): each byte of the path outside the safe set percent-encoded, so no | or ] ends the marker.

const SAFE = /[A-Za-z0-9\-._~!$&'()*+,;=:@/]/;
const LINK = /^https:\/\/github\.com\/[A-Za-z0-9-]{1,39}\/([A-Za-z0-9._-]{1,100})\/blob\/[0-9a-f]{40}\/([^#?]+)#L([1-9][0-9]{0,6})$/;

/** WalkthroughReview.markdown(pull, notes); permalink(base, path, line); fromLink(link) -> {repo, path, line} | null. */
export class WalkthroughReview {
  static markdown(pull, notes) {
    const list = Array.isArray(notes) ? notes : [];
    if (!list.length) return '';
    const number = (key) => Number(String(key).slice(1));
    const out = [`Review notes on [#${pull.number} ${WalkthroughReview.escape(pull.title)}](${pull.url})`, ''];
    const order = (pull.files ?? []).map((file) => file.path);
    list.forEach((note) => { if (!order.includes(note.path)) order.push(note.path); });
    order.forEach((path) => {
      const mine = list.filter((note) => note.path === path).sort((a, b) => number(a.line) - number(b.line) || a.id - b.id);
      if (!mine.length) return;
      out.push(`### ${path}`, '');
      mine.forEach((note) => {
        const words = String(note.text).replace(/\s+/g, ' ').trim();
        out.push(`- [Line ${number(note.line)}](${WalkthroughReview.permalink(pull.permalinkBase, path, number(note.line))}): ${words}`);
      });
      out.push('');
    });
    return out.join('\n');
  }

  static permalink(base, path, line) {
    const bytes = new TextEncoder().encode(String(path));
    let encoded = '';
    bytes.forEach((byte) => {
      const char = String.fromCharCode(byte);
      encoded += byte < 0x80 && SAFE.test(char) ? char : `%${byte.toString(16).toUpperCase().padStart(2, '0')}`;
    });
    return `${base}/${encoded}#L${line}`;
  }

  /** A review line's link: the repo's name (never its owner, who can be a person), the path and the line. */
  static fromLink(link) {
    const match = typeof link === 'string' ? LINK.exec(link) : null;
    if (!match) return null;
    let path;
    try {
      path = decodeURIComponent(match[2]);
    } catch {
      return null;
    }
    return { repo: match[1], path, line: Number(match[3]) };
  }

  // A title inside a link's words: \ [ and ] escaped, so it can't end or break the link.
  static escape(text) {
    return String(text ?? '').replace(/[\\[\]]/g, (char) => `\\${char}`);
  }
}
