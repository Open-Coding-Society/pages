// Galène's browser client (protocol.js from galene-1.2.2, MIT), checked in unchanged at
// assets/js/vendor/galene-protocol.js and loaded once, only by the call page. It is a classic
// script that defines the global ServerConnection, so it goes in with a <script> tag, the way the
// microblog loads qrcode.js. It comes from this site, so it needs no integrity hash.

/** GaleneScript.load(baseurl) gives Galène's ServerConnection constructor. */
export class GaleneScript {
  static PATH = '/assets/js/vendor/galene-protocol.js';

  static load(baseurl = '') {
    if (typeof window.ServerConnection === 'function') return Promise.resolve(window.ServerConnection);
    const src = `${baseurl}${GaleneScript.PATH}`;
    window.__ocsCallScripts = window.__ocsCallScripts || {};
    if (!window.__ocsCallScripts[src]) {
      window.__ocsCallScripts[src] = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.onload = () => (typeof window.ServerConnection === 'function'
          ? resolve(window.ServerConnection)
          : reject(new Error(`${src} loaded without ServerConnection`)));
        script.onerror = () => {
          delete window.__ocsCallScripts[src];
          reject(new Error(`Could not load ${src}`));
        };
        document.head.appendChild(script);
      });
    }
    return window.__ocsCallScripts[src];
  }
}
