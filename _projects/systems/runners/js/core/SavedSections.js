/**
 * Saved code for a runner with one editor per section (an API request), plus the bundle a
 * code submission reads. Each section saves under `<prefix>:<id>`; the bundle lives under the
 * runner's own `data-storage-key` (the prefix), so runner-io.js reads it like any other runner.
 *
 * A runner can also record what a run of a section produced. The bundle adds those lines as
 * comments under a saved section only when they came from that exact saved code, so a grader
 * reads real output without leaving the submission. A section with no such run shows only its
 * code: runs recorded on another site (such as localhost) never reach this one.
 */
export class SavedSections {
  /** Recent runs kept per section, so experimenting after a Save keeps the saved code's output. */
  static RECENT_RUNS = 3;

  /**
   * @param {string} prefix the runner's storage key
   * @param {{id: string, header: string}[]} sections in page order; the header labels the section in the bundle
   */
  constructor(prefix, sections) {
    this.prefix = prefix;
    this.sections = sections;
  }

  /** The localStorage key for one section's saved code. */
  keyFor(id) {
    return `${this.prefix}:${id}`;
  }

  /** The localStorage key for one section's recent runs. */
  runsKeyFor(id) {
    return `${this.keyFor(id)}__runs`;
  }

  /** Remember that running `code` in section `id` produced `lines`, then refresh the bundle. */
  recordRun(id, code, lines) {
    if (!this.prefix) return;
    const runs = this.readRuns(id).filter((run) => run.code !== code.trim());
    runs.unshift({ code: code.trim(), lines });
    localStorage.setItem(this.runsKeyFor(id), JSON.stringify(runs.slice(0, SavedSections.RECENT_RUNS)));
    this.writeBundle();
  }

  readRuns(id) {
    try {
      const runs = JSON.parse(localStorage.getItem(this.runsKeyFor(id)) ?? '[]');
      return Array.isArray(runs) ? runs : [];
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      return [];
    }
  }

  /** Comment lines for a saved section's recorded run, or none when this code has no run. */
  runComments(id, code) {
    const run = this.readRuns(id).find((item) => item.code === code.trim());
    if (!run) return [];
    return run.lines.flatMap((line) => String(line).split('\n')).map((line) => `// ${line}`.trimEnd());
  }

  /** Rebuild the bundle from every saved section, or remove it when nothing is saved. */
  writeBundle() {
    if (!this.prefix) return;
    const parts = this.sections.flatMap(({ id, header }) => {
      const code = localStorage.getItem(this.keyFor(id));
      return code === null ? [] : [[header, code.trim(), ...this.runComments(id, code)].join('\n')];
    });
    if (parts.length) {
      localStorage.setItem(this.prefix, parts.join('\n\n'));
    } else {
      localStorage.removeItem(this.prefix);
    }
  }
}

export default SavedSections;
