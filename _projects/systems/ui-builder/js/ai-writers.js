// What can write a page for this person: a Gemini or Groq key they saved in their Profile, the
// school's own AI, both or neither. Their own key goes first and is quick; the school's AI takes
// minutes for a whole page. The form says which before anybody presses Build. The school's AI can be
// off for hours: Spring looks whether it is back after 10 minutes, then less and less often.
export class AiWriters {
  constructor({ ownKey = false, house = false } = {}) {
    this.ownKey = ownKey === true;
    this.house = house === true;
  }

  // Nothing can write a page for them now, so asking would only fail.
  get nobody() { return !this.ownKey && !this.house; }

  // The editor's words about it (editor.<key>).
  get noteKey() {
    return this.ownKey ? 'ai_by_own_key' : 'ai_by_house';
  }

  get waitKey() {
    return this.ownKey ? 'ai_wait_own_key' : 'ai_wait_house';
  }
}
