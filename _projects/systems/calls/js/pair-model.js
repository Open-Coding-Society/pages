// Pair mode (docs/code-together.md): the page's view of Spring's CallPairs. Who may drive (team members in the call;
// a mentor only with "Mentor can drive"; never a teacher, an admin, a guest, a TV or a captions device), who is up
// next (the order wraps and skips anyone not in the call, and someone who comes back keeps their place), and how
// long the turn has left by the server's clock.
const NEVER_DRIVE = new Set(['ROLE_TEACHER', 'ROLE_ADMIN', 'ROLE_CALL_GUEST', 'ROLE_CALL_DISPLAY', 'ROLE_CALL_CAPTIONS']);
const DEVICES = new Set(['ROLE_CALL_GUEST', 'ROLE_CALL_DISPLAY', 'ROLE_CALL_CAPTIONS']);
const MENTOR = 'ROLE_MENTOR';

/** PairModel.drivers(people, {mentorCanDrive}); upNext(pair, present); left(pair, now, offset); clock(ms); newTurn(before, after). */
export class PairModel {
  static rolesOf(person) {
    return Array.isArray(person?.roles) ? person.roles : [];
  }

  static drivers(people, { mentorCanDrive = false } = {}) {
    return (Array.isArray(people) ? people : []).filter((person) => {
      const roles = PairModel.rolesOf(person);
      if (roles.some((role) => NEVER_DRIVE.has(role))) return false;
      return mentorCanDrive || !roles.includes(MENTOR);
    }).map((person) => person.identity);
  }

  /** Whether this person is a guest or a device, who neither drives nor navigates. */
  static device(person) {
    return PairModel.rolesOf(person).some((role) => DEVICES.has(role));
  }

  static upNext(pair, present) {
    if (!pair || !Array.isArray(pair.order)) return null;
    const here = new Set(present);
    const at = pair.order.indexOf(pair.driver);
    for (let step = 1; step < pair.order.length; step += 1) {
      const next = pair.order[(at + step + pair.order.length) % pair.order.length];
      if (next !== pair.driver && here.has(next)) return next;
    }
    return null;
  }

  static left(pair, now, offset = 0) {
    if (!pair) return 0;
    if (pair.paused) return Math.max(0, Number(pair.remainingMs) || 0);
    const ends = Date.parse(pair.turnEndsAt ?? '');
    return Number.isNaN(ends) ? 0 : Math.max(0, ends - (now + offset));
  }

  /** m:ss, rounded up, so the last second reads 0:01. */
  static clock(ms) {
    const seconds = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  /** Whether a pair section starts a new turn (a new driver, or the same driver's next turn), not a pause or resume. */
  static newTurn(before, after) {
    if (!after) return false;
    if (!before) return true;
    return before.driver !== after.driver || before.turnStartedAt !== after.turnStartedAt && !after.paused && !before.paused;
  }
}
