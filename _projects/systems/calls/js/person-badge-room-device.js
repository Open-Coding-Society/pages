// The "Room device" badge beside the room's own camera and mic in People (data/person_badges/room-device.yml):
// a paired TV that joined the call as the room (a service identity, never a student or a supervisor).
export class RoomDeviceBadge {
  static KIND = 'room-device';

  static badgeFor(person, context) {
    const words = context.text ?? context.entry?.text;
    if (!words?.badge || !person?.identity) return null;
    const listed = context.state?.section?.('people')?.[person.identity];
    const kind = person.service ?? listed?.service;
    return kind === RoomDeviceBadge.KIND ? { text: words.badge, tone: 'neutral' } : null;
  }
}
