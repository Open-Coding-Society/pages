/**
 * The small models behind the GameRunner demos in the /ml/intro lesson:
 * a least-squares line trained by gradient descent, k-nearest neighbours,
 * k-means clustering and polynomial curve fitting. Pure functions with seeded
 * data, so every visit (and every test) sees the same points. Tested by
 * `node --test _projects/games/ml-titanic/tests/ml-lesson-demos.test.mjs`.
 */

/** Small seeded generator (LCG) returning numbers in [0, 1). */
export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

/** Normally distributed noise from a uniform generator (Box-Muller). */
function gaussian(random) {
  const u = Math.max(random(), 1e-12);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
}

// ---- linear regression -------------------------------------------------------

/** Points scattered around y = slope·x + intercept, with x spread over [0, 10]. */
export function makeLineData({ count = 14, slope = 0.8, intercept = 1.5, noise = 0.9, seed = 7 } = {}) {
  const random = seededRandom(seed);
  return Array.from({ length: count }, (_, i) => {
    const x = 0.4 + (9.2 * (i + random() * 0.8)) / count;
    return { x, y: slope * x + intercept + gaussian(random) * noise };
  });
}

export const predictLine = ({ slope, intercept }, x) => slope * x + intercept;

/** Mean squared error: the average squared distance from each point to the line. */
export function meanSquaredError(points, line) {
  const total = points.reduce((sum, p) => sum + (p.y - predictLine(line, p.x)) ** 2, 0);
  return total / points.length;
}

/** The least-squares regression line (LSRL): the line with the smallest possible MSE. */
export function leastSquaresLine(points) {
  const n = points.length;
  const meanX = points.reduce((s, p) => s + p.x, 0) / n;
  const meanY = points.reduce((s, p) => s + p.y, 0) / n;
  let covariance = 0;
  let variance = 0;
  for (const p of points) {
    covariance += (p.x - meanX) * (p.y - meanY);
    variance += (p.x - meanX) ** 2;
  }
  const slope = covariance / variance;
  return { slope, intercept: meanY - slope * meanX };
}

/**
 * One round of the training loop: predict every point, measure how the MSE
 * changes with slope and intercept (its gradient), and step both downhill.
 */
export function gradientStep(points, line, learningRate) {
  let slopeGradient = 0;
  let interceptGradient = 0;
  for (const p of points) {
    const error = predictLine(line, p.x) - p.y;
    slopeGradient += 2 * error * p.x;
    interceptGradient += 2 * error;
  }
  return {
    slope: line.slope - (learningRate * slopeGradient) / points.length,
    intercept: line.intercept - (learningRate * interceptGradient) / points.length,
  };
}

/**
 * A gradient step on ŷ = slope·(x − x̄) + c, the same line with its intercept
 * measured at the middle of the data. This is what standardizing features does
 * in practice: slope and intercept then learn at similar speeds, so the loss
 * falls smoothly instead of dropping at once and creeping for hundreds of epochs.
 */
export function centeredGradientStep(points, line, learningRate) {
  const meanX = points.reduce((s, p) => s + p.x, 0) / points.length;
  let slopeGradient = 0;
  let centerGradient = 0;
  for (const p of points) {
    const error = predictLine(line, p.x) - p.y;
    slopeGradient += 2 * error * (p.x - meanX);
    centerGradient += 2 * error;
  }
  const slope = line.slope - (learningRate * slopeGradient) / points.length;
  const center = predictLine(line, meanX) - (learningRate * centerGradient) / points.length;
  return { slope, intercept: center - slope * meanX };
}

/** The line through two points, e.g. the two handles a student drags. */
export function lineThrough(a, b) {
  const slope = (b.y - a.y) / (b.x - a.x);
  return { slope, intercept: a.y - slope * a.x };
}

// ---- classification and clustering ---------------------------------------------

/** Fruit measured by size (x) and sweetness (y), both 0 to 10. */
export const FRUIT_KINDS = [
  { id: 'grape', label: 'Grape', center: { x: 2.2, y: 7.6 } },
  { id: 'lemon', label: 'Lemon', center: { x: 4.6, y: 2.3 } },
  { id: 'apple', label: 'Apple', center: { x: 7.6, y: 6.4 } },
];

/** Labelled fruit: a cluster of points around each kind's centre. */
export function makeFruitData({ perKind = 12, spread = 1.05, seed = 21 } = {}) {
  const random = seededRandom(seed);
  const clamp = (v) => Math.min(9.7, Math.max(0.3, v));
  return FRUIT_KINDS.flatMap((kind) => Array.from({ length: perKind }, () => ({
    x: clamp(kind.center.x + gaussian(random) * spread),
    y: clamp(kind.center.y + gaussian(random) * spread),
    label: kind.id,
  })));
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * k-nearest neighbours: a new point gets the label most of its k closest
 * labelled points share. Ties go to the label of the closest neighbour.
 */
export function classifyNearest(points, query, k = 5) {
  const neighbors = [...points].sort((a, b) => distance(a, query) - distance(b, query)).slice(0, k);
  const votes = new Map();
  for (const n of neighbors) votes.set(n.label, (votes.get(n.label) || 0) + 1);
  const most = Math.max(...votes.values());
  const label = neighbors.find((n) => votes.get(n.label) === most).label;
  return { label, votes: most, neighbors };
}

/** k starting centroids, picked from the data itself by a seeded draw. */
export function startCentroids(points, k, seed) {
  const random = seededRandom(seed);
  const picked = new Set();
  while (picked.size < k) picked.add(Math.floor(random() * points.length));
  return [...picked].map((i) => ({ x: points[i].x, y: points[i].y }));
}

/** Index of the centroid closest to each point. */
export function assignClusters(points, centroids) {
  return points.map((p) => {
    let best = 0;
    centroids.forEach((c, i) => { if (distance(p, c) < distance(p, centroids[best])) best = i; });
    return best;
  });
}

/** Move each centroid to the middle of its points (an empty cluster stays put). */
export function moveCentroids(points, assignments, centroids) {
  return centroids.map((c, i) => {
    const members = points.filter((_, j) => assignments[j] === i);
    if (!members.length) return c;
    return {
      x: members.reduce((s, p) => s + p.x, 0) / members.length,
      y: members.reduce((s, p) => s + p.y, 0) / members.length,
    };
  });
}

/** One k-means round: assign every point, then move the centroids. */
export function kMeansStep(points, centroids) {
  const assignments = assignClusters(points, centroids);
  const moved = moveCentroids(points, assignments, centroids);
  const shift = Math.max(...moved.map((c, i) => distance(c, centroids[i])));
  return { assignments, centroids: moved, converged: shift < 1e-9 };
}

// ---- polynomial fitting (overfitting and data leakage) ------------------------------

/** The hidden pattern behind the leakage demo's points, on x in [0, 1]. */
export const truePattern = (x) => 0.55 + 0.3 * Math.sin(2 * Math.PI * x * 0.9);

/**
 * Training, test and "museum night" (brand new) points from the same pattern.
 * Training covers the whole range, so new data asks no question outside it.
 */
export function makeCurveData({ seed = 5, noise = 0.06, train = 8, test = 5, museum = 30 } = {}) {
  const random = seededRandom(seed);
  const sample = (count, jitter) => Array.from({ length: count }, (_, i) => {
    const x = Math.min(1, Math.max(0, (i + 0.5 + (random() - 0.5) * jitter) / count));
    return { x, y: truePattern(x) + gaussian(random) * noise };
  });
  return { train: sample(train, 0.8), test: sample(test, 0.9), museum: sample(museum, 1) };
}

/** Legendre polynomials P0..Pdegree at x (mapped to [-1, 1]): a stable basis for high degrees. */
function legendreBasis(x, degree) {
  const t = 2 * x - 1;
  const values = [1, t];
  for (let n = 1; n < degree; n++) values.push(((2 * n + 1) * t * values[n] - n * values[n - 1]) / (n + 1));
  return values.slice(0, degree + 1);
}

/** Solve A·x = b by Gaussian elimination with partial pivoting. */
function solveLinearSystem(matrix, vector) {
  const n = vector.length;
  const a = matrix.map((row, i) => [...row, vector[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
    [a[col], a[pivot]] = [a[pivot], a[col]];
    for (let row = col + 1; row < n; row++) {
      const factor = a[row][col] / a[col][col];
      for (let k = col; k <= n; k++) a[row][k] -= factor * a[col][k];
    }
  }
  const solution = new Array(n).fill(0);
  for (let row = n - 1; row >= 0; row--) {
    let sum = a[row][n];
    for (let k = row + 1; k < n; k++) sum -= a[row][k] * solution[k];
    solution[row] = sum / a[row][row];
  }
  return solution;
}

/**
 * Least-squares polynomial of the given degree. A tiny ridge term keeps the
 * system solvable when the degree reaches the number of points, which is
 * exactly when the curve can pass through (memorize) every training point.
 */
export function fitPolynomial(points, degree) {
  const size = degree + 1;
  const normal = Array.from({ length: size }, () => new Array(size).fill(0));
  const target = new Array(size).fill(0);
  for (const p of points) {
    const basis = legendreBasis(p.x, degree);
    for (let i = 0; i < size; i++) {
      target[i] += basis[i] * p.y;
      for (let j = 0; j < size; j++) normal[i][j] += basis[i] * basis[j];
    }
  }
  for (let i = 0; i < size; i++) normal[i][i] += 1e-9;
  const weights = solveLinearSystem(normal, target);
  return (x) => legendreBasis(x, degree).reduce((sum, value, i) => sum + value * weights[i], 0);
}

/** Mean squared error of a curve (a function of x) on some points. */
export function curveError(points, curve) {
  return points.reduce((sum, p) => sum + (p.y - curve(p.x)) ** 2, 0) / points.length;
}
