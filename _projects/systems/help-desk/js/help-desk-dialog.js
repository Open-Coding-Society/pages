// The Help Desk on a lesson page: an ocs__modal the Course Viewer's Help button opens, holding
// the panel for that lesson. The panel is made the first time the dialog opens, so a lesson
// that nobody asks about costs one small request (the count on the button) and nothing more.

/** The lesson page's Help Desk dialog. */
export class HelpDeskDialog {
  #modal;
  #body;
  #opener;
  #returnFocus = null;
  #onFirstOpen;
  #onOpen;
  #opened = false;

  /**
   * @param {object} options
   * @param {HTMLElement} options.opener the Help button
   * @param {Function} options.onFirstOpen (body) => void, mounts the panel into the dialog's body
   * @param {Function} [options.onOpen] () => void, on every open after the first
   * @param {HTMLElement} [options.host] where the dialog goes; the page's body by default
   */
  constructor({ opener, onFirstOpen, onOpen = () => {}, host = document.body }) {
    this.#opener = opener;
    this.#onFirstOpen = onFirstOpen;
    this.#onOpen = onOpen;
    this.#modal = document.createElement('div');
    this.#modal.className = 'ocs__modal help-desk-modal hidden';
    this.#modal.setAttribute('role', 'dialog');
    this.#modal.setAttribute('aria-modal', 'true');
    this.#modal.setAttribute('aria-labelledby', 'help-desk-title');
    const card = document.createElement('div');
    card.className = 'ocs__card ocs__modal-card ocs__modal-card--wide help-desk-modal__card';
    const header = document.createElement('div');
    header.className = 'ocs__modal-header';
    const title = document.createElement('h2');
    title.className = 'ocs__modal-title';
    title.id = 'help-desk-title';
    title.textContent = 'Help Desk';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'ocs__btn ocs__btn--icon small';
    close.dataset.close = '';
    close.setAttribute('aria-label', 'Close the Help Desk');
    const icon = document.createElement('i');
    icon.className = 'fas fa-xmark';
    icon.setAttribute('aria-hidden', 'true');
    close.append(icon);
    header.append(title, close);
    this.#body = document.createElement('div');
    this.#body.className = 'help-desk-modal__body';
    card.append(header, this.#body);
    this.#modal.append(card);
    host.append(this.#modal);

    this.#modal.addEventListener('click', this.#onModalClick);
    document.addEventListener('keydown', this.#onKeydown);
    opener.addEventListener('click', this.#onOpenerClick);
    opener.setAttribute('aria-haspopup', 'dialog');
    opener.setAttribute('aria-expanded', 'false');
  }

  /** Opens the dialog, mounting the panel the first time. */
  open() {
    this.#returnFocus = document.activeElement || this.#opener;
    this.#modal.classList.remove('hidden');
    this.#opener.setAttribute('aria-expanded', 'true');
    if (!this.#opened) {
      this.#opened = true;
      this.#onFirstOpen(this.#body);
    } else {
      this.#onOpen();
    }
    this.#modal.querySelector('[data-close]')?.focus();
  }

  /** Closes it and gives focus back to what opened it. */
  close() {
    if (!this.isOpen()) return;
    this.#modal.classList.add('hidden');
    this.#opener.setAttribute('aria-expanded', 'false');
    this.#returnFocus?.focus?.();
  }

  /** @returns {boolean} */
  isOpen() {
    return !this.#modal.classList.contains('hidden');
  }

  /** Takes the dialog and its listeners off the page. */
  destroy() {
    document.removeEventListener('keydown', this.#onKeydown);
    this.#opener.removeEventListener('click', this.#onOpenerClick);
    this.#modal.remove();
  }

  #onOpenerClick = () => this.open();

  #onModalClick = event => {
    if (event.target === this.#modal || event.target.closest?.('[data-close]')) this.close();
  };

  #onKeydown = event => {
    if (event.key !== 'Escape' || !this.isOpen()) return;
    event.preventDefault();
    this.close();
  };
}
