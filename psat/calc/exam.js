// 10_19 기출/연습 세트(10_19_prob.json)와, 예전 버전에서 저장된 오답을 현재 문제 형식으로 바꾼다.
import { SUM_TERMS, WAVG_VALUES, solve } from "./generate.js"
import { KINDS, gapForLevel } from "./kinds.js"
import { formatNumber as fmt, fracExpr, relativeGap, valueOf } from "./number.js"

const SET_SIZE = 10
const split = (text, by) => text.split(by).map((s) => s.trim())

const SOURCES = [
  {
    key: "부등호 비교 (A vs B)",
    tag: "compare",
    kind: "mixed",
    fields: (text) => {
      const [left, right] = split(text, "\\text{ vs }")
      return { left, right }
    },
  },
  {
    key: "최댓값 선택 (A vs B vs C ...)",
    tag: "max",
    kind: "max",
    fields: (text) => ({ items: split(text, "\\text{ vs }") }),
  },
  {
    key: "증감 추이 (A → B → C ...)",
    tag: "trend",
    kind: "trend",
    fields: (text) => ({ items: split(text, "\\rightarrow") }),
  },
]

const toNum = (text) => Number(text.replace(/,/g, ""))

// (값 × 가중치의 합) / (가중치의 합) vs 한 수 꼴이면 가중 평균의 data를 돌려준다.
function weightedAverage(left, right) {
  const m = /^\\frac\{([^{}]+)\}\{([^{}]+)\}$/.exec(left)
  if (!m || !/^[\d.]+$/.test(right)) return null
  const pairs = m[1].split(" + ").map((term) => term.split(" \\times "))
  const weights = m[2].split(" + ").map(toNum)
  const matches =
    pairs.length >= 2 &&
    pairs.length === weights.length &&
    pairs.every((pair, i) => pair.length === 2 && toNum(pair[1]) === weights[i])
  if (!matches || [...pairs.flat().map(toNum), ...weights].some(Number.isNaN)) return null
  const decimals = Math.max(...pairs.map(([v]) => v.split(".")[1]?.length ?? 0))
  return { values: pairs.map(([v]) => toNum(v)), weights, base: Number(right), decimals }
}

// 부등호 비교 가운데 가중 평균 꼴은 '가중 평균' 유형으로 분류한다.
function classify(problem) {
  if (problem.kind !== "mixed") return problem
  const { left, right } = problem
  const data = weightedAverage(left, right) ?? weightedAverage(right, left)
  return data ? { ...problem, kind: "wavg", data } : problem
}

export function parseExam(raw) {
  return SOURCES.flatMap(({ key, tag, kind, fields }) =>
    raw[key].problems.map((item) => {
      const problem = classify({
        id: `prob1019-${tag}-${item.id}`,
        subject: "calc",
        kind,
        level: null,
        ...fields(item.problem),
      })
      return { ...problem, answer: solve(problem) }
    }),
  )
}

export const examSetCount = (problems) => Math.ceil(problems.length / SET_SIZE)
export const examSet = (problems, n) => problems.slice((n - 1) * SET_SIZE, n * SET_SIZE)

// 유형별 연습에 섞어도 되는가: 두 값의 차이가 레벨의 목표 차이와 2배 이내로 비슷한 문제
export function nearLevel({ kind, left, right, items }, level) {
  if (kind === "trend") return false
  const [x, y] = left ? [valueOf(left), valueOf(right)] : items.map(valueOf).sort((a, b) => b - a)
  const ratio = relativeGap(x, y) / gapForLevel(level)
  return ratio >= 0.5 && ratio <= 2
}

// ---------- 예전 오답 기록 변환 ----------

const slashToFrac = (text) => fracExpr(...text.split("/").map(Number))

const LEGACY = {
  division_comparison: ({ detail }) => {
    const [[a, b], [c, d]] = [detail.left_expr, detail.right_expr].map((s) =>
      s.split("/").map(Number),
    )
    return { kind: "frac", left: fracExpr(a, b), right: fracExpr(c, d), data: { a, b, c, d } }
  },
  multiplication_comparison: ({ detail }) => {
    const [[a, b], [c, d]] = [detail.left_expr, detail.right_expr].map((s) =>
      s.split("*").map(Number),
    )
    const expr = (x, y) => `${fmt(x)} \\times ${fmt(y, 1)}`
    return { kind: "mul", left: expr(a, b), right: expr(c, d), data: { a, b, c, d } }
  },
  growth_matrix_comparison: ({ detail }) => {
    const rows = detail.matrix
    // 증가와 감소가 섞이면 "감소율" 비교로 바꿀 수 없으므로 부호가 있는 증가율로 비교한다.
    const down = rows.every(([from, to]) => to < from)
    const rate = ([from, to]) =>
      down
        ? `\\frac{${fmt(from)} - ${fmt(to)}}{${fmt(from)}}`
        : `\\frac{${fmt(to)} - ${fmt(from)}}{${fmt(from)}}`
    return { kind: "growth", left: rate(rows[0]), right: rate(rows[1]), data: { rows, down } }
  },
  fraction_ordering: ({ detail }) => ({ kind: "order", items: detail.fractions.map(slashToFrac) }),
}

const legacyTable = ({ detail }) => ({
  kind: "table",
  data: {
    title: "",
    rows: detail.row_labels,
    cols: detail.headers,
    grid: detail.grid,
    blanks: detail.blanks.map((b) => [b.row_idx, b.col_idx]),
  },
})

// 지금은 내지 않는 문제: '='가 정답에 들어가는 대소 비교·증감 추이, 합끼리 비교하거나 항이 너무 많은 다항 덧셈,
// 값이 셋 이상인 가중 평균(10_19 문제는 원본 그대로 둔다)
function isRetired({ id, kind, answer, data }) {
  if (["compare", "trend"].includes(KINDS[kind].group) && answer.includes("=")) return true
  if (kind === "wavg") return id.startsWith("g:") && data.values.length > WAVG_VALUES
  if (kind !== "sum") return false
  const [one, many] = [data.left.length, data.right.length].sort((x, y) => x - y)
  return one > 1 || many > SUM_TERMS[1]
}

// 저장된 오답(problemData) → 현재 형식. 알 수 없는 형식이거나 지금은 내지 않는 문제면 null.
export function restoreProblem(stored, examProblems) {
  const problem = convertStored(stored, examProblems)
  return problem && !isRetired(problem) ? problem : null
}

// 예전에는 가중 평균이 기준값·혼합식(mixed)의 한 틀이었다.
const wasAverage = ({ kind, data }) => kind === "mixed" && data?.t === "average"

function convertStored(stored, examProblems) {
  if (!stored) return null
  if (wasAverage(stored)) return { ...stored, kind: "wavg" }
  if (stored.kind) return stored
  const exam = examProblems.find((p) => p.id === stored.id)
  if (exam) return exam
  const convert =
    LEGACY[stored.type] ?? (stored.type?.includes("matrix_addition") ? legacyTable : null)
  if (!convert) return null
  const problem = { id: stored.id, subject: "calc", level: null, ...convert(stored) }
  return { ...problem, answer: solve(problem) }
}
