// The mentor lounge (/help-desk/lounge/): a mentor's capstone teams with whether each team's call is on,
// the tickets those teams have on the help line with Visit, and the mentor's hours this month. Visit
// opens the team call for the mentor (Spring's HelpLineVisitAccess), who still waits in its lobby
// until a teacher is in, even before any student is (HelpLineVisitWait, docs/help-line.md). Text always
// goes in as text. With the GitHub loop handed in by the page (capstone's GitHubRadar and StackChips,
// capstone docs/github-loop.md), Waiting on you comes first and the team cards carry their repos' top
// languages; without it (capstone not built) the lounge asks GitHub nothing.
import { HelpDeskDom } from './help-desk-dom.js';
import { HelpLine } from './help-line.js';
import { HelpLineVisit } from './help-line-visit.js';

/** The lounge page: MentorLounge.start({ root, api, words, baseurl, teamsUrl, motion, github }). */
export class MentorLounge {
  static POLL_MS = 30_000;

  static async start(options) {
    const lounge = new MentorLounge(options);
    await lounge.load();
    return lounge;
  }

  /**
   * github, when the page has the GitHub loop: { Radar, StackChips, connection: {javaURI, fetchOptions,
   * fetch}, words } (capstone's github_loop.yml), or null.
   */
  constructor({ root, api, words, baseurl = '', teamsUrl, motion = null, fetchImpl = (url, init) => globalThis.fetch(url, init), locale, github = null }) {
    this.github = github?.Radar && github?.StackChips && github?.connection ? github : null;
    this.stacks = new Map(); // groupId -> its chips (or null), read once: the cards redraw every poll
    this.root = root;
    this.api = api;
    this.words = words;
    this.baseurl = baseurl;
    this.teamsUrl = teamsUrl;
    this.motion = motion;
    this.fetch = fetchImpl;
    this.locale = locale;
    this.me = null;
    this.teams = [];
    this.queue = null;
    this.live = [];
    this.poller = null;
    this.parts = {};
  }

  async load() {
    try {
      this.me = await this.api.me();
    } catch {
      this.me = null;
    }
    if (!this.me?.uid) {
      this.root.replaceChildren(this.notice(this.words.signed_out, HelpDeskDom.link(this.words.sign_in, `${this.baseurl}/login`, 'ocs__btn small accent')));
      return;
    }
    if (!HelpLine.isMentor(this.me)) {
      this.root.replaceChildren(this.notice(this.words.not_mentor));
      return;
    }
    const [groups, teams, queue, hours, live] = await Promise.allSettled([
      this.api.groupsOf(this.me.id), this.loadTeams(), this.api.helpLine(''), this.api.mentorHours(), this.api.liveCalls(),
    ]);
    if (groups.status !== 'fulfilled' || teams.status !== 'fulfilled') {
      this.root.replaceChildren(this.failure());
      return;
    }
    this.teams = HelpLine.teamsFor(groups.value, teams.value);
    this.queue = queue.status === 'fulfilled' ? queue.value : null;
    this.queueReason = queue.status === 'rejected' ? HelpLine.reasonOf(queue.reason) : '';
    this.live = live.status === 'fulfilled' && Array.isArray(live.value) ? live.value : [];
    this.build(hours.status === 'fulfilled' ? hours.value : null);
    this.watch();
  }

  async loadTeams() {
    const response = await this.fetch(this.teamsUrl, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`teams.json answered ${response.status}`);
    return response.json();
  }

  build(hours) {
    const teams = this.section(this.words.teams_title);
    this.parts.teamGrid = HelpDeskDom.el('div', 'ocs__hub-grid');
    teams.append(this.teams.length ? this.parts.teamGrid : HelpDeskDom.el('p', 'ocs__text', { text: this.words.teams_empty }));
    const line = this.section(this.words.line_title);
    // A plain div: a grammar class that sets display (ocs__stack) would beat the hidden attribute.
    this.parts.visits = HelpDeskDom.el('div');
    this.parts.visits.hidden = true;
    this.parts.line = HelpDeskDom.el('div', 'ocs__stack');
    line.append(this.parts.visits, this.parts.line);
    const mine = this.section(this.words.hours_title);
    mine.append(this.hours(hours));
    this.root.replaceChildren(...[this.waiting(), teams, line, mine].filter(Boolean));
    this.drawTeams();
    this.drawLine();
  }

  // Waiting on you: the pull requests that ask this mentor for a review (GitHubRadar draws and reads).
  // With GitHub or the radar off the section leaves the page.
  waiting() {
    if (!this.github) return null;
    const words = this.github.words ?? {};
    const section = this.section(words.radar?.title ?? '');
    const body = HelpDeskDom.el('div', 'ocs__stack');
    section.append(body);
    this.parts.radar?.destroy();
    this.parts.radar = this.github.Radar.mount(body, {
      connection: this.github.connection, words: words.radar ?? {}, reasons: words.reasons ?? {}, uid: this.me?.uid ?? null,
      baseurl: this.baseurl, motion: this.motion, locale: this.locale, hide: () => section.remove(),
    });
    return section;
  }

  // A team card's stack chips, after the card is drawn. They are read once per team and move to the
  // new card when the cards redraw, so a team without a repo isn't asked about again every poll.
  async stack(card, team) {
    if (!this.github) return;
    if (!this.stacks.has(team.groupId)) {
      this.stacks.set(team.groupId, this.github.StackChips.forTeam(this.github.connection, team.groupId, this.github.words?.stack ?? {}));
    }
    const chips = await this.stacks.get(team.groupId);
    if (chips && card.isConnected !== false) card.insertBefore(chips, card.lastChild);
  }

  // A part of the lounge: a card with its title first, then its content (Calls home's bands), so each
  // title sits with what it names.
  section(title) {
    const section = HelpDeskDom.el('section', 'ocs__card ocs__stack');
    section.append(HelpDeskDom.el('h3', 'ocs__section-title', { text: title }));
    return section;
  }

  drawTeams() {
    if (!this.teams.length) return;
    this.parts.teamGrid.replaceChildren(...this.teams.map(team => {
      const card = HelpDeskDom.el('a', 'ocs__hub-card', { attrs: { href: this.href(team.url) } });
      const call = this.live.find(room => room?.contextType === 'GROUP' && room?.title === team.name);
      card.append(
        HelpDeskDom.el('b', 'ocs__hub-card-title', { text: team.name }),
        call
          ? HelpDeskDom.pill(HelpLine.fill(this.words.call_on, { count: Number(call.count) || 0 }), 'good', 'live')
          : HelpDeskDom.pill(this.words.no_call, 'neutral'),
        HelpDeskDom.el('p', '', { text: this.words.open_room }),
      );
      this.stack(card, team);
      return card;
    }));
  }

  drawLine() {
    const container = this.parts.line;
    if (!this.queue) {
      container.replaceChildren(this.problem(HelpLine.reasonText(this.queueReason, this.words)));
      return;
    }
    const mine = new Set(this.teams.map(team => team.groupId));
    const tickets = (this.queue.teams ?? []).filter(ticket => mine.has(Number(ticket.groupId)));
    this.drawVisits();
    if (!tickets.length) {
      container.replaceChildren(HelpDeskDom.el('p', 'ocs__text', { text: this.words.line_empty }));
      return;
    }
    const board = HelpDeskDom.el('ol', 'ocs__board', { attrs: { 'aria-label': this.words.line_title } });
    board.append(...tickets.map(ticket => this.ticketRow(ticket)));
    container.replaceChildren(board);
  }

  ticketRow(ticket) {
    const row = HelpDeskDom.el('li', 'ocs__board-row', { attrs: { 'data-ticket': ticket.ticket } });
    const visit = HelpLineVisit.button(ticket, this.words);
    visit.addEventListener('click', () => this.visit(ticket, visit));
    row.append(
      HelpDeskDom.el('b', 'ocs__board-time', { text: `#${ticket.ticket}` }),
      HelpDeskDom.el('b', 'ocs__board-what', { text: ticket.team }),
      HelpDeskDom.el('em', 'ocs__board-where', { text: HelpLine.fill(this.words.waited, { minutes: Number(ticket.waitedMinutes) || 0 }) }),
      visit,
    );
    return row;
  }

  drawVisits() {
    const visits = Array.isArray(this.queue?.visits) ? this.queue.visits : [];
    this.showVisits(...visits.map(visit => this.visitNotice(visit)));
  }

  // The visits take no room while there are none. A refusal is an alert, heard as it appears; a new visit
  // is heard through the focus moving to its link.
  showVisits(...nodes) {
    this.parts.visits.replaceChildren(...nodes);
    this.parts.visits.hidden = nodes.length === 0;
  }

  visitNotice(visit, sentence = null) {
    const team = this.teams.find(item => item.groupId === Number(visit.groupId));
    return HelpLineVisit.notice(visit, { words: this.words, roomHref: this.href(team?.url), time: this.time(visit.expiresAt), sentence });
  }

  async visit(ticket, button) {
    try {
      const { visit, sentence } = await HelpLineVisit.open({ api: this.api, ticket, button, words: this.words, motion: this.motion });
      const notice = this.visitNotice(visit, sentence);
      this.showVisits(notice);
      this.queue = { ...this.queue, teams: (this.queue?.teams ?? []).filter(item => item.ticket !== ticket.ticket) };
      // The Visit button leaves with its row, so focus goes to the next step first: Open team room, which
      // is read with the sentence it is described by.
      notice.querySelector('a')?.focus?.();
      const row = button.closest('li');
      if (row) await this.leave(row);
    } catch (error) {
      if (this.motion?.Feedback?.failed) this.motion.Feedback.failed(button, { message: error.message });
      else this.showVisits(this.problem(error.message));
    }
  }

  // A visited ticket leaves the board: the kit fades it and takes it out (a row only marked leaving would
  // keep its place as a gap). When it was the last, the line says none of the teams is waiting.
  async leave(row) {
    const board = row.parentNode;
    const leave = this.motion?.Motion?.leave;
    if (leave) await leave.call(this.motion.Motion, row);
    else row.remove();
    if (board && board.parentNode === this.parts.line && !board.children.length) {
      this.parts.line.replaceChildren(HelpDeskDom.el('p', 'ocs__text', { text: this.words.line_empty }));
    }
  }

  hours(hours) {
    const stack = HelpDeskDom.el('div', 'ocs__stack');
    if (!hours?.totals) {
      stack.append(HelpDeskDom.el('p', 'ocs__text', { text: this.words.hours_unavailable }));
    } else {
      stack.append(HelpDeskDom.readout([
        [this.words.hours_approved, HelpLine.fill(this.words.minutes, { minutes: hours.totals.monthApprovedMinutes ?? 0 })],
        [this.words.hours_pending, HelpLine.fill(this.words.minutes, { minutes: hours.totals.pendingMinutes ?? 0 })],
      ], 'ocs__readout ocs__readout--large'));
    }
    const links = HelpDeskDom.el('p', 'ocs__links');
    links.append(HelpDeskDom.link(this.words.hours_link, `${this.baseurl}/calls/mentor-hours/`, 'ocs__btn small', { icon: 'fa-clock' }));
    stack.append(links);
    return stack;
  }

  watch() {
    const Poller = this.motion?.Poller;
    if (!Poller) return;
    this.poller = new Poller(async () => {
      const [queue, live] = await Promise.allSettled([this.api.helpLine(''), this.api.liveCalls()]);
      if (queue.status === 'fulfilled') {
        this.queue = queue.value;
        this.queueReason = '';
      }
      if (live.status === 'fulfilled' && Array.isArray(live.value)) this.live = live.value;
      this.drawTeams();
      this.drawLine();
    }, { intervalMs: MentorLounge.POLL_MS, jitterMs: 3_000 });
    this.poller.start();
    globalThis.addEventListener?.('pagehide', () => this.stop(), { once: true });
  }

  stop() {
    this.poller?.stop();
    this.parts.radar?.destroy();
  }

  notice(text, action = null) {
    const stack = HelpDeskDom.el('div', 'ocs__stack');
    stack.append(HelpDeskDom.el('p', 'ocs__text', { text }));
    if (action) {
      const links = HelpDeskDom.el('p', 'ocs__links');
      links.append(action);
      stack.append(links);
    }
    return stack;
  }

  problem(text) {
    const banner = HelpDeskDom.el('div', 'ocs__banner ocs__banner--warn', { attrs: { role: 'alert' } });
    banner.append(HelpDeskDom.el('p', 'ocs__banner-text', { text }));
    return banner;
  }

  failure() {
    const banner = HelpDeskDom.el('div', 'ocs__banner ocs__banner--bad', { attrs: { role: 'alert' } });
    const retry = HelpDeskDom.button(this.words.retry, 'ocs__btn small ocs__banner-action', { icon: 'fa-rotate-right' });
    retry.addEventListener('click', () => this.load());
    banner.append(HelpDeskDom.el('p', 'ocs__banner-text', { text: this.words.error }), retry);
    return banner;
  }

  href(url) {
    if (typeof url !== 'string' || !url.startsWith('/')) return `${this.baseurl}/capstone/`;
    return url.startsWith(`${this.baseurl}/`) && this.baseurl ? url : `${this.baseurl}${url}`;
  }

  time(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat(this.locale, { hour: 'numeric', minute: '2-digit' }).format(date);
  }
}
