// The room joins its own call (setting calls.room-device.enabled, off by default): a paired TV with a camera
// and microphone joins the room's Galène call as the room itself, with the pass Spring gives only while the
// teacher turned the room device on for this TV and a supervisor is in the call (POST /displays/pass?join=1,
// roomPass). It sends its camera and microphone, hears the call, and leaves when the call stops being live or
// Spring sends it out with the last supervisor (WAITING_FOR_SUPERVISOR); it then asks again from time to time.
// The TV's notice and every call page's banner come from Spring's "room-device" section (room-device.js,
// display-health.js), so this layer draws nothing but the sound of the call. Mesh calls: the TV has no mesh
// route to join by yet, so under mesh the layer stays out.
import { CallModel } from './call-model.js';
import { CallRoom } from './call-room.js';
import { GaleneScript } from './galene-script.js';

const RETRY_MS = 15000;

/** RoomDeviceJoin.mount(layer, context) -> {wants(feed), update(feed), destroy()}. */
export class RoomDeviceJoin {
  static mount(layer, context) {
    return new RoomDeviceJoin(layer, context);
  }

  constructor(layer, context) {
    this.layer = layer;
    this.context = context;
    this.timers = context.timers ?? globalThis;
    this.now = context.now ?? (() => Date.now());
    this.devices = context.devices ?? globalThis.navigator?.mediaDevices ?? null;
    this.MediaStream = context.MediaStream ?? globalThis.MediaStream;
    this.room = null;
    this.joining = null;
    this.retryAt = 0;
    this.destroyed = false;
    this.sink = layer.ownerDocument.createElement('div'); // the call's sound plays here: the room hears who is in it
    this.sink.hidden = true;
    layer.appendChild(this.sink);
  }

  /** The layer shows nothing of its own. */
  wants() {
    return false;
  }

  update(feed) {
    if (!this.allowed(feed)) {
      this.leave();
      return;
    }
    if (this.room || this.joining || this.now() < this.retryAt) return;
    this.join();
  }

  /** Galène, a live room, the setting on (its feed section is there) and a source that can ask for the room's pass. */
  allowed(feed) {
    return feed?.kind === 'paired' && feed.room?.live === true && feed.room?.media === 'galene'
      && feed.sections?.['room-device'] !== undefined && typeof this.context.source?.roomPass === 'function';
  }

  join() {
    this.joining = (async () => {
      const pass = await this.context.source.roomPass();
      if (!pass || pass.media !== 'galene') {
        this.retryLater();
        return;
      }
      const tracks = await this.tracks();
      if (this.destroyed || (!tracks.audio && !tracks.video)) {
        this.stopped(tracks);
        this.retryLater();
        return;
      }
      const ServerConnection = await (this.context.loadGalene?.() ?? GaleneScript.load(this.context.baseurl));
      const room = new CallRoom({
        ServerConnection, devices: this.devices, MediaStream: this.MediaStream, audioSink: this.sink,
        onChange: (event) => this.changed(room, event),
      });
      this.room = room;
      try {
        await room.connect(pass.url, pass.group, pass.token, tracks);
      } catch (error) {
        this.stopped(tracks);
        throw error;
      }
      // The room needs the call's sound, not its pictures: the TV shows its board.
      room.sc?.request({ '': ['audio'] });
      if (this.destroyed || this.room !== room) room.disconnect();
    })().catch((error) => {
      console.warn('Calls: the room device could not join its call', error);
      this.room = null;
      this.retryLater();
    }).finally(() => {
      this.joining = null;
    });
  }

  /** The TV's own microphone and camera, either of which may be missing or refused. */
  async tracks() {
    const ask = async (constraints, kind) => {
      try {
        const stream = await this.devices.getUserMedia(constraints);
        return (kind === 'audio' ? stream.getAudioTracks() : stream.getVideoTracks())[0] ?? null;
      } catch (error) {
        console.warn(`Calls: the room device has no ${kind}`, error);
        return null;
      }
    };
    if (!this.devices?.getUserMedia) return { audio: null, video: null };
    return { audio: await ask({ audio: true }, 'audio'), video: await ask({ video: CallModel.CAMERA }, 'video') };
  }

  stopped(tracks) {
    [tracks?.audio, tracks?.video].forEach((track) => track?.stop());
  }

  retryLater() {
    this.retryAt = this.now() + RETRY_MS;
  }

  changed(room, event) {
    if (event.type !== 'disconnected' || room !== this.room) return;
    this.room = null;
    this.retryLater();
  }

  leave() {
    const room = this.room;
    this.room = null;
    room?.disconnect();
  }

  destroy() {
    this.destroyed = true;
    this.leave();
    this.sink.remove();
  }
}
