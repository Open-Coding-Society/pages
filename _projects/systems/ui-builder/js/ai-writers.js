// What can write a page for this person: a Gemini or Groq key they saved in their Profile, the
// school's own AI, the school's Groq key, or nothing. Their own key goes first and is quick; the
// school's AI takes minutes for a whole page. That one can be off for hours (Spring looks whether it is
// back after 10 minutes, then less and less often), and only then a small daily share of the school's
// Groq key writes. Groq is an outside company, so the form says so before anybody presses Build.
export class AiWriters {
  // The reasons an answer didn't come (AiError) after which something else may write the next one.
  static CHANGED = new Set(['off', 'own_key', 'groq', 'unavailable']);

  // groq: 'ready', 'used_up' for today or 'busy', as Spring says; missing while it isn't offered.
  constructor({ ownKey = false, house = false, groq = '' } = {}) {
    this.ownKey = ownKey === true;
    this.house = house === true;
    this.groq = groq === 'ready' && !this.house;
    this.groqOut = ['used_up', 'busy'].includes(groq) ? groq : '';
  }

  // Nothing can write a page for them now, so asking would only fail.
  get nobody() { return !this.ownKey && !this.house && !this.groq; }

  // Groq alone writes: it takes less at once than the others (limits.groq_max).
  get onlyGroq() { return this.groq && !this.ownKey; }

  // The editor's words about it (editor.<key>): who writes, where the words go, how long it takes, and
  // what the Change with AI dialog says ('' for nothing).
  get noteKey() {
    if (this.ownKey) return this.groq ? 'ai_by_own_key_or_groq' : 'ai_by_own_key';
    return this.groq ? 'ai_by_groq' : 'ai_by_house';
  }

  get sentToKey() {
    if (!this.groq) return 'ai_sent_to';
    return this.ownKey ? 'ai_sent_to_own_key_or_groq' : 'ai_sent_to_groq';
  }

  get waitKey() {
    return this.ownKey || this.groq ? 'ai_wait_own_key' : 'ai_wait_house';
  }

  get changeKey() {
    if (!this.groq) return '';
    return this.ownKey ? 'ai_change_by_own_key_or_groq' : 'ai_change_by_groq';
  }

  // Why nothing can write, when nobody can.
  get offKey() {
    if (this.groqOut === 'used_up') return 'ai_off_used_up';
    return this.groqOut === 'busy' ? 'ai_off_busy' : 'ai_off';
  }
}
