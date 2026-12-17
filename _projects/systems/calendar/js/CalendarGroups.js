// ============================================
// CalendarGroups.js
// RESPONSIBILITY: The Group box's groups: which ones it still needs to list, which option an event
// reopens with, and the course an event saves as its period, from the group it's for.
// It does NOT: make API calls, render modals, or touch the DOM.
//
// Spring checks an event's period, a course home's Coming up and the calls room display
// show an event only on its course's home (or on every course home when it has no course),
// and the calendar's My Groups view shows it to that course's students. A group's course
// therefore has to be found even for a group the person saving isn't in, such as the class
// a teacher's call picks in the Group box. The group is found by its id, which the Group box's
// options carry, and by its exact name only for an option without one.
// ============================================

export class CalendarGroups {
  /**
   * The groups the Group box doesn't list yet, in order, for the page to add after the user's own
   * groups. A group is already listed when an option has its id (when it has no id, an option with its
   * exact name), so two groups with one name, which older data can have, each get an option and a
   * call can pick either by its id. A group without a name gets none, since an event keeps its group
   * by name.
   * @param {Array<{id: ?(string|number), name: ?string}>} groups - the groups GET /api/groups returns
   * @param {Array<{value: string, groupId: string}>} listed - the box's options: value is the group's
   *   name ('' for -- Select Group --) and groupId its id ('' for none)
   * @returns {Array} the groups to add, as given
   */
  static unlisted(groups, listed) {
    const ids = new Set(listed.filter((option) => option.groupId).map((option) => String(option.groupId)));
    const names = new Set(listed.map((option) => option.value));
    return (Array.isArray(groups) ? groups : []).filter((group) => {
      const name = String(group?.name || '');
      if (!name || (group.id == null ? names.has(name) : ids.has(String(group.id)))) return false;
      names.add(name);
      if (group.id != null) ids.add(String(group.id));
      return true;
    });
  }

  /**
   * The Group box option an event reopens with: the option with the event's group name, or, when two
   * groups share that name, the one whose group has the event's saved course, so saving an edit keeps
   * that course. With no course to go by, the first option with the name.
   * @param {Array<{value: string, groupId: string}>} options - the box's options, as unlisted takes them
   * @param {{groupName: ?string, period: ?string}} event - the event's group name and saved period
   * @param {...Array<{id: number, name: string, course: ?string}>} groupLists - as for course
   * @returns {number} the option's index, or -1 when no option has the name
   */
  static optionForEvent(options, event, ...groupLists) {
    const name = String(event?.groupName || '');
    const named = options.map((option, index) => ({ option, index })).filter(({ option }) => option.value === name);
    const period = String(event?.period || '').toUpperCase();
    const sameCourse = named.length > 1 && period
      ? named.find(({ option }) => CalendarGroups.course({ id: option.groupId, name: option.value }, ...groupLists) === period)
      : null;
    return (sameCourse || named[0])?.index ?? -1;
  }

  /**
   * The course of the chosen group, upper-cased as the calendar compares courses, or '' when it has
   * none or no list has that group.
   * @param {{id: ?(string|number), name: ?string}} group - the Group box's choice: its option's group
   *   id ('' for none) and value (the group's name; '' is -- Select Group --)
   * @param {...Array<{id: number, name: string, course: ?string}>} groupLists - searched in order: the
   *   user's own groups (GET /api/groups/person/{id}), then the groups GET /api/groups returns; a list that
   *   didn't load can be missing
   * @returns {string}
   */
  static course(group, ...groupLists) {
    const groups = groupLists.flatMap((list) => (Array.isArray(list) ? list : []));
    const id = group?.id == null ? '' : String(group.id);
    let found = null;
    if (id) found = groups.find((each) => each?.id != null && String(each.id) === id);
    else if (group?.name) found = groups.find((each) => each?.name === group.name);
    return found?.course ? String(found.course).toUpperCase() : '';
  }
}
