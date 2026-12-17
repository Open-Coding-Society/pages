import { AndonApi, SpringJson } from './team-pulse.js';
import { TeamDates } from './team-records.js';

// The Team Room's Handoff (data/team_room_sections/handoff.yml): the notes a capstone team leaves for
// the team that takes its project on (Spring's /api/capstone/handoff routes, docs/team-handoff.md
// there). The team's students, or staff, write what works, what's next, the gotchas and the links,
// and Save puts a [[handoff]] line in the team chat. A teacher links the handoff to the next team,
// which reads it first here, as "From the last team". Mentors read, and so does anyone Spring lets
// read who may not write.
//
// Everything people wrote is set as text: notes keep their line breaks as <br> elements, and a link is
// an <a> only when it is an http or https address (anything else stays words). With calls off the
// section steps aside and asks Spring nothing.

const NOTES = ['works', 'next', 'gotchas'];
const MAX_NOTE = 2000;
const MAX_LINKS = 10;
const MAX_LINK = 300;
const RECORD_KIND = 'handoff';

const fill = (template, values) => String(template ?? '').replace(/\{(\w+)\}/g, (slot, name) => (Object.hasOwn(values, name) ? String(values[name]) : slot));

function make(tag, className = '', text = null) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== null) element.textContent = text;
  return element;
}

/** Spring's handoff routes for one team. */
export class HandoffApi {
  static path(groupId, rest = '') {
    return `/api/capstone/handoff/${encodeURIComponent(groupId)}${rest}`;
  }

  /** The team's handoff and the ones linked to it: { groupId, team, canEdit, canLink, handoff, fromLastTeam }. */
  static read(api, groupId) {
    return SpringJson.send(api, 'GET', HandoffApi.path(groupId));
  }

  static save(api, groupId, { works, next, gotchas, links }) {
    return SpringJson.send(api, 'PUT', HandoffApi.path(groupId), { works, next, gotchas, links });
  }

  /** Staff: the team that reads this handoff as "From the last team"; null unlinks. */
  static link(api, groupId, toGroupId) {
    return SpringJson.send(api, 'POST', HandoffApi.path(groupId, '/inherit'), { toGroupId });
  }

  /** A reflection, posted into the team chat as [[reflection]] <words>. */
  static reflect(api, groupId, text) {
    return SpringJson.send(api, 'POST', HandoffApi.path(groupId, '/reflection'), { text });
  }
}

/** The links box: one address per line. */
export class HandoffLinks {
  static parse(text) {
    return String(text ?? '').split('\n').map(line => line.trim()).filter(Boolean);
  }

  /**
   * An address as the pieces a line may break after: up to and with each slash, so a long address
   * wraps on a phone instead of running out of its box. Joined, the pieces are the address.
   */
  static pieces(address) {
    return String(address ?? '').match(/[^/]*\/+|[^/]+$/g) ?? [];
  }

  /** An http or https address with a host, as Spring accepts them. */
  static isWeb(address) {
    if (typeof address !== 'string' || address.length > MAX_LINK) return false;
    try {
      const url = new URL(address);
      return (url.protocol === 'http:' || url.protocol === 'https:') && Boolean(url.hostname);
    } catch {
      return false;
    }
  }
}

/** TeamHandoff.mount(slot, context) → { update(), destroy() } */
export class TeamHandoff {
  #slot;
  #context;
  #root;
  #answer = null;
  #registration = null;
  #banner = null;
  #parts = null; // the drawn section's lasting nodes
  #passParts = null; // a teacher's Pass it to
  #failures = new Map(); // field → the function that clears its failure
  #teams = null; // the teams a teacher can pass the handoff to; null until read
  #readingTeams = false;
  #destroyed = false;

  constructor(slot, context) {
    this.#slot = slot;
    this.#context = context;
  }

  static mount(slot, context) {
    const section = new TeamHandoff(slot, context);
    section.#start();
    return section;
  }

  update() {}

  destroy() {
    this.#destroyed = true;
    if (this.#registration && this.#context.RecordMarkers.registered(RECORD_KIND) === this.#registration) {
      this.#context.RecordMarkers.unregister(RECORD_KIND);
    }
    this.#slot.replaceChildren();
  }

  #start() {
    const { RecordMarkers, texts } = this.#context;
    // The timeline names the chat's [[handoff]] line, wherever calls are.
    RecordMarkers.register(RECORD_KIND, { label: texts.record });
    this.#registration = RecordMarkers.registered(RECORD_KIND);
    if (!this.#context.callLink) {
      this.#context.hide(true);
      return;
    }
    // Blocks (from the last team, the team's own, Pass it to) sit further apart than a heading
    // from its fields.
    this.#root = make('div', 'ocs__stack ocs__stack--wide');
    this.#slot.replaceChildren(this.#root);
    this.#read();
  }

  // ── Reading ────────────────────────────────────────────────────────────────────────

  async #read() {
    const { texts, api, group } = this.#context;
    if (!this.#answer) this.#root.replaceChildren(make('p', 'ocs__text', texts.loading ?? ''));
    const answer = await HandoffApi.read(api, group.id);
    if (this.#destroyed) return;
    if (answer.ok && answer.data) {
      this.#hideBanner();
      this.#take(answer.data);
      return;
    }
    // Not this person's to read (another team's student), not a capstone team, or calls off: aside.
    if ([401, 403, 404].includes(answer.status)) {
      this.#context.hide(true);
      return;
    }
    if (!this.#answer) this.#root.replaceChildren();
    this.#showBanner('read', texts.read_failed, () => this.#read());
  }

  #take(data) {
    const before = this.#answer;
    this.#answer = data;
    this.#context.hide(false);
    if (!this.#parts || before?.canEdit !== data.canEdit) this.#build();
    this.#fill();
  }

  // ── Drawing ────────────────────────────────────────────────────────────────────────

  // The lasting nodes: the team's own block (its title row with the state, the editor or the notes,
  // the saved line) and, for a teacher, Pass it to. "From the last team" goes before them. What the
  // section hides is a plain box: a grammar class that lays an element out outranks hidden.
  #build() {
    const { texts, group } = this.#context;
    const id = `team-handoff-${group.id}`;
    const parts = { from: make('div'), fields: {} };
    const ours = make('div');
    const header = make('div', 'ocs__card-header');
    header.append(make('h4', 'ocs__section-title', texts.ours ?? ''), parts.pill = make('b', 'ocs__status-pill'));
    ours.appendChild(header);
    parts.body = make('div', 'ocs__stack');
    ours.appendChild(parts.body);
    // Where the handoff stands (saved when and by whom, or not yet) and who it passes to come first.
    parts.status = make('p', 'ocs__text');
    parts.status.setAttribute('role', 'status');
    parts.linked = make('p', 'ocs__text');
    parts.body.append(parts.status, parts.linked);
    if (this.#answer.canEdit) {
      [...NOTES, 'links'].forEach(name => {
        const field = make('div', 'ocs__field');
        const label = make('label', 'ocs__label', texts[name] ?? name);
        label.setAttribute('for', `${id}-${name}`);
        const area = make('textarea', 'ocs__input');
        area.id = `${id}-${name}`;
        area.setAttribute('rows', name === 'links' ? '3' : '4');
        area.setAttribute('maxlength', String(name === 'links' ? (MAX_LINK + 1) * MAX_LINKS : MAX_NOTE));
        area.setAttribute('aria-describedby', `${id}-${name}-hint`);
        const hint = make('small', '', texts[`${name}_hint`] ?? '');
        hint.id = `${id}-${name}-hint`;
        area.addEventListener('input', () => {
          this.#clearFailure(field);
          this.#drawState();
        });
        field.append(label, area, hint);
        parts.fields[name] = { field, area };
        parts.body.appendChild(field);
      });
      const actions = make('div', 'ocs__links');
      parts.save = make('button', 'ocs__btn accent fill ocs__btn--press', texts.save ?? '');
      parts.save.setAttribute('type', 'button');
      parts.save.addEventListener('click', () => this.#save());
      actions.appendChild(parts.save);
      parts.body.appendChild(actions);
    } else {
      parts.notes = make('div', 'ocs__stack');
      parts.body.appendChild(parts.notes);
    }
    this.#passParts = null;
    parts.pass = this.#answer.canLink === true ? this.#buildPass(id) : null;
    this.#parts = parts;
    this.#root.replaceChildren(...[this.#banner, parts.from, ours, parts.pass].filter(Boolean));
  }

  #buildPass(id) {
    const { texts } = this.#context;
    const block = make('div', 'ocs__stack');
    const field = make('div', 'ocs__field');
    const label = make('label', 'ocs__label', texts.pass_to ?? '');
    label.setAttribute('for', `${id}-pass`);
    const select = make('select', 'ocs__input');
    select.id = `${id}-pass`;
    select.setAttribute('aria-describedby', `${id}-pass-hint`);
    const hint = make('small', '', texts.pass_hint ?? '');
    hint.id = `${id}-pass-hint`;
    select.addEventListener('change', () => this.#clearFailure(field));
    field.append(label, select, hint);
    const actions = make('div', 'ocs__links');
    const link = make('button', 'ocs__btn small accent ocs__btn--press', texts.link ?? '');
    link.setAttribute('type', 'button');
    link.addEventListener('click', () => this.#link(field, select, link));
    const unlink = make('button', 'ocs__btn small ocs__btn--press', texts.unlink ?? '');
    unlink.setAttribute('type', 'button');
    unlink.addEventListener('click', () => this.#unlink(unlink));
    const unlinkBox = make('span');
    unlinkBox.appendChild(unlink);
    actions.append(link, unlinkBox);
    block.append(field, actions);
    const box = make('div');
    box.appendChild(block);
    this.#passParts = { box, field, select, link, unlink, unlinkBox };
    return box;
  }

  #fill() {
    const { texts } = this.#context;
    const data = this.#answer;
    const parts = this.#parts;
    const previous = Array.isArray(data.fromLastTeam) ? data.fromLastTeam : [];
    parts.from.replaceChildren(...previous.map(handoff => this.#fromLastTeam(handoff)));
    parts.from.hidden = !previous.length;
    const own = data.handoff ?? null;
    if (data.canEdit) {
      NOTES.forEach(name => { parts.fields[name].area.value = own?.[name] ?? ''; });
      parts.fields.links.area.value = (Array.isArray(own?.links) ? own.links : []).join('\n');
    } else {
      parts.notes.replaceChildren(...(own ? this.#notes(own) : [make('p', 'ocs__text', texts.none_read ?? '')]));
    }
    parts.status.textContent = own ? this.#savedLine(own) : (data.canEdit ? texts.none ?? '' : '');
    if (!data.canEdit) parts.status.textContent = [parts.status.textContent, texts.read_only].filter(Boolean).join(' ');
    const to = own?.inheritedBy;
    parts.linked.textContent = to?.team ? fill(texts.linked_to, { team: to.team }) : '';
    parts.linked.hidden = !to?.team;
    this.#fillPass(own);
    this.#drawState();
  }

  #fillPass(own) {
    const pass = this.#passParts;
    if (!pass) return;
    const show = Boolean(own);
    pass.box.hidden = !show;
    if (!show) return;
    pass.unlinkBox.hidden = !own.inheritedBy;
    if (this.#teams === null) {
      this.#readTeams();
      return;
    }
    const { texts, group } = this.#context;
    const choices = this.#teams.filter(team => String(team.groupId) !== String(group.id));
    const options = [['', texts.choose_team ?? ''], ...choices.map(team => [String(team.groupId), team.team])].map(([value, words]) => {
      const option = make('option', '', words);
      option.setAttribute('value', value);
      return option;
    });
    pass.select.replaceChildren(...options);
    pass.select.value = own.inheritedBy ? String(own.inheritedBy.groupId) : '';
  }

  // The teams a teacher can pick: every capstone team Spring lists for staff, by name.
  async #readTeams() {
    if (this.#readingTeams) return;
    this.#readingTeams = true;
    const answer = await AndonApi.read(this.#context.api);
    this.#readingTeams = false;
    if (this.#destroyed) return;
    if (!answer.ok) {
      this.#failAt(this.#passParts.field, this.#context.texts.teams_failed);
      return;
    }
    this.#teams = (Array.isArray(answer.data?.teams) ? answer.data.teams : [])
      .filter(team => team && typeof team.team === 'string' && team.groupId !== undefined)
      .sort((a, b) => a.team.localeCompare(b.team));
    this.#fillPass(this.#answer.handoff);
  }

  #fromLastTeam(handoff) {
    const { texts } = this.#context;
    const callout = make('div', 'ocs__callout');
    const notes = make('div', 'ocs__stack');
    const title = make('p', 'ocs__text');
    title.appendChild(make('strong', '', fill(texts.from_last, { team: handoff.team ?? '' })));
    const saved = this.#savedLine(handoff);
    if (saved) title.append(document.createElement('br'), document.createTextNode(`\n${saved}`));
    notes.append(title, ...this.#notes(handoff));
    callout.appendChild(notes);
    return callout;
  }

  // A handoff's notes and links as text: a note that is empty is left out.
  #notes(handoff) {
    const { texts } = this.#context;
    const nodes = [];
    NOTES.forEach(name => {
      const words = typeof handoff[name] === 'string' ? handoff[name].trim() : '';
      if (!words) return;
      const note = make('p', 'ocs__text');
      note.appendChild(make('strong', '', texts[name] ?? name));
      words.split('\n').forEach(line => {
        note.appendChild(document.createElement('br'));
        note.appendChild(document.createTextNode(`\n${line}`));
      });
      nodes.push(note);
    });
    // Links are lines like the notes': a web address opens in a new tab, anything else stays words.
    const links = Array.isArray(handoff.links) ? handoff.links.filter(link => typeof link === 'string' && link) : [];
    if (links.length) {
      const note = make('p', 'ocs__text');
      note.appendChild(make('strong', '', texts.links ?? ''));
      links.forEach(address => {
        note.append(document.createElement('br'), document.createTextNode('\n'));
        const web = HandoffLinks.isWeb(address);
        const line = make(web ? 'a' : 'span');
        if (web) {
          line.setAttribute('href', address);
          line.setAttribute('rel', 'noopener noreferrer');
          line.setAttribute('target', '_blank');
        }
        HandoffLinks.pieces(address).forEach((piece, index) => {
          if (index) line.appendChild(document.createElement('wbr'));
          line.appendChild(document.createTextNode(piece));
        });
        note.appendChild(line);
      });
      nodes.push(note);
    }
    return nodes;
  }

  #savedLine(handoff) {
    const { texts, now, locale, timeZone } = this.#context;
    const at = new Date(handoff.updatedAt);
    if (Number.isNaN(at.getTime())) return '';
    return fill(texts.saved_by, {
      day: TeamDates.dayLabel(at, { now: now(), locale, timeZone, words: texts }),
      time: TeamDates.time(at, { locale, timeZone }),
      name: handoff.updatedBy ?? '',
    });
  }

  // The pill: not written yet, not saved yet (what's typed differs from what Spring has), or saved.
  #drawState() {
    const { texts } = this.#context;
    const pill = this.#parts.pill;
    const own = this.#answer.handoff ?? null;
    const typed = this.#answer.canEdit ? this.#typed() : null;
    let state = own ? 'saved' : 'none';
    if (typed && TeamHandoff.differs(typed, own)) state = 'draft';
    const tone = { none: 'neutral', draft: 'warn', saved: 'good' }[state];
    pill.className = `ocs__status-pill ocs__status-pill--${tone}`;
    pill.textContent = texts[`state_${state}`] ?? '';
  }

  /** Whether the notes typed differ from the saved ones (none saved: whether anything is typed). */
  static differs(typed, saved) {
    const links = Array.isArray(saved?.links) ? saved.links : [];
    return NOTES.some(name => typed[name] !== (saved?.[name] ?? '').trim())
      || typed.links.length !== links.length || typed.links.some((link, index) => link !== links[index]);
  }

  #typed() {
    const fields = this.#parts.fields;
    const typed = {};
    NOTES.forEach(name => { typed[name] = fields[name].area.value.trim(); });
    typed.links = HandoffLinks.parse(fields.links.area.value);
    return typed;
  }

  // ── Saving and linking ─────────────────────────────────────────────────────────────

  async #save() {
    const { texts, api, group, motion } = this.#context;
    const { fields, save } = this.#parts;
    if (save.disabled) return;
    const typed = this.#typed();
    const long = NOTES.find(name => typed[name].length > MAX_NOTE);
    if (long) return this.#failAt(fields[long].field, texts.too_long, fields[long].area);
    if (typed.links.some(link => !HandoffLinks.isWeb(link))) return this.#failAt(fields.links.field, texts.bad_link, fields.links.area);
    if (typed.links.length > MAX_LINKS) return this.#failAt(fields.links.field, texts.too_many_links, fields.links.area);
    const restore = motion.Feedback.pending(save, texts.saving);
    const answer = await HandoffApi.save(api, group.id, typed);
    if (this.#destroyed) return;
    restore();
    if (answer.ok && answer.data) {
      this.#hideBanner();
      this.#take(answer.data);
      motion.Feedback.done(save, texts.saved);
      return;
    }
    if (answer.reason === 'HANDOFF_TOO_LONG') return this.#failAt(fields.works.field, texts.too_long, fields.works.area);
    if (answer.reason === 'TOO_MANY_LINKS') return this.#failAt(fields.links.field, texts.too_many_links, fields.links.area);
    if (answer.reason === 'INVALID_LINK') return this.#failAt(fields.links.field, texts.bad_link, fields.links.area);
    if (answer.status === 403) return this.#showBanner('save', texts.read_only, null);
    return this.#showBanner('save', texts.failed, () => this.#save());
  }

  async #link(field, select, button) {
    const { texts, api, group, motion } = this.#context;
    if (button.disabled) return;
    if (this.#teams === null) {
      this.#readTeams(); // the list couldn't be read: ask again
      return;
    }
    if (!select.value) return this.#failAt(field, texts.pick_team, select);
    const restore = motion.Feedback.pending(button, texts.linking);
    const answer = await HandoffApi.link(api, group.id, Number(select.value));
    if (this.#destroyed) return;
    restore();
    if (answer.ok && answer.data) {
      this.#take(answer.data);
      motion.Feedback.done(button, texts.linked);
      return;
    }
    this.#failAt(field, texts.link_failed, select);
  }

  async #unlink(button) {
    const { texts, api, group, motion } = this.#context;
    if (button.disabled) return;
    const restore = motion.Feedback.pending(button, texts.unlinking ?? texts.linking);
    const answer = await HandoffApi.link(api, group.id, null);
    if (this.#destroyed) return;
    restore();
    if (answer.ok && answer.data) this.#take(answer.data);
    else this.#failAt(this.#passParts.field, texts.link_failed, this.#passParts.select);
  }

  #failAt(field, message, control = null) {
    this.#clearFailure(field);
    const { Feedback } = this.#context.motion;
    this.#failures.set(field, Feedback.failed(field, { message, field: control }));
    if (control) Feedback.nudge(field);
  }

  #clearFailure(field) {
    this.#failures.get(field)?.();
    this.#failures.delete(field);
  }

  #showBanner(kind, words, retry) {
    const { texts } = this.#context;
    this.#hideBanner();
    const banner = make('div', 'ocs__banner ocs__banner--bad');
    banner.setAttribute('role', 'status');
    banner.dataset.kind = kind;
    banner.appendChild(make('p', 'ocs__banner-text', words ?? ''));
    if (retry) {
      const again = make('button', 'ocs__btn small ocs__btn--press ocs__banner-action', texts.retry ?? '');
      again.setAttribute('type', 'button');
      again.addEventListener('click', () => {
        this.#hideBanner();
        retry();
      });
      banner.appendChild(again);
    }
    this.#banner = banner;
    this.#root.insertBefore(banner, this.#root.firstChild);
  }

  #hideBanner() {
    this.#banner?.remove();
    this.#banner = null;
  }
}
