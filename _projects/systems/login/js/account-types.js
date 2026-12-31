// The account types the sign-up form offers, such as a student, a mentor or a guest. They are Flask's
// data (GET /api/signup-options), so a type or a name that changes there changes here too. The form
// follows what each type says about itself and never asks which type it is.
// Published to assets/js/login/; /login's starter passes this class to startLoginPage.
export class AccountTypes {
  // Flask's list, or the page's own (data/account_types.yml has the same fields), as the form uses it.
  // Null when there is no usable type in it, so the caller keeps the list it has.
  static read(list) {
    const types = Array.isArray(list) ? list.filter(AccountTypes.#isUsable).map(AccountTypes.#fromFlask) : [];
    return types.length > 0 ? types : null;
  }

  // The types someone can choose right now: one that needs the Guest Window only while it is open.
  static offered(types, windowOpen) {
    return types.filter((type) => windowOpen || !type.needsWindow);
  }

  // The first of these ids that is in the list, or else the list's first type.
  static choose(types, ...ids) {
    return ids.map((id) => types.find((type) => type.id === id)).find(Boolean) ?? types[0];
  }

  static #isUsable(type) {
    return [type?.id, type?.label].every((text) => typeof text === 'string' && text.trim() !== '');
  }

  // A field that is missing means what it means in Flask's account_types.json.
  static #fromFlask(type) {
    return {
      id: type.id,
      label: type.label,
      note: typeof type.note === 'string' ? type.note : '',
      asksSchool: type.asks_school !== false,
      emailRequired: type.email_required !== false,
      springAccount: type.spring_account !== false,
      googleStep: type.google_step === true,
      needsWindow: type.requires_open_window === true,
    };
  }
}
