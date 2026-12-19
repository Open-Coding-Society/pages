// One help request drawn as a card, with the buttons the viewer may use on it. Every word a
// student wrote is set as text, never as markup.
import { HelpDeskModel } from './help-desk-model.js';

/** Builds request cards and the small pieces around them. */
export class RequestCard {
  /**
   * The actions the viewer has on a request, in the order they show.
   * @param {object} request a request from Spring, with its `mine` and `helping` flags
   * @param {{calls?: boolean}} [site] calls: the site has video calls, so a match's chat has one
   * @returns {string[]} of volunteer, chat, call, resolve, release, withdraw
   */
  static actionsFor(request, { calls = false } = {}) {
    const involved = request.mine || request.helping;
    if (request.status === 'open') return request.mine ? ['resolve', 'withdraw'] : ['volunteer'];
    if (request.status === 'matched' && involved) {
      return [...(request.conversationId ? ['chat', ...(calls ? ['call'] : [])] : []), 'resolve', 'release'];
    }
    return [];
  }

  /**
   * @param {object} request a request from Spring
   * @param {object} options
   * @param {string} options.baseurl the site's base path
   * @param {object|null} [options.profile] the viewer's helper profile, to mark a match
   * @param {number} [options.now]
   * @param {boolean} [options.showLesson] name the lesson (off inside that lesson's own list)
   * @param {boolean} [options.calls] the site has video calls: a match gets Start a call
   * @returns {HTMLElement}
   */
  static build(request, { baseurl, profile = null, now = Date.now(), showLesson = true, calls = false }) {
    const card = RequestCard.#make('article', 'ocs__card help-desk__request');
    card.dataset.requestId = request.id;

    const head = RequestCard.#make('div', 'help-desk__request-head');
    head.append(RequestCard.pill(HelpDeskModel.STATUS_LABELS[request.status] || request.status, HelpDeskModel.PILLS[request.status]));
    if (request.urgency === 'high' && request.status !== 'resolved') head.append(RequestCard.pill('Urgent', HelpDeskModel.PILLS.high));
    if (request.status === 'open' && !request.mine && HelpDeskModel.matchesProfile(request, profile)) {
      head.append(RequestCard.pill('Matches your strengths', HelpDeskModel.PILLS.matched));
    }
    const time = RequestCard.#make('small', 'help-desk__time', HelpDeskModel.timeAgo(request.createdAt, now));
    head.append(time);
    card.append(head);

    if (showLesson) {
      const title = RequestCard.#make('h4', 'help-desk__request-title');
      const link = RequestCard.#make('a', '', request.lessonTitle);
      link.href = HelpDeskModel.lessonLink(baseurl, request.lessonUrl);
      title.append(link);
      if (request.course) title.append(` · ${request.course.toUpperCase()}`);
      card.append(title);
    }
    const part = RequestCard.#make('p', 'help-desk__part');
    part.append(RequestCard.#make('b', '', 'Part: '), request.part);
    card.append(part);
    card.append(RequestCard.#make('p', 'help-desk__description', request.description));

    const people = [`Asked by ${request.mine ? 'you' : request.requester?.name || 'a classmate'}`];
    if (request.helper) people.push(`helper: ${request.helping ? 'you' : request.helper.name}`);
    card.append(RequestCard.#make('small', 'help-desk__people', people.join(' · ')));

    const actions = RequestCard.actionsFor(request, { calls });
    if (actions.length) {
      const row = RequestCard.#make('div', 'ocs__links help-desk__actions');
      actions.forEach(action => row.append(RequestCard.#control(action, request, baseurl)));
      card.append(row);
    }
    return card;
  }

  /**
   * A status pill.
   * @param {string} text
   * @param {string} [tint] one of the grammar's ocs__status-pill-- classes
   * @returns {HTMLElement}
   */
  static pill(text, tint = '') {
    return RequestCard.#make('span', `ocs__status-pill ${tint}`.trim(), text);
  }

  /**
   * What a list says when it has nothing in it.
   * @param {string} text
   * @returns {HTMLElement}
   */
  static empty(text) {
    return RequestCard.#make('p', 'help-desk__empty', text);
  }

  static #control(action, request, baseurl) {
    if (action === 'chat') {
      const link = RequestCard.#make('a', 'ocs__btn small accent fill');
      link.href = HelpDeskModel.chatLink(baseurl, request.conversationId);
      link.append(RequestCard.#icon('fa-comments'), ' Open chat');
      return link;
    }
    if (action === 'call') {
      const link = RequestCard.#make('a', 'ocs__btn small accent');
      link.href = HelpDeskModel.callLink(baseurl, request.conversationId);
      link.append(RequestCard.#icon('fa-video'), ' Start a call');
      return link;
    }
    const labels = {
      volunteer: ['fa-hand', ' I can help', 'ocs__btn small accent fill'],
      resolve: ['fa-check', request.status === 'open' ? ' I figured it out' : ' Mark resolved', 'ocs__btn small accent'],
      release: ['fa-rotate-left', request.mine ? ' Ask someone else' : ' I can’t help after all', 'ocs__btn small'],
      withdraw: ['fa-xmark', ' Withdraw', 'ocs__btn small'],
    };
    const [icon, label, className] = labels[action];
    const button = RequestCard.#make('button', className);
    button.type = 'button';
    button.dataset.action = action;
    button.dataset.requestId = request.id;
    // Icon and words straight in the button: a theme recolors span text (AGENTS.md).
    button.append(RequestCard.#icon(icon), label);
    return button;
  }

  static #icon(name) {
    const icon = document.createElement('i');
    icon.className = `fas ${name}`;
    icon.setAttribute('aria-hidden', 'true');
    return icon;
  }

  static #make(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }
}
