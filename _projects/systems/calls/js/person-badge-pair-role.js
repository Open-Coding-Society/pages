// Pair mode's badge in People (data/person_badges/pair-role.yml): Driver beside whoever drives now, Navigator beside
// everyone else in the call while pair mode runs (teachers and mentors navigate), nothing for a guest or a device.
// The room's pair section says who drives (Spring's CallPairs). The TV never shows it: a TV shows roles only.
import { PairModel } from './pair-model.js';

export class PairRoleBadge {
  static badgeFor(person, context) {
    const words = context.text ?? context.entry?.text;
    const pair = context.state?.section?.('pair');
    if (!words?.driver || !words?.navigator || !pair || !person?.identity || PairModel.device(person)) return null;
    return pair.driver === person.identity ? { text: words.driver, tone: 'good' } : { text: words.navigator, tone: 'neutral' };
  }
}
