import { viewerPath } from './onboarding-data.js';

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function linkTo(href, className, text) {
  const link = element('a', className, text);
  link.href = href;
  return link;
}

function menuSection(menu, baseurl) {
  const section = element('section', 'ocs__stack');
  const header = element('div', 'ocs__card-header');
  const pill = menu.open
    ? element('b', 'ocs__status-pill ocs__status-pill--good', menu.earned ? 'Unlocked' : 'Open')
    : element('b', 'ocs__status-pill ocs__status-pill--neutral', 'Locked');
  header.append(element('h4', '', menu.title), pill);
  section.append(header);

  if (menu.open) {
    const tree = element('div', 'ocs__tree');
    for (const { title, url } of menu.links) {
      const item = element('div', 'ocs__tree-item');
      item.append(linkTo(`${baseurl}${url}`, '', title));
      tree.append(item);
    }
    section.append(tree);
  } else {
    const actions = element('div', 'ocs__links');
    actions.append(linkTo(viewerPath(menu.challenge.id, baseurl), 'ocs__btn accent fill medium', `Play ${menu.challenge.title}`));
    section.append(element('p', '', `Win its unlock game to open ${menu.links.length} links.`), actions);
  }
  return section;
}

/** Draws each course from courseMenus() as a card, with its menus side by side. */
export function renderCourses(container, courses, baseurl) {
  container.replaceChildren(...courses.map((course) => {
    const card = element('section', 'ocs__card');
    const header = element('div', 'ocs__card-header');
    const earned = course.menus.filter(menu => menu.earned).length;
    header.append(element('h3', 'ocs__section-title', course.title),
      element('b', 'ocs__status-pill ocs__status-pill--neutral', `${earned} of ${course.menus.length} unlocked`));
    const menus = element('div', 'ocs__split');
    menus.append(...course.menus.map(menu => menuSection(menu, baseurl)));
    card.append(header, menus);
    return card;
  }));
}
