import { selectedDocuments, readState, writeState, groupedMatches, highlightedParts, resultDetails, wrappableParts, topicGroups, categoryCounts, categoriesByCount, showMoreCategory, resultHeading, createSearchIndex, unitGroups, categoryLabels } from './model.js';
import { SNAPSHOT_KEY, readSnapshot, orderedDocuments } from './viewer-model.js';

const root = document.querySelector('[data-topics-browser]');
if (root) {
  const query = root.querySelector('#topics-query');
  const view = root.querySelector('#topics-view');
  const filters = [...root.querySelectorAll('input[type="checkbox"]')];
  // Primary topics determine presentation order, not how selections combine.
  const primary = [...root.querySelectorAll('[data-topics-primary] input[type="checkbox"]')].map((filter) => filter.value);
  const secondaryFilters = [...root.querySelectorAll('[data-topics-secondary] input[type="checkbox"]')];
  const matchButtons = [...root.querySelectorAll('[data-topics-match] button[aria-pressed]')];
  const status = root.querySelector('[data-topics-status]');
  const heading = root.querySelector('[data-topics-heading]');
  const cards = [...root.querySelectorAll('[data-topic-url]')];
  const flat = root.querySelector('[data-topics-flat]');
  const flatGrid = flat.querySelector('.topics-browser__results');
  const jump = root.querySelector('[data-topics-jump]');
  const intro = root.querySelector('[data-topics-intro]');
  const groupList = root.querySelector('[data-topics-groups]');
  const titleHeading = root.querySelector('[data-topics-title-heading]');
  const bodySection = root.querySelector('[data-topics-body-section]');
  const bodyResults = root.querySelector('[data-topics-body-results]');
  const searchClear = root.querySelector('[data-topics-search-clear]');
  const filterClear = root.querySelector('[data-topics-clear]');
  const cardByUrl = new Map(cards.map((card) => [card.dataset.topicUrl, card]));
  const labels = new Map(filters.map((filter) => [filter.value, filter.closest('label').dataset.topicsLabel]));
  const OTHER = 'other-references';
  // Optional names per topic and unit, from data/topics_units.yml.
  let unitNames;
  let state = readState(location.search);
  if (!state.categories.length && root.dataset.initialCategory) {
    state.categories = [root.dataset.initialCategory];
  }
  let documents = [];
  let counts = new Map();
  // More Categories big enough to get their own section, largest first.
  let collections = [];
  // The section whose tab is chosen; only that section is drawn.
  let activeTab = '';
  let index;
  // A shared ?match=and link shows AND while the index loads (the buttons stay disabled).
  showMatch();

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function wrappable(text) {
    const fragment = document.createDocumentFragment();
    wrappableParts(text).forEach((part, index) => {
      if (index) fragment.append(document.createElement('wbr'));
      fragment.append(part);
    });
    return fragment;
  }

  // Excerpts are document text, so long URLs get <wbr> break points.
  function highlight(target, text, positions, excerpt = false) {
    const content = (value) => (excerpt ? wrappable(value) : document.createTextNode(value));
    target.replaceChildren(...highlightedParts(text, positions, excerpt).map((part) => {
      if (!part.highlighted) return content(part.text);
      const mark = document.createElement('mark');
      mark.append(content(part.text));
      return mark;
    }));
  }

  function contextLink(document) {
    const original = cardByUrl.get(document.url).querySelector('h3 a');
    const url = new URL(original.href);
    if (root.dataset.courseContext !== 'true') {
      url.search = writeState(state);
      url.searchParams.set('context', 'topics');
      url.searchParams.set('topics_view', '1');
    }
    return url.href;
  }

  // The current choice is the filled button with aria-pressed="true".
  function showMatch() {
    matchButtons.forEach((button) => {
      const pressed = button.value === state.match;
      button.setAttribute('aria-pressed', String(pressed));
      button.classList.toggle('fill', pressed);
    });
  }

  function chosenCategory() {
    return state.categories.length === 1 ? state.categories[0] : '';
  }

  // One dropdown per lesson: the number and full title; opening it shows the
  // whole description and a link to the lesson.
  function lessonRow(document) {
    const item = element('details', 'ocs__tree-item');
    item.dataset.topicsLesson = document.url;
    const number = document.title.match(/^\d+\.\d+/)?.[0];
    const summary = element('summary');
    if (number) summary.append(element('span', 'ocs__check', number), ' ');
    summary.append(element('strong', '', number ? document.title.slice(number.length).trim() : document.title));
    const body = element('div', 'ocs__tree');
    const description = (document.description || '').trim();
    body.append(element('p', 'ocs__text', description || 'No description yet.'));
    const actions = element('p', 'ocs__links');
    const open = element('a', 'ocs__btn small accent fill', 'Open lesson →');
    open.dataset.topicsDocument = document.url;
    open.href = contextLink(document);
    actions.append(open);
    body.append(actions);
    item.append(summary, body);
    return item;
  }

  function unitTitle(topic, { unit, frq, frqName, collection }) {
    if (frq !== null && frq !== undefined) return `FRQ ${frq}: ${frqName}`;
    if (collection) return labels.get(collection) || collection;
    if (unit === null) return 'Other lessons';
    const name = unitNames[topic]?.[unit];
    return name ? `Unit ${unit}: ${name}` : `Unit ${unit}`;
  }

  // A card per unit or subtopic: its lessons, then its quizzes and FRQ
  // practice as buttons. Cards sit two across so a big topic fits on a screen.
  // A section's only card needs no title: the section heading says it.
  function unitCard(topic, group, titled = true) {
    const { lessons, practice } = group;
    const title = unitTitle(topic, group);
    const card = element('section', 'ocs__card ocs__stack');
    if (titled) {
      const header = element('header', 'ocs__card-header');
      header.append(element('h3', 'ocs__section-title', title), element('span', 'ocs__status', `${lessons.length + practice.length}`));
      card.append(header);
    }
    if (lessons.length) {
      const list = element('div', state.view === 'cards' ? 'topics-browser__results' : 'ocs__tree');
      list.setAttribute('aria-label', `${title} lessons`);
      lessons.forEach((lesson) => list.append(state.view === 'cards' ? cardByUrl.get(lesson.url) : lessonRow(lesson)));
      card.append(list);
    }
    if (practice.length) {
      const row = element('p', 'ocs__links topics-browser__practice');
      row.append(element('strong', '', 'Practice'));
      practice.forEach((item) => {
        const link = element('a', 'ocs__btn small accent', item.title);
        link.dataset.topicsDocument = item.url;
        link.href = contextLink(item);
        row.append(link);
      });
      card.append(row);
    }
    return card;
  }

  function topicName(key) {
    return key === OTHER ? 'Other references' : labels.get(key) || key;
  }

  // One section per topic: its heading, then its unit and subtopic cards. A
  // lone card takes the full width rather than half a two-column grid.
  function topicSection({ key, documents: members }, titled) {
    const section = element('section', 'ocs__stack');
    section.id = sectionId(key);
    if (titled) {
      const title = element('h2', 'ocs__card-header', topicName(key));
      title.append(element('span', 'ocs__status', `${members.length} lessons`));
      section.append(title);
    }
    const groups = unitGroups(members, key, primary);
    const units = element('div', groups.length > 1 ? 'ocs__grid--col2' : 'ocs__stack');
    units.append(...groups.map((group) => unitCard(key, group, groups.length > 1 || group.unit !== null || group.frq !== null)));
    section.append(units);
    return section;
  }

  function sectionId(key) {
    return `topic-${key.replace(/[^a-z0-9]+/g, '-')}`;
  }

  // Tabs under the search bar, one per section: choosing one swaps the
  // section in place instead of scrolling down a long page. The chosen tab is
  // filled; a tab that no longer exists falls back to the first.
  function showTabs(topics) {
    const keys = topics.map((topic) => topic.key);
    if (!keys.includes(activeTab)) activeTab = keys[0] || '';
    jump.hidden = topics.length < 2;
    jump.replaceChildren(...topics.map(({ key, documents: members }) => {
      const active = key === activeTab;
      const tab = element('button', `ocs__btn small accent${active ? ' fill' : ''}`, `${topicName(key)} (${members.length})`);
      tab.type = 'button';
      tab.id = `${sectionId(key)}-tab`;
      tab.value = key;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(active));
      tab.setAttribute('aria-controls', sectionId(key));
      tab.tabIndex = active ? 0 : -1;
      return tab;
    }));
  }

  function chooseTab(key, focus = false) {
    activeTab = key;
    render();
    if (focus) jump.querySelector('[aria-selected="true"]')?.focus();
    // Back to the top of the new section if the old one was scrolled far down.
    if (groupList.getBoundingClientRect().top < 0) root.scrollIntoView({ block: 'start' });
  }

  function showFilterCounts() {
    filters.forEach((filter) => {
      filter.closest('label').append(` (${counts.get(filter.value) || 0})`);
    });
    const labelsByCategory = new Map(secondaryFilters.map((filter) => [filter.value, filter.closest('label')]));
    const fieldset = root.querySelector('[data-topics-secondary] fieldset');
    categoriesByCount(secondaryFilters.map((filter) => filter.value), counts)
      .forEach((category) => fieldset.append(labelsByCategory.get(category)));
  }

  function render() {
    query.value = state.query;
    view.value = state.view;
    filters.forEach((filter) => { filter.checked = state.categories.includes(filter.value); });
    secondaryFilters.forEach((filter) => {
      filter.closest('label').hidden = !showMoreCategory(counts.get(filter.value) || 0, filter.checked);
    });
    showMatch();
    const rule = { match: state.match };
    const searching = Boolean(state.query.trim());
    // The beginner intro is for the landing view, not a search or a filter.
    intro.hidden = searching || state.categories.length > 0;
    const matches = searching && index ? index.query((search) => {
      const tokens = window.lunr.tokenizer(state.query);
      search.term(tokens, { boost: 10 });
      search.term(tokens, { wildcard: window.lunr.Query.wildcard.TRAILING });
    }) : [];
    const groups = groupedMatches(documents, state.categories, matches, rule);
    const selected = searching ? groups.title.map((match) => match.document) :
      selectedDocuments(documents, state.categories, null, rule);
    const visible = new Set(selected.map((document) => document.url));
    cards.forEach((card) => { card.hidden = !visible.has(card.dataset.topicUrl); });
    const titlePositions = new Map(groups.title.map((match) => [match.document.url, match.positions]));
    documents.forEach((document) => {
      const link = cardByUrl.get(document.url).querySelector('h3 a');
      highlight(link, document.title, titlePositions.get(document.url) || []);
      link.href = contextLink(document);
    });
    // Park every card in the flat grid first so rebuilt sections never drop one.
    flatGrid.append(...cards);
    flat.hidden = !searching;
    if (searching) {
      selected.forEach((document) => flatGrid.append(cardByUrl.get(document.url)));
      groupList.replaceChildren();
      jump.hidden = true;
    } else {
      const topics = topicGroups(selected, state.categories, primary, OTHER, collections);
      showTabs(topics);
      // A single chosen category is already the page heading.
      const titled = topics.length > 1 || !chosenCategory();
      const shown = topics.filter((topic) => topic.key === activeTab);
      groupList.replaceChildren(...shown.map((topic) => {
        const section = topicSection(topic, titled);
        if (topics.length > 1) {
          section.setAttribute('role', 'tabpanel');
          section.setAttribute('aria-labelledby', `${sectionId(topic.key)}-tab`);
        }
        return section;
      }));
    }
    titleHeading.hidden = !searching || !groups.title.length;
    bodySection.hidden = !searching || !groups.body.length;
    root.querySelector('[data-topics-title-count]').textContent = `(${groups.title.length})`;
    root.querySelector('[data-topics-body-count]').textContent = `(${groups.body.length})`;
    searchClear.disabled = !state.query;
    filterClear.disabled = !state.categories.length;
    bodyResults.replaceChildren();
    for (const match of groups.body) {
      const details = resultDetails(match.document, primary);
      const link = element('a', 'ocs__nav-card');
      link.dataset.topicsDocument = match.document.url;
      link.href = contextLink(match.document);
      const file = element('span', 'ocs__nav-card-kicker');
      file.append(wrappable(details.file));
      file.title = details.path;
      const title = element('span', 'ocs__nav-card-title');
      title.append(wrappable(match.document.title));
      const excerpt = element('span', 'ocs__text');
      highlight(excerpt, match.document[match.field], match.positions, true);
      // ocs__status, not ocs__status-pill: pills never wrap, and a long
      // category like Algorithms-with-Selection-and-Repetition outgrows a phone.
      const subjects = document.createElement('span');
      const chips = [
        ...details.subjects,
        ...(root.dataset.courseContext === 'true' ? match.document.weeks || [] : []),
      ];
      chips.forEach((label) => subjects.append(element('span', 'ocs__status', label), ' '));
      link.append(file, title, excerpt, subjects);
      bodyResults.append(link);
    }
    const count = selected.length + (searching ? groups.body.length : 0);
    heading.textContent = resultHeading(state, labels, count);
    status.classList.toggle('topics-browser__accessible-label', count > 0);
    status.textContent = count ? `${count} ${searching ? 'results' : 'lessons'}` : 'No lessons match these filters and search.';
  }

  function saveViewerState() {
    const ordered = orderedDocuments(root.querySelectorAll('a[data-topics-document]'), documents);
    try {
      window.sessionStorage.setItem(SNAPSHOT_KEY, JSON.stringify({
        state: writeState(state), documents: ordered, scrollY: window.scrollY, tab: activeTab,
        openLessons: [...root.querySelectorAll('details[data-topics-lesson][open]')].map((lesson) => lesson.dataset.topicsLesson),
      }));
    } catch (error) {
      console.warn('Could not save Topics navigation state:', error);
    }
  }

  function restoreViewerScroll() {
    const url = new URL(location.href);
    if (!url.searchParams.has('topics_return')) return;
    url.searchParams.delete('topics_return');
    history.replaceState(history.state, '', url);
    const snapshot = readSnapshot(url.search);
    if (snapshot && Number.isFinite(snapshot.scrollY)) {
      if (typeof snapshot.tab === 'string' && snapshot.tab !== activeTab) {
        activeTab = snapshot.tab;
        render();
      }
      window.requestAnimationFrame(() => {
        if (Array.isArray(snapshot.openLessons)) {
          const open = new Set(snapshot.openLessons);
          root.querySelectorAll('details[data-topics-lesson]').forEach((lesson) => {
            lesson.open = open.has(lesson.dataset.topicsLesson);
          });
        }
        window.scrollTo(0, snapshot.scrollY);
      });
    }
  }

  function update() {
    state = {
      categories: filters.filter((filter) => filter.checked).map((filter) => filter.value),
      match: state.match,
      query: query.value,
      view: view.value,
    };
    const search = writeState(state);
    history.replaceState(null, '', `${location.pathname}${search ? `?${search}` : ''}`);
    render();
  }

  async function initialize() {
    try {
      unitNames = JSON.parse(root.dataset.unitNames || '{}') || {};
      const response = await fetch(root.dataset.indexUrl);
      if (!response.ok) throw new Error(`Topics index HTTP ${response.status}`);
      documents = await response.json();
      if (!window.lunr) throw new Error('Lunr is unavailable');
      index = createSearchIndex(window.lunr, documents);
      counts = categoryCounts(documents);
      categoryLabels(documents).forEach((label, key) => { if (!labels.has(key)) labels.set(key, label); });
      collections = categoriesByCount(secondaryFilters.map((filter) => filter.value), counts)
        .filter((category) => showMoreCategory(counts.get(category) || 0, false));
      query.disabled = false;
      showFilterCounts();
      render();
      root.classList.remove('topics-browser--loading');
      if (root.dataset.courseContext !== 'true') {
        for (const type of ['click', 'auxclick', 'contextmenu']) {
          root.addEventListener(type, (event) => {
            if (event.target.closest('a[data-topics-document]')) saveViewerState();
          });
        }
        restoreViewerScroll();
      }
      query.addEventListener('input', update);
      filters.forEach((filter) => filter.addEventListener('change', update));
      matchButtons.forEach((button) => {
        button.disabled = false;
        button.addEventListener('click', () => {
          state.match = button.value;
          update();
        });
      });
      view.addEventListener('change', update);
      jump.addEventListener('click', (event) => {
        const tab = event.target.closest('[role="tab"]');
        if (tab) chooseTab(tab.value);
      });
      // Arrow keys, Home and End move between tabs, as in any tab list.
      jump.addEventListener('keydown', (event) => {
        const tabs = [...jump.querySelectorAll('[role="tab"]')];
        const at = tabs.findIndex((tab) => tab.value === activeTab);
        const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[event.key];
        if (next === undefined || !tabs.length) return;
        event.preventDefault();
        chooseTab(tabs[(next + tabs.length) % tabs.length].value, true);
      });
      filterClear.addEventListener('click', () => {
        filters.forEach((filter) => { filter.checked = false; });
        update();
      });
      searchClear.addEventListener('click', () => {
        query.value = '';
        update();
        query.focus();
      });
      window.addEventListener('popstate', () => { state = readState(location.search); render(); });
    } catch (error) {
      console.error('Topics search could not initialize', error);
      flatGrid.append(...cards);
      cards.forEach((card) => { card.hidden = false; });
      flat.hidden = false;
      groupList.replaceChildren();
      jump.hidden = true;
      titleHeading.hidden = true;
      bodySection.hidden = true;
      root.classList.remove('topics-browser--loading');
      query.disabled = true;
      view.disabled = true;
      filters.forEach((filter) => { filter.disabled = true; });
      matchButtons.forEach((button) => { button.disabled = true; });
      filterClear.disabled = true;
      searchClear.disabled = true;
      status.classList.remove('topics-browser__accessible-label');
      status.textContent = 'Topics search is unavailable. Reload to retry; document links remain available.';
    }
  }
  initialize();
}
