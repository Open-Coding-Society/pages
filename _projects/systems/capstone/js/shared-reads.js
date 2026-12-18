/**
 * One read per route for the Team Room's sections. Two sections that ask for the same GET (the pulse
 * and the capsule both read the team's light) share one request while it is in flight and for a few
 * seconds after, and any write to Spring forgets what was read, so a section that saves and reads
 * again sees its own change. A failed read is never kept, so asking again asks Spring again.
 *
 * SharedReads.wrap(api) answers an object that is the api with a sharing fetch, or the api itself
 * when it has no fetch to share.
 */
export class SharedReads {
  static TTL_MS = 5000;

  static wrap(api, { now = () => Date.now(), ttlMs = SharedReads.TTL_MS } = {}) {
    if (typeof api?.fetch !== 'function') return api;
    const reads = new Map(); // url -> { at, answer: Promise<Response> }
    const shared = Object.create(api);
    shared.fetch = (url, init) => {
      const method = String(init?.method ?? 'GET').toUpperCase();
      if (method !== 'GET') {
        reads.clear();
        return api.fetch(url, init);
      }
      const kept = reads.get(url);
      if (kept && now() - kept.at < ttlMs) return kept.answer.then(response => response.clone());
      const answer = Promise.resolve(api.fetch(url, init));
      reads.set(url, { at: now(), answer });
      answer.then(response => { if (!response?.ok) reads.delete(url); }, () => reads.delete(url));
      return answer.then(response => response.clone());
    };
    return shared;
  }
}
