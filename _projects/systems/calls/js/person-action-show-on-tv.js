// "Show on the room TV" in each person's People row and tile menu (data/person_actions/show-on-tv.yml,
// moderators, Galène only): the kit's one ask path. Show asks the person (they answer Show it or Not
// now); while asked it reads "Stop asking"; while shown, "Take off the room TV". Hide clears the Allow.
import { CallConsent } from './call-consent.js';

export class ShowOnTvAction {
  /** [{id, label, run}] for this person, or none (yourself, mesh, or no words to show). */
  static actionsFor(person, context) {
    const words = context.text ?? context.entry?.text;
    const room = context.room;
    if (!words?.show || !person?.identity || person.isSelf || room?.media !== 'galene' || !room?.canModerate) return [];
    const hide = () => context.api.hide(room.id, person.identity);
    if (CallConsent.isShown(context.state, person.identity)) return [{ id: 'show-on-tv', label: words.hide, run: hide }];
    if (CallConsent.isAsking(context.state, person.identity)) return [{ id: 'show-on-tv', label: words.stop_asking, run: hide }];
    return [{ id: 'show-on-tv', label: words.show, run: () => context.api.show(room.id, person.identity) }];
  }
}
