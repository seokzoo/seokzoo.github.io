import { TYPES, AGAIN, GOOD, EASY, dayOf, dayOfDate, chosung, judge, grade, plan, streak, daysText } from "./core.js";
import { md, esc, inline } from "./md.js";

const APP = "psat_admlaw";
const KEY = "psat_admlaw.fsrs.v1"; // 학습 기록은 이 브라우저의 localStorage에만 저장된다
const DRAFT_KEY = "psat_admlaw.drafts.v1";
const TYPE_NAME = { ox: "OX", short: "주관식", essay: "서술형", real: "실전형" };
const GRADES = [[AGAIN, "어려움", "again"], [GOOD, "익숙함", "good"], [EASY, "쉬움", "easy"]];
const UNITS = ["01", "02", "03", "04", "05", "06", "07", "08"];
const DEFAULTS = { newPerDay: 30, retention: 0.9, order: "star", exam: "", types: TYPES, units: UNITS };
const STABLE = 21; // 안정성이 21일을 넘으면 '정착'으로 센다

const $ = (sel, el = document) => el.querySelector(sel);
const app = $("#app");
const help = $("#help");

let units = [], cards = [], exams = {};
let store = load();
let cur = null; // 지금 풀고 있는 문항
let undoStack = [];
let ticker = 0;
let drafts = new Map(); // 쓰던 답안. 새로고침해도 남도록 이 탭의 sessionStorage에도 둔다
try {
  drafts = new Map(JSON.parse(sessionStorage.getItem(DRAFT_KEY)) || []);
} catch {}

/* ---------- 저장 ---------- */
function load() {
  let s = null;
  try {
    s = JSON.parse(localStorage.getItem(KEY));
  } catch {}
  return { app: APP, v: 1, cards: s?.cards || {}, log: s?.log || [], backupAt: s?.backupAt || 0, bonus: s?.bonus, cfg: { ...DEFAULTS, ...s?.cfg } };
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch (e) {
    alert("학습 기록을 저장하지 못했습니다. 브라우저 저장 공간이나 사생활 보호 모드를 확인해 주세요.\n" + e.message);
  }
}
function setDraft(id, text) {
  if (text) drafts.set(id, text);
  else drafts.delete(id);
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify([...drafts]));
  } catch {}
}
addEventListener("storage", (e) => {
  if (e.key !== KEY) return;
  store = load();
  undoStack = [];
  if (!cur) route();
});

/* ---------- 집계 ---------- */
const active = () => cards.filter((c) => store.cfg.units.includes(c.unit) && store.cfg.types.includes(c.t));
function todayStats() {
  const today = dayOf(Date.now());
  const seen = new Set();
  let done = 0, fresh = 0;
  for (const [id, ts] of store.log) {
    const first = !seen.has(id);
    seen.add(id);
    if (dayOf(ts) !== today) continue;
    done++;
    if (first) fresh++;
  }
  return { today, done, fresh };
}
function currentPlan() {
  const { today, fresh } = todayStats();
  const bonus = store.bonus?.day === today ? store.bonus.n : 0; // '더 보기'로 오늘만 늘린 몫
  return plan(active(), store.cards, Date.now(), store.cfg.newPerDay + bonus - fresh, store.cfg.order);
}

/* ---------- 화면 전환 ---------- */
const routes = { "": home, study, exams: examPage, cards: cardPage, settings };
function route() {
  clearInterval(ticker);
  cur = null;
  const [name = "", arg] = location.hash.replace(/^#\/?/, "").split("/");
  document.body.dataset.page = name || "home";
  document.querySelectorAll(".site nav a").forEach((a) => {
    const target = a.getAttribute("href").replace(/^#\/?/, "");
    if (target === (name === "study" ? "" : name)) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  (routes[name] || home)(arg);
  scrollTo(0, 0);
}
addEventListener("hashchange", route);

/* ---------- 홈 ---------- */
function home() {
  const { counts } = currentPlan();
  const { today, done, fresh } = todayStats();
  const days = new Set(store.log.map((l) => dayOf(l[1])));
  const total = counts.again + counts.due + counts.fresh;
  const tomorrow = active().filter((c) => store.cards[c.id] && !store.cards[c.id].at && store.cards[c.id].due === today + 1).length;
  const left = store.cfg.exam ? dayOfDate(store.cfg.exam) - today : null;
  const run = streak(days, today);
  const stale = store.log.length >= 50 && Date.now() - store.backupAt > 14 * 86400000;
  const button = total ? `<button class="btn primary big" data-act="start">${done ? "이어서 학습" : "학습 시작"} <kbd>Enter</kbd></button>` : "";
  const empty = !active().length
    ? `<p class="note">선택한 단원과 유형에 해당하는 문항이 없습니다. 아래에서 하나 이상 골라 주세요.</p>`
    : total ? "" : `<p class="note"><strong>오늘 할 일을 마쳤습니다.</strong> 내일 복습할 문항은 ${tomorrow}개입니다.</p>${active().some((c) => !store.cards[c.id]) ? `<button class="btn" data-act="more">새 문항 10개 더 보기</button>` : ""}`;

  app.innerHTML = `
  <div class="home">
    <section class="today" aria-labelledby="today-title">
      <h1 id="today-title">오늘</h1>
      <dl class="counts">
        <div><dt>복습</dt><dd>${counts.due + counts.again}</dd></div>
        <div><dt>새 문항</dt><dd>${counts.fresh}</dd></div>
      </dl>
      ${button}${empty}
      <ul class="facts">
        ${left !== null && left >= 0 ? `<li>시험까지 <strong>${left ? `D-${left}` : "D-DAY"}</strong></li>` : ""}
        <li>오늘 <strong>${done}회</strong> 풀이, 새 문항 <strong>${fresh}개</strong></li>
        ${run ? `<li><strong>${run}일</strong> 연속 학습 중</li>` : ""}
        ${total && tomorrow ? `<li>내일 예정된 복습 ${tomorrow}개</li>` : ""}
      </ul>
      ${stale ? `<p class="note">기록은 이 브라우저에만 있습니다. ${store.backupAt ? "마지막 백업 후 2주가 지났습니다." : "아직 백업한 적이 없습니다."} <button class="link" data-act="export">백업 파일 저장</button></p>` : ""}
    </section>
    <section class="scope" aria-labelledby="scope-title">
      <h2 id="scope-title">학습 범위</h2>
      <fieldset class="types"><legend class="sr">유형</legend>
        ${TYPES.map((t) => `<label><input type="checkbox" name="type" value="${t}" ${store.cfg.types.includes(t) ? "checked" : ""}><span>${TYPE_NAME[t]} <small>${cards.filter((c) => c.t === t).length}</small></span></label>`).join("")}
      </fieldset>
      <p class="tools"><button class="link" data-act="all">전체 선택</button> <button class="link" data-act="none">전체 해제</button></p>
      <ul class="units">
        ${units.map((u) => {
          const seen = u.cards.filter((c) => store.cards[c.id]);
          const stable = seen.filter((c) => store.cards[c.id].s >= STABLE).length;
          const pct = (n) => ((n / u.cards.length) * 100).toFixed(1);
          return `<li><label><input type="checkbox" name="unit" value="${u.unit}" ${store.cfg.units.includes(u.unit) ? "checked" : ""}>
            <span class="name">${esc(u.title)}</span></label>
            <span class="num">${seen.length} / ${u.cards.length}</span>
            <span class="bar" role="img" aria-label="학습 ${seen.length}개, 정착 ${stable}개, 전체 ${u.cards.length}개"><i style="width:${pct(seen.length)}%"></i><b style="width:${pct(stable)}%"></b></span></li>`;
        }).join("")}
      </ul>
      <p class="legend"><i></i> 한 번 이상 학습 <b></b> 정착 (기억이 ${STABLE}일 넘게 유지)</p>
    </section>
  </div>`;
}

/* ---------- 학습 ---------- */
function study() {
  const { card, counts } = currentPlan();
  clearInterval(ticker);
  if (!card) {
    cur = null;
    const { done } = todayStats();
    app.innerHTML = `<div class="done"><h1>오늘 학습을 마쳤습니다</h1><p>오늘 ${done}회 풀었습니다. 다음 복습은 기억이 흐려질 무렵에 다시 나옵니다.</p>
      <p class="row"><a class="btn primary" href="#/">홈으로</a>${undoStack.length ? `<button class="btn" data-act="undo">직전 평가 취소 <kbd>Z</kbd></button>` : ""}</p></div>`;
    return;
  }
  cur = { card, shown: false, hint: false, started: Date.now() };
  app.innerHTML = `
  <div class="study">
    <div class="status">
      <a href="#/" class="link">끝내기</a>
      <span class="left"><span>다시 <b>${counts.again}</b></span><span>복습 <b>${counts.due}</b></span><span>새 문항 <b>${counts.fresh}</b></span></span>
      <span class="right">${undoStack.length ? `<button class="link" data-act="undo" title="직전 평가 취소 (Z)">되돌리기</button>` : ""}<button class="link" data-act="help">단축키</button></span>
    </div>
    <article class="card">
      ${metaLine(card)}
      ${questionHTML(card)}
      <div id="work">${workHTML(card)}</div>
      <div id="answer" tabindex="-1" aria-live="polite"></div>
    </article>
    <div class="rate" id="rate" hidden></div>
  </div>`;
  if (card.t === "short") $("#work input").focus({ preventScroll: true });
  if (card.t === "real") {
    const tick = () => {
      const s = Math.floor((Date.now() - cur.started) / 1000);
      const el = $("#timer");
      if (el) el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    };
    ticker = setInterval(tick, 1000);
  }
  scrollTo(0, 0);
}

// 주관식은 소주제 이름이 곧 정답일 수 있어 답을 낸 뒤에 보여준다
const metaLine = (c) => `<p class="meta"><span class="kind">${TYPE_NAME[c.t]}</span> ${esc(c.unitTitle)}<span id="topic">${c.t === "short" ? "" : ` › ${esc(c.top)}`}</span> <span class="stars" title="중요도 ${c.s}">${"★".repeat(c.s)}<span class="sr">중요도 ${c.s}</span></span>${c.extra ? ` <span class="extra" title="필기에 없어 표준 교과서 내용으로 보강한 문항">보강</span>` : ""}</p>`;

const lines = (s) => s.split("\n").map((l) => `<p>${inline(l)}</p>`).join("");
const passageHTML = (c) => `<div class="passage">${lines(c.p)}</div>${c.law ? `<details class="law"><summary>참조조문</summary><div>${lines(c.law)}</div></details>` : ""}`;
// 물음이 두 줄이면 앞줄은 소문항에만 딸린 사실관계다
const askHTML = (c, no = "") => c.q.split("\n").map((l, i, a) => `<p class="q">${i ? "" : esc(no)} ${inline(l)}${i === a.length - 1 ? ` <span class="pt">(${c.pt}점)</span>` : ""}</p>`).join("");
const examName = (c) => `제${c.exam.split("-")[1]}문${c.no ? ` ${c.no}` : ""}`;

function questionHTML(c) {
  if (c.t !== "real") return `<div class="q">${md(c.q)}</div>`;
  const src = c.exam ? `${c.exam.slice(0, 4)}년 5급 공채 2차 행정법 ${examName(c)}` : "예상문제";
  return `<div class="paper"><p class="src">${esc(src)}</p>${passageHTML(c)}${askHTML(c)}</div>`;
}

function workHTML(c) {
  if (c.t === "ox") return `<div class="ox"><button class="o" data-ox="1" aria-label="O 맞다">O</button><button class="x" data-ox="0" aria-label="X 틀리다">X</button></div>`;
  if (c.t === "short") {
    const many = c.b.length > 1;
    return `<form class="short" autocomplete="off">
      ${c.b.map((_, i) => `<div class="blank">${many ? `<span class="no">${i + 1}</span>` : ""}<input type="text" name="b${i}" aria-label="정답 ${many ? i + 1 : ""}" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="${i < c.b.length - 1 ? "next" : "done"}"><span class="hint" hidden></span></div>`).join("")}
      ${many && c.any ? `<p class="small">순서는 상관없습니다.</p>` : ""}
      <p class="row"><button type="button" class="btn" data-act="hint">초성 힌트 <kbd>/</kbd></button><button class="btn primary">제출 <kbd>Enter</kbd></button></p></form>`;
  }
  const guide = c.t === "real" ? `<span class="small">경과 <span id="timer">0:00</span> · 권장 ${Math.round(c.pt * 1.2)}분</span>` : "";
  return `<div class="write"><textarea rows="${c.t === "real" ? 10 : 6}" aria-label="내 답안" placeholder="목차를 써 보거나 머릿속으로 구성한 뒤 모범답안과 비교하세요.">${esc(drafts.get(c.id) || "")}</textarea>
    <p class="row">${guide}<button class="btn primary" data-act="reveal">모범답안 보기 <kbd>Space</kbd></button></p></div>`;
}

const pointsHTML = (c) => `<h3 class="label">채점 포인트</h3><ul class="points">${c.k.map((k) => `<li>${inline(k)}</li>`).join("")}</ul>`;
const modelHTML = (c) => `${pointsHTML(c)}<h3 class="label">모범답안</h3><div class="model">${md(c.a)}</div>`;
const explainHTML = (c) => (c.x ? `<div class="explain">${md(c.x)}</div>` : "");

function reveal(html) {
  if (!cur || cur.shown) return;
  cur.shown = true;
  clearInterval(ticker);
  const { card } = cur;
  $("#answer").innerHTML = html + explainHTML(card);
  $("#topic").textContent = ` › ${card.top}`;
  const now = Date.now(), st = store.cards[card.id];
  $("#rate").innerHTML = GRADES.map(([g, name, cls], i) => {
    const r = grade(card.id, card.t, st, g, now, store.cfg);
    return `<button class="${cls}" data-grade="${g}"><kbd>${i + 1}</kbd><b>${name}</b><small>${r.at ? "10분 뒤" : daysText(r.due - dayOf(now)) + " 뒤"}</small></button>`;
  }).join("");
  $("#rate").hidden = false;
  document.activeElement?.blur();
  $("#answer").focus({ preventScroll: true });
  if (card.t === "essay" || card.t === "real") ($("#work").firstChild ? $("#work") : $("#answer")).scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

function answerOX(v) {
  if (cur?.card.t !== "ox" || cur.shown) return;
  const ok = v === cur.card.a;
  app.querySelectorAll("[data-ox]").forEach((b) => {
    const mine = (b.dataset.ox === "1") === v;
    b.disabled = true;
    b.classList.toggle("picked", mine);
    b.classList.toggle("right", (b.dataset.ox === "1") === cur.card.a);
  });
  reveal(`<p class="verdict ${ok ? "ok" : "no"}">${ok ? "맞았습니다." : "틀렸습니다."} 정답은 <b>${cur.card.a ? "O" : "X"}</b>입니다.</p>`);
}

function answerShort() {
  const { card } = cur;
  const inputs = [...app.querySelectorAll(".short input")].map((i) => i.value.trim());
  const res = judge(card, inputs);
  const hit = res.filter((r) => r.ok).length;
  $("#work").innerHTML = "";
  reveal(`<p class="verdict ${hit === res.length ? "ok" : "no"}">${hit === res.length ? "맞았습니다." : res.length > 1 ? `${res.length}개 중 ${hit}개 맞았습니다.` : "틀렸습니다."}</p>
    <ul class="blanks">${res.map((r, i) => `<li class="${r.ok ? "ok" : "no"}"><span class="mark" aria-label="${r.ok ? "정답" : "오답"}">${r.ok ? "○" : "✕"}</span><span><strong>${esc(r.blank[0])}</strong>${r.blank.length > 1 ? ` <small>${r.blank.slice(1).map(esc).join(", ")}</small>` : ""}${r.ok ? "" : `<span class="mine">내 답: ${inputs[i] ? esc(inputs[i]) : "(빈칸)"}</span>`}</span></li>`).join("")}</ul>`);
}

function showHint() {
  if (cur?.card.t !== "short" || cur.shown || cur.hint) return;
  cur.hint = true;
  app.querySelectorAll(".short .hint").forEach((el, i) => {
    el.textContent = chosung(cur.card.b[i][0]);
    el.hidden = false;
  });
  $("[data-act=hint]").disabled = true;
}

function revealEssay() {
  const { card } = cur;
  const mine = $("#work textarea").value.trim();
  setDraft(card.id, mine);
  $("#work").innerHTML = mine ? `<h3 class="label">내 답안</h3><div class="mine-text">${esc(mine)}</div>` : "";
  reveal(modelHTML(card));
}

function rate(g) {
  if (!cur?.shown) return;
  const { card } = cur, now = Date.now(), prev = store.cards[card.id];
  undoStack.push([card.id, prev, drafts.get(card.id)]);
  store.cards[card.id] = grade(card.id, card.t, prev, g, now, store.cfg);
  store.log.push([card.id, now, g]);
  save();
  setDraft(card.id, "");
  study();
}

function undo() {
  const last = undoStack.pop();
  if (!last) return;
  const [id, prev, draft] = last;
  if (prev) store.cards[id] = prev;
  else delete store.cards[id];
  for (let i = store.log.length - 1; i >= 0; i--) if (store.log[i][0] === id) { store.log.splice(i, 1); break; }
  save();
  setDraft(id, draft);
  study();
}

/* ---------- 기출 ---------- */
function examPage(year) {
  const years = Object.keys(exams).sort().reverse();
  const y = years.includes(year) ? year : years[0];
  const answer = (n, k) => cards.find((c) => c.exam === `${y}-${n}-${k}`);
  app.innerHTML = `<div class="exams"><h1>기출문제</h1>
    <nav class="years" aria-label="연도">${years.map((v) => `<a href="#/exams/${v}" ${v === y ? 'aria-current="page"' : ""}>${v}</a>`).join("")}</nav>
    <p class="row between"><span class="small">5급 공채 2차 행정법 · 100점 · 120분</span><button class="btn" data-act="clock">120분 재기</button></p>
    ${exams[y].map((q) => `<section class="paper"><h2>제 ${q.n} 문. <span class="pt">(총 ${q.total}점)</span></h2>${passageHTML(q)}
      ${q.subs.map((s) => {
        const c = answer(q.n, s.n);
        return `<div class="sub">${askHTML(s, s.l)}${c ? `<details><summary>모범답안 보기</summary>${modelHTML(c)}${explainHTML(c)}</details>` : ""}</div>`;
      }).join("")}</section>`).join("")}
    <p class="small">모범답안은 학습용 예시이며 공식 채점기준이 아닙니다.</p></div>`;
}
function toggleClock(btn) {
  if (btn.dataset.end) {
    clearInterval(ticker);
    delete btn.dataset.end;
    btn.textContent = "120분 재기";
    return;
  }
  btn.dataset.end = Date.now() + 120 * 60000;
  const tick = () => {
    const s = Math.round((btn.dataset.end - Date.now()) / 1000), a = Math.abs(s);
    btn.textContent = `${s < 0 ? "초과 " : "남은 시간 "}${Math.floor(a / 60)}:${String(a % 60).padStart(2, "0")} · 멈추기`;
  };
  tick();
  ticker = setInterval(tick, 1000);
}

/* ---------- 문항 모아보기 ---------- */
const browse = { unit: "01", type: "", q: "" };
function cardPage(unit) {
  if (UNITS.includes(unit)) browse.unit = unit;
  app.innerHTML = `<div class="browse"><h1>문항 모아보기</h1>
    <form class="filters" onsubmit="return false">
      <label>단원 <select name="unit"><option value="">전체</option>${units.map((u) => `<option value="${u.unit}" ${u.unit === browse.unit ? "selected" : ""}>${esc(u.title)}</option>`).join("")}</select></label>
      <label>유형 <select name="type"><option value="">전체</option>${TYPES.map((t) => `<option value="${t}" ${t === browse.type ? "selected" : ""}>${TYPE_NAME[t]}</option>`).join("")}</select></label>
      <label class="grow">검색 <input type="search" name="q" value="${esc(browse.q)}" placeholder="쟁점, 판례, 조문"></label>
    </form><div id="list"></div></div>`;
  drawList();
}
function drawList() {
  const words = browse.q.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = cards.filter((c) => (!browse.unit || c.unit === browse.unit) && (!browse.type || c.t === browse.type) && words.every((w) => c.text.includes(w)));
  const MAX = 1000; // 단원 하나는 모두 보이게
  let sec = "", html = `<p class="small">${hit.length}개${hit.length > MAX ? ` 중 앞의 ${MAX}개` : ""}</p>`;
  const today = dayOf(Date.now());
  for (const c of hit.slice(0, MAX)) {
    if (c.unit + c.sec !== sec) {
      sec = c.unit + c.sec;
      html += `<h2>${browse.unit ? "" : `<small>${esc(c.unitTitle)}</small> `}${esc(c.sec)}</h2>`;
    }
    const st = store.cards[c.id];
    const when = !st ? "미학습" : st.due <= today ? "오늘 복습" : `${daysText(st.due - today)} 뒤`;
    const ans = c.t === "ox" ? `<p><strong>${c.a ? "O" : "X"}</strong></p>` : c.t === "short" ? `<p>${c.b.map((b) => `<strong>${esc(b[0])}</strong>`).join(", ")}</p>` : modelHTML(c);
    const src = c.exam ? `<b>[${c.exam.slice(0, 4)} 기출 ${esc(examName(c))}]</b> ` : "";
    html += `<details class="item"><summary><span class="kind">${TYPE_NAME[c.t]}</span><span class="t">${src}${inline(c.q)}</span><span class="when">${when}</span></summary>${c.t === "real" ? passageHTML(c) : ""}${ans}${explainHTML(c)}</details>`;
  }
  $("#list").innerHTML = html;
}

/* ---------- 설정 ---------- */
function settings() {
  const { cfg } = store;
  app.innerHTML = `<div class="settings"><h1>설정</h1>
    <form id="cfg" onsubmit="return false">
      <label><span>하루 새 문항 수<small>전체 ${cards.length}개를 하루 ${cfg.newPerDay || 1}개씩 보면 ${Math.ceil(cards.length / (cfg.newPerDay || 1))}일에 한 번 끝납니다.</small></span><input type="number" name="newPerDay" min="0" max="500" value="${cfg.newPerDay}"></label>
      <label><span>새 문항 순서<small>중요도순은 ★★★ 문항부터 전 단원을 훑습니다.</small></span><select name="order"><option value="star" ${cfg.order === "star" ? "selected" : ""}>중요도순</option><option value="unit" ${cfg.order === "unit" ? "selected" : ""}>단원순</option></select></label>
      <label><span>목표 기억률<small>높일수록 자주 복습합니다. 90%가 표준입니다.</small></span><select name="retention">${[0.8, 0.85, 0.9, 0.93, 0.95].map((r) => `<option value="${r}" ${r === cfg.retention ? "selected" : ""}>${Math.round(r * 100)}%</option>`).join("")}</select></label>
      <label><span>시험일<small>정해 두면 학습한 문항이 시험 전 마지막 주까지 한 번은 더 나옵니다. 2027년 5급(행정) 2차시험은 7월 13일~17일입니다.</small></span><input type="date" name="exam" value="${cfg.exam}"></label>
    </form>
    <h2>학습 기록</h2>
    <p>기록은 이 브라우저에만 저장됩니다. 다른 기기로 옮기거나 브라우저 데이터를 지우기 전에 백업 파일을 저장하세요.</p>
    <p class="row"><button class="btn" data-act="export">백업 파일 저장</button><button class="btn" data-act="import">백업 불러오기</button><button class="btn danger" data-act="reset">기록 모두 지우기</button></p>
    <p class="small">${store.backupAt ? `마지막 백업 ${new Date(store.backupAt).toLocaleDateString("ko-KR")}` : "아직 백업하지 않았습니다."} · 학습한 문항 ${Object.keys(store.cards).length}개 · 풀이 ${store.log.length}회</p>
    <input type="file" id="file" accept="application/json,.json" hidden></div>`;
}
function exportFile() {
  store.backupAt = Date.now();
  save();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(store)], { type: "application/json" }));
  a.download = `행정법복습-${new Date().toLocaleDateString("sv-SE")}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  if (!cur) route();
}
async function importFile(file) {
  let s;
  try {
    s = JSON.parse(await file.text());
    if (s?.app !== APP || typeof s.cards !== "object" || !Array.isArray(s.log)) throw new Error("행정법 복습의 백업 파일이 아닙니다.");
  } catch (e) {
    return alert("백업을 불러오지 못했습니다. " + e.message);
  }
  const n = Object.keys(s.cards).length;
  if (!confirm(`백업에는 문항 ${n}개, 풀이 ${s.log.length}회가 있습니다.\n지금 이 브라우저의 기록(문항 ${Object.keys(store.cards).length}개)을 이 백업으로 바꿀까요?`)) return;
  store = { app: APP, v: 1, cards: s.cards, log: s.log, backupAt: s.backupAt || 0, cfg: { ...DEFAULTS, ...s.cfg } };
  undoStack = [];
  save();
  route();
}

/* ---------- 입력 ---------- */
const startStudy = () => (location.hash = "#/study");
const actions = {
  start: startStudy,
  more: () => {
    const { today, fresh } = todayStats();
    store.bonus = { day: today, n: Math.max(0, fresh - store.cfg.newPerDay) + 10 };
    save();
    startStudy();
  },
  all: () => setUnits(UNITS),
  none: () => setUnits([]),
  hint: () => { showHint(); $(".short input").focus(); },
  reveal: revealEssay,
  undo,
  help: () => help.showModal(),
  export: exportFile,
  import: () => $("#file").click(),
  reset: () => {
    if (!confirm("학습 기록을 모두 지웁니다. 되돌릴 수 없습니다. 계속할까요?")) return;
    store.cards = {};
    store.log = [];
    undoStack = [];
    save();
    route();
  },
  clock: toggleClock,
};
function setUnits(list) {
  store.cfg.units = [...list];
  save();
  home();
}
app.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.ox) answerOX(b.dataset.ox === "1");
  else if (b.dataset.grade) rate(+b.dataset.grade);
  else if (b.dataset.act) actions[b.dataset.act](b);
});
app.addEventListener("submit", (e) => {
  if (!e.target.matches(".short")) return;
  e.preventDefault();
  const inputs = [...e.target.querySelectorAll("input")];
  const i = inputs.indexOf(document.activeElement);
  if (i >= 0 && i < inputs.length - 1) inputs[i + 1].focus();
  else answerShort();
});
app.addEventListener("change", (e) => {
  const { name, value, checked } = e.target;
  const box = e.target.type === "checkbox"; // '문항' 화면의 고르기 칸도 이름이 type, unit이다
  const pick = (all, list) => all.filter((v) => (v === value ? checked : list.includes(v)));
  if (name === "type" && box) store.cfg.types = pick(TYPES, store.cfg.types);
  else if (name === "unit" && box) store.cfg.units = pick(UNITS, store.cfg.units);
  else if (e.target.id === "file") {
    if (e.target.files[0]) importFile(e.target.files[0]);
    e.target.value = "";
    return;
  } else if (e.target.closest("#cfg")) {
    if (name === "newPerDay") store.cfg.newPerDay = Math.min(500, Math.max(0, Math.round(+value) || 0));
    else store.cfg[name] = name === "retention" ? +value : value;
  } else if (e.target.closest(".filters")) {
    browse[name] = value;
    return drawList();
  } else return;
  save();
  const sel = box ? `input[name="${name}"][value="${value}"]` : `[name="${name}"]`;
  const y = scrollY;
  document.body.dataset.page === "settings" ? settings() : home();
  $(sel)?.focus({ preventScroll: true });
  scrollTo(0, y);
});
app.addEventListener("input", (e) => {
  if (e.target.matches('.filters [name="q"]')) {
    browse.q = e.target.value;
    drawList();
  } else if (e.target.matches(".short input") && e.target.value.includes("/")) {
    // 한글 조합 중에는 keydown에서 막지 못한 '/'가 글자로 들어올 수 있다
    e.target.value = e.target.value.replaceAll("/", "");
    showHint();
  } else if (e.target.matches(".write textarea")) setDraft(cur.card.id, e.target.value);
});

addEventListener("keydown", (e) => {
  if (help.open || e.isComposing) return;
  const field = e.target.matches("input:not([type=checkbox]), textarea, select"); // 범위를 고른 뒤 바로 Enter로 시작할 수 있게 체크박스는 뺀다
  if (e.target.matches(".write textarea") && e.code === "Enter" && (e.metaKey || e.ctrlKey)) {
    e.preventDefault();
    return revealEssay();
  }
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
  const page = document.body.dataset.page;
  if (e.code === "Escape" && page === "study") {
    if (field) e.target.blur();
    else location.hash = "#/";
    return;
  }
  if (e.target.matches(".short input") && e.code === "Slash" && !e.shiftKey) {
    e.preventDefault();
    return showHint();
  }
  if (field) return;
  const hit = (fn) => { e.preventDefault(); fn(); };
  if (e.key === "?") return hit(() => help.showModal());
  const onControl = e.target.closest("button, a, summary");
  if (page === "home") {
    if (e.code === "Enter" && !onControl && $("[data-act=start]")) hit(startStudy);
    return;
  }
  if (page !== "study") return;
  // e.code를 쓰므로 한글 입력 상태에서도 동작한다
  if (e.code === "KeyZ") return hit(undo);
  if (!cur) return;
  if (e.code === "KeyL" && $(".law")) return hit(() => ($(".law").open = !$(".law").open));
  if (cur.shown) {
    const n = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 }[e.code];
    if (n !== undefined) hit(() => rate(GRADES[n][0]));
    return;
  }
  const { t } = cur.card;
  if (t === "ox") {
    if (e.code === "KeyO" || e.code === "ArrowLeft") hit(() => answerOX(true));
    else if (e.code === "KeyX" || e.code === "ArrowRight") hit(() => answerOX(false));
  } else if (t === "short") {
    if (e.code === "Slash") hit(actions.hint);
    else if (e.code === "Enter" && !onControl) hit(() => $(".short input").focus());
  } else if (e.code === "KeyE") hit(() => $(".write textarea").focus());
  else if (e.code === "Space" && !onControl) hit(revealEssay);
});

/* ---------- 시작 ---------- */
async function getJSON(path) {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`${path} (${r.status})`);
  return r.json();
}
try {
  [exams, ...units] = await Promise.all([getJSON("data/exams.json"), ...UNITS.map((u) => getJSON(`data/${u}.json`))]);
  for (const u of units) {
    const secs = [...new Set(u.cards.map((c) => c.sec))];
    for (const c of u.cards) {
      Object.assign(c, { unit: u.unit, unitTitle: u.title, secNo: secs.indexOf(c.sec) });
      if (c.exam) {
        const [y, n, k] = c.exam.split("-");
        const q = exams[y][n - 1], s = q.subs[k - 1];
        Object.assign(c, { p: q.p, law: q.law, no: s.l, q: s.q, pt: s.pt });
      }
      c.text = [c.q, c.p, c.t === "ox" ? "" : c.a, c.x, c.sec, c.top, ...(c.k || []), ...(c.b || []).flat()].join(" ").toLowerCase();
    }
  }
  cards = units.flatMap((u) => u.cards);
  route();
} catch (e) {
  app.innerHTML = `<p class="loading">문항을 불러오지 못했습니다. 연결을 확인하고 새로고침해 주세요.<br><small>${esc(e.message)}</small></p>`;
}
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js");
