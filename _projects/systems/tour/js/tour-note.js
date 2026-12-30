import { TourDom } from './tour-dom.js';

/** A short note in the corner of the page, in the grammar's toasts region: the tour is paused, or over. */
export class TourNote {
    static #open = null;

    /** @param {{text: string, onClick?: Function, href?: string}[]} buttons the first one is the main one */
    static show(text, buttons, { seconds = 0 } = {}) {
        TourNote.hide();
        const region = TourDom.make('section', { class: 'ocs__toasts', popover: 'manual', 'aria-label': 'Tour', 'data-tour-note': true },
            TourDom.make('ol', { role: 'status' },
                TourDom.make('li', { class: 'ocs__banner ocs__banner--toast' },
                    TourDom.make('p', { class: 'ocs__banner-text', text }),
                    TourDom.make('div', { class: 'ocs__links' }, ...buttons.map((button, index) => TourDom.make(button.href ? 'a' : 'button', {
                        class: `ocs__btn small${index ? '' : ' accent fill'}`, href: button.href, type: button.href ? null : 'button',
                        text: button.text, on: { click: () => { TourNote.hide(); button.onClick?.(); } },
                    }))))));
        TourDom.raise(region);
        TourNote.#open = region;
        if (seconds) setTimeout(() => { if (TourNote.#open === region) TourNote.hide(); }, seconds * 1000);
    }

    static hide() {
        TourNote.#open?.remove();
        TourNote.#open = null;
    }
}
