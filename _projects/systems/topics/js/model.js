// OR accepts any checked category; AND requires all checked categories.
export function filterGroups(categories, { match = 'or' } = {}) {
  if (!categories.length) return [];
  return match === 'and' ? categories.map((category) => [category]) : [categories];
}

export function selectedDocuments(documents, categories, rankedIds = null, rule = {}) {
  const groups = filterGroups(categories, rule);
  const selected = documents.filter((document) =>
    groups.every((group) => group.some((category) => document.categories.includes(category))));
  if (rankedIds === null) return selected;
  const byUrl = new Map(selected.map((document) => [document.url, document]));
  return rankedIds.filter((url) => byUrl.has(url)).map((url) => byUrl.get(url));
}

export function readState(search) {
  const params = new URLSearchParams(search);
  return {
    categories: [...new Set(params.getAll('category').map((value) => value.toLowerCase()))],
    match: params.get('match')?.toLowerCase() === 'and' ? 'and' : 'or',
    query: params.get('q') || '',
    view: params.get('view') === 'cards' ? 'cards' : 'list',
  };
}

export function writeState(state) {
  const params = new URLSearchParams();
  state.categories.forEach((category) => params.append('category', category));
  if (state.match === 'and') params.set('match', 'and');
  if (state.query) params.set('q', state.query);
  if (state.view === 'cards') params.set('view', 'cards');
  return params.toString();
}

export function matchPositions(result, field) {
  const metadata = result.matchData.metadata;
  return Object.values(metadata).flatMap((fields) => fields[field]?.position || []);
}

export function groupedMatches(documents, categories, results, rule = {}) {
  const selected = new Map(selectedDocuments(documents, categories, null, rule).map((document) => [document.url, document]));
  const title = [];
  const body = [];
  for (const result of results) {
    const document = selected.get(result.ref);
    if (!document) continue;
    const titlePositions = matchPositions(result, 'title');
    if (titlePositions.length) {
      title.push({ document, positions: titlePositions });
    } else {
      const field = matchPositions(result, 'content').length ? 'content' : 'description';
      body.push({ document, field, positions: matchPositions(result, field) });
    }
  }
  return { title, body };
}

export function highlightedParts(text, positions, excerpt = false) {
  const ranges = positions.map(([start, length]) => [Math.max(0, start), Math.min(text.length, start + length)])
    .filter(([start, end]) => end > start).sort((a, b) => a[0] - b[0]);
  const first = ranges[0]?.[0] || 0;
  const start = excerpt ? Math.max(0, first - 70) : 0;
  const end = excerpt ? Math.min(text.length, Math.max(start + 180, ranges[0]?.[1] || 0)) : text.length;
  const parts = [];
  if (start) parts.push({ text: '…', highlighted: false });
  let cursor = start;
  for (const [from, to] of ranges) {
    if (from >= end || to <= cursor) continue;
    if (from > cursor) parts.push({ text: text.slice(cursor, from), highlighted: false });
    const begin = Math.max(cursor, from);
    const stop = Math.min(end, to);
    parts.push({ text: text.slice(begin, stop), highlighted: true });
    cursor = stop;
  }
  if (cursor < end) parts.push({ text: text.slice(cursor, end), highlighted: false });
  if (end < text.length) parts.push({ text: '…', highlighted: false });
  return parts;
}

export function resultDetails(document, primary = []) {
  const path = document.path || '';
  const labels = document.labels || document.categories;
  return {
    file: document.source || (path.split('/').pop() || document.url).replace(/_IPYNB_2_\.md$/, '.ipynb'),
    path,
    subjects: [...labels].sort((a, b) =>
      Number(primary.includes(b.toLowerCase())) - Number(primary.includes(a.toLowerCase()))),
  };
}

// A URL or file name has nowhere to wrap, so on a phone it would push its card
// wider than the screen. Split long words after / . _ = & ? # - and at least
// every `longest` characters; the browser may break at a <wbr> between parts.
export function wrappableParts(text, longest = 20) {
  const parts = [''];
  for (const word of text.split(/(\s+)/)) {
    if (word.length <= longest) {
      parts[parts.length - 1] += word;
      continue;
    }
    const pieces = word.match(/[^/._=&?#-]*[/._=&?#-]*/g).filter(Boolean)
      .flatMap((piece) => piece.match(new RegExp(`.{1,${longest}}`, 'gs')));
    parts[parts.length - 1] += pieces[0];
    parts.push(...pieces.slice(1));
  }
  return parts;
}

// Browsing groups each document under one topic so the page reads as sections,
// not one long grid. Checked categories (primary topics first, then
// collections) take precedence; otherwise every primary topic, then every
// collection, does. A document joins the first one it has, and documents with
// none go to `other`. Collections are the More Categories boxes, so FRQ, CSP
// or DevOps material gets a section of its own instead of one long "other"
// list. Empty groups are left out.
export function topicGroups(documents, categories, primary = [], other = 'other', collections = []) {
  const all = [...primary, ...collections.filter((key) => !primary.includes(key))];
  const checked = all.filter((topic) => categories.includes(topic));
  const order = checked.length ? checked : all;
  const groups = new Map([...order, other].map((key) => [key, []]));
  for (const document of documents) {
    const key = order.find((topic) => document.categories.includes(topic)) || other;
    groups.get(key).push(document);
  }
  return [...groups].filter(([, members]) => members.length)
    .map(([key, members]) => ({ key, documents: members }));
}

export function categoryCounts(documents) {
  const counts = new Map();
  documents.forEach((document) => (document.categories || []).forEach((category) =>
    counts.set(category, (counts.get(category) || 0) + 1)));
  return counts;
}

export function categoriesByCount(categories, counts) {
  return [...categories].sort((a, b) => (counts.get(b) || 0) - (counts.get(a) || 0));
}

export function showMoreCategory(count, selected) {
  return count >= 5 || selected;
}

export function resultHeading(state, labels, count) {
  const query = state.query.trim();
  if (query) return `Results for “${query}” (${count})`;
  const title = state.categories.length === 0 ? 'All topics' :
    state.categories.length === 1 ? labels.get(state.categories[0]) || state.categories[0] : 'Filtered lessons';
  return `${title} (${count})`;
}

export function createSearchIndex(lunr, documents) {
  return lunr(function () {
    this.ref('url');
    this.field('title', { boost: 10 });
    this.field('description', { boost: 3 });
    this.field('content');
    this.field('categories');
    this.metadataWhitelist = ['position'];
    documents.forEach((document) => this.add({ ...document, categories: document.labels.join(' ') }));
  });
}

// Lesson titles name their unit: "1.01 Variables", "Unit 2 Quiz" or
// "MCQ1 - Unit 1 Quiz". A year such as "2016 FRQ 3" is not a unit, so a bare
// number needs the ".01" part.
export function unitOf(title) {
  const match = title.match(/^(\d+)\.\d+\s/) || title.match(/\bunit\s+(\d+)\b/i);
  return match ? Number(match[1]) : null;
}

// AP FRQ categories lead their titles: "FRQ 3 - Array or ArrayList Manipulation
// - 2017 Exam Q1". A year first ("2016 FRQ 3") is the old exam question number,
// not the category, so it does not count.
export function frqOf(title) {
  const match = title.match(/^FRQ\s+(\d+)\s+-\s+([^-]+?)\s+(?:-|$)/i);
  return match ? { number: Number(match[1]), name: match[2].trim() } : null;
}

// Quizzes and FRQ practice sit apart from the lessons that teach.
export function isPractice(title) {
  return /\b(quiz|frq|mcq\d*)\b|practice/i.test(title);
}

// The card a lesson without a unit number goes in, inside one topic section:
// a primary topic it also has (Flask inside Python, Spring inside Java),
// otherwise its most specific category that at least one other lesson in the
// section shares (Microblogging inside CSP). Categories every lesson in the
// section has say nothing, so they are skipped. null means Other lessons.
export function collectionOf(document, sectionCounts, size, section, primary = []) {
  const shared = (document.categories || []).filter((category) => category !== section &&
    (sectionCounts.get(category) || 0) >= 2 && sectionCounts.get(category) < size);
  const topic = primary.find((key) => shared.includes(key));
  if (topic) return topic;
  return shared.sort((a, b) => sectionCounts.get(a) - sectionCounts.get(b) || a.localeCompare(b))[0] ?? null;
}

// Cards for one topic section, so every language and course reads the same
// way: numbered groups first, in number order (units "1.01 ...", "Unit 2 Quiz",
// then AP FRQ categories "FRQ 1 - ..."), then subtopic collections, largest
// first, then Other lessons. Each card lists its
// lessons (titles sort naturally, so 1.02 comes before 1.10) and its practice.
export function unitGroups(documents, section = '', primary = []) {
  const sectionCounts = categoryCounts(documents);
  const groups = new Map();
  for (const document of documents) {
    const unit = unitOf(document.title);
    const frq = unit === null ? frqOf(document.title) : null;
    const collection = unit === null && !frq ? collectionOf(document, sectionCounts, documents.length, section, primary) : null;
    const key = unit !== null ? `unit:${unit}` : frq ? `frq:${frq.number}` : collection ? `collection:${collection}` : 'other';
    if (!groups.has(key)) groups.set(key, { unit, frq: frq?.number ?? null, frqName: frq?.name ?? null, collection, documents: [] });
    groups.get(key).documents.push(document);
  }
  const rank = (group) => (group.unit !== null ? [0, group.unit] : group.frq !== null ? [1, group.frq] :
    group.collection ? [2, -group.documents.length] : [3, 0]);
  const byTitle = (a, b) => a.title.localeCompare(b.title, undefined, { numeric: true });
  return [...groups.values()].sort((a, b) => {
    const [ra, rb] = [rank(a), rank(b)];
    return ra[0] - rb[0] || ra[1] - rb[1] || (a.collection || '').localeCompare(b.collection || '');
  }).map((group) => {
    const sorted = group.documents.sort(byTitle);
    // A group of nothing but practice (an FRQ category) lists it as lessons:
    // Practice buttons only make sense beside lessons that teach.
    const teaches = sorted.some((document) => !isPractice(document.title));
    return {
      ...group,
      documents: sorted,
      lessons: teaches ? sorted.filter((document) => !isPractice(document.title)) : sorted,
      practice: teaches ? sorted.filter((document) => isPractice(document.title)) : [],
    };
  });
}

// Display names for category keys, from the documents' own labels.
export function categoryLabels(documents) {
  const labels = new Map();
  documents.forEach((document) => document.categories.forEach((category, index) => {
    if (!labels.has(category)) labels.set(category, document.labels?.[index] || category);
  }));
  return labels;
}
