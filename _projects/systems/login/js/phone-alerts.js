// The optional "Text me when I get a message" fields on /login. A phone number typed there is
// saved to Spring (PUT /api/notifications/phone, Messages' notification settings) right after a
// sign-in that reached Spring, so texts about new messages start at once. Leaving it blank
// changes nothing, so a number saved before is kept. Texts can be switched off, and the number
// changed or removed, from the top of Messages (/dm).
//
// Published to assets/js/login/ beside login-page.js, which imports it.

// What the page accepts before it asks Spring, which checks again (PhoneNumbers.normalize):
// 10 digits, or 11 starting with 1, or + and a country code; spaces, dots, dashes and brackets
// are fine.
export function phoneLooksValid(typed) {
    const value = String(typed ?? '').trim();
    if (!value) return true; // optional
    if (!/^[+0-9 ().-]+$/.test(value)) return false;
    const digits = value.replace(/\D/g, '');
    if (value.startsWith('+')) return digits.length >= 10 && digits.length <= 15;
    return digits.length === 10 || (digits.length === 11 && digits.startsWith('1'));
}

// The phone and carrier as typed, or null when the phone field is empty or missing.
export function readPhoneFields(doc = document) {
    const phone = doc.getElementById('loginPhone')?.value?.trim() || '';
    if (!phone) return null;
    return { phone, carrier: doc.getElementById('loginCarrier')?.value || '' };
}

// Saves the phone for text alerts. Resolves { ok, message } and never rejects: a sign-in that
// worked is never held up by this. Gives up after `timeoutMs` so the redirect isn't held up either.
export async function savePhoneForAlerts({ javaURI, fetchOptions, phone, carrier, timeoutMs = 5000 }) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
        const response = await fetch(`${javaURI}/api/notifications/phone`, {
            ...fetchOptions,
            method: 'PUT',
            body: JSON.stringify({ phone, carrier }),
            ...(controller ? { signal: controller.signal } : {}),
        });
        if (response.ok) return { ok: true, message: 'Text alerts are on for your phone.' };
        let reason = '';
        try {
            reason = (await response.json())?.error || '';
        } catch (_) {
            // no body to read
        }
        return { ok: false, message: reason || 'Your phone number could not be saved. Add it later from Messages.' };
    } catch (_) {
        return { ok: false, message: 'Your phone number could not be saved. Add it later from Messages.' };
    } finally {
        if (timer) clearTimeout(timer);
    }
}
