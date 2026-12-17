// What the paper answer cards read and check, with no page or network (js/answer-cards.js and
// js/card-scanner.js). A card carries a QR code of OCS1:<class>:<card>, printed upright with A at
// the top; a student holds the card with their answer's edge up, so the way the code is turned in the
// camera's picture is the answer. The class list is the class group's students only: no teacher, no
// mentors, and never an email. Card numbers follow Spring's CallQuizCards: 1 to 99, one student each.

const PREFIX = 'OCS1';
const MAX_CARD = 99;
const QUARTER = Math.PI / 2;

export class CardModel {
  static MAX_CARD = MAX_CARD;

  /** What a card's code says: OCS1:CSA:12. */
  static payload(course, card) {
    return `${PREFIX}:${course}:${card}`;
  }

  /** The card number in a code a scanner read, or null when it isn't one of this class's cards. */
  static read(raw, course) {
    const match = /^OCS1:([A-Za-z0-9]{1,32}):(\d{1,2})$/.exec(String(raw ?? ''));
    if (!match || match[1].toUpperCase() !== String(course ?? '').toUpperCase()) return null;
    const card = Number(match[2]);
    return card >= 1 && card <= MAX_CARD ? card : null;
  }

  /**
   * The answer a card is held up for, from the code's corners as a scanner found them (top-left,
   * top-right, bottom-right, bottom-left of the code, in the picture's pixels): 0 (A at the top)
   * to 3 (D), or null without corners. A card turned a little still reads as the nearest edge.
   */
  static choiceFrom(cornerPoints) {
    if (!Array.isArray(cornerPoints) || cornerPoints.length < 2) return null;
    const [first, second] = cornerPoints;
    const dx = Number(second?.x) - Number(first?.x);
    const dy = Number(second?.y) - Number(first?.y);
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || (dx === 0 && dy === 0)) return null;
    const quarters = Math.round(-Math.atan2(dy, dx) / QUARTER);
    return ((quarters % 4) + 4) % 4;
  }

  /** The class group's students by name ({uid, name}), from GET /api/groups/search?name=<class>. */
  static students(groups, course, myUid) {
    const group = (Array.isArray(groups) ? groups : []).find((each) => String(each?.name ?? '').trim().toUpperCase() === String(course).toUpperCase());
    const members = Array.isArray(group?.members) ? group.members : [];
    return members
      .filter((member) => member && typeof member.uid === 'string' && member.uid !== myUid && member.mentor !== true)
      .map((member) => ({ uid: member.uid, name: String(member.name ?? member.uid) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Cards 1, 2, 3 down the list. */
  static inOrder(students) {
    return students.map((student, index) => ({ card: index + 1, uid: student.uid }));
  }

  /** The first card number Spring would refuse ({uid, key, card}), or null; a student with no card is fine. */
  static problem(assignments) {
    const taken = new Set();
    for (const { uid, card } of assignments) {
      if (card === null || card === undefined) continue;
      if (!Number.isInteger(card) || card < 1 || card > MAX_CARD) return { uid, key: 'out_of_range', card };
      if (taken.has(card)) return { uid, key: 'duplicate', card };
      taken.add(card);
    }
    return null;
  }
}
