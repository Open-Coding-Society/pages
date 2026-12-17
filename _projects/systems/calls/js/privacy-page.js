// The calls data sheet (pages/privacy.md, /calls/privacy/): Spring's GET /api/calls/privacy, which is its
// docs/data-inventory.yml (DataInventoryTest holds that file against the code), read as plain text for a
// school. In order: what is never kept, what keeps nothing until the school turns it on (and whether this
// school has, from GET /api/calls/settings/public), where a shown screen goes, every entry grouped by where
// it is kept, the outside services and how to ask for a deletion. Everything from Spring goes in as text.
// Spring down, calls off or an answer that isn't a whole sheet: the one line that the sheet comes from the
// calls server, and nothing else.
import { CallDom } from './call-dom.js';
import { CallSettings } from './call-settings.js';
import { CallsApi } from './calls-api.js';

// Where things are kept, in the order the sheet shows them. A kind a newer Spring adds goes last, under "other".
const KINDS = ['table', 'column', 'memory', 'file', 'browser'];
const ENTRY_TEXT = ['name', 'kind', 'where', 'purpose', 'whoCanRead', 'retention', 'howToDelete'];
const SERVICE_TEXT = ['name', 'what', 'when', 'sent'];

/** await PrivacyPage.start({root, words, javaURI, fetchOptions}) */
export class PrivacyPage {
  constructor({ root, words, print }) {
    Object.assign(this, { root, words, print });
  }

  static async start({ root, words = {}, api = null, javaURI = '', fetchOptions = {}, print = () => globalThis.print?.(), warn = undefined }) {
    const client = api ?? new CallsApi({ javaURI, fetchOptions });
    const page = new PrivacyPage({ root, words, print });
    root.replaceChildren(CallDom.el('p', 'ocs__text', { text: words.loading ?? '', attrs: { role: 'status' } }));
    const [sheet, settings] = await Promise.all([
      client.request('GET', '/privacy').catch(() => null),
      CallSettings.loadPublic(client, { warn }),
    ]);
    if (PrivacyPage.isSheet(sheet)) page.render(sheet, settings);
    else page.unavailable();
    return page;
  }

  /** Whether Spring's answer is a whole sheet: a part missing means none of it is shown. */
  static isSheet(sheet) {
    const text = (value) => typeof value === 'string';
    const texts = (value) => Array.isArray(value) && value.every(text);
    const item = (value, keys) => value !== null && typeof value === 'object' && keys.every((key) => text(value[key]));
    return sheet !== null && typeof sheet === 'object' && text(sheet.screenRoute) && texts(sheet.neverKept)
      && Array.isArray(sheet.outsideServices) && sheet.outsideServices.every((service) => item(service, SERVICE_TEXT))
      && Array.isArray(sheet.entries) && sheet.entries.length > 0
      && sheet.entries.every((entry) => item(entry, ENTRY_TEXT) && texts(entry.stores) && texts(entry.fields));
  }

  /** A setting's default in words: off, on, or the value itself. */
  static byDefault(words, value) {
    if (value === 'false') return words.off_by_default ?? '';
    if (value === 'true') return words.on_by_default ?? '';
    return String(words.value_by_default ?? '{value}').replace('{value}', value);
  }

  /** The name Spring's public settings give a calls setting (calls.notes.enabled is notes.enabled), or null. */
  static featureKey(setting) {
    return typeof setting === 'string' && setting.startsWith('calls.') ? setting.slice('calls.'.length) : null;
  }

  /** A feature that keeps nothing until a school turns it on: an "enabled" setting that is false by default. */
  static isSwitch(item) {
    return typeof item?.setting === 'string' && /enabled$/.test(item.setting) && item.default === 'false';
  }

  /** Whether this school turned a switch on (true or false), or null when its public settings don't say. */
  static here(settings, setting) {
    const key = PrivacyPage.featureKey(setting);
    if (key === null || !settings || settings.off || !settings.has(key)) return null;
    return settings.value(key) === true;
  }

  /** "2026-12-17" as a date people read; anything else as it came. */
  static date(updated) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(updated ?? ''));
    if (!match) return String(updated ?? '');
    const day = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    return day.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
  }

  unavailable() {
    this.root.replaceChildren(CallDom.el('p', 'ocs__text', { text: this.words.unavailable ?? '', attrs: { role: 'status' } }));
  }

  render(sheet, settings) {
    const print = CallDom.button(this.words.print ?? '', 'ocs__btn small', { icon: 'fa-print', attrs: { 'data-privacy': 'print' } });
    print.addEventListener('click', () => this.print());
    const paper = CallDom.el('div', 'ocs__print ocs__stack ocs__stack--wide', { attrs: { 'data-privacy': 'sheet' } });
    paper.append(
      CallDom.el('p', 'ocs__text', { text: String(this.words.updated ?? '{date}').replace('{date}', PrivacyPage.date(sheet.updated)) }),
      this.never(sheet.neverKept),
      ...this.switches(sheet, settings),
      this.section('screen', this.words.screen_title, CallDom.el('p', 'ocs__text', { text: sheet.screenRoute })),
      this.kept(sheet.entries),
      ...this.services(sheet.outsideServices),
      this.section('delete', this.words.delete_title, CallDom.el('p', 'ocs__text', { text: this.words.delete_body ?? '' })),
    );
    this.root.replaceChildren(CallDom.links(print), paper);
  }

  // ── The parts ────────────────────────────────────────────────────────────────────────────────
  // A part of the sheet: its title row (a card header's, whose margin is all that sits under the title) right
  // above its body, so a title sits closer to its own part than to the one before it.
  section(key, title, ...children) {
    const id = `privacy-${key}-title`;
    const section = CallDom.el('section', '', { attrs: { 'aria-labelledby': id, 'data-privacy': key } });
    const header = CallDom.el('div', 'ocs__card-header');
    header.append(CallDom.el('h3', 'ocs__section-title', { text: title ?? '', attrs: { id } }));
    const body = CallDom.el('div', 'ocs__stack');
    body.append(...children);
    section.append(header, body);
    return section;
  }

  never(items) {
    const list = CallDom.el('ul', 'ocs__entity-list');
    items.forEach((item) => list.append(CallDom.el('li', '', { text: item })));
    return this.section('never', this.words.never_title, list);
  }

  // The switches: each one's name with the setting that turns it on under it, and a column for this school
  // only when its public settings answered. Two columns, so the table fits a phone as it is.
  switches(sheet, settings) {
    const switches = [...sheet.entries, ...sheet.outsideServices].filter(PrivacyPage.isSwitch);
    if (!switches.length) return [];
    const known = Boolean(settings && !settings.off);
    const head = CallDom.el('tr');
    [this.words.switch_what, ...(known ? [this.words.switch_here] : [])]
      .forEach((label) => head.append(CallDom.el('th', '', { text: label ?? '', attrs: { scope: 'col' } })));
    const thead = CallDom.el('thead');
    thead.append(head);
    const tbody = CallDom.el('tbody');
    switches.forEach((item) => {
      const row = CallDom.el('tr');
      const what = CallDom.el('td');
      what.append(item.name, CallDom.el('br'), CallDom.el('code', '', { text: item.setting }));
      row.append(what);
      if (known) {
        const cell = CallDom.el('td');
        const on = PrivacyPage.here(settings, item.setting);
        if (on !== null) cell.append(CallDom.pill(on ? this.words.here_on : this.words.here_off, on ? 'good' : 'neutral'));
        row.append(cell);
      }
      tbody.append(row);
    });
    const table = CallDom.el('table', 'ocs__table ocs__table--list');
    table.append(thead, tbody);
    const wrap = CallDom.el('div', 'ocs__table-wrap');
    wrap.append(table);
    return [this.section('switches', this.words.switches_title, CallDom.el('p', 'ocs__text', { text: this.words.switches_intro ?? '' }), wrap)];
  }

  // Every entry under where it is kept; a place with nothing kept there has no heading.
  kept(entries) {
    const kept = CallDom.el('div', 'ocs__stack ocs__stack--wide', { attrs: { 'data-privacy': 'kept' } });
    const kindOf = (entry) => (KINDS.includes(entry.kind) ? entry.kind : 'other');
    [...KINDS, 'other'].forEach((kind) => {
      const here = entries.filter((entry) => kindOf(entry) === kind);
      if (!here.length) return;
      const line = this.words.group_lines?.[kind];
      kept.append(this.section(`kind-${kind}`, this.words.groups?.[kind],
        ...(line ? [CallDom.el('p', 'ocs__text', { text: line })] : []),
        this.grid(here.map((entry) => this.entry(entry)))));
    });
    return kept;
  }

  entry(entry) {
    const labels = this.words.labels ?? {};
    const card = this.card(entry.name, [
      [labels.where, entry.where], [labels.holds, entry.fields.join(', ')], [labels.why, entry.purpose],
      [labels.who, entry.whoCanRead], [labels.how_long, entry.retention], [labels.delete, entry.howToDelete],
    ]);
    if (typeof entry.setting === 'string') card.append(this.setting(labels.setting, entry));
    card.append(this.fact(labels.stores, CallDom.el('code', '', { text: entry.stores.join(', ') })));
    return card;
  }

  services(services) {
    if (!services.length) return [];
    const labels = this.words.service_labels ?? {};
    const cards = services.map((service) => {
      const card = this.card(service.name, [[labels.what, service.what], [labels.when, service.when], [labels.sent, service.sent]]);
      if (typeof service.setting === 'string') card.append(this.setting(labels.setting, service));
      return card;
    });
    return [this.section('services', this.words.services_title, this.grid(cards))];
  }

  // ── Small builders ───────────────────────────────────────────────────────────────────────────
  grid(cards) {
    const grid = CallDom.el('div', 'ocs__grid ocs__grid--col2');
    grid.append(...cards);
    return grid;
  }

  card(name, facts) {
    const card = CallDom.el('article', 'ocs__grid-cell ocs__stack');
    card.append(CallDom.el('h4', 'ocs__hub-card-title', { text: name }), ...facts.map(([label, value]) => this.fact(label, value)));
    return card;
  }

  // One line of a card: its label in bold, then the words (or code) after it.
  fact(label, ...parts) {
    const line = CallDom.el('p', 'ocs__text');
    line.append(CallDom.el('b', '', { text: label ?? '' }), ' ', ...parts);
    return line;
  }

  setting(label, item) {
    const defaults = typeof item.default === 'string' ? [` (${PrivacyPage.byDefault(this.words, item.default)})`] : [];
    return this.fact(label, CallDom.el('code', '', { text: item.setting }), ...defaults);
  }
}
