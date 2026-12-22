// 문제 생성기. generate(kind, level, seed)는 같은 인자에 항상 같은 문제를 돌려준다.
//
// 뻔한 문제를 피하는 방법
// 1) 숫자를 먼저 뽑지 않는다. 레벨에 맞는 "두 값의 차이"를 먼저 정하고 숫자를 역산한다.
// 2) 다음에 걸리면 버리고 다시 만든다.
//    - 우열이 바로 보임(분자는 크고 분모는 작음, 한쪽만 1보다 큼, 두 인수가 모두 큼 등)
//    - 맨 앞자리 어림만으로 판정됨(digitsNeeded < 2)
// 3) 정답은 생성 과정이 아니라 화면에 보이는 수식을 다시 계산해서 정한다.
import {
  createRng,
  digitsNeeded,
  formatNumber as fmt,
  fracExpr,
  fractionBounds,
  productBounds,
  compareExpr,
  relationOf,
  relativeGap,
  sumBounds,
} from "./number.js"
import { GROUPS, KINDS, gapForLevel, roundLevel } from "./kinds.js"

const TIE_RATE = 0.05 // '='가 정답인 비율
const MAX_TRIES = 20000

const inRange = (gap, target) => gap >= target * 0.8 && gap <= target * 1.25
const round1 = (x) => Math.round(x * 10) / 10
const total = (xs) => xs.reduce((s, x) => s + x, 0)

// 1에서 벗어난 배율: 절반은 역수
const scaleFactor = (rng, a, b) => (rng.chance(0.5) ? rng.real(a, b) : 1 / rng.real(a, b))

// a/b와 c/d의 대소가 계산 없이 보이는 경우:
// 한쪽이 분자·분모 모두 유리하거나, 한쪽만 1보다 크다.
const obviousFraction = (a, b, c, d) => (a >= c && b <= d) || (a <= c && b >= d) || a > b !== c > d

// 서로 배수가 아닌 두 배수. 같은 값이지만 모양이 다른 분수를 만들 때 쓴다.
function unlikeMultipliers(rng, a, b) {
  for (;;) {
    const [j, k] = [rng.int(a, b), rng.int(a, b)]
    if (j % k !== 0 && k % j !== 0) return [j, k]
  }
}

function reducedPair(rng, a, b) {
  const g = (x, y) => (y ? g(y, x % y) : x)
  for (;;) {
    const [p, q] = [rng.int(a, b), rng.int(a, b)]
    if (p !== q && g(p, q) === 1) return [p, q]
  }
}

// ---------- 대소 비교 ----------

function frac(rng, target) {
  let a, b, c, d
  if (rng.chance(TIE_RATE)) {
    const [p, q] = reducedPair(rng, 7, 59)
    const [j, k] = unlikeMultipliers(rng, 6, 48)
    ;[a, b, c, d] = [p * j, q * j, p * k, q * k]
  } else {
    b = Math.round(rng.log(280, 70000))
    a = Math.round(b * rng.log(0.08, 2.2))
    d = Math.round(b * scaleFactor(rng, 1.12, 3.2))
    c = Math.round(((d * a) / b) * (1 + rng.sign() * target * rng.real(0.8, 1.25)))
    if (Math.min(a, c) < 40 || Math.min(b, d) < 100) return null
    if (!inRange(relativeGap(a / b, c / d), target)) return null
  }
  if (obviousFraction(a, b, c, d)) return null
  if (digitsNeeded(fractionBounds(a, b), fractionBounds(c, d)) < 2) return null
  return { left: fracExpr(a, b), right: fracExpr(c, d), data: { a, b, c, d } }
}

function mul(rng, target) {
  let a, b, c, d
  if (rng.chance(TIE_RATE)) {
    // (p·q)×(r·s) = (p·r)×(q·s)
    const [q, r] = unlikeMultipliers(rng, 12, 48)
    const [p, s] = [rng.int(23, 97), rng.int(11, 39)]
    ;[a, b, c, d] = [p * q, (r * s) / 10, p * r, (q * s) / 10]
    if (b < 10 || d < 10 || b >= 100 || d >= 100) return null
  } else {
    a = Math.round(rng.log(700, 60000))
    b = round1(rng.log(11, 98))
    c = Math.round(a * scaleFactor(rng, 1.06, 2.6))
    d = round1(((a * b) / c) * (1 + rng.sign() * target * rng.real(0.8, 1.25)))
    if (c < 300 || d < 10 || d >= 100) return null
    if (!inRange(relativeGap(a * b, c * d), target)) return null
  }
  if ((a >= c && b >= d) || (a <= c && b <= d)) return null
  if (digitsNeeded(productBounds(a, b), productBounds(c, d)) < 2) return null
  const expr = (x, y) => `${fmt(x)} \\times ${fmt(y, 1)}`
  return { left: expr(a, b), right: expr(c, d), data: { a, b, c, d } }
}

// 큰 항 몇 개와 작은 항 여러 개. 실제 표의 구성비처럼 고르지 않게 만든다.
function terms(rng, n, top) {
  const out = [top]
  while (out.length < n) out.push(Math.round(top * rng.log(0.12, 0.72)))
  return out
}

const placeOf = (x) => 10 ** Math.floor(Math.log10(x) + 1e-12)

function sum(rng, target, level) {
  const top = Math.round(rng.log(700, 5200) * rng.pick([1, 1, 1, 10]))
  const order = (xs) => (rng.chance(0.6) ? [...xs].sort((x, y) => y - x) : rng.shuffle(xs))
  const tie = rng.chance(TIE_RATE)
  const move = tie ? 1 : 1 + rng.sign() * target * rng.real(0.8, 1.25)
  let left, right

  if (rng.chance(0.75)) {
    // 여러 항의 합 vs 한 수
    left = order(terms(rng, rng.int(6, level < 4 ? 8 : 10), top))
    const exact = total(left) * move
    const unit = rng.chance(0.5) ? placeOf(exact) / 100 : 1
    right = [tie ? total(left) : Math.round(exact / unit) * unit]
  } else {
    // 합 vs 합
    left = terms(rng, rng.int(4, 6), top)
    right = terms(rng, rng.int(4, 6), Math.round(top * scaleFactor(rng, 1.05, 1.5)))
    const scale = (total(left) * move) / total(right)
    right = right.map((x) => Math.round(x * scale))
    if (tie) right[0] += total(left) - total(right)
    if (Math.min(...right) < 50) return null
    // 큰 순서로 짝지었을 때 한쪽이 전부 크면 더할 필요가 없다.
    const [x, y] = [left, right].map((xs) => [...xs].sort((p, q) => q - p))
    const covers = (big, small) => small.every((v, i) => (big[i] ?? 0) >= v)
    if (covers(x, y) || covers(y, x)) return null
    ;[left, right] = [order(left), order(right)]
  }

  if (!tie && !inRange(relativeGap(total(left), total(right)), target)) return null
  const place = placeOf(Math.max(...left, ...(right.length > 1 ? right : [0])))
  const bounds = (xs) => (k) =>
    xs.length === 1 ? [xs[0], xs[0]] : sumBounds(xs, place / 10 ** (k - 1))
  if (digitsNeeded(bounds(left), bounds(right)) < 2) return null
  if (rng.chance(0.3)) [left, right] = [right, left]
  const expr = (xs) => xs.map((x) => fmt(x)).join(" + ")
  return { left: expr(left), right: expr(right), data: { left, right } }
}

function growth(rng, target) {
  const down = rng.chance(0.2)
  const dir = down ? -1 : 1
  let x1, x2, y1, y2
  if (rng.chance(TIE_RATE)) {
    const q = rng.int(17, 60)
    const p = q + dir * rng.int(3, Math.floor(q * 0.6))
    const [j, k] = unlikeMultipliers(rng, 6, 48)
    ;[x1, x2, y1, y2] = [q * j, p * j, q * k, p * k]
  } else {
    const r1 = rng.log(0.06, down ? 0.6 : 1.1)
    const r2 = r1 * (1 + rng.sign() * target * rng.real(0.8, 1.25))
    x1 = Math.round(rng.log(150, 40000))
    y1 = Math.round(x1 * scaleFactor(rng, 1.12, 3.2))
    x2 = Math.round(x1 * (1 + dir * r1))
    y2 = Math.round(y1 * (1 + dir * r2))
    if (Math.min(x1, x2, y1, y2) < 100) return null
    const rate = (from, to) => Math.abs(to - from) / from
    if (!inRange(relativeGap(rate(x1, x2), rate(y1, y2)), target)) return null
  }
  const [dx, dy] = [Math.abs(x2 - x1), Math.abs(y2 - y1)]
  if (obviousFraction(dx, x1, dy, y1)) return null
  if (digitsNeeded(fractionBounds(dx, x1), fractionBounds(dy, y1)) < 2) return null
  const rateExpr = (from, to) =>
    `\\frac{${fmt(Math.max(from, to))} - ${fmt(Math.min(from, to))}}{${fmt(from)}}`
  return {
    left: rateExpr(x1, x2),
    right: rateExpr(y1, y2),
    data: {
      rows: [
        [x1, x2],
        [y1, y2],
      ],
      down,
    },
  }
}

// ---------- 기준값·혼합식 ----------
// 각 틀은 { left, right, data }를 만든다. data.t로 해설 방식을 고른다.

const PERCENTS = [15, 20, 25, 30, 35, 40, 45, 55, 60, 65, 70, 75, 80, 90, 110, 120, 130, 150]

// 두 항의 곱/몫이 앞 한 자리로 갈리는지는 fractionBounds로 본다. 기준값은 정확한 수.
const exactly = (v) => () => [v, v]

const mixedTemplates = {
  // a/b vs 기준값
  threshold(rng, target, tie) {
    const pct = rng.pick(PERCENTS)
    const b = tie ? 20 * rng.int(17, 900) : Math.round(rng.log(280, 90000))
    const a = tie
      ? (b * pct) / 100
      : Math.round((b * pct * (1 + rng.sign() * target * rng.real(0.8, 1.25))) / 100)
    if (a < 40 || a > b !== pct > 100) return null
    if (!tie && !inRange(relativeGap(a / b, pct / 100), target)) return null
    if (digitsNeeded(fractionBounds(a, b), exactly(pct / 100)) < 2) return null
    const asPercent = rng.chance(0.5)
    return {
      left: asPercent ? `${fracExpr(a, b)} \\times 100` : fracExpr(a, b),
      right: asPercent ? String(pct) : String(pct / 100),
      data: { t: "threshold", a, b, pct },
    }
  },

  // (y/x - 1) × 100 vs 기준 증가율
  growthRate(rng, target, tie) {
    const pct = rng.pick([5, 8, 12, 15, 20, 25, 30, 40, 60])
    const x = tie ? 100 * rng.int(4, 400) : Math.round(rng.log(280, 90000))
    const rate = (pct / 100) * (tie ? 1 : 1 + rng.sign() * target * rng.real(0.8, 1.25))
    const y = Math.round(x * (1 + rate))
    const real = (y - x) / x
    if (!tie && !inRange(relativeGap(real, pct / 100), target)) return null
    if (digitsNeeded(fractionBounds(y - x, x), exactly(pct / 100)) < 2) return null
    return {
      left: `(${fracExpr(y, x)} - 1) \\times 100`,
      right: String(pct),
      data: { t: "growthRate", x, y, pct },
    }
  },

  // a / (a + b + c) vs 기준 비중
  share(rng, target, tie) {
    const pct = rng.pick([15, 20, 25, 30, 35, 40, 45, 55, 60])
    const whole = tie ? 20 * rng.int(40, 2500) : Math.round(rng.log(900, 90000))
    const part = tie
      ? (whole * pct) / 100
      : Math.round((whole * pct * (1 + rng.sign() * target * rng.real(0.8, 1.25))) / 100)
    const rest = whole - part
    const n = rng.int(2, 3)
    const cuts = [rng.real(0.25, 0.7), rng.real(0.3, 0.7)]
    const second = Math.round(rest * cuts[0])
    const others =
      n === 2 ? [second, rest - second] : [second, Math.round((rest - second) * cuts[1])]
    if (n === 3) others.push(rest - second - others[1])
    if (Math.min(part, ...others) < 40) return null
    if (!tie && !inRange(relativeGap(part / whole, pct / 100), target)) return null
    if (digitsNeeded(fractionBounds(part, whole), exactly(pct / 100)) < 2) return null
    const den = rng.shuffle([part, ...others])
    return {
      left: `\\frac{${fmt(part)}}{${den.map((x) => fmt(x)).join(" + ")}}`,
      right: String(pct / 100),
      data: { t: "share", part, den, pct },
    }
  },

  // 가중평균 vs 기준값. 차이는 "편차끼리 상쇄되고 남는 비율"로 잰다.
  average(rng, target, tie) {
    const base = rng.pick([5, 40, 60, 70, 75, 80])
    const unit = base === 5 ? 0.01 : 0.1
    const n = rng.int(2, 3)
    const weights = Array.from({ length: n }, () => Math.round(rng.log(20, 420)))
    const devs = weights.map(() => Math.round((rng.real(0.03, 0.16) * base) / unit) * rng.sign())
    const balance = Math.min(0.5, target * 4)
    const known = total(weights.slice(0, -1).map((w, i) => w * devs[i]))
    const spread = total(weights.slice(0, -1).map((w, i) => w * Math.abs(devs[i])))
    const last = weights[n - 1]
    const want = tie ? 0 : rng.sign() * balance * (spread + Math.abs(known))
    devs[n - 1] = Math.round((want - known) / last)
    if (devs.some((d) => d === 0 || Math.abs(d * unit) > base * 0.22)) return null
    if (devs.every((d) => d > 0) || devs.every((d) => d < 0)) return null
    const net = total(weights.map((w, i) => w * devs[i]))
    const real = Math.abs(net) / total(weights.map((w, i) => w * Math.abs(devs[i])))
    if (tie ? net !== 0 : real < balance * 0.7 || real > balance * 1.3) return null
    const decimals = base === 5 ? 2 : 1
    const values = devs.map((d) => Number((base + d * unit).toFixed(decimals)))
    const num = values.map((v, i) => `${fmt(v, decimals)} \\times ${fmt(weights[i])}`).join(" + ")
    return {
      left: `\\frac{${num}}{${weights.map((w) => fmt(w)).join(" + ")}}`,
      right: String(base),
      data: { t: "average", values, weights, base, decimals },
    }
  },

  // 전체 × (부분/전체) vs 기준 수
  portion(rng, target, tie) {
    let size, a, b, goal
    if (tie) {
      const [u, v] = unlikeMultipliers(rng, 13, 60)
      const [s, t] = [rng.int(20, 90), rng.int(7, 40)]
      ;[size, a, b, goal] = [u * s, v * t, u * v, s * t]
      if (a >= b) return null
    } else {
      size = Math.round(rng.log(300, 20000))
      b = Math.round(rng.log(280, 9000))
      a = Math.round(b * rng.real(0.12, 0.85))
      const raw = ((size * a) / b) * (1 + rng.sign() * target * rng.real(0.8, 1.25))
      const step = placeOf(raw) / 10
      goal = Math.round(raw / step) * step
      if (!inRange(relativeGap((size * a) / b, goal), target)) return null
    }
    if (goal < 20 || digitsNeeded(fractionBounds(a, b), fractionBounds(goal, size)) < 2) return null
    return {
      left: `${fmt(size)} \\times ${fracExpr(a, b)}`,
      right: fmt(goal),
      data: { t: "portion", size, a, b, goal },
    }
  },

  // (a/b) ÷ (c/d) vs 배수
  ratio(rng, target, tie) {
    const times = rng.pick([1.2, 1.5, 2, 2.5, 3])
    let a, b, c, d
    if (tie) {
      const [p, q] = reducedPair(rng, 7, 40)
      const [j, k] = unlikeMultipliers(rng, 5, 30)
      ;[c, d, a, b] = [p * j, q * j, p * k * times, q * k]
      if (!Number.isInteger(a)) return null
    } else {
      b = Math.round(rng.log(280, 40000))
      d = Math.round(b * scaleFactor(rng, 1.12, 4))
      c = Math.round(d * rng.real(0.05, 0.45))
      const move = 1 + rng.sign() * target * rng.real(0.8, 1.25)
      a = Math.round(((b * c) / d) * times * move)
      if (Math.min(a, c) < 40) return null
      if (!inRange(relativeGap(a / b / (c / d), times), target)) return null
    }
    const scaled = (k) => fractionBounds(c, d)(k).map((x) => x * times)
    if (digitsNeeded(fractionBounds(a, b), scaled) < 2) return null
    return {
      left: `${fracExpr(a, b)} \\div ${fracExpr(c, d)}`,
      right: String(times),
      data: { t: "ratio", a, b, c, d, times },
    }
  },
}

function mixed(rng, target) {
  const make = mixedTemplates[rng.pick(Object.keys(mixedTemplates))]
  const made = make(rng, target, rng.chance(TIE_RATE))
  if (!made) return null
  // 기준값이 항상 오른쪽에 있지 않도록 가끔 좌우를 바꾼다.
  return rng.chance(0.3) ? { ...made, left: made.right, right: made.left } : made
}

// ---------- 최댓값·순위 ----------

const choiceCount = (level) => (level < 4 ? 4 : level < 7 ? 5 : 6)

function fractionsWithValues(rng, values) {
  const base = rng.log(280, 50000)
  return values.map((v) => {
    const den = Math.round(base * scaleFactor(rng, 1.05, 2.4))
    return [Math.round(v * den), den]
  })
}

const asPairs = (list) => list.map(([a, b]) => fracExpr(a, b))

function max(rng, target, level) {
  const n = choiceCount(level)
  const top = rng.log(0.1, 2.4)
  const values = [top, top * (1 - target)]
  while (values.length < n) values.push(top * (1 - target * rng.real(1.3, 5)))
  if (Math.min(...values) <= 0) return null
  const pairs = fractionsWithValues(rng, values)
  if (pairs.some(([a, b]) => a < 40 || b < 100)) return null
  const [best, second] = [...pairs].sort((x, y) => y[0] / y[1] - x[0] / x[1])
  if (!inRange(relativeGap(best[0] / best[1], second[0] / second[1]), target)) return null
  // 1등과 비교해야 하는 상대가 한 번에 걸러지지 않아야 한다.
  if (obviousFraction(...best, ...second)) return null
  if (digitsNeeded(fractionBounds(...best), fractionBounds(...second)) < 2) return null
  return { items: asPairs(rng.shuffle(pairs)) }
}

function order(rng, target) {
  const values = [rng.log(0.15, 2)]
  while (values.length < 4) values.push(values.at(-1) * (1 - target * rng.real(0.9, 2.2)))
  if (values.at(-1) <= 0) return null
  const pairs = fractionsWithValues(rng, values)
  if (pairs.some(([a, b]) => a < 40 || b < 100)) return null
  const sorted = [...pairs].sort((x, y) => y[0] / y[1] - x[0] / x[1])
  let obvious = 0
  for (let i = 1; i < sorted.length; i++) {
    const [p, q] = [sorted[i - 1], sorted[i]]
    if (relativeGap(p[0] / p[1], q[0] / q[1]) < target * 0.7) return null
    if (digitsNeeded(fractionBounds(...p), fractionBounds(...q)) < 2) return null
    if (obviousFraction(...p, ...q)) obvious++
  }
  if (obvious > 1) return null
  return { items: asPairs(rng.shuffle(pairs)) }
}

// ---------- 증감 추이 ----------

function trend(rng, target, level) {
  const n = level < 4 ? 4 : level < 7 ? 5 : 6
  const flat = rng.chance(0.15) ? rng.int(0, n - 2) : -1 // '='인 단계
  const dir = rng.chance(0.8) ? 1 : -1 // 분모가 커지는 추세인지 작아지는 추세인지
  const dens = [rng.log(300, 40000)]
  while (dens.length < n) {
    const step = 1 + rng.real(target * 1.5, Math.max(0.25, target * 4))
    dens.push(dir > 0 ? dens.at(-1) * step : dens.at(-1) / step)
  }
  const start = Math.max(flat, 0)
  let value = rng.log(0.06, 1.6)
  const points = new Array(n)
  if (flat >= 0) {
    const q = rng.int(17, 70)
    const p = Math.round(q * value)
    const [j, k] = [Math.round(dens[flat] / q), Math.round(dens[flat + 1] / q)]
    if (p < 3 || j === k || j < 4 || k < 4) return null
    value = p / q
    points[flat] = [p * j, q * j]
    points[flat + 1] = [p * k, q * k]
  } else {
    points[0] = [Math.round(value * dens[0]), Math.round(dens[0])]
  }
  const move = () => 1 + rng.sign() * target * rng.real(0.8, 1.6)
  const fill = (i, v) => (points[i] = [Math.round(v * dens[i]), Math.round(dens[i])])
  for (let i = start - 1, v = value; i >= 0; i--) fill(i, (v *= move()))
  for (let i = start + (flat >= 0 ? 2 : 1), v = value; i < n; i++) fill(i, (v *= move()))

  if (points.some(([a, b]) => a < 30 || b < 80)) return null
  for (let i = 1; i < n; i++) {
    const [p, q] = [points[i - 1], points[i]]
    if (i - 1 === flat) continue
    if (relativeGap(p[0] / p[1], q[0] / q[1]) < target * 0.6) return null
    if (obviousFraction(...p, ...q)) return null
    if (digitsNeeded(fractionBounds(...p), fractionBounds(...q)) < 2) return null
  }
  return { items: asPairs(points) }
}

// ---------- 표 빈칸 ----------

const TABLES = [
  { title: "응시 인원(명)", rows: ["언어", "자료", "상황", "헌법", "영어"] },
  { title: "학력별 인원(명)", rows: ["중졸 이하", "고졸", "전문대졸", "대졸", "대학원졸"] },
  { title: "연령대별 이용자(명)", rows: ["20대", "30대", "40대", "50대", "60대"] },
  {
    title: "기업별 순이익(억 원)",
    rows: ["기업A", "기업B", "기업C", "기업D", "기업E"],
    signed: true,
  },
  {
    title: "국가별 무역수지(억 달러)",
    rows: ["한국", "미국", "일본", "중국", "독일"],
    signed: true,
  },
]

const lineCells = (R, C, line, i) =>
  line === "row"
    ? Array.from({ length: C }, (_, c) => [i, c])
    : Array.from({ length: R }, (_, r) => [r, i])

// 한 줄에 빈칸이 하나뿐인 곳부터 차례로 채우는 풀이 순서. 끝까지 못 채우면 null.
export function solveOrder(R, C, blanks) {
  const open = new Set(blanks.map(([r, c]) => r * C + c))
  const steps = []
  for (let round = 1; open.size; round++) {
    const found = new Map()
    for (const [line, count] of [
      ["row", R],
      ["col", C],
    ]) {
      for (let i = 0; i < count; i++) {
        const empty = lineCells(R, C, line, i).filter(([r, c]) => open.has(r * C + c))
        if (empty.length !== 1) continue
        const [r, c] = empty[0]
        if (!found.has(r * C + c)) found.set(r * C + c, { r, c, line, round })
      }
    }
    if (!found.size) return null
    for (const [key, step] of found) {
      open.delete(key)
      steps.push(step)
    }
  }
  return steps
}

function table(rng, _target, level) {
  const theme = rng.pick(TABLES)
  const R = level < 3.5 ? 3 : level < 6.5 ? 4 : 5
  const C = level < 3.5 ? 3 : 4
  const blankCount = level < 3.5 ? 6 : level < 6.5 ? 8 : 9
  const size = level < 5 ? 60 : level < 8 ? 300 : 900
  const cell = () => {
    const v = Math.round(rng.log(size / 6, size * 1.6))
    return theme.signed && rng.chance(0.35) ? -v : v
  }
  const grid = Array.from({ length: R }, () => Array.from({ length: C }, cell))
  grid.forEach((row) => row.push(total(row)))
  grid.push(Array.from({ length: C + 1 }, (_, c) => total(grid.map((row) => row[c]))))

  let blanks = []
  const all = grid.flatMap((row, r) => row.map((_, c) => [r, c]))
  for (const at of rng.shuffle(all)) {
    if (blanks.length === blankCount) break
    if (solveOrder(R + 1, C + 1, [...blanks, at])) blanks.push(at)
  }
  const steps = solveOrder(R + 1, C + 1, blanks)
  // 한 번에 다 채워지는 표는 순서를 찾는 연습이 되지 않는다.
  if (blanks.length < blankCount || steps.at(-1).round < (level < 3.5 ? 2 : 3)) return null
  blanks.sort((p, q) => p[0] - q[0] || p[1] - q[1])
  const year = rng.int(2016, 2022)
  return {
    data: {
      title: theme.title,
      rows: [...theme.rows.slice(0, R), "계"],
      cols: [...Array.from({ length: C }, (_, i) => String(year + i)), "합"],
      grid,
      blanks,
    },
  }
}

// ---------- 정답 ----------

const signOf = (from, to) => ["-", "=", "+"][compareExpr(to, from) + 1]

// 화면에 보이는 내용만으로 정답을 계산한다. 자동 생성 문제와 10_19 문제가 함께 쓴다.
export function solve({ kind, left, right, items, data }) {
  switch (KINDS[kind].group) {
    case "compare":
      return relationOf(left, right)
    case "trend":
      return items
        .slice(1)
        .map((item, i) => signOf(items[i], item))
        .join("")
    case "table":
      return data.blanks.map(([r, c]) => data.grid[r][c])
    default: {
      const ranked = items.map((_, i) => i).sort((i, j) => compareExpr(items[j], items[i]))
      return kind === "max" ? ranked[0] : ranked
    }
  }
}

export function isCorrect(problem, response) {
  const { answer } = problem
  if (!Array.isArray(answer)) return response === answer
  return Array.isArray(response) && answer.every((v, i) => response[i] === v)
}

// ---------- 공개 함수 ----------

const MAKERS = { frac, mul, sum, growth, mixed, max, order, trend, table }

export function generate(kind, level, seed) {
  const lv = roundLevel(level)
  const id = `g:${kind}:${lv}:${seed}`
  const rng = createRng(id)
  const target = gapForLevel(lv)
  for (let i = 0; i < MAX_TRIES; i++) {
    const made = MAKERS[kind](rng, target, lv)
    if (!made) continue
    const problem = { id, subject: "calc", kind, level: lv, ...made }
    return { ...problem, answer: solve(problem) }
  }
  throw new Error(`문제를 만들지 못함: ${id}`)
}

export const randomSeed = () => Math.random().toString(36).slice(2, 10)

// 비율대로 섞은 세부 유형 목록. 순수 무작위로 뽑을 때처럼 한 유형에 몰리지 않는다.
export function kindBag(weights, count, rng = createRng(randomSeed())) {
  const once = Object.entries(weights).flatMap(([kind, w]) => new Array(w).fill(kind))
  const bag = []
  while (bag.length < count) bag.push(...rng.shuffle(once))
  return bag.slice(0, count)
}

// 번호 세트: 번호가 같으면 문제도 같고, 뒤로 갈수록 Lv 3 → 8로 어려워진다.
// 난이도가 사용자와 무관하게 고정이므로 세트 점수는 서로 비교할 수 있다.
export function numberedSet(group, number) {
  const { weights, count } = GROUPS[group]
  return kindBag(weights, count, createRng(`set:${group}:${number}`)).map((kind, i) =>
    generate(kind, 3 + (5 * i) / (count - 1), `${group}${number}-${i}`),
  )
}
