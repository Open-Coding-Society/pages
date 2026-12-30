import { TourDom } from './tour-dom.js';

/** The card that says what the lit part is, why it matters and where the tour goes next. */
export class CoachCard {
    static GAP = 14;
    static EDGE = 12;

    #element;
    #title;
    #room = TourDom.make('div', { class: 'ocs__coach-room' });

    /** @param {{next: Function, back: Function, end: Function, jump: (stop: object) => void}} actions */
    constructor(route, stop, actions) {
        const { texts } = route;
        const next = route.next(stop);
        const previous = route.previous(stop);
        this.#title = TourDom.make('h2', { class: 'ocs__coach-title', id: 'ocs-tour-title', tabindex: '-1', text: stop.title });
        this.#element = TourDom.make('section', {
            class: 'ocs__coach', popover: 'manual', role: 'dialog',
            'aria-labelledby': 'ocs-tour-title', 'aria-describedby': 'ocs-tour-text', 'data-tour-card': stop.id,
        },
        TourDom.make('div', { class: 'ocs__coach-top' },
            TourDom.make('small', {
                class: 'ocs__coach-kicker',
                text: TourDom.fill(texts.progress, { part: stop.part.title, number: route.number(stop), total: route.stops.length }),
            }),
            TourDom.make('button', { type: 'button', class: 'ocs__btn small', 'data-tour-end': true, text: texts.end, on: { click: actions.end } })),
        this.#title,
        TourDom.make('div', { class: 'ocs__coach-body', id: 'ocs-tour-text' },
            TourDom.make('p', { text: stop.text }),
            stop.try && TourDom.make('p', {}, TourDom.make('b', { text: texts.try }), ` ${stop.try}`),
            stop.find && TourDom.make('p', { class: 'ocs__coach-find', text: stop.find })),
        TourDom.make('p', { class: 'ocs__coach-then' }, TourDom.icon('fa-arrow-turn-down'), TourDom.make('b', { text: next ? next.why : texts.loop })),
        CoachCard.#chapters(route, stop, actions.jump),
        TourDom.make('div', { class: 'ocs__coach-actions' },
            previous && TourDom.make('button', { type: 'button', class: 'ocs__btn small', 'data-tour-back': true, text: texts.back, on: { click: actions.back } }),
            TourDom.make('button', {
                type: 'button', class: 'ocs__btn small accent fill', 'data-tour-next': true,
                text: next ? TourDom.fill(texts.next, { stop: next.title }) : texts.last, on: { click: actions.next },
            })));
        this.#element.addEventListener('keydown', event => {
            if (event.key === 'ArrowRight') actions.next();
            if (event.key === 'ArrowLeft' && previous) actions.back();
        });
    }

    /** The parts as buttons, each over one dot per stop, so anyone can skip ahead or go back. */
    static #chapters(route, stop, jump) {
        const here = route.number(stop);
        return TourDom.make('div', { class: 'ocs__route-dots', role: 'group' }, ...route.parts.map(part => {
            const stops = route.stops.filter(each => each.part === part);
            const current = part === stop.part;
            return TourDom.make('button', {
                type: 'button', class: 'ocs__route-chapter', 'data-tour-part': part.id, 'aria-current': current && 'step',
                'aria-label': current ? part.title : TourDom.fill(route.texts.jump, { part: part.title }),
                on: { click: () => { if (!current) jump(stops[0]); } },
            }, TourDom.make('b', { text: part.title }), TourDom.make('b', { 'aria-hidden': 'true' }, ...stops.map(each => {
                const number = route.number(each);
                return TourDom.make('i', { 'data-state': number < here ? 'seen' : number === here && 'here' });
            })));
        }));
    }

    show() {
        document.body.append(this.#room);
        TourDom.raise(this.#element);
    }

    /** Above the dim, which opened after the card so the card's size was known. */
    raise() {
        this.#element.hidePopover?.();
        this.#element.showPopover?.();
        this.#title.focus({ preventScroll: true });
    }

    hide() {
        this.#element.remove();
        this.#room.remove();
    }

    /** Out of the way while the page shows a window of its own. */
    stepAside(aside) { this.#element.toggleAttribute('data-aside', aside); }

    /** True when the stylesheet docks the card at the bottom of a small screen. */
    get docked() { return getComputedStyle(this.#element).getPropertyValue('--ocs-coach-dock').trim() === '1'; }
    get height() { return this.#element.offsetHeight; }

    /** Moves the card beside the lit part. */
    follow(hole, view) {
        if (this.docked) return;
        const card = { width: this.#element.offsetWidth, height: this.#element.offsetHeight };
        const { side, x, y } = CoachCard.place(hole, card, view);
        this.#element.dataset.side = side;
        this.#element.style.setProperty('--ocs-coach-x', `${x}px`);
        this.#element.style.setProperty('--ocs-coach-y', `${y}px`);
    }

    /**
     * Where the card goes: beside the lit part where it fits (right, left, below, above), otherwise in
     * the corner with the most of the lit part still showing. With nothing lit, the middle.
     */
    static place(hole, card, view) {
        const { GAP, EDGE } = CoachCard;
        const within = (value, size, limit) => Math.round(Math.max(EDGE, Math.min(value, limit - size - EDGE)));
        if (!hole) return { side: 'middle', x: within((view.width - card.width) / 2, card.width, view.width), y: within((view.height - card.height) / 2, card.height, view.height) };
        const right = hole.x + hole.width + GAP;
        const below = hole.y + hole.height + GAP;
        const besideY = within(hole.y, card.height, view.height);
        const underX = within(hole.x, card.width, view.width);
        if (right + card.width + EDGE <= view.width) return { side: 'right', x: right, y: besideY };
        if (hole.x - GAP - card.width >= EDGE) return { side: 'left', x: hole.x - GAP - card.width, y: besideY };
        if (below + card.height + EDGE <= view.height) return { side: 'below', x: underX, y: below };
        if (hole.y - GAP - card.height >= EDGE) return { side: 'above', x: underX, y: hole.y - GAP - card.height };
        return { side: 'corner', x: view.width - card.width - EDGE, y: view.height - card.height - EDGE };
    }
}
