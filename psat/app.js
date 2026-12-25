// 화면 전환, 퀴즈 진행, 기록 저장. 문제 생성·채점·해설은 calc/, 헌법 문제는 constitution.js에 있다.
import * as store from "./store.js"
import * as constitution from "./constitution.js"
import { GROUPS, KINDS, START, updateSkill } from "./calc/kinds.js"
import { createRng } from "./calc/number.js"
import { generate, isCorrect, kindBag, numberedSet, randomSeed } from "./calc/generate.js"
import { examSet, examSetCount, nearLevel, parseExam, restoreProblem } from "./calc/exam.js"
import { TIMEOUT, feedbackHtml, isDraftFull, problemHtml, readTable } from "./calc/view.js"

const $ = (id) => document.getElementById(id)
const shuffle = (list) => createRng(randomSeed()).shuffle(list)
const report = (error) => console.error(error)

const state = {
  subject: "constitution", // "constitution" | "calc"
  answerMode: "exam", // 헌법 풀이 모드: "exam" | "learning"
  quiz: null,
  exam: [], // 10_19 세트
}

// ---------- 브라우저 설정값 ----------

function load(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}
const save = (key, value) => localStorage.setItem(key, JSON.stringify(value))

const settings = { timeLimit: 0, ...load("psat_settings", {}) } // 문제당 제한 시간(초), 0은 무제한
const skills = load("psat_skill", {}) // 유형 → { level, n }
const nextSet = load("psat_next_set", {}) // 세트 종류 → 다음에 풀 번호
const levelOf = (kind) => (skills[kind] ?? START).level

// ---------- 홈 ----------

function show(templateId) {
  $("main-content").replaceChildren($(templateId).content.cloneNode(true))
}

function setActive(selector, activeId) {
  document
    .querySelectorAll(selector)
    .forEach((el) => el.classList.toggle("active", el.id === activeId))
}

function leaveQuiz() {
  if (!state.quiz) return
  pauseClock()
  clearTimeout(state.quiz.advance)
  state.quiz = null
}

function renderHome() {
  leaveQuiz()
  setActive(".nav-btn", "nav-solve")
  if (state.subject === "constitution") renderConstitutionHome()
  else renderCalcHome()
}

function renderConstitutionHome() {
  show("view-home-constitution")
  updateAnswerMode()
  $("year-buttons").innerHTML = constitution
    .years()
    .map((y) => `<button class="year-btn" data-act="start-year" data-value="${y}">${y}년</button>`)
    .join("")
}

function updateAnswerMode() {
  for (const mode of ["exam", "learning"]) {
    const on = state.answerMode === mode
    $(`answer-mode-${mode}`).classList.toggle("active", on)
    $(`answer-mode-${mode}`).setAttribute("aria-pressed", String(on))
  }
}

function groupHtml([group, { name, icon, count, weights }]) {
  const kinds = Object.keys(weights)
  const lv = (kind) => `<em>Lv ${levelOf(kind).toFixed(1)}</em>`
  const single = kinds.length === 1
  const note = single ? lv(kinds[0]) : `<small>섞어서 ${count}문제</small>`
  const chips =
    single || group === "all"
      ? ""
      : `<div class="kind-chips">${kinds
          .map(
            (kind) =>
              `<button class="kind-chip" data-act="start-kind" data-value="${kind}">${KINDS[kind].name} ${lv(kind)}</button>`,
          )
          .join("")}</div>`
  return `<div class="type-group">
      <button class="type-btn" data-act="start-group" data-value="${group}">
        <span class="type-icon">${icon}</span><span class="type-title">${name}</span>${note}
      </button>${chips}
    </div>`
}

async function renderCalcHome() {
  show("view-home-calc")
  $("type-groups").innerHTML = Object.entries(GROUPS).map(groupHtml).join("")
  const options = [
    ...(state.exam.length ? [["exam", `10_19 기출/연습 (1~${examSetCount(state.exam)})`]] : []),
    ["all", `종합 (${GROUPS.all.count}문제)`],
    ...["compare", "rank", "trend", "table"].map((g) => [
      g,
      `${GROUPS[g].name} (${GROUPS[g].count}문제)`,
    ]),
  ]
  $("set-group").innerHTML = options
    .map(([v, text]) => `<option value="${v}">${text}</option>`)
    .join("")
  syncSetNumber()
  const button = $("review-btn")
  const { length } = await wrongCalcProblems()
  button.textContent = `오답 복습 시작 (${length}문제)`
}

function syncSetNumber() {
  const group = $("set-group").value
  const input = $("set-number")
  if (group === "exam") input.max = examSetCount(state.exam)
  else input.removeAttribute("max")
  input.value = Math.min(nextSet[group] ?? 1, Number(input.max) || Infinity)
}

// ---------- 퀴즈 시작 ----------

// source(i)는 i번째 문제를 만든다. 그 문제를 볼 때 부르므로 방금 바뀐 난이도가 바로 반영된다.
function startQuiz({ mode, info, total, source, adaptive = false, onFinish }) {
  leaveQuiz()
  state.quiz = {
    subject: state.subject,
    answerMode: state.answerMode,
    mode,
    info,
    total,
    source,
    adaptive,
    onFinish,
    index: 0,
    items: [],
    levelsBefore: Object.fromEntries(Object.keys(KINDS).map((kind) => [kind, levelOf(kind)])),
  }
  show("view-quiz")
  renderQuestion()
}

const startList = (options, list) =>
  startQuiz({ ...options, total: list.length, source: (i) => list[i] })

// 새로 만든 문제에 비슷한 난이도의 10_19 문제를 가끔 섞는다.
const EXAM_RATE = { mixed: 0.35, max: 0.2 }

function startPractice(weights, count, name) {
  const kinds = kindBag(weights, count)
  const used = new Set()
  startQuiz({
    mode: "calc_type",
    info: name,
    total: count,
    adaptive: true,
    source: (i) => {
      const kind = kinds[i]
      const level = levelOf(kind)
      if (Math.random() < (EXAM_RATE[kind] ?? 0)) {
        const [pick] = shuffle(
          state.exam.filter((p) => p.kind === kind && !used.has(p.id) && nearLevel(p, level)),
        )
        if (pick) {
          used.add(pick.id)
          return pick
        }
      }
      return generate(kind, level, randomSeed())
    },
  })
}

function startSet() {
  const group = $("set-group").value
  const number = Math.floor(Number($("set-number").value))
  const last = group === "exam" ? examSetCount(state.exam) : Infinity
  if (!(number >= 1 && number <= last)) {
    alert(
      group === "exam"
        ? `세트 번호는 1~${last} 사이로 입력하세요.`
        : "세트 번호는 1 이상으로 입력하세요.",
    )
    return
  }
  const name = group === "exam" ? "10_19" : group === "all" ? "종합" : GROUPS[group].name
  startList(
    {
      mode: "calc_set",
      info: `${name} 세트 ${number}`,
      onFinish: () => {
        nextSet[group] = Math.min(number + 1, last)
        save("psat_next_set", nextSet)
      },
    },
    group === "exam" ? examSet(state.exam, number) : numberedSet(group, number),
  )
}

const MAX_REVIEW = 15

// 최근에 틀린 계산 문제 가운데 지금도 낼 수 있는 것
const wrongCalcProblems = async () =>
  (await store.recentWrong("calc"))
    .map((rec) => restoreProblem(rec.problemData ?? { id: rec.id }, state.exam))
    .filter(Boolean)

async function startReview() {
  if (state.subject === "constitution") {
    const records = shuffle(await store.recentWrong("constitution"))
    const list = records.map((rec) => constitution.findQuestion(rec.id)).filter(Boolean)
    if (!list.length) return alert("최근 7일간 틀린 문제가 없습니다.")
    return startList({ mode: "review", info: "오답 복습" }, list)
  }
  const wrong = shuffle(await wrongCalcProblems()).slice(0, MAX_REVIEW)
  if (!wrong.length) return alert("최근 7일간 틀린 문제가 없습니다.")
  // 틀린 문제 바로 뒤에 같은 유형의 새 문제를 하나씩 붙인다.
  startQuiz({
    mode: "review",
    info: "오답 복습",
    total: wrong.length * 2,
    adaptive: true,
    source: (i) => {
      const q = wrong[Math.floor(i / 2)]
      return i % 2 ? generate(q.kind, levelOf(q.kind), randomSeed()) : q
    },
  })
}

// ---------- 퀴즈 진행 ----------

const current = () => state.quiz.items[state.quiz.index]
const answered = (item) => item.response !== undefined

function renderQuestion() {
  const { quiz } = state
  clearTimeout(quiz.advance)
  pauseClock()
  quiz.items[quiz.index] ??= { q: quiz.source(quiz.index), draft: [], ms: 0 }
  document.activeElement?.blur()

  const modeLabel =
    quiz.subject === "constitution"
      ? ` · ${quiz.answerMode === "learning" ? "학습" : "모의고사"}`
      : ""
  $("quiz-info").textContent = `${quiz.info}${modeLabel} (${quiz.index + 1}/${quiz.total})`
  $("progress-fill").style.width = `${(quiz.index / quiz.total) * 100}%`
  renderItem()
  $("main-content").scrollTop = 0

  if (!answered(current())) {
    resumeClock()
    if (matchMedia("(hover: hover)").matches) document.querySelector(".matrix-blank-input")?.focus()
  }
}

function renderItem() {
  const { quiz } = state
  const item = current()
  const isCalc = quiz.subject === "calc"
  const reveal = isCalc || quiz.answerMode === "learning"
  $("question-area").innerHTML = isCalc
    ? problemHtml(item)
    : constitution.questionHtml(item.q, item.response, reveal)

  const feedback = $("feedback-area")
  const timedOut = item.response === TIMEOUT
  feedback.innerHTML =
    isCalc && answered(item)
      ? feedbackHtml(item)
      : timedOut && reveal
        ? '<div class="calc-feedback-card wrong"><strong>시간 초과</strong></div>'
        : ""
  feedback.classList.toggle("hidden", !feedback.innerHTML)
  $("btn-prev").disabled = quiz.index === 0
  $("btn-next").disabled = !answered(item)
  $("btn-next").textContent = quiz.index === quiz.total - 1 ? "결과 보기" : "다음"
}

function submit(response) {
  const { quiz } = state
  const item = current()
  if (answered(item)) return
  pauseClock()
  item.response = response
  if (quiz.subject === "calc") {
    item.correct = response !== TIMEOUT && isCorrect(item.q, response)
    recordAttempt(item)
  } else {
    item.correct = response === constitution.correctIndex(item.q)
  }
  renderItem()
}

// 계산 문제는 풀 때마다 바로 저장한다(중간에 그만둬도 통계와 오답이 남는다).
function recordAttempt(item) {
  const { q, correct, ms } = item
  const { kind, level } = q
  if (level) {
    const before = levelOf(kind)
    skills[kind] = updateSkill(skills[kind], { kind, level, correct, ms })
    save("psat_skill", skills)
    item.levelChange = [before, levelOf(kind)]
  }
  store.addAttempt({ date: Date.now(), problem: q.id, kind, level, correct, ms }).catch(report)
  if (!correct) store.putWrong(q, "calc").catch(report)
  else if (state.quiz.mode === "review") store.removeWrong(q.id).catch(report)
}

function next() {
  const { quiz } = state
  if (!answered(current())) return
  if (quiz.index === quiz.total - 1) return finish()
  quiz.index++
  renderQuestion()
}

function prev() {
  if (state.quiz.index === 0) return
  state.quiz.index--
  renderQuestion()
}

function quit() {
  const message =
    state.quiz.subject === "calc"
      ? "퀴즈를 종료하시겠습니까? 지금까지 푼 문제의 통계와 오답은 저장되고, 점수는 기록되지 않습니다."
      : "퀴즈를 종료하시겠습니까? 기록이 저장되지 않습니다."
  if (confirm(message)) renderHome()
}

function finish() {
  const { quiz } = state
  const { items, subject, total } = quiz
  const results = items.map((item) => item.correct)
  const score = Math.round((results.filter(Boolean).length / total) * 100)
  store
    .addHistory({
      id: Date.now(),
      date: new Date().toLocaleString(),
      score,
      mode: quiz.mode,
      info: quiz.info,
      adaptive: quiz.adaptive,
      answerMode: subject === "constitution" ? quiz.answerMode : null,
      subject,
      details: results,
    })
    .catch(report)
  if (subject === "constitution")
    items
      .filter((item) => !item.correct)
      .forEach((item) => store.putWrong(item.q, subject).catch(report))
  quiz.onFinish?.()

  const extra = subject === "calc" ? calcSummary(quiz) : ""
  leaveQuiz()
  show("view-result")
  $("result-score").textContent = score
  $("result-date").textContent = new Date().toLocaleString()
  $("result-extra").textContent = extra
  $("result-list").innerHTML = results
    .map((ok, i) => `<div class="res-item ${ok ? "correct" : "wrong"}">${i + 1}</div>`)
    .join("")
}

function calcSummary({ items, levelsBefore }) {
  const seconds = items.reduce((sum, item) => sum + item.ms, 0) / items.length / 1000
  const changes = [...new Set(items.map((item) => item.q.kind))]
    .map((kind) => [KINDS[kind].name, levelsBefore[kind].toFixed(1), levelOf(kind).toFixed(1)])
    .filter(([, before, after]) => before !== after)
    .map(([name, before, after]) => `${name} ${before}→${after}`)
  return [
    `문제당 평균 ${seconds.toFixed(1)}초`,
    ...(changes.length ? [`난이도 ${changes.join(", ")}`] : []),
  ].join(" · ")
}

// ---------- 시간 재기 ----------

let clock = null // { item, since, timer }

function resumeClock() {
  const item = current()
  clock = { item, since: Date.now(), timer: null }
  const limit = settings.timeLimit * 1000
  $("quiz-timer").classList.toggle("hidden", !limit)
  $("timer-progress-fill").style.width = "0%"
  if (!limit) return
  const tick = () => {
    const spent = item.ms + Date.now() - clock.since
    $("timer-sec").textContent = Math.max(0, Math.ceil((limit - spent) / 1000))
    $("timer-progress-fill").style.width = `${Math.min(100, (spent / limit) * 100)}%`
    if (spent < limit) return
    submit(TIMEOUT)
    state.quiz.advance = setTimeout(next, 900)
  }
  clock.timer = setInterval(tick, 200)
  tick()
}

function pauseClock() {
  if (!clock) return
  clearInterval(clock.timer)
  clock.item.ms += Date.now() - clock.since
  clock = null
  $("quiz-timer")?.classList.add("hidden")
}

// 제한 시간이 없을 때는 다른 앱을 보는 동안 풀이 시간을 세지 않는다.
document.addEventListener("visibilitychange", () => {
  if (!state.quiz || settings.timeLimit > 0) return
  if (document.hidden) pauseClock()
  else if (!clock && !answered(current())) resumeClock()
})

// ---------- 기록 ----------

const RECENT = 50
const average = (list) => list.reduce((s, x) => s + x, 0) / list.length

async function renderStats() {
  leaveQuiz()
  setActive(".nav-btn", "nav-stats")
  show("view-stats")
  const { subject } = state
  const isCalc = subject === "calc"
  $("kind-stats-card").classList.toggle("hidden", !isCalc)
  const [records, attempts] = await Promise.all([
    store.history(subject),
    isCalc ? store.attempts() : [],
  ])
  if (!$("rank-list")) return // 불러오는 사이 다른 화면으로 옮겨 감
  if (isCalc) renderKindStats(attempts)
  // 난이도가 자동으로 바뀌는 연습은 점수끼리 비교할 수 없으므로 뺀다.
  $("score-note").textContent = isCalc
    ? "난이도가 자동 조절되는 유형별 연습과 복습은 빼고, 세트 점수만 보여 줍니다."
    : ""
  renderScores(records.filter((rec) => !rec.adaptive))
}

function renderKindStats(attempts) {
  $("kind-stats-body").innerHTML = Object.entries(KINDS)
    .map(([kind, { name, goal }]) => {
      const recent = attempts.filter((a) => a.kind === kind).slice(-RECENT)
      const level = `Lv ${levelOf(kind).toFixed(1)}`
      const row = (cells) =>
        `<tr data-act="start-kind" data-value="${kind}"><th>${name}</th>${cells}</tr>`
      if (!recent.length) return row(`<td>${level}</td><td>–</td><td>– / ${goal}초</td>`)
      const rate = average(recent.map((a) => Number(a.correct)))
      const seconds = average(recent.map((a) => a.ms)) / 1000
      const enough = recent.length >= 10
      return row(`
        <td>${level}</td>
        <td class="${enough && rate < 0.7 ? "weak" : ""}">${Math.round(rate * 100)}% <small>(${recent.length})</small></td>
        <td class="${enough && seconds > goal ? "weak" : ""}">${seconds.toFixed(1)} / ${goal}초</td>`)
    })
    .join("")
}

function renderScores(records) {
  const day = (id) => new Date(id).toLocaleDateString("sv-SE") // YYYY-MM-DD
  const byDay = new Map()
  for (const rec of records) byDay.set(day(rec.id), [...(byDay.get(day(rec.id)) ?? []), rec])
  const days = [...byDay].sort(([a], [b]) => (a < b ? -1 : 1)).slice(-20)
  $("score-chart").innerHTML = days
    .map(([date, list]) => {
      const score = Math.round(average(list.map((rec) => rec.score)))
      const color = score >= 80 ? "#10b981" : score >= 60 ? "#f59e0b" : "#ef4444"
      const title =
        list.length > 1
          ? `평균 ${score}점 (${list.length}회 응시, ${date})`
          : `${score}점 (${date})`
      const [, month, dayOfMonth] = date.split("-").map(Number)
      return `
        <div class="chart-bar-group">
          <div class="chart-bar" style="height:${score}%;background:${color}" data-score="${score}" title="${title}"></div>
          <div class="chart-label">${month}/${dayOfMonth}</div>
        </div>`
    })
    .join("")
  $("rank-list").innerHTML = [...records]
    .sort((a, b) => b.score - a.score)
    .slice(0, 10)
    .map(
      (rec, i) => `
        <li class="rank-item">
          <span class="rank-rank">${i + 1}</span>
          <span class="rank-date">${day(rec.id).replaceAll("-", ".")}${rec.info ? ` · ${rec.info}` : ""}</span>
          <span class="rank-score">${rec.score}점</span>
        </li>`,
    )
    .join("")
}

// ---------- 설정 ----------

function openSettings() {
  const select = $("time-limit-select")
  const preset = [...select.options].some((o) => o.value === String(settings.timeLimit))
  select.value = preset ? String(settings.timeLimit) : "custom"
  if (!preset) $("custom-time-input").value = settings.timeLimit
  $("custom-time-group").classList.toggle("hidden", preset)
  $("settings-modal").classList.remove("hidden")
}

function saveSettings() {
  const { value } = $("time-limit-select")
  settings.timeLimit = Math.max(
    0,
    parseInt(value === "custom" ? $("custom-time-input").value : value, 10) || 0,
  )
  save("psat_settings", settings)
  closeSettings()
  // 풀던 문제에도 바로 적용한다.
  if (state.quiz && !answered(current())) {
    pauseClock()
    resumeClock()
  }
}

const closeSettings = () => $("settings-modal").classList.add("hidden")

// ---------- 입력 중인 답(순서 정렬·증감 추이) ----------

function editDraft(change) {
  const item = current()
  if (answered(item)) return
  item.draft = change(item.draft)
  renderItem()
}

function submitDraft() {
  const { q, draft } = current()
  if (q.kind === "table") return submit(readTable($("question-area")))
  if (isDraftFull(current())) submit(q.kind === "trend" ? draft.join("") : draft)
}

// 순서 정렬: 뺀 자리는 null로 비워 두고, 다음에 고른 것을 가장 앞의 빈자리에 넣는다.
const place = (i) =>
  editDraft((d) => {
    if (d.includes(i) || !current().q.items[i]) return d
    const hole = d.indexOf(null)
    return hole < 0 ? [...d, i] : d.map((x, rank) => (rank === hole ? i : x))
  })
const unplace = (at) =>
  editDraft((d) => {
    const left = d.map((x, rank) => (rank === at ? null : x))
    while (left.at(-1) === null) left.pop()
    return left
  })
const pushTrend = (sign) =>
  editDraft((d) => (d.length < current().q.answer.length ? [...d, sign] : d))

function resetDraft() {
  if (current().q.kind !== "table") return editDraft(() => [])
  document.querySelectorAll(".matrix-blank-input").forEach((el) => (el.value = ""))
}

// ---------- 이벤트 ----------

const TITLES = { constitution: "PSAT 헌법", calc: "PSAT 자료해석 (계산 연습)" }

const actions = {
  subject(subject) {
    state.subject = subject
    setActive(".subj-btn", `subj-${subject}`)
    $("app-title").textContent = TITLES[subject]
    renderHome()
  },
  tab: (name) => (name === "stats" ? renderStats() : renderHome()),
  home: renderHome,
  "answer-mode"(mode) {
    state.answerMode = mode
    updateAnswerMode()
  },
  "start-year": (year) =>
    startList({ mode: "year", info: `${year}년 기출` }, constitution.questionsOf(year)),
  "start-random": () =>
    startList(
      { mode: "random", info: "무작위 모의고사" },
      shuffle(constitution.allQuestions()).slice(0, 25),
    ),
  "start-review": startReview,
  "start-group"(group) {
    const { weights, count, name } = GROUPS[group]
    startPractice(weights, count, name)
  },
  "start-kind"(kind) {
    startPractice({ [kind]: 1 }, GROUPS[KINDS[kind].group].count, KINDS[kind].name)
  },
  "start-set": startSet,
  answer: (value) => submit(/^\d+$/.test(value) ? Number(value) : value),
  place: (i) => place(Number(i)),
  unplace: (rank) => unplace(Number(rank)),
  trend: pushTrend,
  "reset-draft": resetDraft,
  "submit-draft": submitDraft,
  next,
  prev,
  quit,
  "open-settings": openSettings,
  "close-settings": closeSettings,
  "save-settings": saveSettings,
}

document.addEventListener("click", (event) => {
  const el = event.target.closest("[data-act]")
  if (el && !el.disabled) Promise.resolve(actions[el.dataset.act](el.dataset.value)).catch(report)
})

document.addEventListener("change", (event) => {
  if (event.target.id === "set-group") syncSetNumber()
  if (event.target.id === "time-limit-select")
    $("custom-time-group").classList.toggle("hidden", event.target.value !== "custom")
})

// 한글 입력 상태에서는 key가 "Process"로 올 수 있어 자판 위치로도 판단한다.
const CODE_KEYS = { Comma: "<", Period: ">", Equal: "=", Minus: "-" }
const COMPARE_KEYS = { "<": "<", ",": "<", ">": ">", ".": ">" }

function onQuizKey(event) {
  const key = event.key === "Process" ? CODE_KEYS[event.code] : event.key
  const item = current()
  const { kind } = item.q
  const input = event.target.closest?.(".matrix-blank-input")

  if (input) {
    if (key !== "Enter") return false
    const inputs = [...document.querySelectorAll(".matrix-blank-input")]
    const following = inputs[inputs.indexOf(input) + 1]
    if (following) following.focus()
    else submitDraft()
    return true
  }
  if (key === "ArrowLeft") return (prev(), true)
  if (key === "Enter" || key === "ArrowRight") {
    if (answered(item)) next()
    else if (key === "Enter" && (kind === "order" || kind === "trend" || kind === "table"))
      submitDraft()
    return true
  }
  if (answered(item)) return false
  const digit = /^[1-9]$/.test(key) ? Number(key) - 1 : null
  if (kind === "max" && digit !== null && item.q.items[digit]) return (submit(digit), true)
  if (kind === "order" && digit !== null) return (place(digit), true)
  if (kind === "trend" && ["+", "=", "-"].includes(key)) return (pushTrend(key), true)
  if ((kind === "order" || kind === "trend") && key === "Backspace")
    return (unplace(item.draft.length - 1), true)
  if (KINDS[kind].group === "compare" && COMPARE_KEYS[key]) return (submit(COMPARE_KEYS[key]), true)
  return false
}

document.addEventListener("keydown", (event) => {
  if (!$("settings-modal").classList.contains("hidden")) {
    if (event.key === "Escape") closeSettings()
    return
  }
  if (state.quiz?.subject !== "calc") return
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
  if (event.target.closest?.("button") && (event.key === "Enter" || event.key === " ")) return
  if (onQuizKey(event)) event.preventDefault()
})

// ---------- 시작 ----------

async function init() {
  const [exam] = await Promise.all([
    fetch("10_19_prob.json")
      .then((res) => res.json())
      .then(parseExam)
      .catch((error) => (report(error), [])),
    store.open(() => {
      $("main-content").textContent =
        "다른 탭에 열려 있는 PSAT 앱을 모두 닫아 주세요. 닫으면 자동으로 시작합니다."
    }),
  ])
  state.exam = exam
  renderHome()
}

init()
