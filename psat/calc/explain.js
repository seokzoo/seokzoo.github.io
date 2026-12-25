// 어림산 해설. 정답 계산과는 독립적으로, 사람이 쓰는 지름길을 문장으로 보여 준다.
// 반환값: { values: [{ label, expr, text }], tips: [문장], gap: 차이 설명 }
import { formatNumber as fmt, relativeGap, sumBounds, valueOf } from "./number.js"
import { solveOrder } from "./generate.js"

const total = (xs) => xs.reduce((s, x) => s + x, 0)

// 받침에 따라 조사를 고른다. 숫자로 끝나면 읽는 소리(영·일·이…)를 기준으로 한다.
const DIGIT_BATCHIM = [true, true, false, true, false, false, true, true, true, false]
function hasBatchim(word) {
  if (String(word).endsWith("%")) return false // 퍼센트
  const last = String(word)
    .replace(/[^0-9가-힣]/g, "")
    .at(-1)
  if (/\d/.test(last)) return DIGIT_BATCHIM[last]
  return last ? (last.charCodeAt(0) - 0xac00) % 28 > 0 : false
}
const josa = (word, withBatchim, without) => `${word}${hasBatchim(word) ? withBatchim : without}`
const eun = (w) => josa(w, "은", "는")
const i_ga = (w) => josa(w, "이", "가")

const same = (x, y) => Math.abs(x - y) <= 1e-9 * Math.max(Math.abs(x), Math.abs(y))

// 두 값이 다르게 보일 때까지 소수 자릿수를 늘린다.
function distinct(x, y, from = 2, to = 6) {
  if (same(x, y)) return [x.toFixed(from), x.toFixed(from)]
  for (let d = from; d <= to; d++) {
    const [a, b] = [x.toFixed(d), y.toFixed(d)]
    if (a !== b || d === to) return [a, b]
  }
}

function pairText(x, y) {
  if (same(x, y)) return [fmt(x), fmt(x)]
  const big = Math.max(Math.abs(x), Math.abs(y))
  const from = big >= 1000 ? 0 : big >= 100 ? 1 : big >= 10 ? 2 : big >= 1 ? 3 : 4
  const [a] = distinct(x, y, from, from + 3)
  const d = a.split(".")[1]?.length ?? 0
  return [x, y].map((v) => fmt(v, d))
}

const gapText = (x, y) => {
  const g = relativeGap(x, y) * 100
  return `차이 ${g >= 10 ? g.toFixed(0) : g >= 1 ? g.toFixed(1) : g.toFixed(2)}%`
}

// 증감률로 말하는 편이 자연스러운 구간(2배 미만)과 배율로 말하는 구간을 나눈다.
function growthWords(r1, r2) {
  if (r1 < 2 && r2 < 2) {
    const [a, b] = distinct((r1 - 1) * 100, (r2 - 1) * 100, 0, 4)
    return [a, b].map((v) => `${Number(v) < 0 ? "−" : "+"}${v.replace("-", "")}%`)
  }
  return distinct(r1, r2).map((v) => `${v}배`)
}

// a/b와 c/d를 분자·분모 증가율로 비교한다. 분모가 작은 쪽에서 큰 쪽으로 본다.
function fractionTip(p, q, words = { num: "분자", den: "분모", what: "분수" }) {
  let [from, to] = [p, q]
  if (p.b > q.b || (p.b === q.b && p.a > q.a)) [from, to] = [q, p]
  const [rn, rd] = [to.a / from.a, to.b / from.b]
  const bigger = rn > rd ? to : from
  const move = (w, x, y) => `${w} ${fmt(x)}→${fmt(y)}`
  if (same(rn, rd)) {
    return `${from.name}→${to.name}: ${move(words.den, from.b, to.b)}, ${move(words.num, from.a, to.a)}. 정확히 같은 비율(${growthWords(rn, rd)[0]})로 늘었으므로 두 ${eun(words.what)} 같습니다.`
  }
  if (rn <= 1) {
    return `${eun(from.name)} ${i_ga(words.num)} 크거나 같고 ${i_ga(words.den)} 작거나 같으므로 바로 더 크다고 판단할 수 있습니다.`
  }
  const [wn, wd] = growthWords(rn, rd)
  const reason =
    rn > rd ? `${i_ga(words.num)} 더 많이 늘었으므로` : `${i_ga(words.den)} 더 많이 늘었으므로`
  return `${from.name}→${to.name}: ${move(words.den, from.b, to.b)} (${wd}), ${move(words.num, from.a, to.a)} (${wn}). ${reason} ${i_ga(bigger.name)} 더 큽니다.`
}

function productTip({ a, b, c, d }) {
  // 첫 인수가 커지는 방향으로 본다.
  const [from, to] =
    a <= c
      ? [
          { x: a, y: b, name: "왼쪽" },
          { x: c, y: d, name: "오른쪽" },
        ]
      : [
          { x: c, y: d, name: "오른쪽" },
          { x: a, y: b, name: "왼쪽" },
        ]
  const [up, down] = [to.x / from.x, from.y / to.y]
  const flow = `${from.name}→${to.name}: ${fmt(from.x)}→${fmt(to.x)}, ${fmt(from.y, 1)}→${fmt(to.y, 1)}`
  if (down <= 1) return `${flow}. 두 수가 모두 크거나 같으므로 ${i_ga(to.name)} 더 큽니다.`
  if (same(up, down)) {
    return `${flow}. 한 수가 커진 배율과 다른 수가 작아진 배율이 정확히 같아 두 곱은 같습니다.`
  }
  const [u, v] = distinct(up, down)
  return up > down
    ? `${flow}. 앞의 수는 ${u}배로 커지고 뒤의 수는 ${v}분의 1로 작아집니다. 커진 폭이 더 크므로 ${i_ga(to.name)} 더 큽니다.`
    : `${flow}. 앞의 수는 ${u}배로 커지고 뒤의 수는 ${v}분의 1로 작아집니다. 작아진 폭이 더 크므로 ${i_ga(from.name)} 더 큽니다.`
}

const PLACE_NAMES = { 1: "일", 10: "십", 100: "백", 1000: "천", 10000: "만", 100000: "십만" }

function sumTip({ left, right }) {
  const biggest = Math.max(...left, ...right)
  const side = (xs, place) => (xs.length === 1 ? [xs[0], xs[0]] : sumBounds(xs, place))
  for (let place = 10 ** Math.floor(Math.log10(biggest)); place >= 10; place /= 10) {
    const [L, R] = [side(left, place), side(right, place)]
    if (L[0] <= R[1] && L[1] >= R[0]) continue
    const unit = `${PLACE_NAMES[place]}의 자리`
    const leftBig = L[0] > R[1]
    const [low, high] = leftBig ? [L[0], R[1]] : [R[0], L[1]]
    const [bigXs, smallXs] = leftBig ? [left, right] : [right, left]
    const [bigName, smallName] = leftBig ? ["왼쪽", "오른쪽"] : ["오른쪽", "왼쪽"]
    const bigText =
      bigXs.length === 1
        ? `${eun(bigName)} ${fmt(low)}`
        : `${eun(bigName)} 버림해서 더해도 ${fmt(low)} 이상`
    const smallText =
      smallXs.length === 1
        ? `${eun(smallName)} ${fmt(high)}`
        : `${eun(smallName)} 올림해서 더해도 ${fmt(high)} 이하`
    return `${unit}까지만 봅니다. ${bigText}, ${smallText}이므로 ${i_ga(bigName)} 더 큽니다.`
  }
  return total(left) === total(right)
    ? "어림으로는 갈리지 않습니다. 일의 자리부터 맞는지 확인하고 끝까지 더하면 두 값이 같습니다."
    : "차이가 아주 작아 끝자리까지 더해야 합니다. 합이 10, 100이 되는 짝을 먼저 묶으면 빠릅니다."
}

function thresholdTip({ a, b, pct }) {
  const cut = (b * pct) / 100
  const [x, y] = pairText(cut, a)
  const how = `분모의 ${pct}%를 먼저 구합니다. ${fmt(b)}의 ${eun(`${pct}%`)} ${x}`
  if (same(cut, a)) return `${how}이고 분자와 정확히 같습니다.`
  return `${how}인데 분자는 ${y}이므로 기준값보다 ${a > cut ? "큽니다" : "작습니다"}.`
}

// 평균을 직접 구하지 않고, 기준값과의 차이에 가중치를 곱해 더한 값의 부호만 본다.
function averageTip({ values, weights, base, decimals }) {
  const devs = values.map((v) => Number((v - base).toFixed(decimals)))
  const signed = (v) => `${v < 0 ? "−" : "+"}${fmt(Math.abs(v))}`
  const parts = devs.map((d, i) => `(${signed(d)}) × ${fmt(weights[i])}`).join(" + ")
  const net = Number(total(devs.map((d, i) => d * weights[i])).toFixed(decimals))
  const head = `기준 ${josa(base, "과", "와")}의 차이만 가중합합니다. ${parts} = ${net === 0 ? "0" : signed(net)}`
  if (net === 0) return `${head}이므로 평균은 정확히 ${base}입니다.`
  return `${head}이므로 평균은 ${base}보다 ${net > 0 ? "큽니다" : "작습니다"}.`
}

const mixedTips = {
  threshold: thresholdTip,
  growthRate({ x, y, pct }) {
    const cut = (x * pct) / 100
    const [c, d] = pairText(cut, y - x)
    const base = `${fmt(x)}의 ${eun(`${pct}%`)} ${c}이고 실제 증가분은 ${fmt(y)} − ${fmt(x)} = ${d}입니다.`
    if (same(cut, y - x)) return `${base} 증가율은 정확히 ${pct}%입니다.`
    return `${base} 증가율은 ${pct}%보다 ${y - x > cut ? "큽니다" : "작습니다"}.`
  },
  share({ part, den, pct }) {
    const whole = total(den)
    const cut = (whole * pct) / 100
    const [c, p] = pairText(cut, part)
    const base = `분모의 합은 ${fmt(whole)}, 그 ${eun(`${pct}%`)} ${c}입니다.`
    if (same(cut, part)) return `${base} 분자와 정확히 같습니다.`
    return `${base} 분자가 ${p}이므로 비중은 ${pct}%보다 ${part > cut ? "큽니다" : "작습니다"}.`
  },
  portion({ size, a, b, goal }) {
    const [x, y] = distinct((a / b) * 100, (goal / size) * 100, 1)
    const base = `${fmt(goal)} ÷ ${eun(fmt(size))} ${y}%, ${fmt(a)} ÷ ${eun(fmt(b))} ${x}%입니다.`
    if (x === y) return `${base} 두 값이 같습니다.`
    return `${base} 비율끼리만 비교하면 곱한 값은 ${fmt(goal)}보다 ${a / b > goal / size ? "큽니다" : "작습니다"}.`
  },
  ratio({ a, b, c, d, times }) {
    const [x, y] = distinct((a / b) * 100, (c / d) * times * 100, 1)
    const base = `나누지 말고 뒤 분수의 ${times}배와 비교합니다. ${fmt(c)} ÷ ${eun(fmt(d))} ${((c / d) * 100).toFixed(2)}%, 그 ${times}배는 ${y}%이고 앞 분수는 ${x}%입니다.`
    if (x === y) return `${base} 정확히 ${times}배입니다.`
    return `${base} 따라서 ${times}배보다 ${a / b > (c / d) * times ? "큽니다" : "작습니다"}.`
  },
}

// ---------- 10_19 문제처럼 숫자 정보가 따로 없는 식 ----------

const NUM = "([\\d,]+(?:\\.\\d+)?)"
const FRACTION = new RegExp(`^\\\\frac\\{${NUM}\\}\\{${NUM}\\}( \\\\times 100)?$`)
const PLAIN = new RegExp(`^${NUM}$`)
const toNum = (s) => Number(s.replace(/,/g, ""))

function parseFraction(expr, name) {
  const m = FRACTION.exec(expr)
  return m && { a: toNum(m[1]), b: toNum(m[2]), percent: Boolean(m[3]), name }
}

function freeformTips(left, right) {
  const [p, q] = [parseFraction(left, "왼쪽"), parseFraction(right, "오른쪽")]
  if (p && q && p.percent === q.percent) return [fractionTip(p, q)]
  const f = p ?? q
  const other = p ? right : left
  if (f && !(p && q) && PLAIN.test(other)) {
    const pct = Number((toNum(other) * (f.percent ? 1 : 100)).toFixed(6))
    return [thresholdTip({ a: f.a, b: f.b, pct })]
  }
  return []
}

// ---------- 유형별 해설 ----------

function compareValues(left, right) {
  const [x, y] = [valueOf(left), valueOf(right)]
  const [tx, ty] = pairText(x, y)
  return {
    values: [
      { label: "왼쪽", expr: left, text: tx },
      { label: "오른쪽", expr: right, text: ty },
    ],
    gap: x === y ? "두 값이 같습니다" : gapText(x, y),
  }
}

function explainCompare({ kind, left, right, data }) {
  const base = compareValues(left, right)
  switch (kind) {
    case "frac": {
      const { a, b, c, d } = data
      return {
        ...base,
        tips: [fractionTip({ a, b, name: "왼쪽" }, { a: c, b: d, name: "오른쪽" })],
      }
    }
    case "mul":
      return { ...base, tips: [productTip(data)] }
    case "sum":
      return { ...base, tips: [sumTip(data)] }
    case "wavg":
      return { ...base, tips: [averageTip(data)] }
    case "growth": {
      const [[x1, x2], [y1, y2]] = data.rows
      const words = data.down
        ? { num: "감소분", den: "기준값", what: "감소율" }
        : { num: "증가분", den: "기준값", what: "증가율" }
      const [ra, rb] = distinct(valueOf(left) * 100, valueOf(right) * 100, 1)
      return {
        gap: base.gap,
        values: [
          { label: `A ${words.what}`, expr: left, text: `${ra}%` },
          { label: `B ${words.what}`, expr: right, text: `${rb}%` },
        ],
        tips: [
          fractionTip(
            { a: Math.abs(x2 - x1), b: x1, name: "A" },
            { a: Math.abs(y2 - y1), b: y1, name: "B" },
            words,
          ),
        ],
      }
    }
    default:
      return { ...base, tips: data?.t ? [mixedTips[data.t](data)] : freeformTips(left, right) }
  }
}

const circled = (i) => `${i + 1}번`

function explainRank({ kind, items }) {
  const ranked = items.map((expr, i) => ({ expr, i, v: valueOf(expr) })).sort((x, y) => y.v - x.v)
  const big = Math.max(...ranked.map((r) => Math.abs(r.v)))
  const decimals = big >= 1000 ? 0 : big >= 100 ? 1 : big >= 10 ? 2 : big >= 1 ? 3 : 4
  const values = ranked.map((r, n) => ({
    label: `${n + 1}위 · ${circled(r.i)}`,
    expr: r.expr,
    text: fmt(r.v, decimals),
  }))
  // 최댓값은 1·2위만, 순서 정렬은 이웃한 순위끼리 모두 비교해 준다.
  const pairs = kind === "max" ? 1 : ranked.length - 1
  const tips = ranked.slice(0, pairs).flatMap((r, n) => {
    const [p, q] = [r, ranked[n + 1]].map((x) => parseFraction(x.expr, circled(x.i)))
    return p && q ? [`[${n + 1}위·${n + 2}위] ${fractionTip(p, q)}`] : []
  })
  return { values, tips, gap: `1위와 2위의 ${gapText(ranked[0].v, ranked[1].v)}` }
}

function explainTrend({ items, answer }) {
  const words = { "+": "증가", "-": "감소", "=": "유지" }
  const values = items.map((expr, i) => ({ label: `${i + 1}`, expr, text: fmt(valueOf(expr), 4) }))
  const tips = items.slice(1).map((expr, i) => {
    const [p, q] = [parseFraction(items[i]), parseFraction(expr)]
    const head = `${i + 1}단계 ${words[answer[i]]} (${answer[i]})`
    if (!p || !q) return head
    const change = (x, y) => ((y - x) / x) * 100
    const [n, d] = distinct(change(p.a, q.a), change(p.b, q.b), 1, 4).map(
      (v) => `${Number(v) < 0 ? "−" : "+"}${v.replace("-", "")}%`,
    )
    return `${head}: 분자 ${n}, 분모 ${d}`
  })
  return { values, tips, gap: "" }
}

function explainTable({ data }) {
  const { rows, cols, grid, blanks } = data
  const [R, C] = [rows.length, cols.length]
  const name = (r, c) => `${rows[r]}·${cols[c]}`
  const n = (v) => fmt(v).replace("-", "−")
  const steps = solveOrder(R, C, blanks) ?? []
  const tips = steps.map(({ r, c, line }) => {
    const along = line === "row"
    const size = along ? C : R
    const at = along ? c : r
    const get = (i) => (along ? grid[r][i] : grid[i][c])
    const others = Array.from({ length: size - 1 }, (_, i) => i).filter((i) => i !== at)
    const wrap = (v) => (v < 0 ? `(${n(v)})` : n(v))
    const isTotal = at === size - 1
    const calc = isTotal
      ? others.map((i, k) => (k ? wrap(get(i)) : n(get(i)))).join(" + ")
      : [n(get(size - 1)), ...others.map((i) => wrap(get(i)))].join(" − ")
    return `${name(r, c)} = ${calc} = ${n(grid[r][c])}`
  })
  return { values: [], tips, gap: "" }
}

const EXPLAINERS = {
  compare: explainCompare,
  rank: explainRank,
  trend: explainTrend,
  table: explainTable,
}

export const explain = (problem, group) => EXPLAINERS[group](problem)
