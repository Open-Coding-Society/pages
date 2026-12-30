import { TourDom } from './tour-dom.js';

/** The first thing a new member sees: hello, the three parts of the site, and the tour or not now. */
export class TourWelcome {
    static show(route, name, { start, later }) {
        const { texts } = route;
        const dialog = TourDom.make('dialog', { class: 'ocs__modal-card', 'aria-labelledby': 'ocs-tour-welcome', 'data-tour-welcome': true },
            TourDom.make('div', { class: 'ocs__modal-header' },
                TourDom.make('h2', {
                    class: 'ocs__modal-title ocs__coach-title', id: 'ocs-tour-welcome',
                    text: name ? TourDom.fill(texts.welcome_title, { name }) : texts.welcome_title_plain,
                })),
            TourDom.make('div', { class: 'ocs__stack' },
                TourDom.make('p', { text: texts.welcome_text }),
                TourDom.make('ol', { class: 'ocs__route ocs__route--brief' }, ...route.parts.map(part => TourDom.make('li', { class: 'ocs__route-stop' },
                    TourDom.make('b', { class: 'ocs__route-mark' }, TourDom.icon(part.icon)),
                    TourDom.make('strong', { class: 'ocs__route-link', text: part.title }),
                    TourDom.make('p', { class: 'ocs__route-text', text: part.line })))),
                TourDom.make('p', {}, TourDom.make('small', { text: TourDom.fill(texts.length, { total: route.stops.length }) }))),
            TourDom.make('div', { class: 'ocs__modal-actions' },
                TourDom.make('button', { type: 'button', class: 'ocs__btn medium', 'data-tour-later': true, text: texts.not_now, on: { click: () => dialog.close() } }),
                TourDom.make('button', {
                    type: 'button', class: 'ocs__btn accent fill medium', autofocus: true, 'data-tour-begin': true,
                    text: texts.start, on: { click: () => dialog.close('start') },
                })));
        dialog.addEventListener('close', () => { // Escape closes it too, and means not now
            dialog.remove();
            if (dialog.returnValue === 'start') start();
            else later();
        });
        document.body.append(dialog);
        dialog.showModal();
        return dialog;
    }
}
