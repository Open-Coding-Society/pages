// The one kind of error every source rejects with. It has its own file so that the sample never loads js/vr-source.js.

/** A request that didn't work. `message` is ready to show, and `status` is the HTTP status, 0 when no answer arrived. */
export class SourceError extends Error {
  constructor(message, status = 0, options = {}) {
    super(message, options);
    this.name = 'SourceError';
    this.status = status;
  }
}
