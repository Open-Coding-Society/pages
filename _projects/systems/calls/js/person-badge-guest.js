// The "Guest" badge beside a guest speaker's name in People (data/person_badges/guest.yml): someone who
// joined from a teacher's invite link (pages/guest.md), never a student, a mentor or a teacher. Spring
// lists a guest with ROLE_CALL_GUEST among their roles and in the room's "guests" section
// (CallGuestSection), so the badge shows from either. See docs/guests.md.
export class GuestBadge {
  static ROLE = 'ROLE_CALL_GUEST';

  static badgeFor(person, context) {
    const words = context.text ?? context.entry?.text;
    if (!words?.badge || !person?.identity) return null;
    return GuestBadge.isGuest(person, context.state) ? { text: words.badge, tone: 'neutral' } : null;
  }

  /** Whether the room lists this person as a guest: by their roles, or in its guests section. */
  static isGuest(person, state) {
    const listed = state?.section?.('people')?.[person.identity];
    const roles = [person.roles, listed?.roles].find((list) => Array.isArray(list)) ?? [];
    if (roles.includes(GuestBadge.ROLE)) return true;
    const guests = state?.section?.('guests');
    return Boolean(guests && typeof guests === 'object' && Object.hasOwn(guests, person.identity));
  }
}
