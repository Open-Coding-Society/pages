// One Visit on the help line: the button for a team's ticket, Spring's visit
// (POST /api/calls/help-line/requests/{id}/visit), and the notice of what happens next. A visit only lets
// the mentor into the team's call (Spring's HelpLineVisitAccess); they still wait in its lobby until a
// teacher is in, even before any student is (HelpLineVisitWait, docs/help-line.md). Text always goes in
// as text.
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

  /**
   * The callout for an open visit: the sentence (or when it closes) and a link into the team room. The link
   * is described by the sentence, so a page that moves focus to it after Visit is heard saying both.
   */
  static notice(visit, { words, roomHref, time = '', sentence = null }) {
    const notice = HelpDeskDom.el('div', 'ocs__callout ocs__stack');
    const id = `help-line-visit-${String(visit.ticket ?? visit.requestId ?? visit.groupId ?? '').replace(/[^A-Za-z0-9_-]/g, '')}`;
    const links = HelpDeskDom.el('p', 'ocs__links');
    const link = HelpDeskDom.link(words.open_room, roomHref, 'ocs__btn small accent fill', { icon: 'fa-door-open' });
    link.setAttribute('aria-describedby', id);
    links.append(link);
    const text = sentence ?? HelpLine.fill(words.visit_open, { team: visit.team, time });
    notice.append(HelpDeskDom.el('p', '', { text, attrs: { id } }), links);
    return notice;
  }
}
