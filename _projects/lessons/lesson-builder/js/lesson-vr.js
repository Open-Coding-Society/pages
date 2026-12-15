// What the lesson VR pages share: A-Frame (pinned, loaded once), the spectator camera that lets the class
// watch the player, and the site's QR code library. The games are in js/lesson-vr-games.js and what
// they're made from in js/lesson-vr-recipe.js.

export const AFRAME_URL = 'https://aframe.io/releases/1.7.0/aframe.min.js';
/** The class view: 16:9, small enough for a Quest to draw twice and send without stutter. */
export const SPECTATOR = Object.freeze({ width: 960, height: 540, fps: 20, fov: 80 });

/** Loads A-Frame once; every scene on the page shares it. */
export function loadAframe() {
  if (window.AFRAME) return Promise.resolve(window.AFRAME);
  window.__ocsAframe = window.__ocsAframe || new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = AFRAME_URL;
    script.onload = () => (window.AFRAME ? resolve(window.AFRAME) : reject(new Error('A-Frame loaded without AFRAME')));
    script.onerror = () => {
      window.__ocsAframe = null;
      reject(new Error('The 3D library could not load. Check your connection and reload.'));
    };
    document.head.append(script);
  });
  return window.__ocsAframe;
}

/**
 * `ocs-spectator` draws the scene from the player's eyes on a small canvas of its own. In the headset,
 * A-Frame draws into the XR layer and the page's canvas stops changing, so this is what gets sent.
 */
function registerSpectator(AFRAME) {
  if (AFRAME.components['ocs-spectator']) return;
  const { THREE } = AFRAME;
  AFRAME.registerComponent('ocs-spectator', {
    init() {
      this.canvas = document.createElement('canvas');
      this.canvas.width = SPECTATOR.width;
      this.canvas.height = SPECTATOR.height;
      this.renderer = null;
      this.camera = new THREE.PerspectiveCamera(SPECTATOR.fov, SPECTATOR.width / SPECTATOR.height, 0.05, 1000);
      this.last = 0;
      this.stream = null;
    },
    /** A video of the player's view, made the first time it's asked for. */
    getStream() {
      if (!this.renderer) {
        this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, preserveDrawingBuffer: true });
        this.renderer.setSize(SPECTATOR.width, SPECTATOR.height, false);
        this.renderer.outputColorSpace = this.el.renderer.outputColorSpace;
      }
      this.stream = this.stream || this.canvas.captureStream(SPECTATOR.fps);
      return this.stream;
    },
    tick(time) {
      if (!this.renderer || time - this.last < 1000 / SPECTATOR.fps) return;
      this.last = time;
      const xr = this.el.renderer.xr;
      // In the headset, three.js sets the XR camera's world matrix every frame from the headset's pose.
      // On a laptop, update the camera with its parents, since the camera rig may have moved.
      const eyes = xr.isPresenting ? xr.getCamera() : this.el.camera;
      if (!eyes) return;
      if (!xr.isPresenting) eyes.updateWorldMatrix(true, false);
      eyes.matrixWorld.decompose(this.camera.position, this.camera.quaternion, this.camera.scale);
      this.renderer.render(this.el.object3D, this.camera);
    },
    remove() {
      this.stream?.getTracks().forEach((track) => track.stop());
      this.renderer?.dispose();
    },
  });
}

/** A-Frame, loaded, with the spectator camera registered. */
export async function prepareAframe() {
  const AFRAME = await loadAframe();
  registerSpectator(AFRAME);
  return AFRAME;
}

/** The spectator video of a game's scene. */
export function spectatorStream(scene) {
  return scene.components['ocs-spectator'].getStream();
}

let qrLoading = null;
/** The site's vendored QR library (assets/js/vendor/qrcode.js), loaded once. */
export function loadQr(baseurl) {
  if (window.qrcode) return Promise.resolve(window.qrcode);
  qrLoading = qrLoading || new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `${baseurl}/assets/js/vendor/qrcode.js`;
    script.onload = () => resolve(window.qrcode);
    script.onerror = () => {
      qrLoading = null;
      reject(new Error('The QR code library did not load.'));
    };
    document.head.append(script);
  });
  return qrLoading;
}
