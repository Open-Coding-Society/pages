// One Visit on the help line: the button for a team's ticket, Spring's visit
// (POST /api/calls/help-line/requests/{id}/visit), and the notice of what happens next. A visit only lets
// the mentor into the team's call; they still wait in its lobby until a teacher is in (Spring's
// HelpLineVisitAccess, docs/help-line.md). Text always goes in as text.
import { HelpDeskDom } from './help-desk-dom.js';
import { HelpLine } from './help-line.js';

export class HelpLineVisit {
  /** The Visit button for one ticket, named for its team and number. */
  static button(ticket, words) {
    return HelpDeskDom.button(words.visit, 'ocs__btn small accent ocs__board-end', {
      icon: 'fa-person-walking-arrow-right',
      attrs: { 'aria-label': HelpLine.fill(words.visit_label, { ticket: ticket.ticket, team: ticket.team }) },
    });
  }

  /**
   * Opens the visit with the button's pending state. Resolves to { visit, sentence }; a refusal rejects
   * with an Error whose message is the refusal in words, and the button is usable again.
   */
  static async open({ api, ticket, button, words, motion = null }) {
    const restore = motion?.Feedback?.pending?.(button, words.visiting) ?? null;
    button.disabled = true;
    try {
      const visit = await api.visit(ticket.requestId);
      restore?.();
      motion?.Feedback?.done?.(button, words.visited);
      const team = visit?.team ?? ticket.team;
      const sentence = HelpLine.fill(visit?.teacherHere ? words.visit_live : words.visit_done, { team });
      return { visit: { ...visit, team, groupId: visit?.groupId ?? ticket.groupId }, sentence };
    } catch (error) {
      restore?.();
      button.disabled = false;
      throw Object.assign(new Error(HelpLine.reasonText(HelpLine.reasonOf(error), words)), { cause: error });
    }
  }

  /** The callout for an open visit: the sentence (or when it closes) and a link into the team room. */
  static notice(visit, { words, roomHref, time = '', sentence = null }) {
    const notice = HelpDeskDom.el('div', 'ocs__callout ocs__stack');
    const links = HelpDeskDom.el('p', 'ocs__links');
    links.append(HelpDeskDom.link(words.open_room, roomHref, 'ocs__btn small accent fill', { icon: 'fa-door-open' }));
    const text = sentence ?? HelpLine.fill(words.visit_open, { team: visit.team, time });
    notice.append(HelpDeskDom.el('p', '', { text }), links);
    return notice;
  }
}
