import { TourDom } from './tour-dom.js';

/** The /tour/ page: which stops have been seen, where to start or pick up, and the finish. */
export class TourMap {
    #root;
    #route;
    #state;
    #guide;

    constructor(root, { route, state, guide }) {
        this.#root = root;
        this.#route = route;
        this.#state = state;
        this.#guide = guide;
    }

    start() {
        // The page is built with the default course; the header's link knows the student's own.
        const course = document.querySelector('[data-course-entry]');
        for (const link of this.#root.querySelectorAll('[data-tour-course-link]')) {
            link.addEventListener('click', () => { if (course) link.href = course.href; });
        }
        const arrived = this.#state.takeArrival();
        this.#draw(arrived);
        if (arrived) this.#celebrate();
    }

    /** Where Start goes: the running stop, else the first one not seen yet. */
    #from() { return this.#route.stop(this.#state.stopId) ?? this.#route.firstUnseen(this.#state.seen); }

    #draw(arrived) {
        const { texts } = this.#route;
        const { seen, finished } = this.#state;
        const started = !finished && seen.length > 0;
        for (const item of this.#root.querySelectorAll('[data-tour-stop]')) {
            const isSeen = finished || seen.includes(item.dataset.tourStop);
            item.style.setProperty('--ocs-stagger-index', this.#route.number(this.#route.stop(item.dataset.tourStop)) - 1);
            if (!isSeen) continue;
            item.dataset.state = 'seen';
            item.querySelector('.ocs__route-link').append(TourDom.make('small', { class: 'ocs__sr-only', text: ` (${texts.seen})` }));
        }
        for (const part of this.#root.querySelectorAll('.ocs__route-part')) {
            if (!part.querySelector('[data-tour-stop]:not([data-state])')) part.dataset.state = 'seen';
        }
        this.#part('actions').replaceChildren(...this.#buttons(started, finished));
        this.#part('steps').hidden = !finished || !this.#part('steps').querySelector('a');
        if (finished) this.#part('route').dataset.state = arrived ? 'closing' : 'closed';
    }

    #buttons(started, finished) {
        const { texts } = this.#route;
        const button = (text, main, click) => TourDom.make('button', { type: 'button', class: `ocs__btn${main ? ' accent fill' : ''}`, text, on: { click } });
        const again = () => {
            this.#state.startOver();
            this.#guide.open(this.#route.first);
        };
        if (finished) return [button(texts.again, false, again)];
        const from = this.#from();
        const go = () => this.#guide.open(from);
        if (!started) return [button(texts.start, true, go), TourDom.make('small', { text: TourDom.fill(texts.length, { total: this.#route.stops.length }) })];
        return [button(TourDom.fill(texts.resume, { stop: from.title }), true, go), button(texts.restart, false, again)];
    }

    /** Straight from the last stop: say so, and let the line fill in from the start. */
    #celebrate() {
        const { texts } = this.#route;
        this.#part('title').textContent = texts.done_title;
        this.#part('lead').textContent = texts.done_lead;
    }

    #part(name) { return this.#root.querySelector(`[data-tour-${name}]`); }
}
