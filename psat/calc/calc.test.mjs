// Run: node --test psat/calc/calc.test.mjs
import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import {
  evaluate,
  relationOf,
  renderMath,
  toNumber,
  digitsNeeded,
  fractionBounds,
  sumBounds,
} from "./number.js"
import { GROUPS, KINDS, START, gapForLevel, updateSkill } from "./kinds.js"
import {
  SUM_TERMS,
  generate,
  isCorrect,
  numberedSet,
  solve,
  solveOrder,
  wavgBalance,
} from "./generate.js"
import { explain } from "./explain.js"
import { examSet, examSetCount, nearLevel, parseExam, restoreProblem } from "./exam.js"

const LEVELS = [1, 3, 5, 7, 10]
const kindsOf = (group) => Object.keys(KINDS).filter((k) => KINDS[k].group === group)
const many = (kind, level, n) => Array.from({ length: n }, (_, i) => generate(kind, level, `t${i}`))
const raw = JSON.parse(readFileSync(new URL("../10_19_prob.json", import.meta.url)))
const exam = parseExam(raw)

// 앱의 계산기와 별개인 검산기: 수식을 JS 식으로 바꿔 부동소수점으로 계산한다.
function floatValue(expr) {
  let s = expr
    .replace(/\\text\{[^}]*\}/g, "")
    .replace(/\^\d/g, "")
    .replace(/(\d),(?=\d{3})/g, "$1")
  s = s
    .replace(/\\times/g, "*")
    .replace(/\\div/g, "/")
    .replace(/\\%/g, "/100")
    .replace(/\[/g, "(")
    .replace(/\]/g, ")")
  while (s.includes("\\frac")) s = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "(($1)/($2))")
  s = s.replace(/\|([^|]+)\|/g, "Math.abs($1)")
  return Function(`return ${s}`)()
}
const close = (x, y) => Math.abs(x - y) <= 1e-11 * Math.max(Math.abs(x), Math.abs(y), 1e-9)
const relation = (x, y) => (close(x, y) ? "=" : x > y ? ">" : "<")

test("수식 계산은 정확하다", () => {
  assert.equal(toNumber(evaluate("\\frac{1,240}{9,966} \\times 100")), 124000 / 9966)
  assert.equal(relationOf("0.1 + 0.2", "0.3"), "=")
  assert.equal(relationOf("|(\\frac{25}{30}-1) \\times 100|", "20"), "<")
  assert.equal(relationOf("[\\frac{4}{2} / \\frac{1}{3}]", "6"), "=")
  assert.equal(relationOf("399\\text{만m}^3 \\times 55\\%", "200\\text{만m}^3"), ">")
  assert.throws(() => evaluate("1 + "))
  assert.throws(() => evaluate("alert(1)"))
})

test("수식 렌더링", () => {
  assert.equal(
    renderMath("\\frac{1}{2} \\times 100"),
    '<span class="frac"><span>1</span><span>2</span></span> × 100',
  )
  assert.equal(renderMath("(-0.5) - 1"), "(−0.5) − 1")
  assert.ok(!renderMath("<b>").includes("<b>"))
})

test("뻔한 문제 판정: 앞 한 자리로 풀리면 1, 사용자 예시는 통과(2)", () => {
  assert.equal(digitsNeeded(fractionBounds(900, 1000), fractionBounds(200, 1000)), 1)
  const example = [2350, 1203, 860, 811, 744, 717, 640, 530, 439]
  assert.equal(
    digitsNeeded(
      (k) => sumBounds(example, 1000 / 10 ** (k - 1)),
      () => [9680, 9680],
    ),
    2,
  )
  assert.equal(relationOf(example.join(" + "), "9680"), "<")
})

test("같은 번호는 항상 같은 문제", () => {
  for (const kind in KINDS) assert.deepEqual(generate(kind, 5, "same"), generate(kind, 5, "same"))
  assert.notDeepEqual(generate("frac", 5, "a").data, generate("frac", 5, "b").data)
})

test("대소 비교: 정답이 별도 검산과 일치하고, 화면 숫자와 data가 같다", () => {
  for (const kind of kindsOf("compare"))
    for (const level of LEVELS)
      for (const p of many(kind, level, 400)) {
        assert.equal(p.answer, relation(floatValue(p.left), floatValue(p.right)), p.id)
        assert.ok(isCorrect(p, p.answer))
        assert.match(p.answer, /^[<>]$/, p.id)
        if (kind === "sum") {
          const [one, many] = [p.left, p.right]
            .map((expr) => expr.split(" + ").length)
            .sort((x, y) => x - y)
          assert.ok(one === 1 && many >= SUM_TERMS[0] && many <= 6, `${p.id} ${one} vs ${many}`)
          const add = (xs) => xs.reduce((s, x) => s + x, 0)
          assert.equal(p.answer, relation(add(p.data.left), add(p.data.right)), p.id)
        }
        if (kind === "growth") {
          const [[x1, x2], [y1, y2]] = p.data.rows
          assert.equal(p.data.down, x2 < x1, p.id)
          assert.equal(p.answer, relation(Math.abs(x2 / x1 - 1), Math.abs(y2 / y1 - 1)), p.id)
        }
      }
})

test("가중 평균: 화면 숫자와 data가 같고, 기준값 양쪽에 값이 섞여 있으며, 상쇄 정도가 레벨을 따른다", () => {
  const add = (xs) => xs.reduce((s, x) => s + x, 0)
  for (const level of LEVELS) {
    const balance = wavgBalance(gapForLevel(level))
    for (const p of many("wavg", level, 400)) {
      const { values, weights, base, decimals } = p.data
      const [expr, plain] = p.left.includes("frac") ? [p.left, p.right] : [p.right, p.left]
      const num = values.map((v, i) => `${v.toFixed(decimals)} \\times ${weights[i]}`).join(" + ")
      assert.equal(expr, `\\frac{${num}}{${weights.join(" + ")}}`, p.id)
      assert.equal(plain, String(base), p.id)
      assert.deepEqual([values.length, weights.length], [2, 2], p.id)
      // 편차를 정수(표시 단위)로 바꿔 오차 없이 계산한다.
      const devs = values.map((v) => Math.round((v - base) * 10 ** decimals))
      assert.ok(devs.some((d) => d > 0) && devs.some((d) => d < 0), p.id)
      const net = add(devs.map((d, i) => d * weights[i]))
      const left = Math.abs(net) / add(devs.map((d, i) => Math.abs(d) * weights[i]))
      assert.ok(left >= balance * 0.69 && left <= balance * 1.31, `${p.id} ${left} / ${balance}`)
      const averageBigger = (p.answer === ">") === (expr === p.left)
      assert.equal(net > 0, averageBigger, p.id)
    }
  }
  // 기준값·혼합식에서는 가중 평균이 더 나오지 않는다.
  const templates = new Set(
    LEVELS.flatMap((level) => many("mixed", level, 400)).map((p) => p.data.t),
  )
  assert.deepEqual([...templates].sort(), ["growthRate", "portion", "ratio", "share", "threshold"])
})

test("최댓값·순서·추이: 정답이 별도 검산과 일치하고 동점이 없다", () => {
  for (const kind of ["max", "order", "trend"])
    for (const level of LEVELS)
      for (const p of many(kind, level, 300)) {
        const v = p.items.map(floatValue)
        if (kind === "trend") {
          const signs = v
            .slice(1)
            .map((x, i) => ({ ">": "+", "<": "-", "=": "=" })[relation(x, v[i])])
          assert.equal(p.answer, signs.join(""), p.id)
          assert.match(p.answer, /^[+-]+$/, p.id)
          continue
        }
        const ranked = v.map((_, i) => i).sort((i, j) => v[j] - v[i])
        assert.deepEqual(p.answer, kind === "max" ? ranked[0] : ranked, p.id)
        assert.ok(!close(v[ranked[0]], v[ranked[1]]), p.id)
        assert.equal(new Set(p.items).size, p.items.length, p.id)
      }
})

test("표 빈칸: 합이 맞고, 빈칸을 순서대로 유일하게 채울 수 있다", () => {
  for (const level of LEVELS)
    for (const p of many("table", level, 300)) {
      const { grid, rows, cols, blanks } = p.data
      const [R, C] = [rows.length, cols.length]
      assert.deepEqual([grid.length, grid[0].length], [R, C])
      const known = grid.map((row) => [...row])
      for (const [r, c] of blanks) known[r][c] = null
      // 표에 보이는 숫자만으로 복원한다.
      for (const { r, c, line } of solveOrder(R, C, blanks)) {
        const cells = line === "row" ? known[r] : known.map((row) => row[c])
        const at = line === "row" ? c : r
        const others = cells.slice(0, -1).reduce((s, x, i) => (i === at ? s : s + x), 0)
        known[r][c] = at === cells.length - 1 ? others : cells.at(-1) - others
      }
      assert.deepEqual(known, grid, p.id)
      assert.deepEqual(
        p.answer,
        blanks.map(([r, c]) => grid[r][c]),
      )
    }
})

test("난이도: 두 값의 차이가 레벨을 따르고 뻔한 문제가 없다", () => {
  for (const level of LEVELS) {
    const target = gapForLevel(level)
    for (const kind of ["frac", "mul", "sum", "growth", "max"])
      for (const p of many(kind, level, 300)) {
        const v = p.items
          ? p.items.map(floatValue).sort((a, b) => b - a)
          : [p.left, p.right].map(floatValue)
        const gap = Math.abs(v[0] - v[1]) / Math.max(v[0], v[1])
        assert.ok(gap > target * 0.79 && gap < target * 1.26, `${p.id} ${gap} / ${target}`)
      }
    for (const {
      data: { a, b, c, d },
      id,
    } of many("frac", level, 300)) {
      assert.ok(!(a >= c && b <= d) && !(a <= c && b >= d) && a > b === c > d, id)
      assert.ok(digitsNeeded(fractionBounds(a, b), fractionBounds(c, d)) >= 2, id)
    }
  }
})

test("찍기 방지: 정답이 치우치지 않고, 겉모습 단서로는 맞힐 수 없다", () => {
  const rate = (list, f) => list.filter(f).length / list.length
  for (const kind of kindsOf("compare")) {
    const list = LEVELS.flatMap((level) => many(kind, level, 800))
    const gt = rate(list, (p) => p.answer === ">")
    assert.ok(gt > 0.44 && gt < 0.56, `${kind} '>' ${gt}`)
    if (["frac", "mul", "growth"].includes(kind)) {
      const first = (p) =>
        kind === "growth" ? p.data.rows[0][0] - p.data.rows[1][0] : p.data.a - p.data.c
      const cue = rate(list, (p) => (first(p) > 0 ? ">" : "<") === p.answer)
      assert.ok(cue > 0.44 && cue < 0.56, `${kind} 큰 수 단서 ${cue}`)
    }
  }
  const maxes = LEVELS.flatMap((level) => many("max", level, 500))
  const num = (item) => floatValue(item.match(/\{([^}]+)\}/)[1])
  const cue = rate(maxes, (p) => p.items.every((x) => num(x) <= num(p.items[p.answer])))
  assert.ok(cue < 0.35, `최댓값 분자 단서 ${cue}`)
})

test("해설의 결론이 정답과 일치한다", () => {
  const names = { ">": "왼쪽", "<": "오른쪽" }
  for (const kind of kindsOf("compare"))
    for (const level of LEVELS)
      for (const p of many(kind, level, 300)) {
        const { tips } = explain(p, "compare")
        assert.equal(tips.length, 1, p.id)
        const text = tips[0]
        assert.ok(!/NaN|undefined|Infinity/.test(text), `${p.id} ${text}`)
        if (["frac", "mul", "sum"].includes(kind)) {
          if (!text.includes("끝자리까지"))
            assert.match(
              text,
              new RegExp(`${names[p.answer]}(이|가|은) .*큽니다|${names[p.answer]}이 더 큽니다`),
              `${p.id} ${text}`,
            )
          const other = names[p.answer === ">" ? "<" : ">"]
          assert.ok(!text.includes(`${other}이 더 큽니다`), `${p.id} ${text}`)
        } else if (kind === "growth") {
          assert.ok(
            text.endsWith(`${p.answer === ">" ? "A" : "B"}가 더 큽니다.`),
            `${p.id} ${text}`,
          )
        } else {
          // 기준값이 왼쪽에 오면 방향이 뒤집힌다.
          const exprOnRight = !/frac/.test(p.left)
          const bigger = (p.answer === ">") !== exprOnRight
          assert.ok(text.includes(bigger ? "큽니다" : "작습니다"), `${p.id} ${text}`)
        }
      }
  for (const kind of ["max", "order", "trend", "table"])
    for (const p of many(kind, 6, 200)) {
      const { tips } = explain(p, KINDS[kind].group)
      assert.ok(tips.length > 0 && !/NaN|undefined/.test(tips.join()), p.id)
    }
})

test("해설에 적힌 증가율·배율의 대소가 결론과 같은 방향이다", () => {
  const value = (s) => Number(s.replace("−", "-").replace(/[+%배]/g, ""))
  for (const level of LEVELS)
    for (const p of many("frac", level, 500)) {
      const text = explain(p, "compare").tips[0]
      const [, den, num] = text.match(/\(([^)]+)\), 분자 \S+ \(([^)]+)\)/)
      const flow = text.startsWith("왼쪽→오른쪽") ? 1 : -1
      const rightBigger = flow * (value(num) - value(den)) > 0
      assert.equal(p.answer, rightBigger ? "<" : ">", `${p.id} ${text}`)
    }
})

test("10_19 세트: 170문항의 정답이 원본과 일치하고 17세트로 나뉜다", () => {
  const originals = Object.values(raw).flatMap((g) => g.problems)
  assert.equal(exam.length, 170)
  exam.forEach((p, i) => {
    const shown = p.kind === "max" ? p.items[p.answer] : p.answer
    assert.equal(shown, originals[i].answer.trim(), p.id)
    explain(p, KINDS[p.kind].group)
    for (const expr of p.items ?? [p.left, p.right]) renderMath(expr)
  })
  // 가중 평균 꼴인 16번만 '가중 평균'으로 분류되고 어림산 해설이 붙는다.
  const averages = exam.filter((p) => p.kind === "wavg")
  assert.deepEqual(
    averages.map((p) => p.id),
    ["prob1019-compare-16"],
  )
  assert.deepEqual(averages[0].data, {
    values: [5.49, 4.21, 4.46],
    weights: [176, 76, 204],
    base: 5,
    decimals: 2,
  })
  assert.match(explain(averages[0], "compare").tips[0], /평균은 5보다 작습니다\.$/)
  assert.equal(examSetCount(exam), 17)
  assert.equal(examSet(exam, 17).length, 10)
  for (const level of [1, 3, 5, 7])
    assert.ok(exam.filter((p) => nearLevel(p, level)).length >= 10, `Lv ${level}`)
})

test("번호 세트: 문항 수가 맞고, 재현되며, 뒤로 갈수록 어려워진다", () => {
  for (const group in GROUPS) {
    const set = numberedSet(group, 7)
    assert.equal(set.length, GROUPS[group].count, group)
    assert.deepEqual(set, numberedSet(group, 7))
    assert.equal(set[0].level, 3)
    assert.equal(set.at(-1).level, 8)
    assert.equal(new Set(set.map((p) => p.id)).size, set.length)
    assert.ok(set.every((p) => p.kind in GROUPS[group].weights))
  }
  // 번호나 종류가 다른 세트끼리는 문제가 겹치지 않는다.
  const ids = Object.keys(GROUPS).flatMap((group) =>
    Array.from({ length: 20 }, (_, i) => numberedSet(group, i + 1).map((p) => p.id)).flat(),
  )
  assert.equal(new Set(ids).size, ids.length)
})

test("난이도 자동 조절: 정답률 80% 부근에서 멈춘다", () => {
  const kind = "frac"
  const answer = (skill, correct, sec = 5) =>
    updateSkill(skill, { kind, level: skill.level, correct, ms: sec * 1000 })
  const steady = { level: 5, n: 50 }
  assert.ok(answer(steady, true).level > 5)
  assert.ok(Math.abs(answer(steady, true, 60).level - 5) < 1e-9)
  assert.ok(answer(steady, false).level < 5)
  // 네 번 맞히고 한 번 틀리면 거의 제자리
  let s = steady
  for (const ok of [true, true, false, true, true]) s = answer(s, ok)
  assert.ok(Math.abs(s.level - 5) < 0.01)
  // 자기 레벨보다 어려운 세트 문제를 틀리면 덜 내려간다
  const drop = (level) => 5 - updateSkill(steady, { kind, level, correct: false, ms: 5000 }).level
  assert.ok(drop(8) < drop(5))
  let [up, down] = [START, START]
  for (let i = 0; i < 200; i++) [up, down] = [answer(up, true), answer(down, false)]
  assert.equal(up.level, 10)
  assert.equal(down.level, 1)
})

test("예전 버전의 오답 기록을 현재 형식으로 바꾼다", () => {
  const convert = (stored) => restoreProblem(stored, exam)
  const div = convert({
    id: "div-1-6",
    type: "division_comparison",
    detail: { left_expr: "219/243", right_expr: "322/314" },
  })
  assert.deepEqual([div.kind, div.answer], ["frac", "<"])
  const mul = convert({
    id: "mul-1-1",
    type: "multiplication_comparison",
    detail: { left_expr: "7844 * 33.2", right_expr: "4100 * 55.5" },
  })
  assert.deepEqual([mul.kind, mul.answer], ["mul", ">"])
  // 예전에는 '<'로 채점되던 문제: 1행 증가율(59%)이 2행(40%)보다 크다
  const growth = convert({
    id: "mul-1-9",
    type: "growth_matrix_comparison",
    detail: {
      matrix: [
        [127, 202],
        [145, 203],
      ],
    },
  })
  assert.deepEqual([growth.kind, growth.answer], ["growth", ">"])
  const order = convert({
    id: "div-1-1",
    type: "fraction_ordering",
    detail: { fractions: ["140/122", "121/99", "130/124", "281/204"] },
  })
  assert.deepEqual(order.answer, [3, 1, 0, 2])
  const table = convert({
    id: "add_sub-1-1",
    type: "matrix_addition_category",
    detail: {
      headers: ["a", "합"],
      row_labels: ["x", "계"],
      grid: [
        [3, 3],
        [3, 3],
      ],
      blanks: [{ row_idx: 0, col_idx: 0, value: 3 }],
    },
  })
  assert.deepEqual(table.answer, [3])
  assert.equal(convert({ id: "prob1019-max-4", type: "max_selection" }).kind, "max")
  assert.equal(convert({ id: "zzz", type: "unknown" }), null)
  for (const p of [div, mul, growth, order, table]) explain(p, KINDS[p.kind].group)
  // 지금은 내지 않는 문제는 복습에서 뺀다.
  const sum = (left, right) => {
    const [l, r] = [left, right].map((xs) => xs.join(" + "))
    return {
      id: "g:sum",
      kind: "sum",
      left: l,
      right: r,
      data: { left, right },
      answer: relationOf(l, r),
    }
  }
  const six = sum([900, 800, 700, 600, 500, 400], [3800])
  assert.equal(convert(six), six)
  assert.equal(convert(sum([900, 800, 700, 600, 500, 400, 300], [4100])), null)
  assert.equal(convert(sum([900, 800, 700], [850, 760, 710])), null)
  assert.equal(convert(sum([900, 800, 700, 600], [3000])), null)
  const tie = { left_expr: "200/400", right_expr: "300/600" }
  assert.equal(convert({ id: "div-1-9", type: "division_comparison", detail: tie }), null)
  const trend = (...items) => {
    const problem = { id: "g:trend", kind: "trend", items }
    return { ...problem, answer: solve(problem) }
  }
  const [half, third, same] = ["\\frac{200}{400}", "\\frac{100}{300}", "\\frac{300}{600}"]
  assert.equal(convert(trend(half, third, same)).answer, "-+")
  assert.equal(convert(trend(half, same, third)), null)
  // 가중 평균이 기준값·혼합식의 한 틀이던 때 저장된 오답은 '가중 평균' 유형으로 옮긴다.
  const oldAverage = {
    id: "g:mixed:5:old",
    subject: "calc",
    kind: "mixed",
    level: 5,
    left: "\\frac{72.3 \\times 81 + 67.0 \\times 76}{81 + 76}",
    right: "70",
    data: { t: "average", values: [72.3, 67], weights: [81, 76], base: 70, decimals: 1 },
    answer: "<",
  }
  const moved = convert(oldAverage)
  assert.deepEqual([moved.kind, moved.answer, moved.id], ["wavg", "<", oldAverage.id])
  assert.match(explain(moved, KINDS[moved.kind].group).tips[0], /평균은 70보다 작습니다\.$/)
  // 값이 세 개인 가중 평균은 이제 내지 않으므로 복습에서 뺀다.
  const three = {
    ...oldAverage,
    left: "\\frac{72.3 \\times 81 + 67.0 \\times 76 + 69.0 \\times 40}{81 + 76 + 40}",
    data: { ...oldAverage.data, values: [72.3, 67, 69], weights: [81, 76, 40] },
  }
  assert.equal(convert(three), null)
  assert.equal(convert({ ...three, kind: "wavg" }), null)
  const exam16 = exam.find((p) => p.id === "prob1019-compare-16")
  assert.equal(convert(exam16), exam16)
  const oldShare = generate("mixed", 5, "keep")
  assert.equal(convert(oldShare), oldShare)
  const fresh = generate("sum", 4, "keep")
  assert.equal(convert(fresh), fresh)
  assert.deepEqual(solve(fresh), fresh.answer)
})
