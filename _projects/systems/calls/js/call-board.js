// Board in the room (data/call_panels/board.yml, docs/code-together.md). The team's board comes from Capstone's
// /capstone/teams.json (the entry whose group is this call's group, when it names a board) or from a pasted link,
// and Kanban's own module draws it (createKanbanSection, mountKanbanBoard; unmounted when the call ends). Kanban
// reads GitHub from the browser, and a school's network gets 60 requests an hour without a token, so the team's
// board waits for a click (Open the team's board), like the UI Builder's board block: joining a call asks nothing. The page
// loads that module from the site (assets/js/kanban-board.js) at run time, since a calls module never imports
// another folder; its template comes from {% include ocs_kanban_board.html template=true %} on the call page.
// Everyone in the call reads the board here; the presenter on stage or a moderator puts it on the TV: Show on the
// TV posts what the board shows, as column names, counts and card titles only, on the relay's board channel
// (Spring's CallBoards keeps no more, and checks who posts); Take it off the TV posts {stopped: true}.
import { CallDom } from './call-dom.js';
import { CallState } from './call-state.js';
import { StageModel } from './stage-model.js';

/** CallBoard.mount(slot, context) -> {update(state), destroy()}. */
export class CallBoard {
  static mount(slot, context) {
    return new CallBoard(slot, context);
  }

  /** What a drawn board shows: {name, count, titles} per column, read from Kanban's own markup, no people. */
  static summaryOf(section) {
    return [...section.querySelectorAll('.ocs__kanban-column')].map((column) => {
      const heading = column.firstChild;
      const name = heading?.querySelector?.('strong')?.textContent?.trim() ?? '';
      const count = Number.parseInt(heading?.querySelector?.('.ocs__status-pill')?.textContent ?? '', 10);
      const titles = [...column.querySelectorAll('.ocs__kanban-item')].map((card) => card.querySelector('.ocs__kanban-name')?.textContent?.trim() ?? '').filter(Boolean);
      return { name, count: Number.isFinite(count) ? count : titles.length, titles };
    }).filter((column) => column.name);
  }

  constructor(slot, context) {
    this.slot = slot;
    this.context = context;
    this.words = context.text ?? {};
    this.room = context.room ?? {};
    this.board = null; // {url, title}
    this.team = null; // {url, title}: the capstone page's board, offered until someone opens it
    this.section = null;
    this.handle = null;
    this.onTv = null;
    this.message = '';
    this.body = CallDom.el('div', 'ocs__stack');
    const header = CallDom.el('div', 'ocs__card-header');
    header.appendChild(CallDom.el('h3', 'ocs__section-title', { text: this.words.title }));
    slot.replaceChildren(header, this.body);
    this.draw();
    this.teamBoard();
  }

  update(state) {
    const onTv = CallState.sectionOf(state, 'board');
    const presenter = StageModel.onNow(CallState.sectionOf(state, 'stage'))?.identity ?? null;
    // Every room change reaches every panel: only the TV's board or who is on stage redraws this one.
    const seen = JSON.stringify([onTv, presenter]);
    if (seen === this.seen) return;
    this.seen = seen;
    this.onTv = onTv;
    this.presenter = presenter;
    this.draw();
  }

  // The TV's header already names the team, so a board named like the call goes without its name (the TV then says
  // its own words for a board).
  tvTitle() {
    const title = this.board?.title || this.words.title || '';
    const same = (text) => String(text ?? '').trim().toLowerCase();
    return same(title) && same(title) === same(this.room.title) ? '' : title;
  }

  get mayShow() {
    return Boolean(this.room.canModerate || (this.presenter && this.presenter === this.context.self?.identity));
  }

  kanban() {
    if (this.context.kanban) return Promise.resolve(this.context.kanban);
    const base = String(this.context.baseurl ?? '').replace(/\/+$/, '');
    return (this.context.importModule ?? ((url) => import(url)))(`${base}/assets/js/kanban-board.js`);
  }

  // The capstone page's board for this call's group, when Capstone is built and names one: offered, not opened.
  async teamBoard() {
    const address = this.context.links?.teams;
    if (!address || typeof this.context.siteFetch !== 'function') return;
    try {
      const answer = await this.context.siteFetch(address);
      const teams = answer?.ok ? await answer.json() : [];
      const team = (Array.isArray(teams) ? teams : []).find((entry) => entry?.group === this.room.title && typeof entry.board === 'string');
      if (!team) return;
      this.team = { url: team.board, title: team.title };
      if (!this.board) this.draw();
    } catch (error) {
      console.warn('Calls: the team list could not be read for the board', error);
    }
  }

  async open(url, title = '') {
    const kanban = await this.kanban();
    const ref = kanban.parseBoardUrl(String(url ?? '').trim());
    this.message = '';
    if (!ref) this.message = this.words.not_board ?? '';
    else if (ref.personal) this.message = this.words.personal ?? '';
    else {
      this.close();
      try {
        this.section = kanban.createKanbanSection({ url: String(url).trim(), title }, this.slot.ownerDocument ?? document);
        this.board = { url: String(url).trim(), title };
        this.draw();
        this.handle = kanban.mountKanbanBoard(this.section);
        return;
      } catch (error) {
        console.warn('Calls: the board could not be drawn', error);
        this.board = { url: String(url).trim(), title, broken: true };
      }
    }
    this.draw();
  }

  close() {
    this.handle?.unmount?.();
    this.handle = null;
    this.section?.remove();
    this.section = null;
    this.board = null;
  }

  async send(payload) {
    try {
      this.message = '';
      await this.context.relay.send('board', payload);
    } catch (error) {
      this.message = this.context.reasonWords?.(error?.reason) ?? '';
    }
    this.draw();
  }

  draw() {
    const parts = this.board ? this.shown() : this.idle();
    if (this.message) parts.push(CallDom.callout(this.message));
    this.body.replaceChildren(...parts);
  }

  idle() {
    const field = CallDom.el('label', 'ocs__field');
    const box = CallDom.el('input', 'ocs__input', { attrs: { type: 'url', inputmode: 'url', autocomplete: 'off', spellcheck: 'false', 'data-call': 'board-link' } });
    field.append(document.createTextNode(this.words.link_label ?? ''), box);
    const open = CallDom.button(this.words.open, this.team ? 'ocs__btn small' : 'ocs__btn small accent', { hook: 'board-open', icon: 'fa-table-columns' });
    open.addEventListener('click', () => this.open(box.value));
    const parts = [CallDom.el('p', 'ocs__text', { text: this.words.idle })];
    if (this.team) {
      const team = CallDom.button(this.words.open_team, 'ocs__btn small accent', { hook: 'board-team', icon: 'fa-table-columns' });
      team.addEventListener('click', () => this.open(this.team.url, this.team.title));
      parts.push(CallDom.links(team));
    }
    return [...parts, field, CallDom.links(open)];
  }

  shown() {
    const parts = [];
    const links = [];
    if (this.onTv) links.push(CallDom.pill(this.words.on_tv, 'live'));
    if (this.section && this.mayShow) {
      const toggle = this.onTv
        ? CallDom.button(this.words.stop_tv, 'ocs__btn small', { hook: 'board-stop', icon: 'fa-stop' })
        : CallDom.button(this.words.show_tv, 'ocs__btn small accent', { hook: 'board-show', icon: 'fa-tv' });
      toggle.addEventListener('click', () => (this.onTv ? this.send({ stopped: true })
        : this.send({ title: this.tvTitle(), columns: CallBoard.summaryOf(this.section) })));
      links.push(toggle);
    }
    const change = CallDom.button(this.words.change, 'ocs__btn small', { hook: 'board-change' });
    change.addEventListener('click', () => { this.close(); this.draw(); });
    links.push(change);
    parts.push(CallDom.links(...links));
    if (this.section) parts.push(this.section);
    else {
      parts.push(CallDom.callout(this.words.no_template));
      parts.push(CallDom.links(CallDom.el('a', 'ocs__btn small', { text: this.words.open_github, attrs: { href: this.board.url, target: '_blank', rel: 'noopener noreferrer' } })));
    }
    return parts;
  }

  destroy() {
    this.close();
    this.slot.replaceChildren();
  }
}
