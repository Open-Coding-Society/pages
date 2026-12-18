// Pull request walkthrough (docs/code-together.md): a file's patch as hunks of numbered lines, read the way Spring's
// DiffHunks reads it, so the page, the room's walk section and the TV agree on every line. Lines before the first
// header and "\ No newline at end of file" rows are not lines. A line's key is R<new number> (an added or unchanged
// line) or L<old number> (a removed one); only R lines take a review note, since only they exist at headSha.

const HEADER = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@.*$/;
const NOTABLE = /^R[1-9][0-9]{0,6}$/;
const SIGNS = { added: '+', removed: '-', context: ' ' };

/** WalkthroughDiff.hunks(patch) -> [{header, lines: [{kind, old, new, sign, key, text}]}]; locate; notable; why. */
export class WalkthroughDiff {
  static hunks(patch) {
    if (typeof patch !== 'string' || !patch) return [];
    const hunks = [];
    let current = null;
    let oldNumber = 0;
    let newNumber = 0;
    const rows = patch.split('\n');
    if (rows.at(-1) === '') rows.pop();
    rows.forEach((row) => {
      const header = HEADER.exec(row);
      if (header) {
        current = { header: row, lines: [] };
        hunks.push(current);
        oldNumber = Number(header[1]);
        newNumber = Number(header[2]);
        return;
      }
      if (!current || row.startsWith('\\')) return;
      const kind = row.startsWith('+') ? 'added' : row.startsWith('-') ? 'removed' : 'context';
      const line = {
        kind,
        old: kind === 'added' ? null : oldNumber,
        new: kind === 'removed' ? null : newNumber,
        sign: SIGNS[kind],
        text: row.slice(1),
      };
      line.key = kind === 'removed' ? `L${line.old}` : `R${line.new}`;
      if (kind !== 'added') oldNumber += 1;
      if (kind !== 'removed') newNumber += 1;
      current.lines.push(line);
    });
    return hunks;
  }

  /** Where a line's key is: {hunk, index}, or null. */
  static locate(hunks, key) {
    for (let hunk = 0; hunk < hunks.length; hunk += 1) {
      const index = hunks[hunk].lines.findIndex((line) => line.key === key);
      if (index >= 0) return { hunk, index };
    }
    return null;
  }

  /** Whether a line may take a review note: a line on the new side. */
  static notable(key) {
    return typeof key === 'string' && NOTABLE.test(key);
  }

  /** Why a file shows no diff, or shows part of it: 'no_patch', 'truncated', or null. */
  static why(file) {
    if (typeof file?.patch !== 'string' || !file.patch) return 'no_patch';
    return file.truncated === true ? 'truncated' : null;
  }
}
