// Match night (/capstone/match/?event=<slug>): mentors rank the capstone teams they'd mentor, each team's
// students rank mentors, and a teacher sees the stable match Spring proposes and confirms it, which
// approves each mentor for the team the way a teacher approves a request today (docs/match-night.md in
// Spring). Text goes in as text.
import { MatchApi } from './match-api.js';
import { MatchRanking } from './match-ranking.js';

const STAFF = Object.freeze(['ROLE_TEACHER', 'ROLE_ADMIN']);

function make(tag, className = '', text = null, attrs = {}) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== null && text !== undefined) element.textContent = String(text);
  Object.entries(attrs).forEach(([name, value]) => element.setAttribute(name, String(value)));
  return element;
}

/** The match night page: MatchNight.start({ root, javaURI, fetchOptions, words, baseurl, motion }). */
export class MatchNight {
  static async start({ root, javaURI, fetchOptions, words, baseurl = '', motion = null, search = globalThis.location?.search ?? '',
    fetchImpl = (url, init) => globalThis.fetch(url, init), locale }) {
    const event = new URLSearchParams(search).get('event') ?? '';
    const page = new MatchNight({ root, words, baseurl, motion, locale, event,
      api: MatchApi.EVENT.test(event) ? new MatchApi({ javaURI, fetchOptions, event, fetch: fetchImpl }) : null });
    await page.load();
    return page;
  }

  static roles(person) {
    return (Array.isArray(person?.roles) ? person.roles : [])
      .map(role => (typeof role === 'string' ? role : role?.name)).filter(name => typeof name === 'string');
  }

  static fill(template, values = {}) {
    return String(template ?? '').replace(/\{(\w+)\}/g, (whole, key) => (key in values ? String(values[key]) : whole));
  }

  constructor({ root, words, baseurl, motion, locale, event, api }) {
    Object.assign(this, { root, words, baseurl, motion, locale, event, api });
    this.ranking = null;
  }

  async load() {
    if (!this.api) {
      this.root.replaceChildren(this.notice(this.words.no_event, this.linkButton(this.words.events, `${this.baseurl}/events/`)));
      return;
    }
    let me = null;
    try {
      me = await this.api.me();
    } catch {
      me = null;
    }
    if (!me?.uid) {
      this.root.replaceChildren(this.notice(this.words.signed_out, this.linkButton(this.words.sign_in, `${this.baseurl}/login`)));
      return;
    }
    const roles = MatchNight.roles(me);
    const staff = roles.some(role => STAFF.includes(role));
    const mentor = roles.includes('ROLE_MENTOR') && !staff;
    try {
      const candidates = await this.api.candidates();
      if (staff) await this.drawProposal();
      else if (mentor) await this.drawSheet({ title: this.words.mentor_title, items: (candidates.teams ?? []).map(team => ({ key: team.project, label: team.team })), max: candidates.maxRanked });
      else if (roles.includes('ROLE_STUDENT')) await this.drawTeamSheet(me, candidates);
      else this.root.replaceChildren(this.notice(this.words.not_participant));
    } catch (error) {
      this.root.replaceChildren(this.failure(error));
    }
  }

  async drawTeamSheet(me, candidates) {
    const groups = await this.api.groupsOf(me.id);
    const names = new Set((Array.isArray(groups) ? groups : []).map(group => group?.name));
    const teams = (candidates.teams ?? []).filter(team => names.has(team.team));
    if (!teams.length) {
      this.root.replaceChildren(this.notice(this.words.no_team));
      return;
    }
    const items = (candidates.mentors ?? []).map(mentor => ({ key: mentor.uid, label: mentor.name ?? mentor.uid }));
    const draw = team => this.drawSheet({ title: MatchNight.fill(this.words.team_title, { team: team.team }), items, max: candidates.maxRanked, project: team.project, teams, team });
    await draw(teams[0]);
  }

  async drawSheet({ title, items, max = 10, project = null, teams = [], team = null }) {
    const sheet = await this.api.sheet(project);
    const section = this.section(title);
    if (teams.length > 1) {
      const pick = make('select', 'ocs__input', null, { id: 'match-team' });
      teams.forEach(item => {
        const option = make('option', '', item.team);
        option.value = item.project;
        pick.append(option);
      });
      pick.value = team.project;
      pick.addEventListener('change', () => {
        const next = teams.find(item => item.project === pick.value);
        this.drawSheet({ title: MatchNight.fill(this.words.team_title, { team: next.team }), items, max, project: next.project, teams, team: next });
      });
      section.body.append(this.field(this.words.team_pick, pick));
    }
    // The ranking's two lists side by side on a wide page, so a name and its buttons stay close (one column
    // at 768px and below, the ranked list first).
    const holder = make('div', 'ocs__split');
    // Whether the sheet is saved sits beside Save, and is heard when it changes.
    const state = make('small', '', sheet?.updatedAt ? this.words.saved_at : this.words.unsaved, { role: 'status' });
    const save = this.button(this.words.save, 'ocs__btn accent fill', 'fa-floppy-disk', 'save');
    this.ranking = new MatchRanking({
      root: holder, items, ranked: Array.isArray(sheet?.ranking) ? sheet.ranking : [], max, words: this.words, motion: this.motion, locale: this.locale,
      onChange: () => { state.textContent = this.words.unsaved; },
    });
    this.ranking.render();
    save.addEventListener('click', () => this.save(save, state, project));
    section.body.append(holder, this.links(save, state));
    this.root.replaceChildren(section);
  }

  async save(button, state, project) {
    const restore = this.motion?.Feedback?.pending?.(button, this.words.saving) ?? null;
    button.disabled = true;
    try {
      await this.api.saveSheet(this.ranking.value(), project);
      restore?.();
      button.disabled = false;
      state.textContent = this.words.saved;
      this.motion?.Feedback?.done?.(button, this.words.saved);
    } catch (error) {
      restore?.();
      button.disabled = false;
      state.textContent = this.reason(error);
      this.motion?.Feedback?.failed?.(button, { message: this.reason(error) });
    }
  }

  async drawProposal() {
    const proposal = await this.api.proposal();
    const section = this.section(this.words.proposal_title);
    section.body.append(make('p', 'ocs__text', MatchNight.fill(this.words.proposal_intro, { capacity: proposal?.capacity ?? 2 })));
    const confirmed = new Map((proposal?.confirmed ?? []).map(item => [`${item.project} ${item.mentorUid}`, item.status]));
    const pairs = Array.isArray(proposal?.pairs) ? proposal.pairs : [];
    if (pairs.length) {
      const board = make('ol', 'ocs__board', null, { 'aria-label': this.words.proposal_title });
      const rows = pairs.map(pair => this.pairRow(pair, confirmed.get(`${pair.project} ${pair.mentor?.uid}`)));
      board.append(...rows.map(item => item.row));
      const open = pairs.filter(pair => !confirmed.has(`${pair.project} ${pair.mentor?.uid}`));
      const confirm = this.button(this.words.confirm, 'ocs__btn accent fill', 'fa-handshake', 'confirm');
      confirm.disabled = open.length === 0;
      confirm.addEventListener('click', () => this.confirm(confirm, open, rows));
      section.body.append(board, this.links(confirm));
    } else {
      section.body.append(make('p', 'ocs__text', this.words.empty_proposal));
    }
    const unmatched = Array.isArray(proposal?.unmatched) ? proposal.unmatched : [];
    if (unmatched.length) {
      const list = make('ol', 'ocs__board', null, { 'aria-label': this.words.unmatched_title });
      unmatched.forEach(team => {
        const row = make('li', 'ocs__board-row');
        // A board places its cells in order (time, what, where, end), so a row with no time keeps an empty one.
        row.append(make('b', 'ocs__board-time'), make('b', 'ocs__board-what', team.team),
          make('em', 'ocs__board-where', team.ranked ? this.words.unmatched_ranked : this.words.unmatched_none));
        list.append(row);
      });
      const group = make('div');
      group.append(make('h4', 'ocs__section-title', this.words.unmatched_title), list);
      section.body.append(group);
    }
    this.root.replaceChildren(section);
  }

  pairRow(pair, status) {
    const row = make('li', 'ocs__board-row', null, { 'data-project': pair.project });
    const choices = pair.mentorRank
      ? MatchNight.fill(this.words.choices, { team: this.ordinal(pair.teamRank), mentor: this.ordinal(pair.mentorRank) })
      : MatchNight.fill(this.words.choices_any, { team: this.ordinal(pair.teamRank) });
    // The pair goes in the what column, which has the room; each side's choice is the where.
    const names = MatchNight.fill(this.words.pair, { team: pair.team ?? '', mentor: pair.mentor?.name ?? pair.mentor?.uid ?? '' });
    row.append(make('b', 'ocs__board-time'), make('b', 'ocs__board-what', names), make('em', 'ocs__board-where', choices));
    const pill = this.statusPill(status);
    if (pill) row.append(pill);
    return { pair, row };
  }

  async confirm(button, open, rows) {
    const restore = this.motion?.Feedback?.pending?.(button, this.words.confirming) ?? null;
    button.disabled = true;
    try {
      const answer = await this.api.confirm(open.map(pair => ({ project: pair.project, mentorUid: pair.mentor?.uid })));
      restore?.();
      (answer?.confirmed ?? []).forEach(result => {
        const found = rows.find(item => item.pair.project === result.project && item.pair.mentor?.uid === result.mentorUid);
        if (!found) return;
        found.row.querySelector('.ocs__status-pill')?.remove();
        const pill = this.statusPill(result.status);
        if (pill) found.row.append(pill);
        found.row.setAttribute('data-changed', '');
      });
      this.motion?.Feedback?.done?.(button, this.words.confirmed);
    } catch (error) {
      restore?.();
      button.disabled = false;
      this.motion?.Feedback?.failed?.(button, { message: this.reason(error) });
      if (!this.motion?.Feedback?.failed) button.after?.(make('p', 'ocs__text', this.reason(error), { role: 'alert' }));
    }
  }

  statusPill(status) {
    const tones = { approved: ['status_approved', 'good'], already: ['status_already', 'good'], refused: ['status_refused', 'bad'] };
    const [word, tone] = tones[status] ?? [];
    return word ? make('b', `ocs__status-pill ocs__status-pill--${tone} ocs__board-end`, this.words[word]) : null;
  }

  ordinal(n) {
    return this.ranking?.ordinal?.(n) ?? new MatchRanking({ root: null, items: [], words: this.words, locale: this.locale }).ordinal(n);
  }

  reason(error) {
    return (error?.reason && this.words.reasons?.[error.reason]) || this.words.error;
  }

  // A view: its title in sentence case, over the kicker titles of the lists in it, right above its body.
  section(title) {
    const section = make('section');
    section.body = make('div', 'ocs__stack ocs__stack--wide');
    section.append(make('h3', '', title), section.body);
    return section;
  }

  field(label, control) {
    const field = make('div', 'ocs__field');
    field.append(make('label', 'ocs__label', label, { for: control.getAttribute('id') }), control);
    return field;
  }

  links(...children) {
    const row = make('p', 'ocs__links');
    row.append(...children);
    return row;
  }

  button(label, className, icon, action) {
    const button = make('button', `${className} ocs__btn--icon`, null, { type: 'button', 'data-action': action });
    button.append(make('i', `fas ${icon}`, null, { 'aria-hidden': 'true' }), document.createTextNode(label));
    return button;
  }

  linkButton(label, href) {
    return make('a', 'ocs__btn small accent', label, { href });
  }

  notice(text, action = null) {
    const stack = make('div', 'ocs__stack');
    stack.append(make('p', 'ocs__text', text));
    if (action) stack.append(this.links(action));
    return stack;
  }

  failure(error) {
    const banner = make('div', 'ocs__banner ocs__banner--bad', null, { role: 'alert' });
    const retry = this.button(this.words.retry, 'ocs__btn small ocs__banner-action', 'fa-rotate-right', 'retry');
    retry.addEventListener('click', () => this.load());
    banner.append(make('p', 'ocs__banner-text', this.reason(error)), retry);
    return banner;
  }
}
