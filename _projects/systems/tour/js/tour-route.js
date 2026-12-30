/** The stops in order, from the route file the build writes for this site. */
export class TourRoute {
    constructor({ parts, texts, quiet = [] }, baseurl = '') {
        this.texts = texts;
        this.parts = parts;
        this.quiet = quiet;
        this.baseurl = baseurl;
        this.stops = parts.flatMap(part => part.stops.map(stop => ({ ...stop, part })));
    }

    static async load(url, baseurl) {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`The tour's route didn't load (${response.status})`);
        return new TourRoute(await response.json(), baseurl);
    }

    stop(id) { return this.stops.find(stop => stop.id === id) ?? null; }
    get first() { return this.stops[0]; }
    next(stop) { return this.stops[this.stops.indexOf(stop) + 1] ?? null; }
    previous(stop) { return this.stops[this.stops.indexOf(stop) - 1] ?? null; }
    number(stop) { return this.stops.indexOf(stop) + 1; }

    /** The first stop not seen yet, or the first one when all have been. */
    firstUnseen(seen) { return this.stops.find(stop => !seen.includes(stop.id)) ?? this.first; }

    address(stop) { return this.baseurl + stop.url; }

    /**
     * The stop a page belongs to. The running stop wins, so two stops may share a page; otherwise the
     * tour follows someone who opened another stop's page by themselves. Null anywhere else.
     */
    stopAt(pathname, runningId = null) {
        const running = this.stop(runningId);
        if (running && this.isAt(running, pathname)) return running;
        return this.stops.find(stop => this.isAt(stop, pathname)) ?? null;
    }

    isAt(stop, pathname) {
        const here = TourRoute.plain(pathname);
        if (stop.path) return `${here}/`.startsWith(this.baseurl + stop.path);
        return here === TourRoute.plain(this.address(stop));
    }

    isQuiet(pathname) {
        return this.quiet.some(path => TourRoute.plain(pathname) === TourRoute.plain(this.baseurl + path));
    }

    /** One spelling for an address: no query, hash, .html, index page or ending slash. */
    static plain(address) {
        return address.replace(/[?#].*$/, '').replace(/index\.html$/, '').replace(/\.html$/, '').replace(/\/+$/, '');
    }
}
