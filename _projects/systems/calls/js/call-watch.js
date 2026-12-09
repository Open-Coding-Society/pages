// A room display's view of one call on Galène (/calls/display/). It joins with Spring's
// watch-only pass (POST /api/calls/{id}/display: a token with no permissions, Galène's "observe"
// level), asks Galène only for shared screens, and says which one a moderator put on the display:
// the share of the person Spring's room people mark onDisplay. It sends nothing; Galène would
// refuse it anyway (an offer needs "present", a chat message "message"). Spring doesn't list it
// among the people, so nobody in the call sees it, and it never counts as one of them.

// Spring's reason for sending the display out (GaleneModerators): the call ended. Any other reason,
// such as REJOIN after Spring restarts, means the display lost the call and should ask again.
const SENT_OUT = Object.freeze({ ENDED: 'ended' });

const CALLBACKS = Object.freeze(['onconnected', 'onjoined', 'onuser', 'ondownstream', 'onusermessage', 'onclose']);

const own = (object, key) => object !== null && typeof object === 'object' && Object.hasOwn(object, key);

/**
 * new CallWatch({ServerConnection, onChange}). onChange({type: 'screen'}) fires whenever what
 * shown() returns may have changed, and, last of all, {type: 'disconnected', reason, why}: reason
 * is 'left' (the page let go), 'ended' or 'lost', and why is Spring's reason or null.
 */
export class CallWatch {
  /** The one thing a display asks Galène for: every shared screen, picture and sound. */
  static REQUEST = Object.freeze({ screenshare: Object.freeze(['video', 'audio']) });

  constructor({ ServerConnection, onChange }) {
    this.ServerConnection = ServerConnection;
    this.onChange = onChange;
    this.sc = null;
    this.listed = {}; // the room's people, as Spring last set them
    this.kickedWith = null;
    this.connected = false;
    this.leaving = false;
    this.ended = false;
  }

  /**
   * Joins with the display's pass (url, group and token from POST /api/calls/{id}/display) and asks
   * for the shared screens. Rejects if Galène can't be reached or refuses the pass.
   */
  connect(url, group, token) {
    return new Promise((resolve, reject) => {
      const sc = new this.ServerConnection();
      this.sc = sc;
      // A join that never happened: let go of Galène and say why, without a 'disconnected'.
      const fail = (error) => {
        if (this.connected) return;
        this.ended = true;
        this.unhook();
        sc.close();
        reject(error);
      };
      sc.onconnected = () => {
        sc.join(group, undefined, { type: 'token', token }).catch(fail);
      };
      sc.onjoined = (kind, joinedGroup, permissions, status, data, error, message) => {
        if (kind === 'fail') {
          fail(new Error(`Galène refused the display's pass: ${message || error || 'no reason given'}`));
          return;
        }
        if (kind === 'leave') {
          // Galène took the display out of the room; onclose says so. A close it asked for is already going.
          if (this.connected && !this.leaving) sc.close();
          return;
        }
        if (kind === 'join' || kind === 'change') this.listed = CallWatch.peopleIn(data);
        this.changed();
      };
      // Galène answers a join with "joined" and then adds the display as a user; a request goes after that.
      sc.onuser = (id, kind) => {
        if (kind === 'add' && id === sc.id && !this.connected) {
          try {
            sc.request(CallWatch.REQUEST);
          } catch (error) {
            fail(error);
            return;
          }
          this.connected = true;
          resolve();
        }
        this.changed();
      };
      sc.ondownstream = (c) => {
        c.ondowntrack = () => this.changed();
        c.onclose = () => this.changed();
        c.onerror = (error) => console.warn('Calls: a shared screen on the display failed', error);
      };
      sc.onusermessage = (id, dest, username, time, privileged, kind, error, message) => {
        // Only an operator's message counts, and Spring is the room's only operator.
        if (kind === 'kicked' && privileged) this.kickedWith = typeof message === 'string' ? message : null;
      };
      sc.onclose = () => {
        if (!this.connected) {
          fail(new Error('Could not reach the call server'));
          return;
        }
        this.finish(this.leaving ? 'left' : (own(SENT_OUT, this.kickedWith) ? SENT_OUT[this.kickedWith] : 'lost'));
      };
      sc.connect(url);
    });
  }

  /**
   * The share on the display: {identity, name, stream} of the person a moderator picked while they
   * are sharing a screen, or null. A camera is never shown.
   */
  shown() {
    if (!this.sc || this.ended) return null;
    const identity = Object.keys(this.listed).find((who) => this.listed[who]?.onDisplay === true);
    if (identity === undefined) return null;
    const share = Object.values(this.sc.down).find((c) => c.label === 'screenshare'
      && (this.sc.users[c.source]?.username ?? c.username) === identity
      && c.stream?.getVideoTracks().length > 0);
    if (!share) return null;
    const { name } = this.listed[identity];
    return { identity, name: typeof name === 'string' ? name : '', stream: share.stream };
  }

  /** Lets go of the call. The page calls it when it goes away. */
  disconnect() {
    if (!this.sc || this.ended || this.leaving) return;
    this.leaving = true;
    this.sc.close();
  }

  /** The room's people from Galène's group data, or none when Spring hasn't set them. */
  static peopleIn(data) {
    const people = data?.people;
    return people !== null && typeof people === 'object' && !Array.isArray(people) ? people : {};
  }

  finish(reason) {
    if (this.ended) return;
    this.ended = true;
    this.unhook();
    Object.values(this.sc.down).forEach((c) => {
      c.ondowntrack = null;
      c.onclose = null;
    });
    this.onChange({ type: 'disconnected', reason, why: reason === 'left' ? null : this.kickedWith });
  }

  unhook() {
    CALLBACKS.forEach((name) => { this.sc[name] = null; });
  }

  changed() {
    if (!this.ended) this.onChange({ type: 'screen' });
  }
}
