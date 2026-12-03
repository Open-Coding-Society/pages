// Slack's :shortcodes:. Typing :tada: or :+1: in a message sends 🎉 or 👍. Only names in the
// table change, and only in the message's text, never inside a tag, so a link or a time such
// as 10:30:45 is left alone. Code blocks are a marker apart from the text, so code is never
// touched either.

const TABLE = Object.freeze({
  smile: '😄', grin: '😁', joy: '😂', rofl: '🤣', wink: '😉', blush: '😊', heart_eyes: '😍', star_struck: '🤩',
  thinking: '🤔', thinking_face: '🤔', neutral: '😐', expressionless: '😑', unamused: '😒', roll_eyes: '🙄', grimacing: '😬',
  relieved: '😌', pensive: '😔', sleepy: '😪', sleeping: '😴', sunglasses: '😎', nerd: '🤓', nerd_face: '🤓',
  confused: '😕', worried: '😟', open_mouth: '😮', astonished: '😲', flushed: '😳', pleading: '🥺', cry: '😢',
  sob: '😭', scream: '😱', angry: '😠', rage: '😡', exploding_head: '🤯', party: '🥳', partying_face: '🥳',
  hugs: '🤗', shush: '🤫', zipper_mouth: '🤐', skull: '💀', ghost: '👻', robot: '🤖', alien: '👽', poop: '💩',
  wave: '👋', '+1': '👍', thumbsup: '👍', '-1': '👎', thumbsdown: '👎', ok_hand: '👌', clap: '👏', raised_hands: '🙌',
  pray: '🙏', muscle: '💪', point_up: '☝️', point_right: '👉', point_left: '👈', eyes: '👀', handshake: '🤝',
  heart: '❤️', orange_heart: '🧡', yellow_heart: '💛', green_heart: '💚', blue_heart: '💙', purple_heart: '💜',
  broken_heart: '💔', sparkling_heart: '💖', fire: '🔥', sparkles: '✨', star: '⭐', star2: '🌟', zap: '⚡',
  boom: '💥', '100': '💯', tada: '🎉', confetti_ball: '🎊', balloon: '🎈', gift: '🎁', trophy: '🏆', medal: '🏅',
  rocket: '🚀', bulb: '💡', memo: '📝', pencil: '✏️', pushpin: '📌', paperclip: '📎', calendar: '📅', clock: '🕒',
  alarm_clock: '⏰', hourglass: '⌛', computer: '💻', keyboard: '⌨️', bug: '🐛', wrench: '🔧', hammer: '🔨', gear: '⚙️',
  lock: '🔒', key: '🔑', link: '🔗', books: '📚', book: '📖', mag: '🔍', chart: '📈', white_check_mark: '✅',
  check: '✅', heavy_check_mark: '✔️', x: '❌', warning: '⚠️', question: '❓', exclamation: '❗', no_entry: '⛔',
  coffee: '☕', pizza: '🍕', cake: '🍰', cookie: '🍪', apple: '🍎', taco: '🌮', sun: '☀️', cloud: '☁️',
  rainbow: '🌈', snowflake: '❄️', dog: '🐶', cat: '🐱', fox: '🦊', panda: '🐼', unicorn: '🦄', penguin: '🐧',
  shrug: '🤷', facepalm: '🤦', thumbs_up: '👍', thumbs_down: '👎', saluting_face: '🫡', melting_face: '🫠',
});

// A name between colons. Not after a letter, digit or slash, so "http://x:y:z" and 10:30:45 stay as typed.
const SHORTCODE = /(?<![\w/]):([a-z0-9_+-]{1,30}):/gi;

/**
 * The :shortcode: → emoji table, and replacing shortcodes in a message.
 */
export class EmojiShortcodes {
  /** Every shortcode name and its emoji. */
  static TABLE = TABLE;

  /**
   * The emoji for a name, or null.
   * @param {string} name without colons
   * @returns {string|null}
   */
  static emojiFor(name) {
    const key = String(name || '').toLowerCase();
    return Object.hasOwn(TABLE, key) ? TABLE[key] : null;
  }

  /**
   * A message's HTML with each known :shortcode: in its text changed to its emoji.
   * @param {string} html the composer's HTML (or plain text)
   * @returns {string}
   */
  static replace(html) {
    return String(html ?? '')
      .split(/(<[^>]*>)/)
      .map(part => (part.startsWith('<') ? part : part.replace(SHORTCODE, (whole, name) => EmojiShortcodes.emojiFor(name) || whole)))
      .join('');
  }

  /**
   * Shortcode names that start with what's typed, for a hint.
   * @param {string} prefix
   * @param {number} limit
   * @returns {Array<{name: string, emoji: string}>}
   */
  static suggest(prefix, limit = 8) {
    const start = String(prefix || '').toLowerCase();
    if (!start) return [];
    return Object.keys(TABLE).filter(name => name.startsWith(start)).slice(0, limit).map(name => ({ name, emoji: TABLE[name] }));
  }
}
