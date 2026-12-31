import { CoachCard } from './coach-card.js';
import { Spotlight } from './spotlight.js';
import { TourDom } from './tour-dom.js';
import { TourNote } from './tour-note.js';

/** Runs the tour: shows the stop this page is, and moves to the next one, which is another page. */
export class TourGuide {
    #route;
    #state;
    #mapUrl;
    #card = null;
    #spotlight = new Spotlight(hole => this.#card?.follow(hole, Spotlight.view()), aside => this.#card?.stepAside(aside));
    #visit = 0;
    #onKey = event => {
        if (event.key !== 'Escape' || event.defaultPrevented || this.#spotlight.aside) return;
        if (event.target.closest?.('input, textarea, select, [contenteditable]')) return; // Escape means something there
        this.end();
    };

    constructor({ route, state, mapUrl }) {
        this.#route = route;
        this.#state = state;
        this.#mapUrl = mapUrl;
        // The browser's Back button can bring a page back exactly as it was left.
        window.addEventListener('pageshow', event => { if (event.persisted) this.arrive(); });
    }

    /** Opens a stop's page. The header's own link wins where the stop names one: it knows the student's course. */
    open(stop) {
        this.#state.moveTo(stop.id);
        const address = (stop.link && document.querySelector(stop.link)?.href) || this.#route.address(stop);
        if (this.#route.isAt(stop, window.location.pathname)) this.arrive();
        else window.location.assign(address);
    }

    /** Shows this page's stop, or a way back when the page isn't one. */
    async arrive() {
        const visit = ++this.#visit;
        this.#clear();
        const running = this.#route.stop(this.#state.stopId);
        if (!running) return;
        const stop = this.#route.stopAt(window.location.pathname, running.id);
        if (!stop) {
            this.#pause(running);
            return;
        }
        this.#state.moveTo(stop.id);
        const target = await Spotlight.find(stop.targets);
        if (visit !== this.#visit) return;
        this.#show(stop, target);
    }

    #show(stop, target) {
        this.#card = new CoachCard(this.#route, stop, {
            next: () => this.#next(stop), back: () => this.open(this.#route.previous(stop)), end: () => this.end(), jump: to => this.open(to),
        });
        this.#card.show();
        this.#spotlight.show(target);
        this.#card.raise();
        this.#spotlight.keepInView(this.#card.docked ? this.#card.height : 0);
        document.addEventListener('keydown', this.#onKey);
        this.#state.markSeen(stop.id);
    }

    #next(stop) {
        const next = this.#route.next(stop);
        if (next) {
            this.open(next);
            return;
        }
        this.#state.finish();
        window.location.assign(this.#mapUrl);
    }

    #pause(stop) {
        const { texts } = this.#route;
        TourNote.show(TourDom.fill(texts.paused, { stop: stop.title }), [
            { text: texts.back_to_tour, onClick: () => this.open(stop) },
            { text: texts.end, onClick: () => this.end() },
        ]);
    }

    end() {
        this.#visit += 1;
        this.#state.end();
        this.#clear();
        this.sayWhereItIs();
    }

    sayWhereItIs() {
        const { texts } = this.#route;
        TourNote.show(texts.ended, [{ text: texts.open_map, href: this.#mapUrl }, { text: texts.close }], { seconds: 8 });
    }

    #clear() {
        TourNote.hide();
        document.removeEventListener('keydown', this.#onKey);
        this.#spotlight.hide();
        this.#card?.hide();
        this.#card = null;
    }
}
