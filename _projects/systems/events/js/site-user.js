/**
 * Whether the site header has found someone signed in. The header (login's navbar) sets window.user
 * when its check answers (null for a signed-out visitor) and fires "ocs:user" on the document, so
 * a page can wait for that instead of asking Spring itself and drawing a 401 in the console.
 */
export class SiteUser {
  static EVENT = 'ocs:user';
  static WAIT_MS = 5000;

  /**
   * Resolves true when someone is signed in, false when nobody is. When the header never answers in
   * time (no header on the page, or its check failed), resolves true, so the page asks Spring as before.
   */
  static signedIn({ window = globalThis.window, document = globalThis.document, timers = globalThis, waitMs = SiteUser.WAIT_MS } = {}) {
    if (window?.user !== undefined) return Promise.resolve(Boolean(window.user));
    return new Promise(resolve => {
      const done = answer => {
        timers.clearTimeout(timer);
        document.removeEventListener(SiteUser.EVENT, onUser);
        resolve(answer);
      };
      const onUser = event => done(Boolean(event.detail));
      const timer = timers.setTimeout(() => done(true), waitMs);
      document.addEventListener(SiteUser.EVENT, onUser);
    });
  }
}
