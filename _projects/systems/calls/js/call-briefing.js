// Mentor Hour's lobby briefing (data/call_panels/briefing.yml): while you wait to join a capstone
// team's board call, what the team left off with, from its own chat (CallChatReader): the last
// call, its newest minutes and the questions still open for the mentor. Then, from the room and
// who you are, whether the mentor can come in yet. The reads never hold up Join, and everything
// the team wrote goes in as text.
import { CallChatReader } from './call-chat-reader.js';
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';
import { CallRegistry } from './call-registry.js';

// Spring's calls.policy.supervisor-roles: the people everyone else waits for.
const SUPERVISOR_ROLES = Object.freeze(['ROLE_TEACHER', 'ROLE_ADMIN']);
const SKELETON_ROWS = 3;
const roleNames = (person) => (Array.isArray(person?.roles) ? person.roles : []).map((role) => (typeof role === 'string' ? role : role?.name)).filter(Boolean);

/** CallBriefing.mount(slot, context) gives { update(), destroy() } (README.md, "Call panels"). */
export class CallBriefing {
  static mount(slot, context) {
    const panel = new CallBriefing(context);
    slot.appendChild(panel.box);
    panel.start();
    return { update() {}, destroy: () => panel.destroy() };
  }

  constructor({ api, room, text = {}, records = null, warn = (message, error) => console.warn(message, error) }) {
    this.api = api;
    this.room = room;
    this.words = text;
    this.records = records;
    this.warn = warn;
    this.destroyed = false;
    this.wait = null;
    this.box = CallDom.el('div', 'ocs__callout', { attrs: { 'data-call': 'briefing', 'aria-busy': 'true' } });
    // One stack spaces the title, the records and the wait line.
    this.stack = CallDom.el('div', 'ocs__stack');
    this.stack.appendChild(CallDom.el('h4', 'ocs__section-title', { text: this.words.title }));
    // Three flat rows, apart like the records' rows, while the chat loads (shown only past 150ms).
    this.loading = CallDom.el('div', 'ocs__stack', { attrs: { 'aria-hidden': 'true' } });
    for (let row = 0; row < SKELETON_ROWS; row += 1) this.loading.appendChild(CallDom.el('i', 'ocs__skeleton'));
    this.stack.appendChild(this.loading);
    this.box.appendChild(this.stack);
    this.body = null;
  }

  start() {
    this.load();
    Promise.allSettled([this.api.get(this.room.id), this.api.me()]).then(([view, me]) => {
      if (this.destroyed || view.status !== 'fulfilled' || me.status !== 'fulfilled') return;
      this.drawWait(CallBriefing.waitWords(roleNames(me.value), view.value?.supervisorPresent === true, this.words));
    });
  }

  destroy() {
    this.destroyed = true;
  }

  // The briefing, or null when the chat can't be read (Spring refused, or the page didn't hand in
  // Messages' RecordMarkers).
  async readChat() {
    const RecordMarkers = this.records?.RecordMarkers;
    if (typeof RecordMarkers?.parse !== 'function') {
      this.warn('Calls: the page handed in no RecordMarkers (context.records), so the briefing can\'t read the team chat');
      return null;
    }
    try {
      return await CallChatReader.read(this.api, { groupId: Number(this.room.contextKey), RecordMarkers });
    } catch (error) {
      this.warn('Calls: the briefing couldn\'t read the team chat', error);
      return null;
    }
  }

  // Reads the chat (again, after Try again) with the rows standing in for the records.
  load() {
    this.body?.remove();
    this.body = null;
    this.box.setAttribute('aria-busy', 'true');
    this.stack.insertBefore(this.loading, this.wait);
    this.readChat().then((briefing) => { if (!this.destroyed) this.drawRecords(briefing); });
  }

  drawRecords(briefing) {
    this.loading.remove();
    this.box.removeAttribute('aria-busy');
    // The records rise in where the rows were (ocs__enter), above the wait line.
    const body = CallDom.el('div', 'ocs__stack ocs__enter');
    this.body = body;
    if (!briefing) {
      body.appendChild(CallDom.el('p', 'ocs__text', { text: this.words.chat_failed }));
      // Spring or the network failed: reading again may work. A page with no RecordMarkers can't.
      if (typeof this.records?.RecordMarkers?.parse === 'function') {
        const retry = CallDom.button(this.words.try_again, 'ocs__btn small', { hook: 'briefing-retry' });
        retry.addEventListener('click', () => this.load());
        const actions = CallDom.el('p', 'ocs__links');
        actions.appendChild(retry);
        body.appendChild(actions);
      }
    } else {
      if (briefing.lastCall) body.appendChild(this.lastCall(briefing.lastCall));
      body.append(...this.minutes(briefing.minutes), ...this.asks(briefing.asks));
    }
    this.stack.insertBefore(body, this.wait);
  }

  // When the team last met, how long and how many: the grammar's readout.
  lastCall({ startedAt, endedAt, count }) {
    const RecordMarkers = this.records.RecordMarkers;
    const readout = CallDom.el('dl', 'ocs__readout', { attrs: { 'data-call': 'briefing-last-call' } });
    [[this.words.last_call, CallBriefing.day(endedAt)], [this.words.length, RecordMarkers.duration(startedAt, endedAt)], [this.words.people, String(count)]]
      .forEach(([term, value]) => {
        const item = CallDom.el('div', 'ocs__readout-item');
        item.append(CallDom.el('dt', '', { text: term }), CallDom.el('dd', '', { text: value }));
        readout.appendChild(item);
      });
    return readout;
  }

  // The newest minutes as Messages draws them: one line each, its label in strong.
  minutes(minutes) {
    if (!minutes) {
      return [CallBriefing.group(CallDom.el('h4', 'ocs__section-title', { text: this.words.minutes_title }), CallDom.el('p', 'ocs__text', { text: this.words.no_minutes }))];
    }
    const list = CallDom.el('ol', 'ocs__tree ocs__tree--timeline', { attrs: { 'data-call': 'briefing-minutes' } });
    minutes.lines.forEach(({ label, text }) => {
      const item = CallDom.el('li', 'ocs__tree-item');
      if (label) item.append(CallDom.el('strong', '', { text: label }), document.createTextNode(`: ${text}`));
      else item.textContent = text;
      list.appendChild(item);
    });
    return [CallBriefing.group(CallDom.el('h4', 'ocs__section-title', { text: CallModel.format(this.words.minutes_from, { date: CallBriefing.day(minutes.at) }) }), list)];
  }

  // The questions still waiting for the mentor, oldest first, each with who asked it.
  asks(asks) {
    const heading = CallDom.el('h4', 'ocs__section-title', { text: this.words.asks_title });
    if (!asks.length) return [CallBriefing.group(heading, CallDom.el('p', 'ocs__text', { text: this.words.no_asks }))];
    heading.append(document.createTextNode(' '), CallDom.pill(String(asks.length), 'neutral'));
    const list = CallDom.el('ul', 'ocs__tree ocs__tree--timeline', { attrs: { 'data-call': 'briefing-asks' } });
    asks.forEach((ask) => {
      const item = CallDom.el('li', 'ocs__tree-item');
      item.append(document.createTextNode(`${ask.text} `), CallDom.el('em', '', { text: ask.author }));
      list.appendChild(item);
    });
    return [CallBriefing.group(heading, list)];
  }

  drawWait(words) {
    if (!words) return;
    this.wait = CallDom.el('p', 'ocs__text', { text: words, attrs: { role: 'status', 'data-call': 'briefing-wait' } });
    this.stack.appendChild(this.wait);
  }

  /** A heading and what it heads, kept together so the stack's gap falls between groups. */
  static group(heading, content) {
    const group = CallDom.el('div');
    group.append(heading, content);
    return group;
  }

  /**
   * What the lobby says about the mentor: a mentor or a guest waits for a teacher (spring-kit's
   * rules hold them in the lobby), the team is told why the mentor isn't in, a teacher hears
   * nothing, and once a teacher is in nobody waits.
   */
  static waitWords(roles, supervisorPresent, words) {
    if (supervisorPresent || roles.some((role) => SUPERVISOR_ROLES.includes(role))) return null;
    const waits = CallRegistry.inAudience('mentors', { roles }) || !CallRegistry.inAudience('members', { roles });
    return waits ? words.mentor_waits : words.team_waits;
  }

  /** "Dec 9", in the reader's own time zone. */
  static day(date, timeZone = undefined) {
    return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone }).format(date);
  }
}
