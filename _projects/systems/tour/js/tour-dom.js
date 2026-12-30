/** Builds elements for the tour. Text always goes in as text, never as markup. */
export class TourDom {
    /**
     * Makes one element. `text` sets its text, `on` maps events to handlers, every other name is an
     * attribute; an attribute that is false, null or undefined is left out.
     */
    static make(tag, { text, on = {}, ...attributes } = {}, ...children) {
        const element = document.createElement(tag);
        for (const [name, value] of Object.entries(attributes)) {
            if (value === false || value === null || value === undefined) continue;
            element.setAttribute(name, value === true ? '' : value);
        }
        if (text !== undefined) element.textContent = text;
        for (const [event, handler] of Object.entries(on)) element.addEventListener(event, handler);
        element.append(...children.filter(Boolean));
        return element;
    }

    static icon(name) {
        return TourDom.make('i', { class: `fas ${name}`, 'aria-hidden': 'true' });
    }

    /** Shows a popover="manual" element above the page; a browser without popovers just gets it in place. */
    static raise(element) {
        document.body.append(element);
        element.showPopover?.();
    }

    /** Fills the {names} in a sentence from tour.yml. */
    static fill(sentence, values) {
        return sentence.replace(/\{(\w+)\}/g, (whole, name) => values[name] ?? whole);
    }
}
