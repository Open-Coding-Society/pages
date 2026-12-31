// What can write a page for this person: a Gemini or Groq key they saved in their Profile, the
// school's own AI, both or neither. Their own key goes first and is quick; the school's AI takes
// minutes for a whole page. The form says which before anybody presses Build.
export class AiWriters {
  constructor({ ownKey = false, house = false } = {}) {
    this.ownKey = ownKey === true;
    this.house = house === true;
  }

  // The editor's words about it (editor.<key>).
  get noteKey() {
    if (this.ownKey) return 'ai_by_own_key';
    return this.house ? 'ai_by_house' : 'ai_by_nobody';
  }

  get waitKey() {
    return this.ownKey ? 'ai_wait_own_key' : 'ai_wait_house';
  }
}
