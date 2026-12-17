// FSRS-5 (Free Spaced Repetition Scheduler) — pure ES module shared by the app and tests.
// Formulas follow the open-spaced-repetition FSRS-5 spec; default weights are ts-fsrs's FSRS-5
// defaults. Short-term (same-day) reviews use the w17/w18 terms, learning steps work like Anki.

export const Rating = Object.freeze({ Again: 1, Hard: 2, Good: 3, Easy: 4 });
export const State = Object.freeze({ New: 0, Learning: 1, Review: 2, Relearning: 3 });

export const DEFAULT_W = Object.freeze([
  0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925,
  1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621,
]);

export const DEFAULT_OPTIONS = Object.freeze({
  w: DEFAULT_W,
  retention: 0.9, // desired retention
  maxIvl: 365, // days
  learnSteps: [1, 10], // minutes
  relearnSteps: [10], // minutes
  fuzz: true,
});

const DECAY = -0.5;
const FACTOR = 19 / 81; // so that R(S, S) = 0.9
const MIN = 60 * 1000;
export const DAY = 24 * 60 * MIN;

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export function forgettingCurve(elapsedDays, s) {
  return Math.pow(1 + (FACTOR * elapsedDays) / s, DECAY);
}

export function nextIntervalDays(s, retention, maxIvl) {
  const ivl = (s / FACTOR) * (Math.pow(retention, 1 / DECAY) - 1);
  return clamp(Math.round(ivl), 1, maxIvl);
}

export const initStability = (w, g) => Math.max(w[g - 1], 0.1);
export const initDifficulty = (w, g) => w[4] - Math.exp(w[5] * (g - 1)) + 1;

export function nextDifficulty(w, d, g) {
  const delta = -w[6] * (g - 3);
  const damped = d + (delta * (10 - d)) / 9; // linear damping
  const reverted = w[7] * initDifficulty(w, Rating.Easy) + (1 - w[7]) * damped; // mean reversion
  return clamp(reverted, 1, 10);
}

export function nextRecallStability(w, d, s, r, g) {
  const hardPenalty = g === Rating.Hard ? w[15] : 1;
  const easyBonus = g === Rating.Easy ? w[16] : 1;
  return s * (1 + Math.exp(w[8]) * (11 - d) * Math.pow(s, -w[9]) * (Math.exp((1 - r) * w[10]) - 1) * hardPenalty * easyBonus);
}

export function nextForgetStability(w, d, s, r) {
  const sf = w[11] * Math.pow(d, -w[12]) * (Math.pow(s + 1, w[13]) - 1) * Math.exp((1 - r) * w[14]);
  return Math.min(sf, s / Math.exp(w[17] * w[18]));
}

export function nextShortTermStability(w, s, g) {
  const next = s * Math.exp(w[17] * (g - 3 + w[18]));
  return g >= Rating.Good ? Math.max(next, s) : next;
}

export function createCard() {
  return { state: State.New, due: 0, s: 0, d: 0, last: 0, reps: 0, lapses: 0, step: 0 };
}

export function retrievability(card, now) {
  if (card.state === State.New || !card.s) return 0;
  return forgettingCurve(Math.max(0, (now - card.last) / DAY), card.s);
}

// Anki-style fuzz so cards learned together drift apart.
function fuzzDays(ivl, maxIvl, rng) {
  if (ivl < 2.5) return ivl;
  let delta = 1;
  for (const [start, end, factor] of [[2.5, 7, 0.15], [7, 20, 0.1], [20, Infinity, 0.05]]) {
    delta += factor * Math.max(Math.min(ivl, end) - start, 0);
  }
  const lo = Math.max(2, Math.round(ivl - delta));
  const hi = Math.min(Math.round(ivl + delta), maxIvl);
  return Math.min(Math.max(lo, Math.floor(rng() * (hi - lo + 1) + lo)), maxIvl);
}

// New memory state (s, d) after answering `g` at `now`.
function memory(card, g, now, w) {
  if (card.state === State.New) {
    return { s: initStability(w, g), d: clamp(initDifficulty(w, g), 1, 10) };
  }
  const elapsed = (now - card.last) / DAY;
  const d = nextDifficulty(w, card.d, g);
  if (elapsed < 1) return { s: nextShortTermStability(w, card.s, g), d };
  const r = forgettingCurve(elapsed, card.s);
  const s = g === Rating.Again ? nextForgetStability(w, card.d, card.s, r) : nextRecallStability(w, card.d, card.s, r, g);
  return { s, d };
}

function reviewIntervals(card, now, o) {
  // Intervals (days) for Hard/Good/Easy from a Review card, kept strictly ordered.
  const ivl = {};
  for (const g of [Rating.Hard, Rating.Good, Rating.Easy]) ivl[g] = nextIntervalDays(memory(card, g, now, o.w).s, o.retention, o.maxIvl);
  ivl[Rating.Hard] = Math.min(ivl[Rating.Hard], ivl[Rating.Good]);
  ivl[Rating.Good] = Math.max(ivl[Rating.Good], ivl[Rating.Hard] + 1);
  ivl[Rating.Easy] = Math.max(ivl[Rating.Easy], ivl[Rating.Good] + 1);
  return ivl;
}

/**
 * Applies rating `g` to `card` at time `now` (ms). Returns a new card; does not mutate.
 * `opts.rng` (default Math.random) drives the interval fuzz.
 */
export function schedule(card, g, now, options = {}) {
  const o = { ...DEFAULT_OPTIONS, ...options };
  const rng = o.rng ?? Math.random;
  const { s, d } = memory(card, g, now, o.w);
  const next = { ...card, s, d, last: now, reps: card.reps + 1 };
  const toReview = (days) => {
    const ivl = o.fuzz ? fuzzDays(days, o.maxIvl, rng) : days;
    return { ...next, state: State.Review, step: 0, due: now + ivl * DAY, ivl };
  };
  const inSteps = (steps, i) => {
    // Learning or relearning with Anki-like steps; graduating uses the FSRS interval.
    const goodIvl = nextIntervalDays(s, o.retention, o.maxIvl);
    const state = card.state === State.Review || card.state === State.Relearning ? State.Relearning : State.Learning;
    if (!steps.length) return toReview(goodIvl);
    if (g === Rating.Again) return { ...next, state, step: 0, due: now + steps[0] * MIN };
    if (g === Rating.Hard) {
      const m = i === 0 && steps.length > 1 ? (steps[0] + steps[1]) / 2 : steps[Math.min(i, steps.length - 1)] * (i === 0 ? 1.5 : 1);
      return { ...next, state, step: i, due: now + m * MIN };
    }
    if (g === Rating.Good && i + 1 < steps.length) return { ...next, state, step: i + 1, due: now + steps[i + 1] * MIN };
    if (g === Rating.Easy) {
      const easy = nextIntervalDays(memory(card, Rating.Easy, now, o.w).s, o.retention, o.maxIvl);
      return toReview(Math.max(easy, goodIvl));
    }
    return toReview(goodIvl);
  };

  switch (card.state) {
    case State.New:
      return inSteps(o.learnSteps, 0);
    case State.Learning:
      return inSteps(o.learnSteps, card.step);
    case State.Relearning:
      return inSteps(o.relearnSteps, card.step);
    case State.Review: {
      if (g === Rating.Again) {
        const lapsed = { ...card, lapses: card.lapses + 1 };
        if (!o.relearnSteps.length) return { ...toReview(nextIntervalDays(s, o.retention, o.maxIvl)), lapses: lapsed.lapses };
        return { ...next, lapses: lapsed.lapses, state: State.Relearning, step: 0, due: now + o.relearnSteps[0] * MIN };
      }
      return toReview(reviewIntervals(card, now, o)[g]);
    }
    default:
      throw new Error(`unknown state ${card.state}`);
  }
}

/** Preview of every rating's outcome, for labelling the buttons ("10분", "3일"). No fuzz. */
export function preview(card, now, options = {}) {
  const out = {};
  for (const g of [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy]) {
    out[g] = schedule(card, g, now, { ...options, fuzz: false });
  }
  return out;
}

export function formatInterval(ms) {
  const m = Math.round(ms / MIN);
  if (m < 60) return `${Math.max(1, m)}분`;
  const h = m / 60;
  if (h < 24) return `${Math.round(h)}시간`;
  const d = ms / DAY;
  if (d < 30) return `${Math.round(d)}일`;
  if (d < 365) return `${Math.round(d / 30.4)}개월`;
  return `${(d / 365).toFixed(1)}년`;
}
