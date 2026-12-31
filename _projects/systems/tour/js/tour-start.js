import { TourGuide } from './tour-guide.js';
import { TourMap } from './tour-map.js';
import { TourRoute } from './tour-route.js';
import { TourState } from './tour-state.js';
import { TourWelcome } from './tour-welcome.js';

/** Decides what a page does for the tour: carry it on, welcome someone new, or run the map. */
export class TourStart {
    static async page({ routeUrl, mapUrl, baseurl, currentUser }) {
        let route;
        try {
            route = await TourRoute.load(routeUrl, baseurl);
        } catch (error) {
            console.warn('The tour is waiting for the next page:', error); // the page itself is fine without it
            return;
        }
        const state = TourState.ofPage();
        const guide = new TourGuide({ route, state, mapUrl });
        const map = document.querySelector('[data-tour-map]');
        if (map) new TourMap(map, { route, state, guide }).start();
        else if (state.stopId) await guide.arrive();
        if (state.invited && !state.stopId && !route.isQuiet(window.location.pathname)) {
            await TourStart.#welcome({ route, state, guide, currentUser });
        }
    }

    /** Waits until the new member is the one signed in: right after sign-up nobody is yet. */
    static async #welcome({ route, state, guide, currentUser }) {
        const user = await currentUser().catch(() => null);
        if (user?.uid !== state.invited) return;
        state.answerInvite();
        const firstName = String(user.name ?? '').trim().split(/\s+/)[0];
        TourWelcome.show(route, firstName, { start: () => guide.open(route.first), later: () => guide.sayWhereItIs() });
    }
}
