// FSRS-6 간격 반복 알고리즘 (Anki 기본 파라미터). 평가는 3단계만 쓴다.
// 어려움 = Again(잊음) · 익숙함 = Good · 쉬움 = Easy
export const AGAIN = 1, GOOD = 3, EASY = 4;

const W = [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835,
  0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542];
const DECAY = -W[20];
const FACTOR = Math.pow(0.9, 1 / DECAY) - 1;

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const clampD = (d) => clamp(d, 1, 10);
const clampS = (s) => clamp(s, 0.001, 36500);
const initD = (g) => W[4] - Math.exp(W[5] * (g - 1)) + 1;

/** t일이 지난 뒤 기억하고 있을 확률 */
export const retrievability = (t, s) => Math.pow(1 + (FACTOR * t) / s, DECAY);

/** 목표 기억률까지 떨어지는 데 걸리는 일수 (반올림 전) */
export const interval = (s, retention = 0.9) => (s / FACTOR) * (Math.pow(retention, 1 / DECAY) - 1);

/** 다음 기억 상태. mem이 없으면 첫 학습, t는 직전 복습 이후 경과 일수(같은 날이면 0) */
export function next(mem, t, g) {
  if (!mem) return { s: clampS(W[g - 1]), d: clampD(initD(g)) };
  const { s, d } = mem;
  const damped = d + (-W[6] * (g - 3) * (10 - d)) / 9;
  const d2 = clampD(W[7] * initD(EASY) + (1 - W[7]) * damped);
  let s2;
  if (t <= 0) {
    let inc = Math.exp(W[17] * (g - 3 + W[18])) * Math.pow(s, -W[19]);
    if (g >= GOOD) inc = Math.max(1, inc);
    s2 = s * inc;
  } else {
    const r = retrievability(t, s);
    if (g === AGAIN) {
      const forget = W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r));
      s2 = Math.min(forget, s / Math.exp(W[17] * W[18]));
    } else {
      const bonus = g === EASY ? W[16] : 1;
      s2 = s * (1 + Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1) * bonus);
    }
  }
  return { s: clampS(s2), d: d2 };
}
