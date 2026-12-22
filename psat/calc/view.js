// 계산 문제 화면. 상태를 받아 HTML 문자열을 돌려주는 순수 함수들.
// item: { q: 문제, draft: 입력 중인 답, response: 제출한 답(없으면 미제출), correct, ms }
import { KINDS } from "./kinds.js"
import { explain } from "./explain.js"
import { formatNumber as fmt, renderMath } from "./number.js"

const groupOf = (q) => KINDS[q.kind].group
export const TIMEOUT = "TIMEOUT"

const withMinus = (text) => text.replace("-", "−")
const minus = (v) => withMinus(fmt(v))
const hint = (text) => `<p class="key-hint">${text}</p>`

// 순서 정렬·증감 추이에서 모든 칸을 채웠는가(순서 정렬의 빈자리는 null)
export const isDraftFull = ({ q, draft }) =>
  draft.length === q.answer.length && !draft.includes(null)

// ---------- 대소 비교 ----------

const TERMS = { frac: "두 분수", mul: "두 곱", sum: "두 값", mixed: "두 값" }

function growthTable({ rows, down }) {
  const cells = rows
    .map(([a, b], i) => `<tr><th>${"AB"[i]}</th><td>${fmt(a)}</td><td>${fmt(b)}</td></tr>`)
    .join("")
  const what = down ? "감소율" : "증가율"
  return {
    title: `A와 B의 <strong>${what}</strong>을 비교하세요.`,
    body: `
      <table class="matrix-table">
        <thead><tr><th>구분</th><th>기준 시점</th><th>비교 시점</th></tr></thead>
        <tbody>${cells}</tbody>
      </table>
      <div class="growth-sides"><span>A의 ${what}</span><span>?</span><span>B의 ${what}</span></div>`,
  }
}

function compareHtml({ q, response, correct }) {
  // 항이 많은 쪽 카드를 더 넓게 준다.
  const weight = (expr) => Math.min(3, Math.max(1, (expr.match(/ \+ /g)?.length ?? 0) / 2))
  const card = (expr) =>
    `<div class="comp-card" style="flex-grow:${weight(expr)}"><div class="math">${renderMath(expr)}</div></div>`
  const { title, body } =
    q.kind === "growth"
      ? growthTable(q.data)
      : {
          title: `${TERMS[q.kind]}의 크기를 비교하세요.`,
          body: `<div class="comp-container">${card(q.left)}<div class="comp-vs">?</div>${card(q.right)}</div>`,
        }
  const mark = (sym) => {
    if (response === undefined) return ""
    if (sym === q.answer) return "correct"
    return sym === response && !correct ? "selected-wrong" : ""
  }
  const buttons = [">", "=", "<"]
    .map(
      (sym) =>
        `<button class="comp-btn ${mark(sym)}" data-act="answer" data-value="${sym}">${sym === "=" ? "=" : sym === ">" ? "&gt;" : "&lt;"}</button>`,
    )
    .join("")
  return `<div class="q-title">${title}</div>${body}
    <div class="comp-actions">${buttons}</div>
    ${hint("키보드: &gt; &nbsp;=&nbsp; &lt; 로 답하고 Enter로 다음 문제")}`
}

// ---------- 최댓값 ----------

function maxHtml({ q, response, correct }) {
  const mark = (i) => {
    if (response === undefined) return ""
    if (i === q.answer) return "correct"
    return i === response && !correct ? "selected-wrong" : ""
  }
  const cards = q.items
    .map(
      (expr, i) => `
        <button class="max-select-card ${mark(i)}" data-act="answer" data-value="${i}">
          <span class="max-card-num">${i + 1}번</span><span class="math">${renderMath(expr)}</span>
        </button>`,
    )
    .join("")
  return `<div class="q-title"><strong>가장 큰 값</strong>을 고르세요.</div>
    <div class="max-select-grid">${cards}</div>
    ${hint("키보드: 번호로 답하고 Enter로 다음 문제")}`
}

// ---------- 순서 정렬 ----------

function orderHtml(item) {
  const { q, draft, response } = item
  const answered = response !== undefined
  const placed = answered ? (Array.isArray(response) ? response : []) : draft
  const slots = q.items
    .map((_, rank) => {
      const at = placed[rank] ?? null
      const state = !answered
        ? at === null
          ? ""
          : "filled"
        : at === q.answer[rank]
          ? "correct"
          : "wrong"
      return `
        <button class="ordering-slot ${state}" data-act="unplace" data-value="${rank}">
          <span class="slot-rank">${rank + 1}위</span>
          <span class="math">${at === null ? "–" : renderMath(q.items[at])}</span>
        </button>`
    })
    .join("")
  const chips = q.items
    .map(
      (expr, i) => `
        <button class="ordering-chip ${placed.includes(i) ? "used" : ""}" data-act="place" data-value="${i}">
          <span class="max-card-num">${i + 1}번</span><span class="math">${renderMath(expr)}</span>
        </button>`,
    )
    .join("")
  return `<div class="q-title"><strong>큰 순서대로</strong> 고르세요.</div>
    <div class="ordering-slots">${slots}</div>
    <div class="candidate-pool">${chips}</div>
    ${draftActions(isDraftFull(item))}
    ${hint("키보드: 번호로 배치, Backspace로 취소, Enter로 제출")}`
}

const draftActions = (ready) => `
  <div class="ordering-actions">
    <button class="btn-reset" data-act="reset-draft">초기화</button>
    <button class="btn-submit" data-act="submit-draft" ${ready ? "" : "disabled"}>정답 제출</button>
  </div>`

// ---------- 증감 추이 ----------

const TREND_KEYS = [
  ["+", "증가"],
  ["=", "유지"],
  ["-", "감소"],
]
const trendSign = (s) => (s === "-" ? "−" : s)

function trendHtml(item) {
  const { q, draft, response } = item
  const answered = response !== undefined
  const marks = answered ? (response === TIMEOUT ? [] : [...response]) : draft
  const sequence = q.items
    .map((expr) => `<div class="trend-item-card math">${renderMath(expr)}</div>`)
    .join('<span class="trend-step-arrow">→</span>')
  const slots = [...q.answer]
    .map((right, i) => {
      const mine = marks[i]
      const state = !answered ? (mine ? "filled" : "") : mine === right ? "correct" : "wrong"
      const note =
        state === "wrong" ? `<span class="trend-slot-hint">정답 ${trendSign(right)}</span>` : ""
      return `
        <div class="trend-slot ${state}">
          <span class="trend-slot-label">${i + 1}단계</span>
          <span class="trend-slot-val">${mine ? trendSign(mine) : answered ? "–" : "?"}</span>${note}
        </div>`
    })
    .join("")
  const keys = TREND_KEYS.map(
    ([sym, name]) => `
      <button class="trend-btn" data-act="trend" data-value="${sym}">
        <span class="trend-btn-sym">${trendSign(sym)}</span><span class="trend-btn-desc">${name}</span>
      </button>`,
  ).join("")
  return `<div class="q-title">값이 <strong>증가(+), 유지(=), 감소(−)</strong>하는지 차례로 입력하세요.</div>
    <div class="trend-sequence-container">${sequence}</div>
    <div class="trend-slots-area">${slots}</div>
    <div class="trend-keypad">${keys}</div>
    ${draftActions(isDraftFull(item))}
    ${hint("키보드: + = − 로 입력, Backspace로 취소, Enter로 제출")}`
}

// ---------- 표 빈칸 ----------

function tableHtml({ q, response }) {
  const { title, rows, cols, grid, blanks } = q.data
  const answered = response !== undefined
  const blankAt = new Map(blanks.map(([r, c], i) => [`${r},${c}`, i]))
  const cell = (r, c) => {
    const i = blankAt.get(`${r},${c}`)
    if (i === undefined) return `<td>${minus(grid[r][c])}</td>`
    if (!answered)
      return `<td><input type="number" class="matrix-blank-input" data-blank="${i}" aria-label="${rows[r]} ${cols[c]}" placeholder="?"></td>`
    const mine = Array.isArray(response) ? response[i] : null
    const ok = mine === q.answer[i]
    const shown = mine === null ? "–" : minus(mine)
    return `<td><span class="matrix-blank-result ${ok ? "correct" : "wrong"}">${shown}</span>${ok ? "" : `<span class="correct-hint">${minus(q.answer[i])}</span>`}</td>`
  }
  const body = rows
    .map((name, r) => `<tr><th>${name}</th>${cols.map((_, c) => cell(r, c)).join("")}</tr>`)
    .join("")
  return `<div class="q-title">표의 빈칸을 채우세요.${title ? ` <span class="q-unit">${title}</span>` : ""}</div>
    <div class="table-responsive">
      <table class="matrix-table">
        <thead><tr><th>구분</th>${cols.map((c) => `<th>${c}</th>`).join("")}</tr></thead>
        <tbody>${body}</tbody>
      </table>
    </div>
    ${draftActions(true)}
    ${hint("키보드: Enter로 다음 빈칸, 마지막 빈칸에서 제출")}`
}

// 입력칸 → 답 배열(빈칸은 null)
export const readTable = (container) =>
  [...container.querySelectorAll(".matrix-blank-input")].map((el) =>
    el.value.trim() === "" ? null : Number(el.value),
  )

// ---------- 공개 함수 ----------

const byKind = { max: maxHtml, order: orderHtml, trend: trendHtml, table: tableHtml }

export function problemHtml(item) {
  const { q, response } = item
  const source = q.id.startsWith("prob1019-")
    ? "10_19 세트"
    : q.level
      ? `Lv ${q.level.toFixed(1)}`
      : ""
  return `
    <div class="q-kind">${KINDS[q.kind].name}${source ? ` · ${source}` : ""}</div>
    <div class="${response === undefined ? "" : "locked"}">${(byKind[q.kind] ?? compareHtml)(item)}</div>`
}

function answerText({ q }) {
  if (groupOf(q) === "compare") return renderMath(q.answer)
  if (q.kind === "max") return `${q.answer + 1}번`
  if (q.kind === "order") return q.answer.map((i) => `${i + 1}번`).join(" &gt; ")
  if (q.kind === "trend") return [...q.answer].map(trendSign).join(" ")
  return ""
}

export function feedbackHtml(item) {
  const { q, response, correct, ms, levelChange } = item
  const { values, tips, gap } = explain(q, groupOf(q))
  const verdict = response === TIMEOUT ? "시간 초과" : correct ? "정답" : "오답"
  const answer = answerText(item)
  const rows = values
    .map(
      ({ label, expr, text }) => `
        <li><span class="fb-label">${label}</span><span class="math">${renderMath(expr)}</span><span class="fb-value">${withMinus(text)}</span></li>`,
    )
    .join("")
  const level = levelChange
    ? ` · 난이도 ${levelChange[0].toFixed(1)} → ${levelChange[1].toFixed(1)}`
    : ""
  return `
    <div class="calc-feedback-card ${correct ? "correct" : "wrong"}">
      <div class="fb-head">
        <strong>${verdict}</strong>${answer && !correct ? `<span>답은 <b>${answer}</b></span>` : ""}
        <span class="fb-time">${(ms / 1000).toFixed(1)}초 (목표 ${KINDS[q.kind].goal}초)${level}</span>
      </div>
      <div class="fb-body">
        ${tips.length ? `<h4>${q.kind === "table" ? "채우는 순서" : "빠른 풀이"}</h4>${tips.map((t) => `<p>${t}</p>`).join("")}` : ""}
        ${rows ? `<h4>실제 값${gap ? ` <small>${gap}</small>` : ""}</h4><ul class="feedback-detail-list">${rows}</ul>` : ""}
      </div>
    </div>`
}
