// The stage's QR codes: the feedback QR on a room TV and the clicker link on the lineup. The
// vendored qrcode.js (assets/js/vendor/qrcode.js, the microblog's QR library) makes the code and
// this draws it as one SVG path in currentColor, so the grammar's ocs__qr-code tile colours it
// (dark modules on white with a quiet zone in every theme). The library's own tag builders return
// markup strings, so they aren't used: the code is built as elements, never parsed from markup.
const SVG = 'http://www.w3.org/2000/svg';
// Modules of quiet zone round the code; the tile pads it too.
const QUIET = 2;

/** StageQr.load(baseurl) gives the qrcode library; StageQr.svg(qrcode, url, label) draws one code. */
export class StageQr {
  static PATH = '/assets/js/vendor/qrcode.js';
  static QUIET = QUIET;

  // A classic script that defines the global qrcode, loaded once with a <script> tag the way the
  // microblog and GaleneScript do. It comes from this site, so it needs no integrity hash.
  static load(baseurl = '') {
    if (typeof window.qrcode === 'function') return Promise.resolve(window.qrcode);
    const src = `${baseurl}${StageQr.PATH}`;
    window.__ocsCallScripts = window.__ocsCallScripts || {};
    if (!window.__ocsCallScripts[src]) {
      window.__ocsCallScripts[src] = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.onload = () => (typeof window.qrcode === 'function'
          ? resolve(window.qrcode)
          : reject(new Error(`${src} loaded without qrcode`)));
        script.onerror = () => {
          delete window.__ocsCallScripts[src];
          reject(new Error(`Could not load ${src}`));
        };
        document.head.appendChild(script);
      });
    }
    return window.__ocsCallScripts[src];
  }

  /** An <svg role="img"> of the code for url: one path of each row's dark runs, in currentColor. */
  static svg(qrcode, url, label) {
    const code = qrcode(0, 'M');
    code.addData(url);
    code.make();
    const count = code.getModuleCount();
    const runs = [];
    for (let row = 0; row < count; row += 1) {
      let column = 0;
      while (column < count) {
        if (!code.isDark(row, column)) {
          column += 1;
        } else {
          const start = column;
          while (column < count && code.isDark(row, column)) column += 1;
          const length = column - start;
          runs.push(`M${start + QUIET} ${row + QUIET}h${length}v1h-${length}z`);
        }
      }
    }
    const size = count + QUIET * 2;
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', label);
    svg.setAttribute('shape-rendering', 'crispEdges');
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('fill', 'currentColor');
    path.setAttribute('d', runs.join(''));
    svg.append(path);
    return svg;
  }
}
