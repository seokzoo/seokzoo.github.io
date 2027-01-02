import { AGAIN, GOOD, EASY, PACE, dayOf, dayOfDate, grade, isOpen, plan, todayStats, tally, wrongs, weakest, streak, daysText, secText, clockText } from "./core.js";
import { KINDS, GROUPS, kindOf, generate, variantsOf, randomSeed } from "./gen/index.js";

const APP = "psat_situ";
const KEY = "psat_situ.fsrs.v1"; // 학습 기록은 이 브라우저의 localStorage에만 저장된다
const GRADES = [[AGAIN, "어려움", "again"], [GOOD, "익숙함", "good"], [EASY, "쉬움", "easy"]];
const MARK = ["①", "②", "③", "④", "⑤"];
const IDS = KINDS.map((k) => k.id);
const DEFAULTS = { newKinds: 5, newExams: 5, noExams: false, examOrder: "old", retention: 0.9, exam: "", kinds: IDS };
const GUARD = 400; // 답을 고른 키가 이어서 평가로 들어가지 않게 잠깐 막는다(밀리초)

const $ = (sel, el = document) => el.querySelector(sel);
const app = $("#app");
const help = $("#help");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

let exams = []; // 기출 문항
let store = load();
let cur = null; // 지금 풀고 있는 문제
let undoStack = [];
let redo = null; // 평가를 취소해 다시 보여줄 문제
let ticker = 0;

/* ---------- 저장 ---------- */
function load() {
  let s = null;
  try {
    s = JSON.parse(localStorage.getItem(KEY));
  } catch {}
  // salt: 사람마다, 기록을 지울 때마다 다른 문제가 나오게 한다
  return { app: APP, v: 1, cards: s?.cards || {}, log: s?.log || [], salt: s?.salt || Math.random().toString(36).slice(2, 8), backupAt: s?.backupAt || 0, bonus: s?.bonus, cfg: { ...DEFAULTS, ...s?.cfg } };
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch (e) {
    alert("학습 기록을 저장하지 못했습니다. 브라우저 저장 공간이나 사생활 보호 모드를 확인해 주세요.\n" + e.message);
  }
}
addEventListener("storage", (e) => {
  if (e.key !== KEY) return;
  store = load();
  undoStack = [];
  if (!cur) route();
});

/* ---------- 카드 ---------- */
const yearOf = (q) => q.id.slice(0, 4), noOf = (q) => +q.id.slice(5);
const examName = (q) => `${yearOf(q)}년 ${noOf(q)}번`;
const kindCard = (id) => ({ id: `k:${id}`, t: "kind", kind: id });
const examCard = (q) => ({ id: `e:${q.id}`, t: "exam", kind: q.kind, q });
/** 학습 범위에 든 카드. 새 카드를 꺼낼 순서대로 늘어놓는다. 기출을 제외하면 복습할 때가 된 기출도 빠진다 */
function active() {
  const on = new Set(store.cfg.kinds), sign = store.cfg.examOrder === "new" ? -1 : 1;
  const list = (store.cfg.noExams ? [] : exams).filter((q) => on.has(q.kind)).sort((a, b) => sign * (yearOf(a) - yearOf(b)) || noOf(a) - noOf(b));
  return [...IDS.filter((id) => on.has(id)).map(kindCard), ...list.map(examCard)];
}
function currentPlan() {
  const now = Date.now(), { today, fresh } = todayStats(store.log, now);
  const bonus = store.bonus?.day === today ? store.bonus : { kind: 0, exam: 0 }; // '더 보기'로 오늘만 늘린 몫
  return plan(active(), store.cards, now, { kind: store.cfg.newKinds + bonus.kind, exam: store.cfg.newExams + bonus.exam }, fresh);
}
const entriesOf = (id) => store.log.filter((l) => l[0] === id);
const whenText = (id) => {
  const st = store.cards[id], today = dayOf(Date.now());
  return !st ? "미학습" : st.due <= today ? "오늘 복습" : `${daysText(st.due - today)} 뒤`;
};
const dots = (last) => `<span class="dots" role="img" aria-label="최근 ${last.length}번 중 ${last.filter(Boolean).length}번 정답">${last.map((ok) => `<i class="${ok ? "ok" : "no"}"></i>`).join("")}</span>`;

/* ---------- 화면 전환 ---------- */
const routes = { "": home, study, practice, q: problem, e: examOne, kind: kindPage, exams: examPage, settings };
const TAB = { study: "", practice: "", q: "", kind: "", e: "exams" };
function route() {
  clearInterval(ticker);
  cur = null;
  let [name = "", ...args] = location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
  if (!(name in routes)) name = "";
  document.querySelectorAll(".site nav a").forEach((a) => {
    if (a.getAttribute("href").replace(/^#\/?/, "") === (TAB[name] ?? name)) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  document.body.dataset.page = name || "home";
  routes[name](...args);
  redo = null;
  if (!cur?.shown) scrollTo(0, 0); // 평가를 취소하고 돌아온 문제는 해설이 보이는 자리에 둔다
}
addEventListener("hashchange", route);
/** 지금 화면을 바꿔 끼운다. 뒤로 가기에 지나온 문제가 쌓이지 않는다 */
function swap(hash) {
  if (location.hash === hash) route();
  else location.replace(hash);
}

/* ---------- 홈 ---------- */
function home() {
  const now = Date.now(), { counts } = currentPlan(), { today, done, right, fresh } = todayStats(store.log, now);
  const cards = active(), total = counts.again + counts.due + counts.kind + counts.exam;
  const tomorrow = cards.filter((c) => store.cards[c.id] && !store.cards[c.id].at && store.cards[c.id].due === today + 1).length;
  const left = store.cfg.exam ? dayOfDate(store.cfg.exam) - today : null;
  const run = streak(new Set(store.log.map((l) => dayOf(l[1]))), today);
  const stale = store.log.length >= 50 && now - store.backupAt > 14 * 86400000;
  const unseen = cards.filter((c) => !store.cards[c.id]);
  const main = total
    ? `<button class="btn primary big" data-act="start">${done ? "이어서 학습" : "학습 시작"} <kbd>Enter</kbd></button>`
    : !cards.length
      ? `<p class="note">학습에 넣은 유형이 없습니다. 유형을 하나 이상 골라 주세요.</p>`
      : `<p class="note"><strong>오늘 할 일을 마쳤습니다.</strong> 내일 복습할 것은 ${tomorrow}개입니다.</p>${unseen.length ? `<button class="btn" data-act="more">새로 ${Math.min(5, unseen.length)}개 더 보기</button>` : ""}`;

  app.innerHTML = `
  <div class="home">
    <section class="today" aria-labelledby="today-title">
      <h1 id="today-title">오늘</h1>
      <dl class="counts">
        <div><dt>복습</dt><dd>${counts.due + counts.again}</dd></div>
        <div><dt>새 유형</dt><dd>${counts.kind}</dd></div>
        ${store.cfg.noExams ? "" : `<div><dt>새 기출</dt><dd>${counts.exam}</dd></div>`}
      </dl>
      ${main}
      ${store.cfg.kinds.length ? `<a class="btn wide" href="#/practice">약한 유형 연습</a>` : ""}
      <ul class="facts">
        ${left !== null && left >= 0 ? `<li>시험까지 <strong>${left ? `D-${left}` : "D-DAY"}</strong></li>` : ""}
        <li>오늘 <strong>${done}문제</strong> 중 <strong>${right}문제</strong> 정답</li>
        ${run ? `<li><strong>${run}일</strong> 연속 학습 중</li>` : ""}
        ${total && tomorrow ? `<li>내일 예정된 복습 ${tomorrow}개</li>` : ""}
      </ul>
      ${stale ? `<p class="note">기록은 이 브라우저에만 있습니다. ${store.backupAt ? "마지막 백업 후 2주가 지났습니다." : "아직 백업한 적이 없습니다."} <button class="link" data-act="export">백업 파일 저장</button></p>` : ""}
    </section>
    <section class="scope" aria-labelledby="scope-title">
      <div class="row between"><h2 id="scope-title">유형 ${KINDS.length}개</h2>
        <p class="tools"><button class="link" data-act="all">모두 넣기</button><button class="link" data-act="none">모두 빼기</button></p></div>
      <p class="small">체크한 유형만 학습에 나옵니다. 유형 이름을 누르면 요령과 기록을 보고 바로 연습할 수 있습니다.</p>
      ${GROUPS.map(([g, title]) => `<h3>${title}</h3><ul class="kinds">${KINDS.filter((k) => k.group === g).map(kindRow).join("")}</ul>`).join("")}
    </section>
  </div>`;
}
function kindRow(k) {
  const id = `k:${k.id}`, t = tally(entriesOf(id));
  return `<li><input type="checkbox" name="kind" value="${k.id}" aria-label="${k.title} 학습에 넣기" ${store.cfg.kinds.includes(k.id) ? "checked" : ""}>
    <a href="#/kind/${k.id}"><b>${k.title}</b><small>${k.desc}</small></a>
    <span class="stat">${dots(t.last)}<span>${whenText(id)}</span></span></li>`;
}

/* ---------- 유형 하나 ---------- */
function kindPage(kind) {
  const k = kindOf(kind);
  if (!k) return swap("#/");
  const id = `k:${kind}`, log = entriesOf(id), t = tally(log), list = exams.filter((q) => q.kind === kind), miss = wrongs(log).slice(0, 10);
  const day = (ts) => new Date(ts).toLocaleDateString("ko-KR", { month: "long", day: "numeric" });
  app.innerHTML = `<div class="page">
    <p class="small"><a href="#/">유형</a> › ${GROUPS.find(([g]) => g === k.group)[1]}</p>
    <h1>${k.title}</h1>
    <p>${k.desc}.</p>
    <section class="tip"><h2>요령</h2><p>${k.tip}</p></section>
    <dl class="nums">
      <div><dt>푼 문제</dt><dd>${t.n}</dd></div>
      <div><dt>정답률</dt><dd>${t.n ? `${Math.round((t.right / t.n) * 100)}%` : "–"}</dd></div>
      <div><dt>맞힌 문제 평균</dt><dd>${t.sec ? secText(t.sec) : "–"}</dd></div>
      <div><dt>다음 복습</dt><dd>${whenText(id)}</dd></div>
    </dl>
    <h2>연습</h2>
    <p class="small">누를 때마다 새 문제가 나옵니다. 연습은 복습 일정을 바꾸지 않습니다.</p>
    <p class="row"><a class="btn primary" href="#/practice/${kind}">섞어서 연습 <kbd>Enter</kbd></a>${k.variants.map((v, i) => `<a class="btn" href="#/practice/${kind}/${i}">${v}</a>`).join("")}</p>
    ${miss.length ? `<h2>틀린 문제 다시 풀기</h2><ul class="list">${miss.map((l) => `<li><a href="#/q/${kind}/${encodeURIComponent(l[5])}">${k.variants[(parseInt(l[5], 10) || 0) % k.variants.length]}</a><span class="small">${day(l[1])} · ${secText(l[4])}</span></li>`).join("")}</ul>` : ""}
    <h2>같은 유형의 기출 ${list.length}문항</h2>
    ${tiles(list, (q) => `${yearOf(q)}-${noOf(q)}`)}
  </div>`;
}
/** 기출 문항 타일. 마지막으로 푼 결과를 색으로 보여준다 */
const tiles = (list, label) => `<ul class="tiles">${list.map((q) => {
  const l = entriesOf(`e:${q.id}`).at(-1), cls = l ? (l[3] ? "ok" : "no") : "";
  return `<li><a class="${cls}" href="#/e/${q.id}" title="${kindOf(q.kind).title}"><b>${label(q)}</b>${l ? `<span class="sr">${l[3] ? "정답" : "오답"}</span>` : ""}</a></li>`;
}).join("")}</ul>`;

/* ---------- 문제 풀기 ---------- */
// mode: study 복습 일정에 반영 | practice 연습
function study() {
  if (redo) return solve(redo.card, redo.seed, "study", redo);
  const { card } = currentPlan();
  if (card) return solve(card, card.t === "kind" ? `${store.cards[card.id]?.n || 0}-${store.salt}` : "", "study");
  const { done, right } = todayStats(store.log, Date.now());
  document.body.dataset.page = "done";
  app.innerHTML = `<div class="done"><h1>오늘 학습을 마쳤습니다</h1><p>오늘 ${done}문제를 풀어 ${right}문제를 맞혔습니다. 다음 복습은 기억이 흐려질 무렵에 다시 나옵니다.</p>
    <p class="row"><a class="btn primary" href="#/">홈으로 <kbd>Enter</kbd></a><a class="btn" href="#/practice">약한 유형 연습</a>${undoStack.length ? `<button class="btn" data-act="undo">직전 평가 취소 <kbd>Z</kbd></button>` : ""}</p></div>`;
}
let lastKind = "";
function practice(kind, variant) {
  if (kind && !kindOf(kind)) return swap("#/");
  if (!kind && !store.cfg.kinds.length) return swap("#/");
  const id = kind || weakest(store.cfg.kinds.map((k) => `k:${k}`), store.log, store.cards, Date.now(), Math.random, lastKind).slice(2);
  lastKind = `k:${id}`;
  let seed = randomSeed();
  if (variant !== undefined) {
    const n = variantsOf(id), [a, b] = seed.split("-");
    seed = `${Math.floor(a / n) * n + (+variant % n || 0)}-${b}`;
  }
  solve(kindCard(id), seed, "practice");
}
function problem(kind, seed) {
  if (!kindOf(kind) || !seed) return swap("#/");
  solve(kindCard(kind), seed, "practice");
}
function examOne(id) {
  const q = exams.find((x) => x.id === id);
  if (!q) return swap("#/exams");
  if (redo) return solve(examCard(q), "", "study", redo);
  // 처음 풀거나 복습할 때가 된 기출은 평가까지 하고, 아직 이르거나 기출을 학습에서 제외했으면 연습으로 푼다
  solve(examCard(q), "", !store.cfg.noExams && isOpen(store.cards[`e:${id}`], Date.now()) ? "study" : "practice");
}

/** "2027. 3. 19." 같은 날짜가 줄 끝에서 나뉘지 않게 한다 */
const oneLine = (html) => html.replace(/(\d{4})\. (\d+)\. (\d+)\./g, "$1.&nbsp;$2.&nbsp;$3.");
/** 문제 화면. again이 있으면 평가를 취소한 문제이므로 골랐던 답과 해설까지 보여준다 */
function solve(card, seed, mode, again) {
  clearInterval(ticker);
  const k = kindOf(card.kind), page = document.body.dataset.page, inStudy = page === "study";
  const p = card.t === "exam" ? { answer: card.q.answer - 1, choices: MARK } : generate(card.kind, seed);
  cur = { card, seed, mode, p, shown: false, started: Date.now(), hidden: 0, shownAt: 0 };
  const { counts } = inStudy ? currentPlan() : {};
  const back = inStudy || (page === "practice" && !location.hash.includes("practice/")) ? "#/" : card.t === "exam" ? `#/exams/${yearOf(card.q)}` : `#/kind/${card.kind}`;
  cur.back = back;
  app.innerHTML = `
  <div class="study">
    <div class="status">
      <a href="${back}" class="link">끝내기</a>
      <span class="left">${inStudy ? `<span>복습 <b>${counts.again + counts.due}</b></span><span>새 유형 <b>${counts.kind}</b></span>${store.cfg.noExams ? "" : `<span>새 기출 <b>${counts.exam}</b></span>`}` : `<span>${mode === "study" ? "기출" : "연습"}</span>`}</span>
      <span class="right"><span id="timer" title="실전 평균은 문항당 2분 15초">0:00</span>${undoStack.length && mode === "study" ? `<button class="link" data-act="undo" title="직전 평가 취소 (Z)">되돌리기</button>` : ""}<button class="link" data-act="help">단축키</button></span>
    </div>
    <article class="card">
      <p class="meta"><span class="kind">${k.title}</span>${card.t === "exam" ? `<span>${examName(card.q)} 기출</span>` : `<span>${k.variants[p.variant]}</span>`}${mode === "study" && !store.cards[card.id] ? `<span class="new">처음</span>` : ""}</p>
      ${card.t === "exam"
        ? `<div class="scan"><img src="img/${card.q.id}.webp" width="760" height="${card.q.h}" alt="${examName(card.q)} 문제 이미지"></div>${examChoices()}`
        : `<div class="paper"><p class="ask">${p.ask}</p>${oneLine(p.body)}</div>${genChoices(p)}`}
      <div id="answer" tabindex="-1" aria-live="polite"></div>
    </article>
    <div class="rate" id="rate" hidden></div>
  </div>`;
  if (again) return reveal(again.pick, again.sec);
  const tick = () => {
    const s = elapsed(), el = $("#timer");
    el.textContent = clockText(s);
    el.classList.toggle("over", s > PACE);
  };
  ticker = setInterval(tick, 500);
}
const examChoices = () => `<div class="choices marks">${MARK.map((m, i) => `<button data-pick="${i}" aria-label="${i + 1}번">${m}</button>`).join("")}</div>`;
function genChoices({ choices, heads }) {
  const cells = (c) => (heads ? c.map((x) => `<span>${x}</span>`).join("") : c);
  return `<div class="choices ${heads ? "cols" : ""}" ${heads ? `style="--n:${heads.length}"` : ""}>
    ${heads ? `<div class="heads" aria-hidden="true">${heads.map((h) => `<span>${h}</span>`).join("")}</div>` : ""}
    ${choices.map((c, i) => `<div class="choice"><button data-pick="${i}"><i>${MARK[i]}</i><span class="t">${cells(c)}</span></button><button class="cut" data-cut="${i}" aria-label="${i + 1}번 지우기" aria-pressed="false" title="지우기 (Shift+${i + 1})"></button></div>`).join("")}</div>`;
}
const elapsed = () => Math.max(0, Math.round((Date.now() - cur.started) / 1000));
// 다른 탭을 보는 동안은 시간을 재지 않는다
document.addEventListener("visibilitychange", () => {
  if (!cur || cur.shown) return;
  if (document.hidden) cur.hidden = Date.now();
  else if (cur.hidden) {
    cur.started += Date.now() - cur.hidden;
    cur.hidden = 0;
  }
});

function cut(i) {
  if (!cur || cur.shown) return;
  const b = $(`[data-pick="${i}"]`), on = b.classList.toggle("off");
  b.parentElement.querySelector(`[data-cut="${i}"]`)?.setAttribute("aria-pressed", on);
}

/** 답을 고르면 바로 채점한다 */
function answer(i) {
  if (!cur || cur.shown) return;
  const sec = elapsed();
  if (cur.mode === "practice") {
    store.log.push([cur.card.id, Date.now(), 0, +(i === cur.p.answer), sec, cur.seed]);
    save();
  }
  reveal(i, sec);
}
function reveal(i, sec) {
  clearInterval(ticker);
  const { card, p, mode } = cur, ok = i === p.answer, k = kindOf(card.kind);
  Object.assign(cur, { shown: true, shownAt: Date.now(), pick: i, sec, ok });
  $("#timer").textContent = clockText(sec);
  $("#timer").classList.toggle("over", sec > PACE);
  app.querySelectorAll("[data-pick]").forEach((b) => {
    const n = +b.dataset.pick;
    b.disabled = true;
    b.classList.toggle("right", n === p.answer);
    b.classList.toggle("wrong", n === i && !ok);
  });
  app.querySelectorAll("[data-cut]").forEach((b) => (b.hidden = true));
  const gap = sec - PACE, pace = Math.abs(gap) < 10 ? "실전 평균과 비슷합니다" : `실전 평균보다 ${secText(Math.abs(gap))} ${gap > 0 ? "느립니다" : "빠릅니다"}`;
  $("#answer").innerHTML = `<p class="verdict ${ok ? "ok" : "no"}">${ok ? "맞았습니다." : `틀렸습니다. 정답은 ${MARK[p.answer]}입니다.`} <small>${secText(sec)}${ok ? `, ${pace}.` : " 걸렸습니다."}</small></p>
    <div class="explain">${card.t === "exam" ? card.q.explain.map((t) => `<p>${esc(t)}</p>`).join("") : p.explain}</div>
    <p class="hint"><b>요령</b> ${k.tip}</p>`;
  const now = Date.now();
  $("#rate").innerHTML = mode === "study"
    ? GRADES.map(([g, name, cls], n) => {
        const r = grade(card.id, card.t, store.cards[card.id], g, now, store.cfg);
        return `<button class="${cls} ${g === preset() ? "preset" : ""}" data-grade="${g}"><kbd>${n + 1}</kbd><b>${name}</b><small>${r.at ? "10분" : daysText(r.due - dayOf(now))} 뒤${g === preset() ? " · Enter" : ""}</small></button>`;
      }).join("")
    : `<a class="btn" href="${cur.back}">끝내기</a><button class="btn primary" data-act="next">${nextLabel()} <kbd>Enter</kbd></button>`;
  $("#rate").hidden = false;
  document.activeElement?.blur();
  $("#answer").focus({ preventScroll: true });
  // 해설이 화면 아래로 밀려 있으면 선지부터 보이게 올린다
  if ($("#answer").getBoundingClientRect().top > innerHeight * 0.55) $(".choices").scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
const preset = () => (cur.ok ? GOOD : AGAIN);

/** 기출을 연도별로 풀 때 그해의 다음 문항 */
const nextExam = (q) => exams.filter((x) => yearOf(x) === yearOf(q) && noOf(x) > noOf(q)).sort((a, b) => noOf(a) - noOf(b))[0];
const nextLabel = () => (cur.card.t === "exam" && !nextExam(cur.card.q) ? "목록으로" : "다음 문제");
function advance() {
  const { card } = cur, page = document.body.dataset.page;
  if (page === "e") {
    const q = nextExam(card.q);
    swap(q ? `#/e/${q.id}` : `#/exams/${yearOf(card.q)}`);
  } else if (page === "q") swap(`#/practice/${card.kind}`);
  else route();
}

function rate(g) {
  if (!cur?.shown || cur.mode !== "study" || Date.now() - cur.shownAt < GUARD) return;
  const { card, seed, pick, sec, ok } = cur, now = Date.now(), prev = store.cards[card.id];
  undoStack.push({ card, seed, pick, sec, prev, hash: location.hash });
  store.cards[card.id] = grade(card.id, card.t, prev, g, now, store.cfg);
  store.log.push([card.id, now, g, +ok, sec, seed]);
  save();
  advance();
}
function undo() {
  const last = undoStack.pop();
  if (!last) return;
  const { card, prev } = last;
  if (prev) store.cards[card.id] = prev;
  else delete store.cards[card.id];
  const i = store.log.findLastIndex((l) => l[0] === card.id && l[2] > 0);
  if (i >= 0) store.log.splice(i, 1);
  save();
  redo = last;
  swap(last.hash);
}

/* ---------- 기출 ---------- */
function examPage(year) {
  const years = [...new Set(exams.map(yearOf))].sort().reverse(), y = years.includes(year) ? year : years[0];
  const list = exams.filter((q) => yearOf(q) === y).sort((a, b) => noOf(a) - noOf(b)), last = list.map((q) => entriesOf(`e:${q.id}`).at(-1)).filter(Boolean);
  const first = list.find((q) => !entriesOf(`e:${q.id}`).length) || list[0];
  app.innerHTML = `<div class="page"><h1>기출문제</h1>
    <nav class="years" aria-label="연도">${years.map((v) => `<a href="#/exams/${v}" ${v === y ? 'aria-current="page"' : ""}>${v}</a>`).join("")}</nav>
    <p>${y}년 5급 PSAT 상황판단에서 퀴즈 유형 <strong>${list.length}문항</strong>${last.length ? ` · 푼 문항 ${last.length}, 정답 ${last.filter((l) => l[3]).length}` : ""}</p>
    <p class="row"><a class="btn primary" href="#/e/${first.id}">${noOf(first)}번부터 풀기 <kbd>Enter</kbd></a></p>
    ${store.cfg.noExams ? `<p class="small">설정에서 기출을 제외해 두어 학습에는 나오지 않습니다. 여기서 풀면 결과만 남고 복습 일정은 바뀌지 않습니다.</p>` : ""}
    <ul class="list exams">${list.map((q) => {
      const l = entriesOf(`e:${q.id}`).at(-1);
      return `<li><a href="#/e/${q.id}"><b>${noOf(q)}</b> ${kindOf(q.kind).title}</a><span class="small ${l ? (l[3] ? "ok" : "no") : ""}">${l ? `${l[3] ? "정답" : "오답"} · ${secText(l[4])}` : "안 풂"}</span></li>`;
    }).join("")}</ul>
    <p class="small">법조문과 줄글을 읽고 푸는 문항은 뺐습니다. 정답은 공식 정답표와 대조했고, 해설은 직접 쓴 것입니다.</p></div>`;
}

/* ---------- 설정 ---------- */
function settings() {
  const { cfg } = store, option = (v, t, now) => `<option value="${v}" ${v === now ? "selected" : ""}>${t}</option>`;
  const studied = Object.keys(store.cards);
  app.innerHTML = `<div class="page settings"><h1>설정</h1>
    <form id="cfg" onsubmit="return false">
      <label><span>하루 새 유형 수<small>유형은 모두 ${KINDS.length}개입니다.</small></span><input type="number" name="newKinds" min="0" max="25" value="${cfg.newKinds}"></label>
      <label><span>기출 제외<small>켜면 학습에 자동 생성 문제만 나옵니다. 복습할 기출도 나오지 않으며, 끄면 기존 일정대로 다시 나옵니다.</small></span><input type="checkbox" name="noExams" ${cfg.noExams ? "checked" : ""}></label>
      <label><span>하루 새 기출 수<small>기출은 모두 ${exams.length}문항입니다. 0으로 두면 새 기출은 나오지 않고 복습만 나옵니다.</small></span><input type="number" name="newExams" min="0" max="300" value="${cfg.newExams}" ${cfg.noExams ? "disabled" : ""}></label>
      <label><span>새 기출 순서<small>최근 연도를 실전 연습용으로 아껴 두려면 오래된 연도부터 봅니다.</small></span><select name="examOrder" ${cfg.noExams ? "disabled" : ""}>${option("old", "오래된 연도부터", cfg.examOrder)}${option("new", "최근 연도부터", cfg.examOrder)}</select></label>
      <label><span>목표 기억률<small>높일수록 자주 복습합니다. 90%가 표준입니다.</small></span><select name="retention">${[0.8, 0.85, 0.9, 0.93, 0.95].map((r) => option(r, `${Math.round(r * 100)}%`, cfg.retention)).join("")}</select></label>
      <label><span>시험일<small>정해 두면 학습한 유형과 기출이 시험 전 마지막 주까지 한 번은 더 나옵니다.</small></span><input type="date" name="exam" value="${cfg.exam}"></label>
    </form>
    <h2>평가 기준</h2>
    <ul class="o"><li><b>어려움</b> 틀렸거나 푸는 방법이 떠오르지 않았다. 유형은 10분 뒤 새 문제로, 기출은 다음 날 다시 나옵니다.</li><li><b>익숙함</b> 맞혔고 실전에서도 풀 만하다.</li><li><b>쉬움</b> 망설임 없이 빠르게 풀었다.</li></ul>
    <h2>학습 기록</h2>
    <p>기록은 이 브라우저에만 저장됩니다. 다른 기기로 옮기거나 브라우저 데이터를 지우기 전에 백업 파일을 저장하세요.</p>
    <p class="row"><button class="btn" data-act="export">백업 파일 저장</button><button class="btn" data-act="import">백업 불러오기</button><button class="btn danger" data-act="reset">기록 모두 지우기</button></p>
    <p class="small">${store.backupAt ? `마지막 백업 ${new Date(store.backupAt).toLocaleDateString("ko-KR")}` : "아직 백업하지 않았습니다."} · 학습한 유형 ${studied.filter((id) => id[0] === "k").length}개, 기출 ${studied.filter((id) => id[0] === "e").length}문항 · 풀이 ${store.log.length}회</p>
    <input type="file" id="file" accept="application/json,.json" hidden></div>`;
}
function exportFile() {
  store.backupAt = Date.now();
  save();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(store)], { type: "application/json" }));
  a.download = `상황판단연습-${new Date().toLocaleDateString("sv-SE")}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  if (!cur) route();
}
async function importFile(file) {
  let s;
  try {
    s = JSON.parse(await file.text());
    if (s?.app !== APP || !s.cards || typeof s.cards !== "object" || !Array.isArray(s.log)) throw new Error("상황판단 유형 연습의 백업 파일이 아닙니다.");
  } catch (e) {
    return alert("백업을 불러오지 못했습니다. " + e.message);
  }
  if (!confirm(`백업에는 학습한 카드 ${Object.keys(s.cards).length}개, 풀이 ${s.log.length}회가 있습니다.\n지금 이 브라우저의 기록(카드 ${Object.keys(store.cards).length}개, 풀이 ${store.log.length}회)을 이 백업으로 바꿀까요?`)) return;
  store = { app: APP, v: 1, cards: s.cards, log: s.log, salt: s.salt || store.salt, backupAt: s.backupAt || 0, cfg: { ...DEFAULTS, ...s.cfg } };
  undoStack = [];
  save();
  route();
}

/* ---------- 입력 ---------- */
const startStudy = () => (location.hash = "#/study");
function setKinds(list) {
  store.cfg.kinds = IDS.filter((id) => list.includes(id));
  save();
  home();
}
const actions = {
  start: startStudy,
  next: () => cur?.shown && Date.now() - cur.shownAt >= GUARD && advance(),
  more: () => {
    const { today, fresh } = todayStats(store.log, Date.now()), c = store.cfg, left = active().filter((x) => !store.cards[x.id]);
    const kind = Math.min(5, left.filter((x) => x.t === "kind").length);
    store.bonus = { day: today, kind: Math.max(0, fresh.kind - c.newKinds) + kind, exam: Math.max(0, fresh.exam - c.newExams) + (c.noExams ? 0 : 5 - kind) };
    save();
    startStudy();
  },
  all: () => setKinds(IDS),
  none: () => setKinds([]),
  undo,
  help: () => help.showModal(),
  export: exportFile,
  import: () => $("#file").click(),
  reset: () => {
    if (!confirm("학습 기록을 모두 지웁니다. 되돌릴 수 없습니다. 계속할까요?")) return;
    Object.assign(store, { cards: {}, log: [], salt: Math.random().toString(36).slice(2, 8), bonus: undefined });
    undoStack = [];
    save();
    route();
  },
};
app.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const { pick, cut: c, grade: g, act } = b.dataset;
  if (pick) answer(+pick);
  else if (c) cut(+c);
  else if (g) rate(+g);
  else if (act) actions[act]();
});
app.addEventListener("change", (e) => {
  const { name, value, checked, id } = e.target;
  if (id === "file") {
    if (e.target.files[0]) importFile(e.target.files[0]);
    e.target.value = "";
    return;
  }
  if (name === "kind") {
    const y = scrollY;
    setKinds(checked ? [...store.cfg.kinds, value] : store.cfg.kinds.filter((k) => k !== value));
    $(`input[value="${value}"]`).focus({ preventScroll: true });
    return scrollTo(0, y);
  }
  if (!e.target.closest("#cfg")) return;
  if (name === "newKinds" || name === "newExams") e.target.value = store.cfg[name] = Math.min(+e.target.max, Math.max(0, Math.round(+value) || 0));
  else if (name === "noExams") {
    store.cfg.noExams = checked;
    for (const el of document.querySelectorAll("#cfg [name=newExams], #cfg [name=examOrder]")) el.disabled = checked;
  } else store.cfg[name] = name === "retention" ? +value : value;
  save();
});

// e.code를 쓰므로 한글 입력 상태에서도 동작한다
const digit = (e) => +(e.code.match(/^(?:Digit|Numpad)([1-5])$/)?.[1] || 0) - 1;
addEventListener("keydown", (e) => {
  if (help.open || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
  const hit = (fn) => { e.preventDefault(); fn(); };
  if (e.target.matches("input:not([type=checkbox]), select")) return;
  if (e.key === "?") return hit(() => help.showModal());
  const go = (e.code === "Enter" || e.code === "NumpadEnter" || e.code === "Space") && !e.target.closest("button, a, summary");
  if (!cur) {
    const first = $(".primary");
    if (go && e.code !== "Space" && first) hit(() => first.click());
    else if (e.code === "KeyZ" && document.body.dataset.page === "done") hit(undo);
    else if (e.code === "Escape" && location.hash.length > 2) hit(() => (location.hash = "#/"));
    return;
  }
  if (e.code === "Escape") return hit(() => (location.hash = cur.back));
  if (e.code === "KeyZ" && cur.mode === "study") return hit(undo);
  const n = digit(e);
  if (!cur.shown) {
    if (n >= 0) hit(() => (e.shiftKey ? cut(n) : answer(n)));
  } else if (cur.mode === "study") {
    if (n >= 0 && n < 3 && !e.shiftKey) hit(() => rate(GRADES[n][0]));
    else if (go) hit(() => rate(preset()));
  } else if (go) hit(actions.next);
});

/* ---------- 시작 ---------- */
try {
  const r = await fetch("data/exam.json");
  if (!r.ok) throw new Error(`data/exam.json (${r.status})`);
  exams = await r.json();
  route();
} catch (e) {
  app.innerHTML = `<p class="loading">기출 자료를 불러오지 못했습니다. 연결을 확인하고 새로고침해 주세요.<br><small>${esc(e.message)}</small></p>`;
}
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js");
