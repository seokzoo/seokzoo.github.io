// 행정학 복습 — UI. Data: data/tree.json (knowledge tree), data/cards.json (authored cards).
// Review state lives in localStorage ("pubadm.v1"); Settings has export/import for backups.
import { Rating, State, createCard, schedule, preview, retrievability, formatInterval } from "./fsrs.js";
import {
  buildDeck, pathOf, matchKeywords, suggestFromRatio, suggestOx, suggestLocate, nextCard, studyDay, TYPE_LABEL, AUTHORED,
} from "./deck.js";

const KEY = "pubadm.v1";
const ALL_TYPES = ["recall", "essay", "ox", "outline", "locate"];
const DEFAULT_SETTINGS = { retention: 0.9, newPerDay: 20, maxIvl: 365, types: ALL_TYPES, excludedUnits: [], pathBefore: true };
const RATING_LABEL = { 1: "다시", 2: "어려움", 3: "알맞음", 4: "쉬움" };

const $app = document.getElementById("app");
let tree;
let deck;
let store;
const view = { current: null, undo: null, scope: null, openTree: new Set() };

// ---- storage --------------------------------------------------------------------------------------
function freshStore() {
  return { v: 1, cards: {}, log: [], settings: { ...DEFAULT_SETTINGS }, day: { date: "", newDone: 0, buried: [] } };
}
function loadStore() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s?.v === 1) return { ...freshStore(), ...s, settings: { ...DEFAULT_SETTINGS, ...s.settings } };
  } catch {}
  return freshStore();
}
function save() {
  localStorage.setItem(KEY, JSON.stringify(store));
}
function today() {
  const d = studyDay(Date.now());
  if (store.day.date !== d) store.day = { date: d, newDone: 0, buried: [] };
  return store.day;
}
const fsrsOpts = () => ({ retention: store.settings.retention, maxIvl: store.settings.maxIvl });
const units = () => deck.nodes.get(deck.root).children.map((id) => deck.nodes.get(id));

function queueOpts(scope) {
  const s = store.settings;
  const day = today();
  return {
    scope,
    types: new Set(s.types),
    units: new Set(units().filter((u) => !s.excludedUnits.includes(u.id)).map((u) => u.id)),
    newLeft: s.newPerDay - day.newDone,
    buried: new Set(day.buried),
  };
}

// ---- helpers --------------------------------------------------------------------------------------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const rich = (s) => esc(s).replace(/\*\*([\s\S]+?)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>");
const pct = (x) => `${Math.round(x * 100)}%`;
const nodeName = (n) => (n.level === 1 ? `${n.no}. ${n.title}` : n.title);
/** The node's full first line when it says more than its title (e.g. "가외성: 여분의 …"). */
function extraText(n) {
  if (!n.text) return "";
  const plain = n.text.replace(/\*\*/g, "").trim();
  const rest = plain.replace(n.title.replace("…", ""), "").replace(/^[\s\d.()\-*⭐:]+/u, "").trim();
  return rest.length > 2 ? n.text : "";
}

function crumbs(path, { link = true, upTo = Infinity } = {}) {
  return path
    .filter((n) => n.level <= upTo)
    .map((n) => (link ? `<a href="#/node/${n.id}">${esc(nodeName(n))}</a>` : `<span>${esc(nodeName(n))}</span>`))
    .join('<span class="sep">›</span>');
}

function bodyHtml(items) {
  return items
    .map((it) => {
      const pad = `style="--d:${it.d}"`;
      if (it.table) {
        const rows = it.table.map((r, i) => `<tr>${r.map((c) => (i === 0 ? `<th>${rich(c)}</th>` : `<td>${rich(c)}</td>`)).join("")}</tr>`).join("");
        return `<div class="b-table" ${pad}><table>${rows}</table></div>`;
      }
      if (it.img) {
        const img = typeof it.img === "string" ? `<img loading="lazy" referrerpolicy="no-referrer" src="${esc(it.img)}" alt="노트 이미지">` : "";
        return `<figure class="b-img" ${pad}>${img}${it.t ? `<figcaption>${rich(it.t)}</figcaption>` : ""}</figure>`;
      }
      return `<p class="b-line${it.q ? " quote" : ""}" ${pad}>${rich(it.t)}</p>`;
    })
    .join("");
}

/** Per-node aggregates over the subtree: card counts, seen, due, mean retrievability. */
function aggregates() {
  const now = Date.now();
  const agg = new Map();
  const get = (id) => agg.get(id) ?? agg.set(id, { total: 0, authored: 0, seen: 0, due: 0, rSum: 0 }).get(id);
  for (const c of deck.cards) {
    const st = store.cards[c.id];
    const seen = st && st.state !== State.New;
    const r = seen ? retrievability(st, now) : 0;
    const due = seen && st.due <= now;
    for (let n = deck.nodes.get(c.node); n; n = deck.nodes.get(n.parent)) {
      const a = get(n.id);
      a.total++;
      if (c.type === "recall" || c.type === "ox" || c.type === "essay") a.authored++;
      if (seen) {
        a.seen++;
        a.rSum += r;
      }
      if (due) a.due++;
    }
  }
  return agg;
}
const meanR = (a) => (a && a.seen ? a.rSum / a.seen : null);
function rClass(r) {
  if (r == null) return "r-none";
  if (r >= 0.9) return "r-hi";
  if (r >= 0.75) return "r-mid";
  return "r-lo";
}

// ---- views ----------------------------------------------------------------------------------------
function renderHome() {
  const { counts } = nextCard(deck, store.cards, Date.now(), queueOpts(null));
  const agg = aggregates();
  const unitRows = units()
    .map((u) => {
      const a = agg.get(u.id) ?? { total: 0, seen: 0, authored: 0 };
      const r = meanR(a);
      return `<li class="unit">
        <a class="u-title" href="#/node/${u.id}">${esc(nodeName(u))}${u.supplementary ? ' <span class="tag">보조</span>' : ""}</a>
        <div class="u-meta">
          <span>카드 ${a.total}장${a.authored ? ` · 서술/OX ${a.authored}` : ' · <em>목차·위치 카드만</em>'}</span>
          <span>학습 ${a.seen}/${a.total}</span>
          <span class="dot ${rClass(r)}"></span><span>${r == null ? "기억률 –" : `기억률 ${pct(r)}`}</span>
        </div>
        <div class="bar"><i style="width:${a.total ? (a.seen / a.total) * 100 : 0}%"></i></div>
        <a class="u-study" href="#/study/${u.id}">이 단원 학습</a>
      </li>`;
    })
    .join("");
  $app.innerHTML = `
    <section class="today">
      <div class="stat"><b>${counts.review}</b><span>복습</span></div>
      <div class="stat"><b>${counts.learning}</b><span>학습 중</span></div>
      <div class="stat"><b>${counts.fresh}</b><span>새 카드</span></div>
      <a class="btn primary big" href="#/study">학습 시작</a>
    </section>
    <h2>단원</h2>
    <ul class="units">${unitRows}</ul>
    <p class="foot">원문: <a href="${esc(tree.source)}" target="_blank" rel="noopener">행정학 단권화 (Notion)</a> · 동기화 ${new Date(tree.fetchedAt).toLocaleDateString("ko-KR")}</p>`;
}

function renderTree() {
  const agg = aggregates();
  const q = (view.treeQuery ?? "").trim();
  let inner;
  if (q) {
    const hits = [];
    for (const n of deck.nodes.values()) {
      if (n.level === 0) continue;
      const hay = `${n.title}\n${n.text ?? ""}\n${n.body.map((b) => b.t ?? "").join("\n")}`;
      if (hay.includes(q)) hits.push(n);
      if (hits.length >= 200) break;
    }
    inner = hits.length
      ? `<ul class="hits">${hits.map((n) => `<li><a href="#/node/${n.id}">${esc(n.label)} ${esc(n.title)}</a><div class="crumbs small">${crumbs(pathOf(deck, n.id).slice(0, -1), { link: false })}</div></li>`).join("")}</ul>`
      : `<p class="empty">“${esc(q)}”가 들어간 항목이 없습니다.</p>`;
  } else {
    const row = (id) => {
      const n = deck.nodes.get(id);
      const a = agg.get(id);
      const r = meanR(a);
      const head = `<span class="dot ${rClass(r)}" title="${r == null ? "아직 학습 전" : `평균 기억률 ${pct(r)}`}"></span><span class="lbl">${esc(n.label)}</span> <a href="#/node/${id}">${esc(n.title)}</a>${a?.due ? `<span class="due">${a.due}</span>` : ""}`;
      if (!n.children.length) return `<li class="leaf">${head}</li>`;
      const open = view.openTree.has(id) ? " open" : "";
      return `<li><details data-id="${id}"${open}><summary>${head}</summary><ul>${n.children.map(row).join("")}</ul></details></li>`;
    };
    inner = `<ul class="tree">${deck.nodes.get(deck.root).children.map(row).join("")}</ul>`;
  }
  $app.innerHTML = `
    <div class="tree-head">
      <input type="search" id="tq" placeholder="개념·학자·사례 검색 (예: 가외성, Rawls)" value="${esc(q)}">
      <div class="legend"><span class="dot r-hi"></span>90%+ <span class="dot r-mid"></span>75–90% <span class="dot r-lo"></span>75% 미만 <span class="dot r-none"></span>미학습</div>
      <div class="tree-tools"><button class="btn" data-expand="2">장까지 펼치기</button><button class="btn" data-expand="3">절까지</button><button class="btn" data-expand="0">모두 접기</button></div>
    </div>
    ${inner}`;
  const input = document.getElementById("tq");
  input.addEventListener("input", () => {
    view.treeQuery = input.value;
    clearTimeout(view.tqTimer);
    view.tqTimer = setTimeout(() => {
      renderTree();
      const i = document.getElementById("tq");
      i.focus();
      i.setSelectionRange(i.value.length, i.value.length);
    }, 200);
  });
  $app.querySelectorAll("details").forEach((d) =>
    d.addEventListener("toggle", () => (d.open ? view.openTree.add(d.dataset.id) : view.openTree.delete(d.dataset.id))),
  );
  $app.querySelectorAll("[data-expand]").forEach((b) =>
    b.addEventListener("click", () => {
      const lvl = Number(b.dataset.expand);
      view.openTree = new Set([...deck.nodes.values()].filter((n) => n.level >= 1 && n.level < lvl && n.children.length).map((n) => n.id));
      renderTree();
    }),
  );
}

function cardStatus(c) {
  const st = store.cards[c.id];
  if (!st || st.state === State.New) return '<span class="st new">새 카드</span>';
  if (st.state !== State.Review) return '<span class="st learn">학습 중</span>';
  const r = retrievability(st, Date.now());
  return `<span class="st">다음 ${new Date(st.due).toLocaleDateString("ko-KR")} · 기억률 ${pct(r)}</span>`;
}

function renderNode(id) {
  const n = deck.nodes.get(id);
  if (!n || n.level === 0) return renderTree();
  const path = pathOf(deck, id);
  const cards = deck.cardsByNode.get(id) ?? [];
  const kids = n.children.map((c) => deck.nodes.get(c));
  const lead = extraText(n) ? `<p class="lead">${rich(n.text)}</p>` : "";
  $app.innerHTML = `
    <div class="crumbs">${crumbs(path.slice(0, -1))}</div>
    <h1><span class="lbl">${esc(n.label)}</span> ${esc(nodeName(n))}</h1>
    ${lead}
    <div class="actions"><a class="btn primary" href="#/study/${id}">이 범위 학습</a>${n.parent && n.parent !== deck.root ? `<a class="btn" href="#/node/${n.parent}">상위로</a>` : `<a class="btn" href="#/tree">트리</a>`}</div>
    ${n.body.length ? `<section class="body">${bodyHtml(n.body)}</section>` : ""}
    ${kids.length ? `<h2>하위 항목</h2><ol class="kids">${kids.map((k) => `<li><a href="#/node/${k.id}">${esc(k.title)}</a>${k.children.length ? ` <span class="muted">(${k.children.length})</span>` : ""}</li>`).join("")}</ol>` : ""}
    ${cards.length ? `<h2>이 항목의 카드</h2><ul class="cards">${cards.map((c) => `<li><span class="type t-${c.type}">${TYPE_LABEL[c.type]}</span> ${esc(c.prompt ?? (c.type === "locate" ? "이 내용은 어디에 속할까?" : ""))} ${cardStatus(c)}</li>`).join("")}</ul>` : ""}`;
}

// ---- study ----------------------------------------------------------------------------------------
function startCard(card) {
  view.current = { card, phase: "ask", typed: "", checks: [], ox: null, unsure: false, locate: { step: 0, mistakes: [], picks: [] } };
}

function renderStudy(scope = view.scope) {
  view.scope = scope;
  const now = Date.now();
  const opts = queueOpts(scope);
  const { card, counts, nextLearning } = nextCard(deck, store.cards, now, opts);
  if (!view.current || view.current.scopeKey !== scope) {
    view.current = null;
    if (card) {
      startCard(card);
      view.current.scopeKey = scope;
    }
  }
  const scopeNode = scope ? deck.nodes.get(scope) : null;
  const head = `<div class="study-head">
      <div class="scope">${scopeNode ? crumbs(pathOf(deck, scope)) : "전체 범위"}</div>
      <div class="counts"><span class="c-new">새 ${counts.fresh}</span><span class="c-learn">학습 ${counts.learning}</span><span class="c-rev">복습 ${counts.review}</span>${view.undo ? '<button class="link" id="undo">되돌리기</button>' : ""}</div>
    </div>`;
  if (!view.current) {
    const more = nextLearning ? `<p>학습 중인 카드가 ${new Date(nextLearning).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}에 다시 나옵니다.</p>` : "";
    const newCap = opts.newLeft <= 0 ? `<p class="muted">오늘의 새 카드 한도(${store.settings.newPerDay}장)를 다 썼습니다. 설정에서 바꿀 수 있습니다.</p>` : "";
    $app.innerHTML = `${head}<section class="done"><h2>지금 볼 카드가 없습니다</h2>${more}${newCap}<a class="btn" href="#/">홈으로</a> <a class="btn" href="#/tree">트리 보기</a></section>`;
    bindUndo();
    return;
  }
  $app.innerHTML = `${head}<section class="card" id="card"></section>`;
  bindUndo();
  drawCard();
}

function bindUndo() {
  document.getElementById("undo")?.addEventListener("click", () => {
    const u = view.undo;
    if (!u) return;
    if (u.prev) store.cards[u.id] = u.prev;
    else delete store.cards[u.id];
    store.day = u.day;
    store.log.pop();
    save();
    view.undo = null;
    startCard(deck.byId.get(u.id));
    view.current.scopeKey = view.scope;
    renderStudy();
  });
}

function suggested() {
  const v = view.current;
  const c = v.card;
  if (c.type === "ox") return suggestOx(v.ox === c.answer, v.unsure);
  if (c.type === "locate") return suggestLocate(v.locate.mistakes, pathOf(deck, c.node).length - 1);
  const n = c.keywords.length;
  return suggestFromRatio(n ? v.checks.filter(Boolean).length / n : 0);
}

function rateArea() {
  const c = view.current.card;
  const now = Date.now();
  const p = preview(store.cards[c.id] ?? createCard(), now, fsrsOpts());
  const sug = suggested();
  return `<div class="rate">${[1, 2, 3, 4]
    .map((g) => `<button class="r r${g}${g === sug ? " sugg" : ""}" data-rate="${g}"><b>${RATING_LABEL[g]}</b><span>${formatInterval(p[g].due - now)}</span></button>`)
    .join("")}</div><p class="hint">Enter = 추천(${RATING_LABEL[sug]}) · 숫자 1–4로 직접 선택</p>`;
}

function drawCard() {
  const v = view.current;
  const c = v.card;
  const el = document.getElementById("card");
  const path = pathOf(deck, c.node);
  const node = deck.nodes.get(c.node);
  const answered = v.phase === "answer";
  const ctx = c.type === "locate" ? "" : store.settings.pathBefore || answered ? `<div class="crumbs small">${crumbs(path, { link: answered, upTo: answered ? Infinity : 2 })}</div>` : "";
  const badge = `<div class="badges"><span class="type t-${c.type}">${TYPE_LABEL[c.type]}</span>${c.kind && c.kind !== TYPE_LABEL[c.type] ? `<span class="kind">${esc(c.kind)}</span>` : ""}${store.cards[c.id]?.lapses ? `<span class="kind warn">${store.cards[c.id].lapses}회 망각</span>` : ""}</div>`;
  let html = `${ctx}${badge}`;

  if (c.type === "ox") {
    html += `<p class="prompt">${rich(c.prompt)}</p>`;
    if (!answered) {
      html += `<div class="ox"><button class="btn ox-o" data-ox="1">O</button><button class="btn ox-x" data-ox="0">X</button></div>
        <label class="unsure"><input type="checkbox" id="unsure" ${v.unsure ? "checked" : ""}> 헷갈렸음 (맞혀도 ‘어려움’으로)</label>`;
    } else {
      const ok = v.ox === c.answer;
      html += `<div class="verdict ${ok ? "ok" : "bad"}">${ok ? "정답" : "오답"} · 정답은 ${c.answer ? "O" : "X"}</div><p class="explain">${rich(c.explain ?? "")}</p>`;
    }
  } else if (c.type === "locate") {
    const anc = path.slice(0, -1);
    const lines = node.body.filter((b) => b.t && !b.table).slice(0, 4);
    html += `<p class="prompt">이 내용은 어느 단원·장에 속할까요?</p>
      <div class="snippet"><b>${esc(node.title)}</b>${extraText(node) ? `<p>${rich(node.text)}</p>` : ""}${lines.map((b) => `<p class="muted">· ${rich(b.t)}</p>`).join("")}</div>`;
    html += `<ol class="steps">${v.locate.picks
      .map((pk, i) => {
        const chosen = deck.nodes.get(pk.chosen);
        const right = deck.nodes.get(pk.correct);
        return `<li class="${pk.chosen === pk.correct ? "ok" : "bad"}">${pk.chosen === pk.correct ? "✓" : "✗"} ${esc(nodeName(chosen))}${pk.chosen === pk.correct ? "" : ` → 정답: ${esc(nodeName(right))}`}</li>`;
      })
      .join("")}</ol>`;
    if (!answered) {
      const step = v.locate.step;
      const options = step === 0 ? units() : deck.nodes.get(anc[step - 1].id).children.map((id) => deck.nodes.get(id));
      html += `<p class="muted">${step === 0 ? "단원을 고르세요" : "장을 고르세요"}</p><div class="choices">${options.map((o, i) => `<button class="choice" data-pick="${o.id}"><kbd>${i + 1}</kbd>${esc(nodeName(o))}</button>`).join("")}</div>`;
    }
  } else {
    html += `<p class="prompt">${rich(c.prompt)}</p>`;
    if (!answered) {
      html += `<textarea id="typed" rows="${c.type === "essay" ? 9 : 5}" placeholder="${c.type === "essay" ? "목차를 써 보세요 (선택)" : "떠올린 내용을 써 보세요 (선택) — 쓴 만큼 키워드가 자동 체크됩니다"}">${esc(v.typed)}</textarea>
        <button class="btn primary" id="reveal">정답 보기 <kbd>Space</kbd></button>`;
    } else {
      if (c.type !== "outline") html += `<div class="answer">${rich(c.answer)}</div>`;
      if (v.typed.trim()) html += `<details class="mine"><summary>내가 쓴 답</summary><p>${rich(v.typed)}</p></details>`;
      html += `<p class="muted">${c.type === "outline" ? "하위 항목 중 떠올린 것을 체크하세요" : "답에 들어간(떠올린) 키워드를 체크하세요"}</p>
        <ul class="checks">${c.keywords.map((k, i) => `<li><label><input type="checkbox" data-check="${i}" ${v.checks[i] ? "checked" : ""}> ${c.type === "outline" ? `<span class="num">${i + 1 + (c.part ? (c.part[0] - 1) * 6 : 0)}</span>` : ""}${esc(k)}</label></li>`).join("")}</ul>`;
    }
  }

  if (answered) {
    if (c.type === "locate") html += `<div class="crumbs">${crumbs(path)}</div>`;
    html += `<details class="source"><summary>원문 노트 보기</summary>${extraText(node) ? `<p class="lead">${rich(node.text)}</p>` : ""}${bodyHtml(node.body)}<a href="#/node/${node.id}">이 항목 페이지로 →</a></details>`;
    html += `<div id="rate">${rateArea()}</div>`;
  }
  el.innerHTML = html;
  bindCard();
}

function bindCard() {
  const v = view.current;
  const c = v.card;
  const reveal = () => {
    const t = document.getElementById("typed");
    v.typed = t ? t.value : v.typed;
    v.checks = matchKeywords(v.typed, c.keywords);
    v.phase = "answer";
    drawCard();
  };
  document.getElementById("reveal")?.addEventListener("click", reveal);
  const typed = document.getElementById("typed");
  if (typed) {
    typed.addEventListener("input", () => (v.typed = typed.value));
    typed.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        reveal();
      }
    });
  }
  document.getElementById("unsure")?.addEventListener("change", (e) => (v.unsure = e.target.checked));
  document.querySelectorAll("[data-ox]").forEach((b) =>
    b.addEventListener("click", () => {
      v.ox = b.dataset.ox === "1";
      v.phase = "answer";
      drawCard();
    }),
  );
  document.querySelectorAll("[data-pick]").forEach((b) => b.addEventListener("click", () => pick(b.dataset.pick)));
  document.querySelectorAll("[data-check]").forEach((b) =>
    b.addEventListener("change", () => {
      v.checks[Number(b.dataset.check)] = b.checked;
      document.getElementById("rate").innerHTML = rateArea();
      bindRate();
    }),
  );
  bindRate();
  view.reveal = reveal;
}

function bindRate() {
  document.querySelectorAll("[data-rate]").forEach((b) => b.addEventListener("click", () => rate(Number(b.dataset.rate))));
}

function pick(id) {
  const v = view.current;
  const anc = pathOf(deck, v.card.node).slice(0, -1);
  const correct = anc[v.locate.step].id;
  v.locate.picks.push({ chosen: id, correct });
  if (id !== correct) v.locate.mistakes.push(v.locate.step);
  v.locate.step++;
  if (v.locate.step >= anc.length) v.phase = "answer";
  drawCard();
}

function rate(g) {
  const v = view.current;
  if (!v || v.phase !== "answer") return;
  const c = v.card;
  const now = Date.now();
  const prev = store.cards[c.id] ?? null;
  const before = prev ?? createCard();
  const day = today();
  view.undo = { id: c.id, prev, day: JSON.parse(JSON.stringify(day)) };
  store.cards[c.id] = schedule(before, g, now, fsrsOpts());
  if (before.state === State.New) day.newDone++;
  if (AUTHORED.has(c.type) && !day.buried.includes(c.node)) day.buried.push(c.node);
  // Review log (card, rating, time, previous state, hours since last review) for later tuning.
  store.log.push([c.id, g, now, before.state, before.last ? Math.round((now - before.last) / 36e5) : -1]);
  if (store.log.length > 30000) store.log.splice(0, store.log.length - 30000);
  save();
  view.current = null;
  renderStudy();
}

document.addEventListener("keydown", (e) => {
  if (!location.hash.startsWith("#/study") || !view.current) return;
  const v = view.current;
  const inText = e.target.tagName === "TEXTAREA" || e.target.tagName === "INPUT";
  if (inText) return;
  if (v.phase === "ask") {
    if (v.card.type === "ox") {
      if (e.key === "o" || e.key === "O" || e.key === "ArrowLeft") document.querySelector('[data-ox="1"]')?.click();
      if (e.key === "x" || e.key === "X" || e.key === "ArrowRight") document.querySelector('[data-ox="0"]')?.click();
    } else if (v.card.type === "locate") {
      const btns = document.querySelectorAll("[data-pick]");
      const i = Number(e.key) - 1;
      if (i >= 0 && i < btns.length && i < 9) btns[i].click();
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      view.reveal?.();
    }
    return;
  }
  if (["1", "2", "3", "4"].includes(e.key)) rate(Number(e.key));
  if (e.key === "Enter") {
    e.preventDefault();
    rate(suggested());
  }
});

// ---- settings -------------------------------------------------------------------------------------
function renderSettings() {
  const s = store.settings;
  const seen = Object.values(store.cards).filter((c) => c.state !== State.New).length;
  $app.innerHTML = `
    <h1>설정</h1>
    <form class="settings" id="sf">
      <label>목표 기억률 <output id="ro">${pct(s.retention)}</output>
        <input type="range" name="retention" min="0.8" max="0.97" step="0.01" value="${s.retention}">
        <small>높일수록 복습이 잦아집니다. 시험이 가까우면 0.92–0.95를 권합니다.</small></label>
      <label>하루 새 카드 <input type="number" name="newPerDay" min="0" max="300" value="${s.newPerDay}"></label>
      <label>최대 복습 간격(일) <input type="number" name="maxIvl" min="7" max="3650" value="${s.maxIvl}">
        <small>시험까지 남은 기간보다 짧게 두면 시험 전에 한 번은 다시 봅니다.</small></label>
      <fieldset><legend>카드 유형</legend>${ALL_TYPES.map((t) => `<label class="inline"><input type="checkbox" name="type" value="${t}" ${s.types.includes(t) ? "checked" : ""}> ${TYPE_LABEL[t]}</label>`).join("")}</fieldset>
      <fieldset><legend>학습 단원</legend>${units().map((u) => `<label class="inline"><input type="checkbox" name="unit" value="${u.id}" ${s.excludedUnits.includes(u.id) ? "" : "checked"}> ${esc(nodeName(u))}</label>`).join("")}</fieldset>
      <label class="inline"><input type="checkbox" name="pathBefore" ${s.pathBefore ? "checked" : ""}> 문제를 풀기 전에 단원·장 위치 보여주기</label>
    </form>
    <h2>백업</h2>
    <p class="muted">학습 기록은 이 브라우저에만 저장됩니다(카드 ${seen}장 학습, 기록 ${store.log.length}건). 기기를 옮길 때 내보내기/가져오기를 쓰세요.</p>
    <div class="actions"><button class="btn" id="exp">내보내기</button><label class="btn">가져오기<input type="file" id="imp" accept="application/json" hidden></label><button class="btn danger" id="reset">기록 초기화</button></div>
    <p class="foot">FSRS-5 · 트리 ${deck.nodes.size - 1}개 항목 · 카드 ${deck.cards.length}장 · 빌드 ${new Date(tree.builtAt).toLocaleString("ko-KR")}</p>`;
  const f = document.getElementById("sf");
  f.addEventListener("input", () => {
    const fd = new FormData(f);
    s.retention = Number(fd.get("retention"));
    s.newPerDay = Math.max(0, Number(fd.get("newPerDay")) || 0);
    s.maxIvl = Math.max(7, Number(fd.get("maxIvl")) || 365);
    const types = fd.getAll("type");
    s.types = types.length ? types : s.types;
    const on = new Set(fd.getAll("unit"));
    s.excludedUnits = units().filter((u) => !on.has(u.id)).map((u) => u.id);
    s.pathBefore = fd.get("pathBefore") === "on";
    document.getElementById("ro").textContent = pct(s.retention);
    save();
  });
  document.getElementById("exp").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(store)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `pubadm-backup-${studyDay(Date.now())}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  });
  document.getElementById("imp").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (data?.v !== 1 || typeof data.cards !== "object") throw new Error("형식이 맞지 않습니다");
      if (!confirm(`백업의 카드 ${Object.keys(data.cards).length}장 기록으로 현재 기록을 덮어씁니다. 계속할까요?`)) return;
      store = { ...freshStore(), ...data, settings: { ...DEFAULT_SETTINGS, ...data.settings } };
      save();
      renderSettings();
    } catch (err) {
      alert(`가져오기 실패: ${err.message}`);
    }
  });
  document.getElementById("reset").addEventListener("click", () => {
    if (!confirm("모든 학습 기록을 지웁니다. 되돌릴 수 없습니다. 계속할까요?")) return;
    store = { ...freshStore(), settings: store.settings };
    save();
    renderSettings();
  });
}

// ---- router ---------------------------------------------------------------------------------------
function route() {
  const [, page = "", arg] = location.hash.split("/");
  document.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("on", a.dataset.nav === (page || "home") || (page === "node" && a.dataset.nav === "tree")));
  if (page !== "study") view.current = null;
  if (page === "tree") renderTree();
  else if (page === "node") renderNode(arg);
  else if (page === "study") renderStudy(arg && deck.nodes.has(arg) ? arg : null);
  else if (page === "settings") renderSettings();
  else renderHome();
  window.scrollTo(0, 0);
}

async function init() {
  const [t, cards] = await Promise.all([fetch("data/tree.json").then((r) => r.json()), fetch("data/cards.json").then((r) => r.json())]);
  tree = t;
  deck = buildDeck(tree, cards);
  store = loadStore();
  window.addEventListener("hashchange", route);
  route();
}

init().catch((err) => {
  $app.innerHTML = `<p class="error">데이터를 불러오지 못했습니다: ${esc(err.message)}</p>`;
});
