// The student TV station on the teacher's console (UI-DIRECTION 6.14 and 6.17): segments students
// asked to put on the school's TVs, waiting ones first, each with Approve and Decline. A segment
// that shows a student's screen needs the release box, the same box as the console's own media
// sources. Nothing goes on the TVs until a teacher approves it; Spring checks that too.
import { BroadcastModel } from './broadcast-model.js';
import { CallDom } from './call-dom.js';
import { CallModel } from './call-model.js';

/** const desk = new BroadcastRequests({card, api, words, baseurl, motion, reasonText}); await desk.refresh(); desk.destroy(). */
export class BroadcastRequests {
  constructor({ card, api, words, baseurl = '', motion, reasonText }) {
    this.card = card;
    this.api = api;
    this.words = words;
    this.text = words.text;
    this.baseurl = baseurl;
    this.motion = motion;
    this.reasonText = reasonText;
    this.rows = new Map(); // request id -> {row, state, cleanup}
    this.off = false;
    // Two segments side by side on a laptop, one under another on a phone (ocs__split).
    this.list = CallDom.el('div', 'ocs__split', { attrs: { role: 'list', 'aria-label': this.text.requests_label, 'data-broadcast': 'request-list' } });
    this.empty = CallDom.el('p', 'ocs__callout', { text: this.text.requests_none });
  }

  /** Reads the station's segments; a station that is off (404) takes its card away and stops asking. */
  async refresh() {
    if (this.off) return;
    let listing;
    try {
      listing = await this.api.request('GET', '/broadcasts/requests');
    } catch (error) {
      if (error?.status === 404) {
        this.off = true;
        this.card.remove();
      }
      return;
    }
    this.draw(Array.isArray(listing?.requests) ? listing.requests : []);
  }

  // Waiting segments first, then the newest; a row is drawn again only when its state changed, so a
  // ticked release box survives the console's polls.
  draw(requests) {
    const order = [...requests].sort((a, b) => (a.state === 'WAITING' ? 0 : 1) - (b.state === 'WAITING' ? 0 : 1)
      || Date.parse(b.createdAt) - Date.parse(a.createdAt));
    const seen = new Set();
    order.forEach((request) => {
      seen.add(request.id);
      const known = this.rows.get(request.id);
      if (known && known.state === request.state) {
        this.list.appendChild(known.row);
        return;
      }
      known?.cleanup();
      const drawn = this.row(request);
      if (known) {
        known.row.parentNode?.insertBefore(drawn.row, known.row);
        known.row.remove();
      }
      this.list.appendChild(drawn.row);
      this.rows.set(request.id, { ...drawn, state: request.state });
    });
    [...this.rows.keys()].filter((id) => !seen.has(id)).forEach((id) => {
      const gone = this.rows.get(id);
      gone.cleanup();
      gone.row.remove();
      this.rows.delete(id);
    });
    if (this.list.parentNode !== this.card) this.card.appendChild(this.list);
    if (order.length === 0) this.card.appendChild(this.empty);
    else this.empty.remove();
  }

  // One segment: what it is, who asked from which group (a link back to its call), for how long,
  // where it goes, its state, and for a waiting one the release box and the buttons.
  row(request) {
    const text = this.text;
    const row = CallDom.el('div', 'ocs__card ocs__stack', { attrs: { role: 'listitem', 'data-request': request.id } });
    const header = CallDom.el('div', 'ocs__card-header');
    header.append(CallDom.el('strong', '', { text: request.title ?? '' }),
      CallDom.pill(this.words.states?.[request.state] ?? request.state, BroadcastModel.requestTone(request.state)));
    row.appendChild(header);
    const details = CallDom.el('p', 'ocs__links');
    details.append(
      CallDom.el('b', '', { text: request.kind === 'SCREEN' ? text.request_screen : text.request_card }),
      CallDom.el('em', '', { text: CallModel.format(text.request_minutes, { minutes: request.minutes }) }),
      CallDom.el('em', '', { text: request.screens === 'SCHOOL' ? text.request_school : text.request_course }),
      CallDom.link(CallModel.format(text.request_from, { group: request.group ?? '' }), `${this.baseurl}/calls/?group=${Number(request.groupId)}`, 'ocs__btn small'),
      CallDom.el('em', '', { text: CallModel.format(text.request_by, { name: request.requester ?? '' }) }),
    );
    row.appendChild(details);
    if (request.card?.body) row.appendChild(CallDom.el('p', '', { text: request.card.body }));
    const cleanups = [];
    if (request.state === 'WAITING') this.actions(row, request, cleanups);
    return { row, cleanup: () => cleanups.splice(0).forEach((stop) => stop()) };
  }

  actions(row, request, cleanups) {
    const text = this.text;
    const approve = CallDom.button(text.approve, 'ocs__btn small accent fill', { attrs: { 'data-broadcast': 'approve' } });
    const decline = CallDom.button(text.decline, 'ocs__btn small', { attrs: { 'data-broadcast': 'decline' } });
    let box = null;
    if (BroadcastModel.needsReleases(request.kind)) {
      const label = CallDom.el('label', 'ocs__toggle');
      box = CallDom.el('input', 'ocs__toggle-input', { attrs: { type: 'checkbox', 'data-broadcast': 'request-releases' } });
      label.append(box, CallDom.el('span', 'ocs__toggle-track'), CallDom.el('span', 'ocs__toggle-label', { text: text.request_releases }));
      row.appendChild(label);
      approve.disabled = true;
      const onBox = () => { approve.disabled = !box.checked; };
      box.addEventListener('change', onBox);
      cleanups.push(() => box.removeEventListener('change', onBox));
    }
    const reason = CallDom.el('small', '', { attrs: { 'data-broadcast': 'request-why' } });
    const onApprove = () => this.answer(request, 'approve', approve, reason, { releasesOnFile: box ? box.checked : false });
    const onDecline = () => this.answer(request, 'cancel', decline, reason);
    approve.addEventListener('click', onApprove);
    decline.addEventListener('click', onDecline);
    cleanups.push(() => approve.removeEventListener('click', onApprove), () => decline.removeEventListener('click', onDecline));
    row.append(CallDom.links(approve, decline), reason);
  }

  async answer(request, verb, button, reason, body = undefined) {
    if (button.disabled) return;
    const approving = verb === 'approve';
    const restore = this.motion?.Feedback?.pending(button, approving ? this.text.approving : this.text.declining) ?? (() => {});
    reason.textContent = '';
    try {
      await this.api.request('POST', `/broadcasts/requests/${request.id}/${verb}`, body);
    } catch (error) {
      restore();
      reason.textContent = this.reasonText(error);
      return;
    }
    restore();
    this.motion?.Toasts?.show(CallModel.format(approving ? this.text.approved : this.text.declined, { title: request.title }));
    await this.refresh();
  }

  destroy() {
    this.rows.forEach(({ cleanup }) => cleanup());
    this.rows.clear();
  }
}
