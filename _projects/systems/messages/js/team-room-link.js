// The "Team room" link with a group's actions. A capstone team chats in a Messages group, and its
// room page lists the team's calls, plans and chat. Which groups have a room comes from
// /capstone/teams.json ([{ group, title, url }], made by the capstone system), read once per page
// and matched by the group's exact name, the way the capstone plugin checks team_group. dm.md
// passes the file's address only when the capstone system is built; without it, or when the read
// fails, or for a group with no entry, there is no link.

// A room page is on this site: a path, never another site's address or a script.
const SITE_PATH = /^\/(?!\/)/;

/** Shows the Team room link for the open conversation, when it has a room. */
export class TeamRoomLink {
  #link;
  #teamsUrl;
  #readJson;
  #rooms = null; // the read of teams.json: a promise of group name → { url, title }
  #showing = 0; // a newer show() makes an older one's answer stale

  /**
   * @param {object} options
   * @param {HTMLAnchorElement|null} options.link the group actions' link (absent on a site without it)
   * @param {string|null} options.teamsUrl /capstone/teams.json under the site's baseurl, or null
   * @param {Function} options.readJson readJson(url) resolves the file's JSON (tests pass a stand-in)
   */
  constructor({ link, teamsUrl, readJson = TeamRoomLink.read }) {
    this.#link = link || null;
    this.#teamsUrl = typeof teamsUrl === 'string' && teamsUrl ? teamsUrl : null;
    this.#readJson = readJson;
  }

  /** The site's own file, read like any page on it. */
  static async read(url) {
    const response = await fetch(url, { credentials: 'same-origin' });
    if (!response.ok) throw new Error(`GET ${url} answered HTTP ${response.status}`);
    return response.json();
  }

  /** teams.json's entries by group name, keeping only rooms on this site. */
  static roomsFrom(list) {
    const rooms = new Map();
    if (!Array.isArray(list)) return rooms;
    list.forEach(entry => {
      if (typeof entry?.group !== 'string' || typeof entry.url !== 'string' || !SITE_PATH.test(entry.url)) return;
      rooms.set(entry.group, { url: entry.url, title: typeof entry.title === 'string' ? entry.title : '' });
    });
    return rooms;
  }

  /**
   * Shows the link when the open conversation is a group with a room.
   * @param {'group'|'dm'} kind
   * @param {string} name the group's name
   */
  async show(kind, name) {
    const showing = ++this.#showing;
    this.#setHidden(true);
    if (!this.#link || !this.#teamsUrl || kind !== 'group' || !name) return;
    const room = (await this.#roomsByName()).get(name);
    if (!room || showing !== this.#showing) return;
    this.#link.setAttribute('href', room.url);
    if (room.title) this.#link.setAttribute('title', room.title);
    else this.#link.removeAttribute('title');
    this.#setHidden(false);
  }

  /** No conversation is open. */
  hide() {
    this.#showing += 1;
    this.#setHidden(true);
  }

  #setHidden(hidden) {
    this.#link?.classList.toggle('hidden', hidden);
  }

  // Read once: a failed read leaves the page without links until it reloads.
  #roomsByName() {
    if (!this.#rooms) {
      this.#rooms = Promise.resolve()
        .then(() => this.#readJson(this.#teamsUrl))
        .then(list => TeamRoomLink.roomsFrom(list))
        .catch(error => {
          console.warn('Messages: the capstone teams could not be read, so no group shows a Team room link', error);
          return new Map();
        });
    }
    return this.#rooms;
  }
}
