/**
 * Saved code for a runner with one editor per section (an API request), plus the bundle a
 * code submission reads. Each section saves under `<prefix>:<id>`; the bundle lives under the
 * runner's own `data-storage-key` (the prefix), so runner-io.js reads it like any other runner.
 */
export class SavedSections {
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

  /** Rebuild the bundle from every saved section, or remove it when nothing is saved. */
  writeBundle() {
    if (!this.prefix) return;
    const parts = this.sections.flatMap(({ id, header }) => {
      const code = localStorage.getItem(this.keyFor(id));
      return code === null ? [] : [`${header}\n${code.trim()}`];
    });
    if (parts.length) {
      localStorage.setItem(this.prefix, parts.join('\n\n'));
    } else {
      localStorage.removeItem(this.prefix);
    }
  }
}

export default SavedSections;
