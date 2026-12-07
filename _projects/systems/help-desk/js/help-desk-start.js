// Starts the Help Desk in one of its two places: the Course Viewer's Help button on a lesson
// (help-desk-button.html) or the /help-desk/ page. The page's own script imports config.js and
// Messages' chat-socket.js with {{ site.baseurl }} and passes them in, so every module here
// imports with ./ only.
import { HelpDeskApi } from './help-desk-api.js';
import { HelpDeskDialog } from './help-desk-dialog.js';
import { HelpDeskLive } from './help-desk-live.js';
import { HelpDeskModel } from './help-desk-model.js';
import { HelpDeskNotices } from './help-desk-notices.js';
import { HelpDeskPanel } from './help-desk-panel.js';

/** The two entry points. */
export class HelpDeskStart {
  /**
   * The lesson's Help button: a count of what changed in your requests, and the dialog.
   * @param {HTMLElement} button the button, with data-lesson-url, -lesson-title, -course and -assignment
   * @param {object} options
   * @param {string} options.javaURI
   * @param {object} options.fetchOptions
   * @param {string} [options.baseurl]
   * @param {Function} [options.createSocket] () => Messages' chat socket, for live updates
   * @param {HTMLElement|null} [options.lessonRoot] where the lesson's headings are
   * @param {HTMLSelectElement|null} [options.courseSelect] the Course Viewer's course picker
   * @param {Function} [options.fetchImpl]
   * @param {Storage|null} [options.storage]
   * @returns {Promise<{dialog: HelpDeskDialog, me: object|null}>}
   */
  static async lessonButton(button, {
    javaURI, fetchOptions, baseurl = '', createSocket = null, lessonRoot = null, courseSelect = null,
    fetchImpl = globalThis.fetch, storage = globalThis.localStorage ?? null,
  }) {
    const api = new HelpDeskApi({ javaURI, fetchOptions, fetchImpl });
    const me = await HelpDeskStart.#signedIn(api);
    const notices = me ? new HelpDeskNotices({ uid: me.uid, storage }) : null;
    const count = button.querySelector('[data-help-desk-count]');
    const showCount = number => {
      if (!count) return;
      count.textContent = number ? String(number) : '';
      count.hidden = !number;
      button.setAttribute('aria-label', number ? `Help Desk, ${number} update${number === 1 ? '' : 's'}` : 'Help Desk');
    };
    let live = null;
    const dialog = new HelpDeskDialog({
      opener: button,
      onFirstOpen: body => {
        if (!me) {
          body.replaceChildren(HelpDeskStart.signInNotice(baseurl));
          return;
        }
        const lesson = HelpDeskStart.lessonFrom(button.dataset, { lessonRoot, courseSelect });
        const panel = new HelpDeskPanel({ root: body, api, me, lesson, baseurl, notices, onUpdate: showCount });
        panel.start();
        live = new HelpDeskLive({ socket: createSocket?.() ?? null, onChange: () => panel.refresh() });
        live.start();
      },
    });
    window.addEventListener('pagehide', () => live?.stop());
    if (me) {
      api.mine().then(mine => showCount(notices.changes(mine).length)).catch(() => {});
    }
    return { dialog, me };
  }

  /**
   * The /help-desk/ page: every lesson's requests, yours, and your helper profile.
   * @param {HTMLElement} root
   * @param {object} options as lessonButton takes them, without the lesson's
   * @returns {Promise<HelpDeskPanel|null>} null for a visitor who isn't signed in
   */
  static async page(root, {
    javaURI, fetchOptions, baseurl = '', createSocket = null, fetchImpl = globalThis.fetch,
    storage = globalThis.localStorage ?? null,
  }) {
    const api = new HelpDeskApi({ javaURI, fetchOptions, fetchImpl });
    const me = await HelpDeskStart.#signedIn(api);
    if (!me) {
      root.replaceChildren(HelpDeskStart.signInNotice(baseurl));
      return null;
    }
    const panel = new HelpDeskPanel({
      root, api, me, baseurl, notices: new HelpDeskNotices({ uid: me.uid, storage }),
    });
    await panel.start();
    const live = new HelpDeskLive({ socket: createSocket?.() ?? null, onChange: () => panel.refresh() });
    live.start();
    window.addEventListener('pagehide', () => live.stop());
    return panel;
  }

  /**
   * The lesson a Help button belongs to: its address and title from the button, the course
   * the Course Viewer is showing (or the lesson's own), and the parts its headings name.
   * @param {DOMStringMap} data the button's data attributes
   * @param {{lessonRoot?: HTMLElement|null, courseSelect?: HTMLSelectElement|null}} [where]
   * @returns {{url: string, title: string, course: string, parts: string[]}}
   */
  static lessonFrom(data, { lessonRoot = null, courseSelect = null } = {}) {
    const picked = courseSelect?.value && HelpDeskModel.COURSES.includes(courseSelect.value) ? courseSelect.value : '';
    const course = picked || (HelpDeskModel.COURSES.includes(data.course) ? data.course : '')
      || HelpDeskModel.courseFromPath(data.lessonUrl);
    const headings = lessonRoot ? [...lessonRoot.querySelectorAll('h2, h3')].map(heading => heading.textContent) : [];
    return {
      url: data.lessonUrl || '/',
      title: data.lessonTitle || 'This lesson',
      course,
      parts: HelpDeskModel.lessonParts(headings, { assignment: data.assignment === 'true' }),
    };
  }

  /**
   * What a visitor who isn't signed in sees.
   * @param {string} baseurl
   * @returns {HTMLElement}
   */
  static signInNotice(baseurl) {
    const notice = document.createElement('div');
    notice.className = 'ocs__callout help-desk__signin';
    const text = document.createElement('p');
    text.textContent = 'Sign in to ask classmates for help with a lesson, or to help someone else.';
    const link = document.createElement('a');
    link.className = 'ocs__btn small accent fill';
    link.href = `${baseurl || ''}/login`;
    link.textContent = 'Sign in';
    notice.append(text, link);
    return notice;
  }

  // The signed-in account, or null for a visitor who isn't signed in or a Spring that is down.
  static async #signedIn(api) {
    try {
      const person = await api.me();
      return person?.uid ? { uid: person.uid, name: person.name || person.uid } : null;
    } catch {
      return null;
    }
  }
}
