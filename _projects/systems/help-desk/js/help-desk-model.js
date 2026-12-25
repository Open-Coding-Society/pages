// The Help Desk's rules and words, with no DOM and no fetch. The limits are Spring's
// (HelpDeskRules in mvc/helpdesk): the page checks first so a student sees why at once, and
// Spring checks again, which is the check that counts.

/** Static helpers for help requests and helper profiles. */
export class HelpDeskModel {
  static LIMITS = Object.freeze({
    minDescription: 10,
    maxDescription: 1000,
    maxPart: 120,
    maxBio: 300,
    maxExpertise: 12,
    maxExpertiseLength: 80,
    maxOpenPerPerson: 5,
  });

  /** The courses a profile can list, in the order the site lists them. */
  static COURSES = Object.freeze(['csse', 'csp', 'csa', 'csh']);

  static URGENCIES = Object.freeze([
    Object.freeze({ value: 'low', label: 'Low: whenever someone has time' }),
    Object.freeze({ value: 'normal', label: 'Normal: sometime today' }),
    Object.freeze({ value: 'high', label: 'High: I’m blocked right now' }),
  ]);

  static STATUS_LABELS = Object.freeze({ open: 'Open', matched: 'Matched', resolved: 'Resolved' });

  /** The grammar's status-pill tint for each status and for a high urgency. */
  static PILLS = Object.freeze({
    open: 'ocs__status-pill--warn',
    matched: 'ocs__status-pill--good',
    resolved: 'ocs__status-pill--neutral',
    high: 'ocs__status-pill--bad',
  });

  /** The parts every lesson offers after its own sections. */
  static ASSIGNMENT_PART = 'Assignment / homework submission';
  static OTHER_PART = 'Something else in this lesson';

  /**
   * The parts of a lesson a student can ask about: its section headings in page order, once
   * each, then the assignment when the lesson has one, then "something else".
   * @param {string[]} headings the text of the lesson's h2 and h3 headings
   * @param {{assignment?: boolean}} [options]
   * @returns {string[]}
   */
  static lessonParts(headings, { assignment = false } = {}) {
    const seen = new Set();
    const parts = [];
    for (const heading of headings || []) {
      const text = String(heading ?? '').replace(/\s+/g, ' ').trim().slice(0, HelpDeskModel.LIMITS.maxPart);
      const key = text.toLowerCase();
      if (!text || seen.has(key)) continue;
      seen.add(key);
      parts.push(text);
    }
    if (assignment) parts.push(HelpDeskModel.ASSIGNMENT_PART);
    parts.push(HelpDeskModel.OTHER_PART);
    return parts;
  }

  /**
   * The course a lesson path belongs to, when its first folder is a course (/csa/... is csa).
   * @param {string} path
   * @returns {string} '' when it names none
   */
  static courseFromPath(path) {
    const first = String(path ?? '').split('/').filter(Boolean)[0]?.toLowerCase() || '';
    return HelpDeskModel.COURSES.includes(first) ? first : '';
  }

  /**
   * What is wrong with a request before it is sent, by field.
   * @param {{part?: string, description?: string, urgency?: string}} draft
   * @returns {Object<string, string>} empty when it can be sent
   */
  static requestProblems(draft) {
    const { LIMITS } = HelpDeskModel;
    const problems = {};
    const part = String(draft?.part ?? '').trim();
    const description = String(draft?.description ?? '').trim();
    if (!part) problems.part = 'Pick the part of the lesson you need help with.';
    else if (part.length > LIMITS.maxPart) problems.part = `Keep the part to ${LIMITS.maxPart} characters.`;
    if (description.length < LIMITS.minDescription) {
      problems.description = `Describe the problem in at least ${LIMITS.minDescription} characters: what you tried and what happened.`;
    } else if (description.length > LIMITS.maxDescription) {
      problems.description = `Keep the description to ${LIMITS.maxDescription} characters.`;
    }
    if (draft?.urgency && !HelpDeskModel.URGENCIES.some(item => item.value === draft.urgency)) {
      problems.urgency = 'Pick how urgent this is.';
    }
    return problems;
  }

  /**
   * The strengths a profile form holds: one per line, blank and repeated lines dropped.
   * @param {string} text
   * @returns {string[]}
   */
  static parseExpertise(text) {
    const seen = new Set();
    return String(text ?? '').split('\n').map(line => line.trim()).filter(line => {
      const key = line.toLowerCase();
      if (!line || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  /**
   * What is wrong with a profile before it is saved.
   * @param {{bio?: string, expertise?: string[]}} profile
   * @returns {string} '' when it can be saved
   */
  static profileProblem(profile) {
    const { LIMITS } = HelpDeskModel;
    if (String(profile?.bio ?? '').trim().length > LIMITS.maxBio) return `Keep your bio to ${LIMITS.maxBio} characters.`;
    const expertise = profile?.expertise || [];
    if (expertise.length > LIMITS.maxExpertise) return `List at most ${LIMITS.maxExpertise} strengths.`;
    if (expertise.some(item => item.length > LIMITS.maxExpertiseLength)) {
      return `Keep each strength to ${LIMITS.maxExpertiseLength} characters.`;
    }
    return '';
  }

  /**
   * Whether a request is about something a helper says they are good at: one of their
   * strengths appears in the lesson's title or the part, or it is in one of their courses.
   * @param {object} request a request from Spring
   * @param {object|null} profile the viewer's helper profile
   * @returns {boolean}
   */
  static matchesProfile(request, profile) {
    if (!profile || !request) return false;
    const about = `${request.lessonTitle} ${request.part}`.toLowerCase();
    if ((profile.expertise || []).some(item => item && about.includes(item.toLowerCase()))) return true;
    return Boolean(request.course) && (profile.courses || []).includes(request.course);
  }

  /**
   * "just now", "5 min ago", "3 h ago", "2 d ago".
   * @param {number} time epoch milliseconds
   * @param {number} [now]
   * @returns {string}
   */
  static timeAgo(time, now = Date.now()) {
    if (!Number.isFinite(time)) return '';
    const minutes = Math.floor(Math.max(0, now - time) / 60000);
    if (minutes < 1) return 'just now';
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} h ago`;
    return `${Math.floor(hours / 24)} d ago`;
  }

  /**
   * The link that opens a match's private conversation in Messages.
   * @param {string} baseurl the site's base path ('' at the root)
   * @param {number|string} conversationId
   * @returns {string}
   */
  static chatLink(baseurl, conversationId) {
    return `${baseurl || ''}/dm?dm=${encodeURIComponent(conversationId)}`;
  }

  /**
   * The video call for a match's private chat (the Calls system's /calls/?dm=).
   * @param {string} baseurl
   * @param {number|string} conversationId
   * @returns {string}
   */
  static callLink(baseurl, conversationId) {
    return `${baseurl || ''}/calls/?dm=${encodeURIComponent(conversationId)}`;
  }

  /**
   * A lesson's address under the site's base path: Spring keeps the path the page had at the
   * site's root, so a fork under /repo links to /repo/csa/....
   * @param {string} baseurl
   * @param {string} path
   * @returns {string}
   */
  static lessonLink(baseurl, path) {
    const base = baseurl || '';
    return path?.startsWith(`${base}/`) && base ? path : `${base}${path || '/'}`;
  }
}
