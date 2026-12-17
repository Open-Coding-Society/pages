import { TeamLastCall } from './team-last-call.js';

// The Team Room's Now: the team's group call. While it is live (Spring's GET /api/calls/live, or a
// call:started line that just arrived on the team chat's socket) an ocs__banner--live says how long
// it has run and who is in it, with Join; otherwise Call and, when the team has a mentor, Start a
// mentor hour (a board call). Both are CallLink.forGroup links, so they work on either call
// transport; the call page asks Spring who may join. With calls off (the page hands in no CallLink)
// there are no call parts. On a phone, with no call live, Now also carries the Last call readout.

const SHOWN_AVATARS = 4;

function make(tag, className = '', text = null) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== null) element.textContent = text;
  return element;
}

const fill = (template, values) => String(template ?? '').replace(/\{(\w+)\}/g, (slot, name) => (name in values ? String(values[name]) : slot));

/** Initials for an avatar: the first letters of the first and last words, as the call page draws them. */
function initials(name) {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : words[0][0]).toUpperCase();
}

/** Now: TeamNow.mount(slot, context) gives { update(state), destroy() }. */
export class TeamNow {
  #slot;
  #context;
  #banner = null; // the live banner while a call is live: { element, roomId, strong, count, avatars, join }
  #idle = null; // the status and buttons while none is

  constructor(slot, context) {
    // Its own wide stack: on a phone the last call folds in under the buttons as a section of its own.
    this.#slot = make('div', 'ocs__stack ocs__stack--wide');
    slot.appendChild(this.#slot);
    this.#context = context;
  }

  static mount(slot, context) {
    return new TeamNow(slot, context);
  }

  /** Whether the team can hold a mentor hour: Spring's board calls need a mentor in the group. */
  static hasMentor(group) {
    return Array.isArray(group?.members) && group.members.some(member => member?.mentor === true);
  }

  update(state = {}) {
    const { callLink } = this.#context;
    const live = callLink ? state.live : null;
    if (live) this.#showLive(live);
    else this.#showIdle(callLink ? state.live : null);
    const folded = this.#fold(state, Boolean(live));
    this.#context.hide(!callLink && !folded);
  }

  destroy() {
    this.#slot.replaceChildren();
    this.#banner = null;
    this.#idle = null;
  }

  // The banner, made once per call so it rises in once (its @starting-style); later updates change
  // its words, count and faces in place.
  #showLive(live) {
    const { texts } = this.#context;
    if (this.#idle) {
      this.#idle.remove();
      this.#idle = null;
    }
    if (!this.#banner || this.#banner.roomId !== live.roomId) {
      if (this.#banner) this.#banner.element.remove();
      const element = make('div', 'ocs__banner ocs__banner--live');
      element.setAttribute('role', 'status');
      const text = make('p', 'ocs__banner-text');
      const strong = make('strong');
      const count = document.createTextNode('');
      text.append(strong, count);
      const avatars = make('div', 'ocs__links');
      avatars.setAttribute('role', 'img');
      const join = make('a', 'ocs__btn small accent fill ocs__btn--icon ocs__btn--press ocs__banner-action');
      const icon = make('i', 'fas fa-video');
      icon.setAttribute('aria-hidden', 'true');
      join.append(icon, document.createTextNode(` ${texts.join}`));
      element.append(text, avatars, join);
      this.#slot.insertBefore(element, this.#slot.firstChild);
      this.#banner = { element, roomId: live.roomId, strong, count, avatars, join };
    }
    const { strong, count, avatars, join } = this.#banner;
    strong.textContent = this.#headline(live);
    count.textContent = Number.isFinite(live.count) && live.count > 0
      ? ` · ${live.count === 1 ? texts.one_person : fill(texts.people, { count: live.count })}`
      : '';
    this.#faces(avatars, live.people);
    const purpose = typeof live.purpose === 'string' && live.purpose ? { purpose: live.purpose } : {};
    join.setAttribute('href', this.#context.callLink.forGroup(this.#context.group.id, this.#context.baseurl ?? '', purpose));
  }

  #headline(live) {
    const { texts, RecordMarkers } = this.#context;
    const board = live.purpose === 'board';
    if (!(live.startedAt instanceof Date)) return board ? texts.live_board_unknown : texts.live_unknown;
    const duration = RecordMarkers.duration(live.startedAt, this.#context.now());
    return fill(board ? texts.live_board : texts.live, { duration });
  }

  // Who is in the call, when Spring lets this person see it: up to four faces, each an <abbr> with
  // the full name, and the names together as the row's label. With no names the row leaves the
  // banner (ocs__links sets display, which a hidden attribute can't beat).
  #faces(avatars, people) {
    const names = Array.isArray(people) ? people.map(person => String(person?.name ?? '')).filter(Boolean) : [];
    if (!names.length) {
      avatars.remove();
      return;
    }
    avatars.setAttribute('aria-label', names.join(', '));
    avatars.replaceChildren(...names.slice(0, SHOWN_AVATARS).map(name => {
      const avatar = make('abbr', 'ocs__avatar ocs__avatar--small', initials(name));
      avatar.setAttribute('title', name);
      return avatar;
    }));
    if (names.length > SHOWN_AVATARS) avatars.appendChild(make('b', '', `+${names.length - SHOWN_AVATARS}`));
    if (!avatars.parentNode) this.#banner.element.insertBefore(avatars, this.#banner.join);
  }

  // No call: what we know (a placeholder until Spring answers, or that it couldn't say) and the
  // buttons that start one. Call works either way: it joins the team's call when one is live.
  #showIdle(live) {
    const { callLink, texts, group, baseurl = '' } = this.#context;
    if (this.#banner) {
      this.#context.motion.Motion.leave(this.#banner.element);
      this.#banner = null;
    }
    if (!callLink) {
      this.#idle?.remove();
      this.#idle = null;
      return;
    }
    if (!this.#idle) {
      this.#idle = make('div', 'ocs__stack');
      const status = make('p');
      status.dataset.status = '';
      const buttons = make('div', 'ocs__links');
      buttons.append(TeamNow.#button(texts.call, 'fa-video', callLink.forGroup(group.id, baseurl), 'accent fill'));
      if (TeamNow.hasMentor(group)) {
        buttons.append(TeamNow.#button(texts.mentor_hour, 'fa-chalkboard-teacher', callLink.forGroup(group.id, baseurl, { purpose: 'board' })));
      }
      this.#idle.append(status, buttons);
      this.#slot.insertBefore(this.#idle, this.#slot.firstChild);
    }
    const status = this.#idle.firstChild;
    if (live === undefined) status.replaceChildren(make('i', 'ocs__skeleton'));
    else status.textContent = live === false ? texts.unknown : texts.idle;
  }

  static #button(label, iconName, href, tone = '') {
    // ocs__btn--icon spaces the icon from the words: a flex button drops the leading space.
    const link = make('a', `ocs__btn small ocs__btn--icon ocs__btn--press${tone ? ` ${tone}` : ''}`);
    const icon = make('i', `fas ${iconName}`);
    icon.setAttribute('aria-hidden', 'true');
    link.append(icon, document.createTextNode(` ${label}`));
    link.setAttribute('href', href);
    return link;
  }

  // On a phone with no call live, the last call's readout under the buttons. Returns whether shown.
  #fold(state, live) {
    this.#slot.querySelectorAll('[data-folded]').forEach(node => node.remove());
    const found = state.phone === true && !live ? TeamLastCall.find(state.records) : null;
    if (!found) return false;
    const texts = this.#context.textsFor('last-call');
    const fold = make('div', 'ocs__stack');
    fold.dataset.folded = '';
    fold.append(make('h3', 'ocs__section-title', texts.title ?? ''), ...TeamLastCall.render(found, { ...this.#context, texts }));
    this.#slot.appendChild(fold);
    return true;
  }
}
