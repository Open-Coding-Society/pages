// The two lists beside the conversation: your groups, then your direct messages. Each
// row is an ocs__nav-card link (/dm?group=<id> or /dm?dm=<id>), so a conversation opens
// from a bookmark or in a new tab; a plain click opens it in place. A search (`query`)
// keeps only the rows that match it (matchesConversationSearch).
import { conversationLabel, groupSubtitle, initialsFor, matchesConversationSearch } from './messages-model.js';

export const conversationHref = (kind, id) => `?${kind}=${encodeURIComponent(id)}`;

// emptyDmText is what an empty Direct messages list says, for a page that says why it is empty.
export function createSidebar({ groupList, dmList, onOpen, emptyDmText = 'No direct messages yet.' }) {
  function row(kind, id, title, detail, note, active) {
    const link = document.createElement('a');
    link.className = 'ocs__nav-card';
    link.href = conversationHref(kind, id);
    link.dataset.kind = kind;
    link.dataset.id = id;
    if (active?.kind === kind && active.id === id) {
      link.classList.add('is-active');
      link.setAttribute('aria-current', 'true');
    }
    // The shared avatar: initials in an <abbr>, which a preset theme leaves in the accent.
    // Hidden from assistive technology, because the row's title says the same name.
    const avatar = document.createElement('abbr');
    avatar.className = 'ocs__avatar';
    avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = initialsFor(title);
    link.appendChild(avatar);
    const name = document.createElement('strong');
    name.className = 'ocs__nav-card-title';
    name.textContent = title;
    link.appendChild(name);
    if (detail) {
      const subtitle = document.createElement('small');
      subtitle.className = 'ocs__text';
      subtitle.textContent = detail;
      link.appendChild(subtitle);
    }
    if (note) {
      // Slack's bold row for a conversation with something new in it.
      link.classList.add('has-unread');
      const unread = document.createElement('small');
      unread.className = 'ocs__nav-card-cta';
      unread.textContent = note;
      link.appendChild(unread);
    }
    link.addEventListener('click', event => {
      // Let a middle click or a modifier key open the link in a new tab.
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      onOpen(kind, id);
    });
    return link;
  }

  function emptyLine(text) {
    const line = document.createElement('p');
    line.className = 'ocs__text';
    line.textContent = text;
    return line;
  }

  function unreadNote(count) {
    if (!count) return '';
    return `${count > 99 ? '99+' : count} new`;
  }

  // Anything unread goes to the top, in both lists. Sorting on the flag rather than the
  // count keeps a row still while you read it, and `sort` is stable, so the order the
  // server sent is preserved within the unread and the read halves. A copy, because the
  // caller owns the array.
  const unreadFirst = rows => [...rows]
    .sort((a, b) => Number(Boolean(b.unreadCount)) - Number(Boolean(a.unreadCount)));

  // A one-to-one chat shows the other person's status ("🏫 In class") under their name, when
  // they set one (statuses is { uid: { emoji, text } }, from Spring's /api/notifications/statuses).
  function statusLine(conversation, statuses) {
    const people = conversation.participants || [];
    if (people.length !== 1) return '';
    const status = statuses?.[people[0].uid];
    return status ? [status.emoji, status.text].filter(Boolean).join(' ') : '';
  }

  function render({ groups, conversations, active, query = '', statuses = {} }) {
    const shownGroups = groups.filter(group => matchesConversationSearch('group', group, query));
    const shownConversations = conversations.filter(conversation => matchesConversationSearch('dm', conversation, query));
    // An empty list says why: nothing yet, or nothing that matches the search.
    groupList.replaceChildren(...(shownGroups.length
      ? unreadFirst(shownGroups).map(group => row('group', group.id, group.name, groupSubtitle(group),
        unreadNote(group.unreadCount), active))
      : [emptyLine(query ? 'No groups match your search.' : 'No groups yet. Find one to join, or make one.')]));
    dmList.replaceChildren(...(shownConversations.length
      ? unreadFirst(shownConversations).map(conversation => row('dm', conversation.id, conversationLabel(conversation),
        statusLine(conversation, statuses),
        unreadNote(conversation.unreadCount), active))
      : [emptyLine(query ? 'No direct messages match your search.' : emptyDmText)]));
  }

  return { render };
}
