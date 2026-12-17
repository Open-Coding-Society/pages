// The room notes page (pages/notes.md, /calls/notes/?record=<id>): one saved record of a call's room
// notes. Spring's GET /api/calls/room-notes/{id} gives its title, when it was saved and its notes.md;
// the page reads that markdown back as blocks it knows (the title, ## headings and its own
// ![Still n](stills/n) lines), puts every word in as text and fetches each still with the sign-in
// cookie. Delete shows only to who may (canDelete) and asks once more. No record asks for nothing.
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { CallSettings } from './call-settings.js';
import { CallsApi } from './calls-api.js';

/** await RoomNotesPage.start({root, words, javaURI, fetchOptions}) */
export class RoomNotesPage {
  constructor({ root, words, search, api, javaURI, fetchOptions, fetch, objectUrl, retentionDays, timeZone }) {
    Object.assign(this, { root, words, search, api, javaURI, fetchOptions, fetch, objectUrl, retentionDays, timeZone });
    this.urls = [];
  }

  static async start({
    root, words = {}, search = globalThis.location?.search ?? '', api = null, javaURI = '', fetchOptions = {},
    fetch = (url, init) => globalThis.fetch(url, init), objectUrl = (blob) => URL.createObjectURL(blob), retentionDays = null, timeZone = undefined,
  }) {
    const client = api ?? new CallsApi({ javaURI, fetchOptions });
    const page = new RoomNotesPage({ root, words, search, api: client, javaURI: String(javaURI).replace(/\/+$/, ''), fetchOptions, fetch, objectUrl, retentionDays, timeZone });
    await page.load();
    return page;
  }

  /** The record's id from ?record=, a positive whole number, or null. */
  static recordId(search) {
    const value = new URLSearchParams(search).get('record');
    return value && /^[1-9]\d{0,17}$/.test(value) ? Number(value) : null;
  }

  /** notes.md as blocks: {kind: 'title' | 'heading', text} and {kind: 'still', n}; anything else is left out. */
  static blocks(markdown) {
    const blocks = [];
    String(markdown ?? '').split('\n').forEach((line) => {
      let match = /^# (.+)$/.exec(line);
      if (match) {
        blocks.push({ kind: 'title', text: RoomNotesPage.unescape(match[1]) });
        return;
      }
      match = /^## (.+)$/.exec(line);
      if (match) {
        blocks.push({ kind: 'heading', text: RoomNotesPage.unescape(match[1]) });
        return;
      }
      match = /^!\[Still (\d{1,3})\]\(stills\/(\d{1,3})\)$/.exec(line);
      if (match && match[1] === match[2]) blocks.push({ kind: 'still', n: Number(match[2]) });
    });
    return blocks;
  }

  // Spring escapes a heading's markdown characters with a backslash; read them back as characters.
  static unescape(text) {
    return String(text).replace(/\\(.)/g, '$1').trim();
  }

  async load() {
    const id = RoomNotesPage.recordId(this.search);
    if (id === null) {
      this.root.replaceChildren(CallDom.el('p', 'ocs__text', { text: this.words.none }));
      return;
    }
    this.root.replaceChildren(CallDom.el('p', 'ocs__text', { text: this.words.loading, attrs: { role: 'status' } }));
    let record;
    try {
      record = await this.api.request('GET', `/room-notes/${id}`);
    } catch (error) {
      this.root.replaceChildren(CallDom.callout(error?.reason === 'NOTES_NOT_FOUND' ? this.words.gone : this.words.failed));
      return;
    }
    if (this.retentionDays === null && typeof this.api.settings === 'function') {
      const settings = await CallSettings.load(this.api);
      this.retentionDays = settings.value('notes.retention-days');
    }
    this.render(id, record);
  }

  render(id, record) {
    const parts = [];
    const header = CallDom.el('div', 'ocs__card-header');
    header.appendChild(CallDom.el('h3', 'ocs__section-title ocs__section-title--page', { text: record.title }));
    parts.push(header);
    const saved = Date.parse(record.createdAt);
    if (Number.isFinite(saved)) {
      const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: this.timeZone }).format(saved);
      parts.push(CallDom.el('p', 'ocs__text', { text: CallModel.format(this.words.saved_on ?? '', { date }) }));
    }
    RoomNotesPage.blocks(record.markdown).forEach((block) => {
      if (block.kind === 'heading') parts.push(CallDom.el('h4', '', { text: block.text }));
      if (block.kind === 'still') parts.push(this.still(id, block.n));
    });
    if (Number.isFinite(Number(this.retentionDays)) && Number(this.retentionDays) > 0) {
      parts.push(CallDom.el('p', 'ocs__text', { text: CallModel.format(this.words.kept ?? '', { days: Number(this.retentionDays) }) }));
    }
    if (record.canDelete === true) parts.push(this.deleteRow(id));
    this.root.replaceChildren(...parts);
  }

  // One still: a pane with the picture, fetched with the sign-in cookie, and its number.
  still(id, n) {
    const label = CallModel.format(this.words.still ?? '', { n });
    const figure = CallDom.el('figure', 'ocs__pane');
    const image = CallDom.el('img', 'ocs__pane-media', { attrs: { alt: label, loading: 'lazy' } });
    figure.append(image, CallDom.el('figcaption', 'ocs__pane-label', { text: label }));
    this.fetch(`${this.javaURI}/api/calls/room-notes/${id}/stills/${n}`, { ...this.fetchOptions, method: 'GET' })
      .then((response) => (response.ok ? response.blob() : null))
      .then((blob) => {
        if (!blob) return;
        const url = this.objectUrl(blob);
        this.urls.push(url);
        image.setAttribute('src', url);
      })
      .catch((error) => console.warn('Calls: a notes still did not load', error));
    return figure;
  }

  deleteRow(id) {
    const row = CallDom.el('div', 'ocs__stack');
    const ask = CallDom.button(this.words.delete, 'ocs__btn small', { attrs: { 'data-notes': 'delete' } });
    ask.addEventListener('click', () => {
      const yes = CallDom.button(this.words.confirm_yes, 'ocs__btn small accent fill', { attrs: { 'data-notes': 'delete-yes' } });
      const no = CallDom.button(this.words.cancel, 'ocs__btn small', { attrs: { 'data-notes': 'delete-no' } });
      yes.addEventListener('click', () => this.remove(id));
      no.addEventListener('click', () => row.replaceChildren(CallDom.links(ask)));
      row.replaceChildren(CallDom.callout(this.words.confirm), CallDom.links(yes, no));
    });
    row.appendChild(CallDom.links(ask));
    return row;
  }

  async remove(id) {
    try {
      await this.api.request('DELETE', `/room-notes/${id}`);
      this.urls.splice(0).forEach((url) => globalThis.URL?.revokeObjectURL?.(url));
      this.root.replaceChildren(CallDom.callout(this.words.deleted));
    } catch (error) {
      this.root.appendChild(CallDom.callout(error?.reason === 'NOTES_NOT_FOUND' ? this.words.gone : this.words.failed));
    }
  }
}
