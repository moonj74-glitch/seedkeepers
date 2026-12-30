// Constants and genetics/knowledge math shared by the engine (SKv40 sections 3 and 5).
// Allele 1 is dominant, allele 2 recessive. Pairs are always sorted.

export const MAX_SAFE = Number.MAX_SAFE_INTEGER;

export const CORN = 1, BEANS = 2, SQUASH = 3;
export const CROPS = [CORN, BEANS, SQUASH];
export const CROP_KEY = { 1: 'corn', 2: 'beans', 3: 'squash' };
export const CROP_NAME = { 1: 'Corn', 2: 'Beans', 3: 'Squash' };
export const OFFSPRING = { 1: 48, 2: 12, 3: 24 };

export const ALLELE_NAMES = {
  1: ['Su1', 'su1-Ref'],
  2: ['Fin', 'fin'],
  3: ['L-2', 'l-2'],
};
export const SHORT_ALLELES = { 1: ['Su', 'su'], 2: ['Fin', 'fin'], 3: ['L-2', 'l-2'] };

// Visible looks: [dominant, recessive].
export const LOOKS = {
  1: ['smooth', 'wrinkled'],
  2: ['indeterminate', 'determinate'],
  3: ['dark', 'light'],
};

export const STARTER_LINES = {
  1: { dominant: 'Field', recessive: 'Sweet' },
  2: { dominant: 'Indeterminate', recessive: 'Determinate' },
  3: { dominant: 'Dark', recessive: 'Light' },
};

// Genotype possibility bits.
export const AA = 1, Aa = 2, aa = 4, DOM = 3, ALL = 7;
export const GENOTYPE_BITS = [AA, Aa, aa];

// learnedBy bits.
export const LEARN_OBSERVATION = 1, LEARN_LABEL = 2, LEARN_PARENTS = 4, LEARN_OFFSPRING = 8, LEARN_CONTROLLED = 16;

export const WATER_PER_MORNING = 6;
export const LOT_CAP = 120;
export const LOT_WARN = 110;
export const PLANT_CAP = 14199;
export const STRONG_THRESHOLD = 2000; // likelihood must be strictly below 1/2000

export function sortPair(a, b) { return a <= b ? [a, b] : [b, a]; }

export function pairBit(pair) {
  const [a, b] = pair;
  if (a === 1 && b === 1) return AA;
  if (a === 1 && b === 2) return Aa;
  if (a === 2 && b === 2) return aa;
  throw new RangeError('invalid pair');
}

export function bitPair(bit) {
  if (bit === AA) return [1, 1];
  if (bit === Aa) return [1, 2];
  if (bit === aa) return [2, 2];
  throw new RangeError('not a single genotype');
}

export function isSingle(poss) { return poss === AA || poss === Aa || poss === aa; }

export function bitsOf(poss) { return GENOTYPE_BITS.filter(b => poss & b); }

export function dominantLook(crop) { return LOOKS[crop][0]; }
export function recessiveLook(crop) { return LOOKS[crop][1]; }

export function isRecessiveLook(look) { return look === 'wrinkled' || look === 'determinate' || look === 'light'; }
export function isDominantLook(look) { return look === 'smooth' || look === 'indeterminate' || look === 'dark'; }

export function lookOfPair(crop, pair) { return pair[0] === 1 ? dominantLook(crop) : recessiveLook(crop); }

// Genotypes consistent with a visible look.
export function phenotypeBits(look) {
  if (isDominantLook(look)) return DOM;
  if (isRecessiveLook(look)) return aa;
  return ALL;
}

function allelesOf(bit) { return bitPair(bit); }

// Union of child genotypes producible from any mother/father genotype in the given sets.
export function childBits(motherPoss, fatherPoss) {
  let out = 0;
  for (const m of bitsOf(motherPoss)) {
    for (const f of bitsOf(fatherPoss)) {
      for (const x of allelesOf(m)) for (const y of allelesOf(f)) out |= pairBit(sortPair(x, y));
    }
  }
  return out;
}

// Exact enumeration: 4 equally weighted gamete outcomes per candidate father (at most 4x9=36).
// motherBit and every father bit must be single genotypes.
export function enumerateOdds(motherBit, fatherBits) {
  const counts = [0, 0, 0];
  for (const f of fatherBits) {
    for (const x of allelesOf(motherBit)) for (const y of allelesOf(f)) {
      const b = pairBit(sortPair(x, y));
      counts[b === AA ? 0 : b === Aa ? 1 : 2] += 1;
    }
  }
  return counts;
}

function gcd(a, b) { while (b) [a, b] = [b, a % b]; return a; }

export function reduceOdds(counts) {
  const den = counts[0] + counts[1] + counts[2];
  if (den === 0) return null;
  const g = gcd(gcd(counts[0], counts[1]), gcd(counts[2], den));
  return [counts[0] / g, counts[1] / g, counts[2] / g, den / g];
}

// Condition odds on the genotype set allowed by an observation.
export function conditionOdds(odds, allowed) {
  if (!odds) return null;
  return reduceOdds([
    allowed & AA ? odds[0] : 0,
    allowed & Aa ? odds[1] : 0,
    allowed & aa ? odds[2] : 0,
  ]);
}

export function oddsBits(odds) {
  return (odds[0] ? AA : 0) | (odds[1] ? Aa : 0) | (odds[2] ? aa : 0);
}

// Parent genotypes in P that can produce a child in C with some partner in Q.
// Q === 'self' means the partner is the same plant.
export function constrainParent(P, Q, C) {
  let out = 0;
  for (const g of bitsOf(P)) {
    const partner = Q === 'self' ? g : Q;
    if (childBits(g, partner) & C) out |= g;
  }
  return out;
}

// Likelihood (1/2)^n * (3/4)^m strictly below 1/2000, computed exactly:
// 3^m / 2^(n+2m) < 1/2000  <=>  2000 * 3^m < 2^(n+2m).
export function isStrongEvidence(n, m) {
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(m) || n < 0 || m < 0) return false;
  // Each factor only decreases the likelihood. Above either exact threshold,
  // the answer is already known; never exponentiate an imported large counter.
  if (n >= 11 || m >= 27) return true;
  if (n === 0 && m === 0) return false;
  return BigInt(STRONG_THRESHOLD) * 3n ** BigInt(m) < 2n ** BigInt(n + 2 * m);
}

export function likelihood(n, m) { return Math.pow(0.5, n) * Math.pow(0.75, m); }

export function genotypeLabel(crop, pair, short = false) {
  const names = (short ? SHORT_ALLELES : ALLELE_NAMES)[crop];
  return `${names[pair[0] - 1]}/${names[pair[1] - 1]}`;
}
