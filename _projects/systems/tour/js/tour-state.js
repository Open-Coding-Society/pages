/**
 * What this browser remembers about the tour. The running stop is kept per tab, so a tour in one tab
 * never opens in another; the rest is kept for next time. Storage can be turned off (private
 * browsing), so a read gives nothing and a write does nothing instead of throwing.
 */
export class TourState {
    static STOP = 'ocs-tour-stop';
    static INVITED = 'ocs-tour-invited';
    static SEEN = 'ocs-tour-seen';
    static FINISHED = 'ocs-tour-finished';
    /** The running stop after the last one: on the way to the finished map. */
    static ARRIVING = '#map';

    #tab;
    #browser;

    constructor({ tab, browser }) {
        this.#tab = tab;
        this.#browser = browser;
    }

    static ofPage(page = window) {
        const storage = name => { try { return page[name]; } catch { return null; } };
        return new TourState({ tab: storage('sessionStorage'), browser: storage('localStorage') });
    }

    /** Someone just created this account: welcome them once they sign in, and nobody else on a shared computer. */
    invite(uid) { TourState.#write(this.#browser, TourState.INVITED, uid); }
    /** The new member's user ID, or null when nobody is waiting for a welcome. */
    get invited() { return TourState.#read(this.#browser, TourState.INVITED); }
    answerInvite() { TourState.#remove(this.#browser, TourState.INVITED); }

    /** The id of the stop this tab is on, or null when no tour is running. */
    get stopId() {
        const id = TourState.#read(this.#tab, TourState.STOP);
        return id === TourState.ARRIVING ? null : id;
    }

    moveTo(stopId) {
        this.answerInvite();
        TourState.#write(this.#tab, TourState.STOP, stopId);
    }

    end() { TourState.#remove(this.#tab, TourState.STOP); }

    /** The ids of the stops seen so far, for the map. */
    get seen() {
        try {
            const seen = JSON.parse(TourState.#read(this.#browser, TourState.SEEN) || '[]');
            return Array.isArray(seen) ? seen : [];
        } catch {
            return [];
        }
    }

    markSeen(stopId) {
        if (this.seen.includes(stopId)) return;
        TourState.#write(this.#browser, TourState.SEEN, JSON.stringify([...this.seen, stopId]));
    }

    finish() {
        TourState.#write(this.#browser, TourState.FINISHED, 'yes');
        TourState.#write(this.#tab, TourState.STOP, TourState.ARRIVING);
    }

    get finished() { return TourState.#read(this.#browser, TourState.FINISHED) !== null; }

    /** True once, when the map page opens straight from the last stop. */
    takeArrival() {
        if (TourState.#read(this.#tab, TourState.STOP) !== TourState.ARRIVING) return false;
        this.end();
        return true;
    }

    startOver() {
        for (const key of [TourState.SEEN, TourState.FINISHED]) TourState.#remove(this.#browser, key);
        this.end();
    }

    static #read(storage, key) { try { return storage?.getItem(key) ?? null; } catch { return null; } }
    static #write(storage, key, value) { try { storage?.setItem(key, value); } catch { /* full or turned off */ } }
    static #remove(storage, key) { try { storage?.removeItem(key); } catch { /* turned off */ } }
}
