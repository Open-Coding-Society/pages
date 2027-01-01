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

  // Whether the type's Google step takes this email. The "@" keeps out one that only ends like a domain of
  // the type, and capitals don't matter: the same rule as Flask's, which checks the email again.
  static takesEmail(type, email) {
    return type.googleDomains.some((domain) => email.toLowerCase().endsWith(`@${domain.toLowerCase()}`));
  }

  // What those emails end in, for a sentence: "@a.example or @b.example".
  static emailEndings(type) {
    return new Intl.ListFormat('en', { type: 'disjunction' }).format(type.googleDomains.map((domain) => `@${domain}`));
  }

  static #isText(value) {
    return typeof value === 'string' && value.trim() !== '';
  }

  static #isUsable(type) {
    return AccountTypes.#isText(type?.id) && AccountTypes.#isText(type?.label);
  }

  // A field that is missing means what it means in Flask's account_types.json. Without a domain to check
  // there is no Google step.
  static #fromFlask(type) {
    const googleDomains = Array.isArray(type.google_domains) ? type.google_domains.filter(AccountTypes.#isText) : [];
    return {
      id: type.id,
      label: type.label,
      note: typeof type.note === 'string' ? type.note : '',
      asksSchool: type.asks_school !== false,
      emailRequired: type.email_required !== false,
      springAccount: type.spring_account !== false,
      googleStep: type.google_step === true && googleDomains.length > 0,
      googleDomains,
      googlePrompt: AccountTypes.#isText(type.google_prompt) ? type.google_prompt : 'Please sign in with Google to verify your email.',
      needsWindow: type.requires_open_window === true,
    };
  }
}
