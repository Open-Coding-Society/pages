/**
 * The decision tree behind the "Would you survive the Titanic?" game
 * (GameLevelTitanic.js). It is learned from the passengers when the game loads,
 * the way sklearn's DecisionTreeClassifier learns in the /ml/titanic notebook:
 * each node asks the yes/no question with the lowest Gini impurity, and each
 * leaf classifies by its majority. Pure functions, tested by
 * `node --test _projects/games/ml-titanic/tests/titanic-game.test.mjs`.
 */
import { CHILD_AGE } from './TitanicData.js';

/** Yes/no questions the tree may ask, in tie-breaking order. */
export const FEATURES = [
  { id: 'female', question: 'Are you a woman or a girl?', label: 'Woman or girl', test: (p) => p.sex === 'female' },
  { id: 'first', question: 'Do you have a first-class ticket?', label: 'First class', test: (p) => p.pclass === 1 },
  { id: 'third', question: 'Do you have a third-class ticket?', label: 'Third class', test: (p) => p.pclass === 3 },
  { id: 'child', question: `Are you younger than ${CHILD_AGE}?`, label: `Under ${CHILD_AGE}`, test: (p) => p.age < CHILD_AGE },
  { id: 'alone', question: 'Are you travelling alone?', label: 'Travelling alone', test: (p) => p.alone },
];

/**
 * Three questions: a fourth level splits leaves without changing any
 * classification (training accuracy stays 81.3%), so it would only add a click.
 */
export const MAX_DEPTH = 3;

/** Smallest group a split may leave on either side, so leaves aren't one-off passengers. */
export const MIN_LEAF = 5;

/** Gini impurity of a group: 0 when everyone shared a fate, 0.5 for an even split. */
export function giniImpurity(passengers) {
  if (!passengers.length) return 0;
  const rate = passengers.filter((p) => p.survived).length / passengers.length;
  return 1 - rate * rate - (1 - rate) * (1 - rate);
}

/** The feature split that lowers Gini impurity most, or null when none helps. */
function bestSplit(passengers, usedIds, minLeaf) {
  const parentImpurity = giniImpurity(passengers);
  let best = null;
  for (const feature of FEATURES) {
    if (usedIds.has(feature.id)) continue;
    const yes = passengers.filter(feature.test);
    const no = passengers.filter((p) => !feature.test(p));
    if (yes.length < minLeaf || no.length < minLeaf) continue;
    const childImpurity = (yes.length * giniImpurity(yes) + no.length * giniImpurity(no)) / passengers.length;
    const gain = parentImpurity - childImpurity;
    if (gain > 1e-9 && (!best || gain > best.gain)) best = { feature, gain, yes, no };
  }
  return best;
}

/**
 * Learn a decision tree. A node is a leaf `{count, survived}` or a question
 * `{count, survived, feature, yes, no}` whose branches are nodes.
 */
export function buildDecisionTree(passengers, { maxDepth = MAX_DEPTH, minLeaf = MIN_LEAF } = {}, depth = 0, usedIds = new Set()) {
  const node = { count: passengers.length, survived: passengers.filter((p) => p.survived).length };
  const pure = node.survived === 0 || node.survived === node.count;
  if (depth >= maxDepth || pure) return node;
  const split = bestSplit(passengers, usedIds, minLeaf);
  if (!split) return node;
  const used = new Set(usedIds).add(split.feature.id);
  return {
    ...node,
    feature: split.feature,
    yes: buildDecisionTree(split.yes, { maxDepth, minLeaf }, depth + 1, used),
    no: buildDecisionTree(split.no, { maxDepth, minLeaf }, depth + 1, used),
  };
}

export function isLeaf(node) {
  return !node.feature;
}

/** Number of questions on the longest path below this node. */
export function deepestPath(node) {
  return isLeaf(node) ? 0 : 1 + Math.max(deepestPath(node.yes), deepestPath(node.no));
}

/**
 * A leaf's classification. Like sklearn, a tie goes to the first class
 * (did not survive); `rate` is the leaf's survival rate (predict_proba).
 */
export function classifyLeaf(leaf) {
  return { survives: leaf.survived * 2 > leaf.count, rate: leaf.count ? leaf.survived / leaf.count : 0 };
}

/** Follow a passenger's own answers down to their leaf. */
export function leafFor(tree, passenger) {
  let node = tree;
  while (!isLeaf(node)) node = node.feature.test(passenger) ? node.yes : node.no;
  return node;
}

/** Share of passengers the tree classifies correctly (0-1). */
export function treeAccuracy(tree, passengers) {
  const correct = passengers.filter((p) => classifyLeaf(leafFor(tree, p)).survives === p.survived).length;
  return passengers.length ? correct / passengers.length : 0;
}
