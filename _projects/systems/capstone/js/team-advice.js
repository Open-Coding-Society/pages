// The team room's Advice section: what the team's mentor advised, each with the commits that answer it
// ("Split the login form → 3 commits"). A mentor who opted in logs advice; the team's students check
// commits (a commit citing "advice #12" links itself, within GitHub's hourly limit, docs/advice-receipts.md
// in Spring) and link a github.com commit by hand. The team's repo is set in one place, the Repo tab
// (js/team-repo.js): Advice says where commits come from and links there, and reads the team again when
// the Repo tab saves a repo. Text goes in as text, and only https://github.com/ links are ever made.
import { AdviceApi } from './advice-api.js';
import { TeamChatAccess } from './team-chat-access.js';
import { TeamRepo } from './team-repo.js';

const GITHUB = 'https://github.com/';

function make(tag, className = '', text = null, attrs = {}) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== null && text !== undefined) element.textContent = String(text);
  Object.entries(attrs).forEach(([name, value]) => element.setAttribute(name, String(value)));
  return element;
}

/** The Advice section: TeamRoomAdvice.mount(slot, context) -> { update, destroy }. */
export class TeamRoomAdvice {
  static mount(slot, context) {
    const section = new TeamRoomAdvice(slot, context);
    section.load();
    return section;
  }

  static fill(template, values = {}) {
    return String(template ?? '').replace(/\{(\w+)\}/g, (whole, key) => (key in values ? String(values[key]) : whole));
  }

  /** A receipt's link, only when it is a github.com address; anything else stays plain text. */
  static commitHref(url) {
    return typeof url === 'string' && url.startsWith(GITHUB) ? url : null;
  }

  constructor(slot, context) {
    this.slot = slot;
    this.context = context;
    this.texts = context.texts ?? {};
    this.group = context.group;
    this.viewer = context.viewer;
    this.motion = context.motion ?? null;
    this.locale = context.locale;
    this.api = new AdviceApi({ javaURI: context.api?.javaURI, fetchOptions: context.api?.fetchOptions, fetch: context.api?.fetch });
    this.mentor = TeamChatAccess.isMentor(this.viewer);
    this.staff = TeamChatAccess.isStaff(this.viewer);
    this.data = null;
    this.parts = {};
    // The Repo tab saved a repo for this team: commits now come from it.
    this.onRepo = event => {
      if (Number(event?.detail?.groupId) === Number(this.group.id)) this.load();
    };
    globalThis.window?.addEventListener?.(TeamRepo.EVENT, this.onRepo);
  }

  update() {}

  destroy() {
    globalThis.window?.removeEventListener?.(TeamRepo.EVENT, this.onRepo);
    this.slot.replaceChildren();
  }

  async load() {
    if (!this.data) this.slot.replaceChildren(make('p', 'ocs__text', this.texts.loading, { role: 'status' }));
    try {
      this.data = await this.api.read(this.group.id);
    } catch (error) {
      if (error?.reason === 'NOT_ON_THE_TEAM' || error?.status === 401 || error?.status === 404) {
        this.context.hide?.(true);
        return;
      }
      if (!this.data) {
        this.slot.replaceChildren(this.banner(this.texts.error, 'bad', () => this.load()));
        return;
      }
    }
    this.draw();
  }

  draw() {
    // The room's band titles the section ("Advice"), as it does every section; a phone's tab names it.
    // Its parts sit further apart than a title and its fields, so each title reads with what it names.
    const stack = make('div', 'ocs__stack ocs__stack--wide');
    // What went wrong with the last action, which takes no room while there is nothing to say. It appears
    // as it is said, so what it says is an alert (a region that appears with its text isn't heard as a status).
    // A plain div: a grammar class that sets display (ocs__stack) would beat the hidden attribute.
    this.parts.notice = make('div', '', null, { 'data-advice-notice': '' });
    this.parts.notice.hidden = true;
    stack.append(this.parts.notice);
    if (this.mentor) stack.append(this.mentorTools());
    stack.append(this.repoTools());
    const advice = Array.isArray(this.data?.advice) ? this.data.advice : [];
    if (advice.length) {
      const list = make('ol', 'ocs__tree ocs__tree--timeline', null, { 'aria-label': this.texts.title });
      list.append(...advice.map(item => this.adviceItem(item)));
      // How to cite advice sits right under the receipts it makes, as one part of the section.
      const receipts = make('div');
      receipts.append(list, make('p', 'ocs__text', TeamRoomAdvice.fill(this.texts.cite_hint, { id: advice[0].id })));
      stack.append(receipts);
      if (!this.mentor) stack.append(this.linkTools(advice));
    } else {
      stack.append(make('p', 'ocs__text', this.texts.empty));
    }
    this.slot.replaceChildren(stack);
  }

  adviceItem(advice) {
    const receipts = Array.isArray(advice.receipts) ? advice.receipts : [];
    const item = make('li', 'ocs__tree-item', null, { 'data-advice': advice.id });
    const key = receipts.length === 0 ? 'item_none' : receipts.length === 1 ? 'item_one' : 'item';
    const icon = make('i', 'fas fa-lightbulb', null, { 'aria-hidden': 'true' });
    const title = make('div');
    title.append(icon, ' ', make('strong', '', TeamRoomAdvice.fill(this.texts[key], { text: advice.text, count: receipts.length })));
    const meta = make('div');
    meta.append(make('small', '', TeamRoomAdvice.fill(this.texts.meta, { id: advice.id, mentor: advice.mentor?.name ?? '', date: this.date(advice.createdAt) })));
    item.append(title, meta);
    if (receipts.length) {
      // The commits that answer it, in the order they came: a timeline, which draws no list numbers.
      const commits = make('ol', 'ocs__tree ocs__tree--timeline');
      receipts.forEach(receipt => {
        const row = make('li', 'ocs__tree-item');
        const sha = String(receipt.sha ?? '').slice(0, 7);
        const label = receipt.message ? `${receipt.message}` : sha;
        const href = TeamRoomAdvice.commitHref(receipt.url);
        row.append(make('i', 'fas fa-code-commit', null, { 'aria-hidden': 'true' }), ' ',
          href ? make('a', '', label, { href, rel: 'noopener noreferrer', target: '_blank' }) : make('b', '', label), ` · ${sha}`);
        commits.append(row);
      });
      item.append(commits);
    }
    return item;
  }

  mentorTools() {
    const tools = make('div', 'ocs__stack');
    if (!this.data?.optedIn) {
      const on = this.button(this.texts.opt_in, 'ocs__btn small accent', 'fa-toggle-off', 'opt-in');
      on.setAttribute('aria-pressed', 'false');
      on.addEventListener('click', () => this.setOptIn(true, on));
      tools.append(make('p', 'ocs__text', this.texts.opt_in_hint), this.links(on));
      return tools;
    }
    const box = make('textarea', 'ocs__input', null, { id: 'team-advice-text', rows: '2', maxlength: '300', 'data-field': 'advice', 'aria-describedby': 'team-advice-hint' });
    const log = this.button(this.texts.log, 'ocs__btn small accent fill', 'fa-lightbulb', 'log');
    log.addEventListener('click', () => this.logAdvice(box, log));
    const off = this.button(this.texts.opt_out, 'ocs__btn small', 'fa-toggle-on', 'opt-out');
    off.setAttribute('aria-pressed', 'true');
    off.addEventListener('click', () => this.setOptIn(false, off));
    tools.append(this.field(this.texts.advice_label, box, 'team-advice-hint', this.texts.advice_hint), this.links(log, off));
    return tools;
  }

  // Where commits come from, and a link to the Repo tab, the one place the team sets its repo.
  repoTools() {
    const tools = make('div', 'ocs__stack');
    const actions = [];
    if (this.data?.repo) {
      const refresh = this.button(this.texts.refresh, 'ocs__btn small', 'fa-rotate', 'refresh');
      refresh.addEventListener('click', () => this.refresh(refresh));
      tools.append(make('p', 'ocs__text', TeamRoomAdvice.fill(this.texts.repo_is, { repo: this.data.repo })));
      actions.push(refresh);
    } else {
      tools.append(make('p', 'ocs__text', this.texts.repo_none));
    }
    if (!this.mentor) {
      const label = this.data?.repo ? this.texts.repo_change : this.texts.repo_set;
      const link = make('a', 'ocs__btn small ocs__btn--icon', null, { href: `#${TeamRepo.TITLE_ID}`, 'data-action': 'repo-tab' });
      link.append(make('i', 'fas fa-code-branch', null, { 'aria-hidden': 'true' }), document.createTextNode(label));
      link.addEventListener('click', event => TeamRepo.open(event));
      actions.push(link);
    }
    if (actions.length) tools.append(this.links(...actions));
    return tools;
  }

  linkTools(advice) {
    const tools = make('div', 'ocs__stack');
    // The title and its fields share a plain block, where the title's and the split's margins fold into one gap.
    const titled = make('div');
    const pick = make('select', 'ocs__input', null, { id: 'team-advice-pick', 'data-field': 'pick' });
    advice.forEach(item => {
      const option = make('option', '', `#${item.id} ${item.text}`);
      option.value = String(item.id);
      pick.append(option);
    });
    pick.value = String(advice[0].id);
    const url = make('input', 'ocs__input', null, { id: 'team-advice-url', type: 'url', inputmode: 'url', autocomplete: 'off', 'data-field': 'url', 'aria-describedby': 'team-advice-url-hint' });
    const link = this.button(this.texts.link, 'ocs__btn small accent', 'fa-link', 'link');
    link.addEventListener('click', () => this.linkCommit(pick, url, link));
    // The advice and the link side by side (one column at 768px and below), under their title.
    const fields = make('div', 'ocs__split');
    fields.append(this.field(this.texts.link_advice, pick), this.field(this.texts.link_url, url, 'team-advice-url-hint', this.texts.link_hint));
    titled.append(make('h4', 'ocs__section-title', this.texts.link_label), fields);
    tools.append(titled, this.links(link));
    return tools;
  }

  async setOptIn(on, button) {
    await this.run(button, null, async () => {
      await this.api.optIn(on);
      this.data = { ...this.data, optedIn: on };
      this.draw();
    });
  }

  async logAdvice(box, button) {
    const text = box.value.trim();
    if (!text || text.length > 300) {
      this.say(this.reason('BAD_TEXT'), 'warn');
      box.focus?.();
      return;
    }
    await this.run(button, this.texts.logging, async () => {
      const saved = await this.api.add(this.group.id, text);
      box.value = '';
      this.data = { ...this.data, advice: [saved, ...(this.data?.advice ?? [])] };
      this.draw();
    });
  }

  async refresh(button) {
    await this.run(button, this.texts.refreshing, async () => {
      await this.api.refresh(this.group.id);
      await this.load();
    });
  }

  async linkCommit(pick, url, button) {
    await this.run(button, this.texts.linking, async () => {
      const updated = await this.api.receipt(Number(pick.value), url.value.trim());
      url.value = '';
      this.data = { ...this.data, advice: (this.data?.advice ?? []).map(item => (item.id === updated?.id ? updated : item)) };
      this.draw();
    });
  }

  // Runs one request with the button's pending state; a refusal is said in words above the list.
  async run(button, pendingLabel, work) {
    const restore = pendingLabel ? this.motion?.Feedback?.pending?.(button, pendingLabel) ?? null : null;
    button.disabled = true;
    try {
      await work();
      restore?.();
    } catch (error) {
      restore?.();
      button.disabled = false;
      this.say(this.problem(error), 'warn');
    }
  }

  problem(error) {
    if (error?.reason === 'GITHUB_LIMIT') {
      return TeamRoomAdvice.fill(this.texts.rate_limited, { minutes: Math.max(1, Math.ceil((Number(error.retryAfter) || 60) / 60)) });
    }
    if (error?.reason === 'GITHUB_UNREACHABLE' || error?.reason === 'NETWORK') return this.texts.unreachable;
    return this.reason(error?.reason);
  }

  reason(code) {
    return (code && this.texts.reasons?.[code]) || this.texts.error;
  }

  say(text, tone) {
    if (!this.parts.notice) return;
    this.parts.notice.replaceChildren(this.banner(text, tone, null, true));
    this.parts.notice.hidden = false;
  }

  banner(text, tone, retry = null, alert = tone === 'bad') {
    const banner = make('div', `ocs__banner ocs__banner--${tone}`, null, alert ? { role: 'alert' } : {});
    banner.append(make('p', 'ocs__banner-text', text));
    if (retry) {
      const again = this.button(this.texts.retry, 'ocs__btn small ocs__banner-action', 'fa-rotate-right', 'retry');
      again.addEventListener('click', retry);
      banner.append(again);
    }
    return banner;
  }

  button(label, className, icon, action) {
    const button = make('button', `${className} ocs__btn--icon`, null, { type: 'button', 'data-action': action });
    button.append(make('i', `fas ${icon}`, null, { 'aria-hidden': 'true' }), document.createTextNode(label));
    return button;
  }

  links(...children) {
    const row = make('p', 'ocs__links');
    row.append(...children);
    return row;
  }

  field(label, control, hintId = null, hint = null) {
    const field = make('div', 'ocs__field');
    field.append(make('label', 'ocs__label', label, { for: control.getAttribute('id') }), control);
    if (hint) field.append(make('small', '', hint, { id: hintId }));
    return field;
  }

  date(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat(this.locale, { month: 'short', day: 'numeric' }).format(date);
  }
}
