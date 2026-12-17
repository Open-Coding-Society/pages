import { AndonApi } from './team-pulse.js';
import { TeamTimeline } from './team-timeline.js';

// The Team Room's capsule (data/team_room_sections/capsule.yml): what a returning visitor missed,
// as counts after the timeline's "5 new since Tuesday" line, in the span the timeline puts there
// (placement timeline-header): ": 2 calls (54 min), minutes from the mentor hour, 3 new questions,
// and the light went yellow". It counts the records the room already read that are newer than the
// last visit, plus the team's light when it was set since then (GET /api/andon?group=, read once,
// only where calls are on). No AI, no extra chat read. Each count links to its first record in
// Messages; the light is words, as it is no chat record.
//
// It hides on a first visit (the timeline says "12 new" and everything is new), while the records
// load, and when nothing is new. The timeline's Got it moves the room's seen time; the capsule
// takes that as Got it too, and keeps the light it showed seen under the same key
// (ocs-seen:group:<id>) so the next visit doesn't bring it back.

const LIGHT_WORDS = { GREEN: 'light_go', YELLOW: 'light_soon', RED: 'light_stop' };

const fill = (template, values) => String(template ?? '').replace(/\{(\w+)\}/g, (slot, name) => (Object.hasOwn(values, name) ? String(values[name]) : slot));

const later = (a, b) => {
  if (!a) return b ?? null;
  if (!b) return a;
  return a > b ? a : b;
};

/** TeamCapsule.mount(slot, context) → { update(state), destroy() } */
export class TeamCapsule {
  #slot;
  #context;
  #baseline; // the seen time of the first update; a later one is the timeline's Got it
  #seen = null;
  #light = null; // { color, setAt } for today, or null
  #lightSeen = null; // the newest light time already shown and cleared with Got it
  #shownLight = null;
  #records = null;
  #destroyed = false;

  constructor(slot, context) {
    this.#slot = slot;
    this.#context = context;
  }

  static mount(slot, context) {
    const capsule = new TeamCapsule(slot, context);
    capsule.#start();
    return capsule;
  }

  /**
   * The counts a returning visitor reads, in order: [{ text, entry }] (entry is the record a count
   * links to, null for the light). Pure: the records since the visit, the light and the words.
   */
  static counts(records, seen, { light = null, lightSeen = null, words = {}, RecordMarkers } = {}) {
    const fresh = records.since(seen);
    const kind = name => fresh.filter(entry => entry.record.kind === name);
    const items = [];
    const add = (list, one, many, values = {}) => {
      if (!list.length) return;
      const text = list.length === 1 ? fill(words[one], { count: 1, ...values }) : fill(words[many], { count: list.length, ...values });
      items.push({ text, entry: list[0] });
    };
    const calls = kind('call:ended');
    const totalMs = calls.reduce((sum, entry) => sum + Math.max(0, entry.record.call.endedAt - entry.record.call.startedAt), 0);
    add(calls, 'calls_one', 'calls_many', { length: RecordMarkers.duration(new Date(0), new Date(totalMs)) });
    const ended = records.entries.filter(entry => entry.record.kind === 'call:ended');
    const minutes = kind('minutes');
    const forMentorHour = entry => ended.some(call => call.record.call.purpose === 'board' && records.minutesFor(call)?.key === entry.key);
    add(minutes.filter(forMentorHour), 'minutes_mentor', 'minutes_mentors');
    add(minutes.filter(entry => !forMentorHour(entry)), 'minutes_one', 'minutes_many');
    add(kind('agenda'), 'agenda_one', 'agenda_many');
    add(kind('ask'), 'asks_one', 'asks_many');
    add(kind('ask:answered'), 'answers_one', 'answers_many');
    add(kind('reflection'), 'reflections_one', 'reflections_many');
    const handoffs = kind('handoff');
    if (handoffs.length) items.push({ text: words.handoff ?? '', entry: handoffs[0] });
    if (TeamCapsule.lightIsNews(light, seen, lightSeen)) items.push({ text: words[LIGHT_WORDS[light.color]] ?? '', entry: null });
    return items.filter(item => item.text);
  }

  /** Whether the team's light was set since the visit and not cleared with Got it since. */
  static lightIsNews(light, seen, lightSeen) {
    if (!light || !Object.hasOwn(LIGHT_WORDS, light.color) || !(light.setAt instanceof Date)) return false;
    return (!seen || light.setAt > seen) && (!lightSeen || light.setAt > lightSeen);
  }

  update(state = {}) {
    const seen = state.seen instanceof Date && !Number.isNaN(state.seen.getTime()) ? state.seen : null;
    if (this.#baseline === undefined) {
      this.#baseline = seen;
    } else if (seen && (!this.#baseline || seen > this.#baseline)) {
      this.#baseline = seen;
      this.#gotIt();
    }
    this.#seen = seen;
    this.#records = state.records && typeof state.records === 'object' ? state.records : null;
    this.#draw();
  }

  destroy() {
    this.#destroyed = true;
    this.#slot.replaceChildren();
  }

  #start() {
    this.#context.hide?.(true);
    if (this.#context.callLink) this.#readLight();
  }

  async #readLight() {
    const { api, group } = this.#context;
    const answer = await AndonApi.read(api, { group: group.id });
    if (this.#destroyed || !answer.ok) return;
    const team = (Array.isArray(answer.data?.teams) ? answer.data.teams : []).find(item => String(item?.groupId) === String(group.id));
    const setAt = team?.setAt ? new Date(team.setAt) : null;
    this.#light = team?.color && setAt && !Number.isNaN(setAt.getTime()) ? { color: team.color, setAt } : null;
    const wasShowing = !this.#slot.hidden;
    this.#draw();
    // A light that is the only news arrives after the timeline drew no header line; ask the room
    // to tell its sections again so the line appears with it.
    if (!wasShowing && !this.#slot.hidden && !this.#slot.parentNode) this.#context.refresh?.();
  }

  // Got it covers the light it showed: keep its time under the timeline's key, which the timeline
  // only ever moves forward, so the next visit counts from after it.
  #gotIt() {
    if (!this.#shownLight) return;
    this.#lightSeen = later(this.#lightSeen, this.#shownLight.setAt);
    const { storage, group } = this.#context;
    try {
      const kept = TeamTimeline.seen(storage, group.id);
      if (!kept || this.#shownLight.setAt > kept) storage.setItem(TeamTimeline.seenKey(group.id), this.#shownLight.setAt.toISOString());
    } catch (error) {
      console.warn('Team room: the light you cleared could not be saved, so it may show as new again', error);
    }
  }

  #draw() {
    const { texts, RecordMarkers, locale, baseurl = '', group } = this.#context;
    const records = this.#records;
    if (!records || !this.#seen) {
      this.#show(null);
      return;
    }
    const items = TeamCapsule.counts(records, this.#seen, { light: this.#light, lightSeen: this.#lightSeen, words: texts, RecordMarkers });
    this.#shownLight = items.some(item => !item.entry) ? this.#light : null;
    if (!items.length) {
      this.#show(null);
      return;
    }
    // The timeline's own count leads the line whenever a record is new; otherwise the capsule starts it.
    const timelineCounts = records.since(this.#seen).some(entry => RecordMarkers.describe(entry.record));
    const nodes = [];
    const parts = new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).formatToParts(items.map(item => item.text));
    let index = 0;
    parts.forEach(part => {
      if (part.type !== 'element') {
        nodes.push(document.createTextNode(part.value));
        return;
      }
      const item = items[index++];
      let text = part.value;
      if (!timelineCounts && index === 1) text = text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
      if (!item.entry?.id) {
        nodes.push(document.createTextNode(text));
        return;
      }
      const link = document.createElement('a');
      link.setAttribute('href', `${baseurl}/dm?group=${encodeURIComponent(group.id)}&message=${encodeURIComponent(item.entry.id)}`);
      link.textContent = text;
      nodes.push(link);
    });
    if (timelineCounts) nodes.unshift(document.createTextNode(texts.lead ?? ''));
    this.#show(nodes);
  }

  #show(nodes) {
    if (!nodes) {
      this.#slot.replaceChildren();
      this.#context.hide?.(true);
      return;
    }
    this.#slot.replaceChildren(...nodes);
    this.#context.hide?.(false);
  }
}
