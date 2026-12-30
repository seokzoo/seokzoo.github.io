import { parseChapter, sectionText, esc } from "./parse.js";
import { mountGuide } from "./guides.js";
import { GUIDES } from "./guide-data.js";

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const app = $("#app");
const NUM = "①②③④⑤⑥⑦⑧⑨";
const TITLE = document.title;
const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
let installer = null;
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installer = e;
  if (chapters && $(".home")) home();
});

/* ---------- 기록: 읽던 자리, 읽은 절, 글자 크기, 화면 밝기 ---------- */
// at: 단원 id → { s: 절 id, b: 절 안의 몇 번째 토막, f: 그 토막의 어디까지(0~1) }
// 화면 높이가 아니라 토막으로 적으므로 글자 크기나 기기 폭이 달라져도 같은 문장으로 돌아온다.
const KEY = "learn_constitution.v1";
const store = { last: null, at: {}, read: {}, size: 0, theme: null };
try {
  Object.assign(store, JSON.parse(localStorage.getItem(KEY)) ?? {});
} catch {}
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {}
};
const TOP = 24; // 읽는 줄: 화면 위에서 이만큼 아래
const placeNow = () => {
  const sec = $$(".sec").findLast((el) => el.getBoundingClientRect().top <= TOP + 1);
  if (!sec) return null; // 단원 제목이 보이는 맨 위
  const kids = [...sec.children];
  const b = Math.max(0, kids.findIndex((el) => el.getBoundingClientRect().bottom > TOP + 1));
  const r = kids[b].getBoundingClientRect();
  return { s: sec.dataset.sec, b, f: Math.round(Math.max(0, Math.min(1, (TOP - r.top) / (r.height || 1))) * 1000) / 1000 };
};
const goPlace = (p) => {
  const sec = p && document.getElementById(`s-${p.s}`);
  if (!sec) return false;
  const r = (sec.children[p.b] ?? sec).getBoundingClientRect();
  scrollTo(0, scrollY + r.top + r.height * p.f - TOP);
  return true;
};
const lastPlace = () => {
  const ch = store.last && chapters.find((c) => c.id === store.last);
  if (!ch) return null;
  const p = store.at[ch.id];
  return { ch, p, sec: (p && secOf.get(p.s)?.sec) ?? ch.sections[0] };
};
const applySize = () => document.documentElement.style.setProperty("--size", store.size);
applySize();

/* ---------- 자료 ---------- */
let parts, chapters, law, exam;
const secOf = new Map(); // 절 id → { ch, sec }
const caseOf = new Map(); // 사건번호 → { ch, sec, block }
const lineOf = new Map(); // 상자 없이 표나 글에만 나오는 사건번호 → { ch, sec, text }
const examBySec = new Map();
const examByArt = new Map();
const secsByArt = new Map();
const push = (map, key, v) => (map.get(key) ?? map.set(key, []).get(key)).push(v);

async function get(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} ${res.status}`);
  return url.endsWith(".json") ? res.json() : res.text();
}

async function load() {
  let toc;
  [toc, law, exam] = await Promise.all(["data/toc.json", "data/constitution.json", "data/exam.json"].map(get));
  parts = toc;
  const ids = parts.flatMap((p) => p.ch);
  const src = await Promise.all(ids.map((id) => get(`data/${id}.txt`)));
  chapters = src.map((t, i) => ({ id: ids[i], no: i + 1, part: parts.find((p) => p.ch.includes(ids[i])), ...parseChapter(t) }));
  for (const ch of chapters)
    for (const sec of ch.sections) {
      secOf.set(sec.id, { ch, sec });
      sec.chars = sectionText(sec).length;
      sec.arts.forEach((a) => push(secsByArt, a, { ch, sec }));
      for (const block of sec.blocks) if (block.k === "case" && !caseOf.has(block.id)) caseOf.set(block.id, { ch, sec, block });
    }
  lines();
  for (const [q, [secs, arts]] of Object.entries(exam)) {
    secs.forEach((id) => push(examBySec, id, q));
    arts.forEach((a) => push(examByArt, a, q));
  }
}

// 상자가 없는 판례는 처음 나온 줄을 자리로 삼는다. 다른 절에서 누르면 그 줄로 가고, 그 자리에서는 연결이 아닌 글자로 보인다.
function lines() {
  for (const ch of chapters)
    for (const sec of ch.sections)
      for (const b of sec.blocks) {
        if (!b.html) continue;
        b.html = b.html.replace(/<a class="case-link" href="#\/case\/([^"]+)">(.+?)<\/a>/g, (m, code, t, at, all) => {
          const id = decodeURIComponent(code);
          if (caseOf.has(id)) return m;
          const first = lineOf.get(id);
          if (first) return first.sec === sec ? `<span class="case-no">${t}</span>` : m;
          const from = Math.max(...["<li>", "<tr>", "<p>", "<ul>"].map((x) => all.lastIndexOf(x, at)));
          const to = all.slice(at).search(/<\/(li|tr|p)>|<ul>/);
          const text = all.slice(from, to < 0 ? undefined : at + to).replace(/<\/t[dh]>(?=<t)/g, " · ").replace(/<[^>]+>/g, "");
          lineOf.set(id, { ch, sec, text });
          return `<span class="case-no" id="case-${esc(id)}">${t}</span>`;
        });
      }
}

const minutes = (ch) => Math.max(1, Math.round(ch.sections.reduce((n, sec) => n + sec.chars, 0) / 450));
const readCount = (ch) => ch.sections.filter((sec) => store.read[sec.id]).length;
const artName = (a) => (a === "전문" ? "전문" : a.startsWith("부칙") ? `부칙 제${a.slice(2)}조` : `제${a}조`);
const years = (id) => [...new Set((examBySec.get(id) ?? []).map((q) => q.slice(2, 4)))].sort();
const tone = (r) => (/불합치/.test(r) ? "mid" : /위헌|침해|파면|해산|인용/.test(r) && !/아님|않/.test(r) ? "no" : /합헌|기각|비침해/.test(r) ? "ok" : "etc");

/* ---------- 조문 ---------- */
const artHtml = (a, only, hit) => {
  const art = law.articles.find((x) => x.n === a);
  const many = art.p.length > 1;
  return art.p
    .map((t, i) => {
      if (only && !only.includes(i + 1)) return "";
      const [head, ...items] = t.split("\n");
      const list = items.length ? `<ol class="ho">${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>` : "";
      return `<p${hit === i + 1 ? ' class="hit"' : ""}>${many ? `<span class="hang">${NUM[i]}</span>` : ""}${esc(head)}</p>${list}`;
    })
    .join("");
};
const quote = (a, only) => `<blockquote class="law"><cite><button type="button" class="art" data-a="${a}">헌법 ${artName(a)}</button></cite><div>${artHtml(a, only)}</div></blockquote>`;

function openArticle(a, p) {
  const art = law.articles.find((x) => x.n === a);
  const dlg = $("#article");
  const where = secsByArt.get(a) ?? [];
  dlg.innerHTML = `<h2 id="article-title">헌법 ${artName(a)}${art.t === artName(a) ? "" : ` <span>${esc(art.t)}</span>`}</h2>
    <div class="law-text">${artHtml(a, null, p)}</div>
    ${where.length ? `<ul class="where">${where.map(({ sec }) => `<li><a href="#/s/${sec.id}">${esc(sec.title)}</a></li>`).join("")}</ul>` : ""}
    <form method="dialog"><button class="btn">닫기</button></form>`;
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}

/* ---------- 화면 조각 ---------- */
const gua = { 건: [1, 1, 1], 곤: [0, 0, 0], 감: [0, 1, 0], 리: [1, 0, 1] };
const trigram = (name) => `<span class="gua" aria-hidden="true">${gua[name].map((v) => `<i class="${v ? "yang" : "yin"}"></i>`).join("")}</span>`;

const caseHtml = (b, link) => `<article class="case ${tone(b.result)}" id="case-${esc(b.id)}">
  <header><span class="stamp">${esc(b.result)}</span><div><h4>${esc(b.name)}</h4><p class="no">${esc(b.id)}<span>${esc(b.date)}</span></p></div></header>
  ${b.html}${link ? `<p class="go"><a href="#/case/${encodeURIComponent(b.id)}">본문에서 보기</a></p>` : ""}</article>`;

const NOTES = { 요약: "외울 것", 함정: "틀리기 쉬운 곳", 개정: "바뀐 법" };
const blockHtml = (b) =>
  b.k === "md" ? b.html
  : b.k === "art" ? quote(b.a, b.p)
  : b.k === "law" ? `<blockquote class="law other"><cite>${esc(b.name)}</cite><div><p>${esc(b.text)}</p></div></blockquote>`
  : b.k === "guide" ? `<div class="guide-slot" data-id="${b.id}"></div>`
  : b.k === "case" ? caseHtml(b)
  : `<aside class="note ${b.kind === "요약" ? "sum" : b.kind === "함정" ? "trap" : "new"}"><h4>${NOTES[b.kind] ?? esc(b.kind)}</h4>${b.html}</aside>`;

const secHead = (sec) => {
  const y = years(sec.id);
  return `<h2 tabindex="-1">${esc(sec.title)}</h2>
    <p class="meta">${sec.arts.map((a) => `<button type="button" class="art" data-a="${a}">${artName(a)}</button>`).join("")}${y.length ? `<span class="exam" title="5급 공채 1차 기출 연도">기출 ${y.map((v) => `’${v}`).join(" ")}</span>` : ""}</p>`;
};

/* ---------- 차례 ---------- */
function home() {
  const total = chapters.reduce((n, ch) => n + ch.sections.length, 0);
  const done = chapters.reduce((n, ch) => n + readCount(ch), 0);
  const last = lastPlace();
  const max = Math.max(...[...examByArt.values()].map((v) => v.length));
  const cell = (a) => {
    const n = examByArt.get(a.n)?.length ?? 0;
    const lv = n ? Math.ceil((n / max) * 4) : 0;
    return `<a class="lv${lv}" href="#/a/${a.n}" title="${artName(a.n)}${a.n === "전문" ? "" : ` ${a.t}`} · 기출 ${n}회">${a.n === "전문" ? "전문" : a.n}</a>`;
  };
  app.innerHTML = `<div class="home">
    <section class="hero">
      <h1>헌법 130개 조를<br>이야기로 읽습니다</h1>
      <p>5급 공채 1차 헌법을 처음부터 끝까지 다룹니다. 단원 ${chapters.length}개, 판례 ${caseOf.size + lineOf.size}건, 움직이는 그림 ${Object.keys(GUIDES).length}개. 최근 10년 기출 250문항이 묻는 내용을 모두 담았고, 법령은 2026년 12월 기준입니다.</p>
      <p class="row">${last ? `<a class="btn primary" href="#/continue">이어 읽기 <kbd>R</kbd></a><span class="small">${last.ch.no}. ${esc(last.ch.title)} — ${esc(last.sec.title)}</span>` : `<a class="btn primary" href="#/c/${chapters[0].id}">처음부터 읽기 <kbd>R</kbd></a>`}</p>
      ${done ? `<div class="so-far"><progress max="${total}" value="${done}" aria-label="읽은 절"></progress><p class="small">${total}개 절 가운데 ${done}개를 읽었습니다. <button type="button" class="plain" id="reset">기록 지우기</button></p></div>` : ""}
      ${standalone ? "" : installer ? '<p><button type="button" class="btn" id="install">앱으로 설치</button></p>' : ios ? '<p class="small">사파리의 공유 버튼에서 ‘홈 화면에 추가’를 누르면 앱처럼 쓸 수 있고, 인터넷이 없어도 열립니다.</p>' : ""}
    </section>
    <section class="map" aria-labelledby="map-t">
      <h2 id="map-t">어디서 많이 나왔나</h2>
      <p class="small">칸 하나가 조문 하나입니다. 진할수록 2017~2026년에 자주 나온 조문입니다.</p>
      <div class="cells">${[[0, "전문"], ...law.chapters].map(([c, name]) => `<div class="grp"><h3>${c ? `제${c}장 ` : ""}${esc(name)}</h3><div>${law.articles.filter((a) => a.c === c).map(cell).join("")}</div></div>`).join("")}</div>
    </section>
    ${parts.map((p) => `<section class="part"><h2>${trigram(p.g)}${esc(p.t)}</h2><ol>${chapters.filter((ch) => ch.part === p).map((ch) => {
      const r = readCount(ch), all = ch.sections.length;
      return `<li><a href="#/c/${ch.id}"><span class="n">${ch.no}</span><span class="t"><b>${esc(ch.title)}</b><span>${esc(ch.lead)}</span></span><span class="m">${r === all ? "읽음" : r ? `${r}/${all}` : `${minutes(ch)}분`}</span></a></li>`;
    }).join("")}</ol></section>`).join("")}
  </div>`;
  $("#reset")?.addEventListener("click", () => {
    if (!confirm("읽은 절과 읽던 자리를 모두 지울까요? 되돌릴 수 없습니다.")) return;
    Object.assign(store, { last: null, at: {}, read: {} });
    save();
    home();
  });
  $("#install")?.addEventListener("click", async () => {
    installer.prompt();
    if ((await installer.userChoice).outcome === "accepted") installer = null;
    home();
  });
}

/* ---------- 단원 ---------- */
let guides = [], watch = [], open = null, opened = 0;
function chapter(ch, target, place) {
  document.title = `${ch.title} – 헌법 읽기`;
  const i = chapters.indexOf(ch), prev = chapters[i - 1], next = chapters[i + 1];
  app.innerHTML = `<div class="read">
    <nav class="side" aria-label="이 단원의 절"><p><a href="#/">차례</a></p><b>${ch.no}. ${esc(ch.title)}</b>
      <ol>${ch.sections.map((sec) => `<li><a href="#/s/${sec.id}" data-sec="${sec.id}" class="${store.read[sec.id] ? "read" : ""}">${esc(sec.title)}</a></li>`).join("")}</ol></nav>
    <article class="body">
      <header class="chap"><p class="part-name">${trigram(ch.part.g)}${esc(ch.part.t)}</p><h1>${esc(ch.title)}</h1><p class="lead">${esc(ch.lead)}</p><p class="small">약 ${minutes(ch)}분${!target && !place && store.at[ch.id] ? ` · <button type="button" class="plain" id="resume">읽던 곳부터: ${esc(secOf.get(store.at[ch.id].s)?.sec.title ?? "")}</button>` : ""}</p></header>
      ${ch.sections.map((sec) => `<section class="sec" id="s-${sec.id}" data-sec="${sec.id}">${secHead(sec)}${sec.blocks.map(blockHtml).join("")}<span class="end"></span></section>`).join("")}
      <nav class="turn" aria-label="단원 이동">${prev ? `<a href="#/c/${prev.id}"><span>이전 단원</span><b>${esc(prev.title)}</b></a>` : "<span></span>"}${next ? `<a class="next" href="#/c/${next.id}"><span>다음 단원</span><b>${esc(next.title)}</b></a>` : '<a class="next" href="../psat/"><span>다 읽었습니다</span><b>/psat에서 기출 풀기</b></a>'}</nav>
    </article></div>`;
  guides = $$(".guide-slot").map((slot) => {
    const g = mountGuide(slot.dataset.id, GUIDES[slot.dataset.id]);
    slot.replaceWith(g.el);
    return g;
  });
  observe(ch);
  const el = target && document.getElementById(target);
  if (goPlace(place)) app.focus({ preventScroll: true });
  else if (el) {
    const line = el.matches(".case-no") && el.closest("li, tr, p");
    line ? (line.classList.add("found"), line.scrollIntoView({ block: "center" })) : el.scrollIntoView();
    ($("h2", el) ?? el).focus?.({ preventScroll: true });
  } else scrollTo(0, 0);
  const saved = store.at[ch.id];
  $("#resume")?.addEventListener("click", () => goPlace(saved));
  open = ch;
  opened = performance.now();
  width = innerWidth;
  spot = placeNow();
}

// 읽던 자리를 적는다. 다른 단원을 잠깐 들춰 본 것은 ‘이어 읽기’ 자리로 치지 않는다.
let placeTimer = 0, width = innerWidth, spot = null;
function keepPlace() {
  clearTimeout(placeTimer);
  placeTimer = 0;
  if (!open) return;
  // 폭이 바뀌면(기기 회전, 창 크기) 줄바꿈이 달라져 화면이 밀린다. 밀린 자리를 적지 말고 읽던 자리로 되돌린다.
  if (innerWidth !== width) {
    width = innerWidth;
    if (goPlace(spot)) return;
  }
  const p = (spot = placeNow());
  history.replaceState({ ...history.state, place: p }, ""); // 뒤로 가기와 새로고침에서도 그 자리로
  if (p) store.at[open.id] = p;
  if (!store.last || performance.now() - opened > 8000) store.last = open.id;
  save();
}
addEventListener("scroll", () => (open && !placeTimer ? (placeTimer = setTimeout(keepPlace, 250)) : 0), { passive: true });
addEventListener("resize", () => innerWidth !== width && keepPlace());
addEventListener("pagehide", keepPlace);
document.addEventListener("visibilitychange", () => document.hidden && keepPlace());

function observe(ch) {
  const seen = new Map(); // 절 id → 화면에 머문 시간
  const inView = new Map();
  const secIO = new IntersectionObserver((es) => {
    for (const e of es) {
      const id = e.target.dataset.sec;
      if (e.isIntersecting) inView.set(id, performance.now());
      else if (inView.has(id)) {
        seen.set(id, (seen.get(id) ?? 0) + performance.now() - inView.get(id));
        inView.delete(id);
      }
    }
    current();
  }, { rootMargin: "-20% 0px -60% 0px" });
  // 절 끝까지 내려왔고 읽는 데 걸릴 시간의 5분의 1 넘게 머물렀으면 읽은 것으로 친다.
  const endIO = new IntersectionObserver((es) => {
    for (const e of es) {
      if (!e.isIntersecting) continue;
      const id = e.target.parentElement.dataset.sec;
      const ms = (seen.get(id) ?? 0) + (inView.has(id) ? performance.now() - inView.get(id) : 0);
      const { sec } = secOf.get(id);
      if (ms < Math.min(20000, (sec.chars / 7.5) * 200)) continue;
      store.read[id] = 1;
      save();
      $(`.side [data-sec="${id}"]`)?.classList.add("read");
    }
  });
  const guideIO = new IntersectionObserver((es) => {
    for (const e of es) {
      const g = guides.find((x) => x.el === e.target);
      g.ratio = e.intersectionRatio;
      if (e.intersectionRatio >= 0.75) g.enter();
      else if (e.intersectionRatio === 0) g.pause();
    }
  }, { threshold: [0, 0.4, 0.75, 1] });
  $$(".sec").forEach((el) => secIO.observe(el));
  $$(".sec .end").forEach((el) => endIO.observe(el));
  guides.forEach((g) => guideIO.observe(g.el));
  watch = [secIO, endIO, guideIO];

  function current() {
    const id = [...inView.keys()].sort((a, b) => ch.sections.findIndex((x) => x.id === a) - ch.sections.findIndex((x) => x.id === b)).at(-1);
    if (!id) return;
    $$(".side [data-sec]").forEach((a) => (a.dataset.sec === id ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
  }
}

/* ---------- 조문 전체 ---------- */
function articles(a) {
  document.title = "조문 – 헌법 읽기";
  app.innerHTML = `<div class="list"><h1>대한민국헌법</h1><p class="small">1987년 10월 29일 전부개정, 1988년 2월 25일 시행. 조문마다 설명하는 절로 이어집니다.</p>
    ${[[0, "전문"], ...law.chapters, [11, "부칙"]].map(([c, name]) => `<section><h2>${c && c < 11 ? `제${c}장 ` : ""}${esc(name)}</h2>${law.articles.filter((x) => x.c === c).map((x) => {
      const n = examByArt.get(x.n)?.length ?? 0;
      return `<article class="full" id="a-${x.n}" tabindex="-1"><header><h3>${artName(x.n)}</h3>${x.t === artName(x.n) || x.n === "전문" ? "" : `<p>${esc(x.t)}</p>`}${n ? `<p class="exam">기출 ${n}회</p>` : ""}</header><div class="law-text">${artHtml(x.n)}
        ${secsByArt.has(x.n) ? `<ul class="where">${secsByArt.get(x.n).map(({ sec }) => `<li><a href="#/s/${sec.id}">${esc(sec.title)}</a></li>`).join("")}</ul>` : ""}</div></article>`;
    }).join("")}</section>`).join("")}</div>`;
  const el = a && document.getElementById(`a-${a}`);
  if (el) {
    el.scrollIntoView();
    el.focus({ preventScroll: true });
  } else scrollTo(0, 0);
}

/* ---------- 판례 전체 ---------- */
const FILTERS = [["all", "전체"], ["no", "위헌·인용"], ["mid", "헌법불합치"], ["ok", "합헌·기각"], ["etc", "그 밖"]];
let filter = { tone: "all", q: "" };
function cases() {
  document.title = "판례 – 헌법 읽기";
  app.innerHTML = `<div class="list"><h1>판례 ${caseOf.size + lineOf.size}건</h1>
    <div class="filter"><input type="search" id="case-q" placeholder="사건 이름, 번호, 내용" value="${esc(filter.q)}" autocomplete="off">
    <div class="chips" role="group" aria-label="결론">${FILTERS.map(([k, t]) => `<button type="button" data-tone="${k}" aria-pressed="${filter.tone === k}">${t}</button>`).join("")}</div></div>
    <div id="case-list"></div></div>`;
  const draw = () => {
    const words = filter.q.trim().split(/\s+/).filter(Boolean);
    let n = 0;
    const html = chapters.map((ch) => {
      const hits = [...caseOf.values()].filter((c) => c.ch === ch && (filter.tone === "all" || tone(c.block.result) === filter.tone) && words.every((w) => `${c.block.id} ${c.block.name} ${c.block.text}`.includes(w)));
      const more = filter.tone === "all" ? [...lineOf].filter(([id, c]) => c.ch === ch && words.every((w) => `${id} ${c.text}`.includes(w))) : [];
      n += hits.length + more.length;
      const also = more.length ? `<ul class="also">${more.map(([id, c]) => `<li><a href="#/case/${encodeURIComponent(id)}"><b>${esc(id)}</b> ${c.text}</a></li>`).join("")}</ul>` : "";
      return hits.length || also ? `<section><h2>${ch.no}. ${esc(ch.title)}</h2>${hits.map(({ block: b }) => `<details class="${tone(b.result)}"><summary><span class="stamp">${esc(b.result)}</span><span class="nm">${esc(b.name)}</span><span class="no">${esc(b.id)}</span></summary>${caseHtml(b, true)}</details>`).join("")}${also}</section>` : "";
    }).join("");
    $("#case-list").innerHTML = n ? html : '<p class="empty">맞는 판례가 없습니다. 검색어를 줄이거나 결론을 ‘전체’로 바꿔 보세요.</p>';
  };
  $("#case-q").oninput = (e) => {
    filter.q = e.target.value;
    draw();
  };
  $$(".chips button").forEach((b) => (b.onclick = () => {
    filter.tone = b.dataset.tone;
    $$(".chips button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    draw();
  }));
  draw();
  scrollTo(0, 0);
}

/* ---------- 찾기 ---------- */
let sel = 0;
function openSearch() {
  const dlg = $("#search");
  if (!dlg.open) dlg.showModal();
  $("#q").select();
  drawHits();
}
function findHits(q) {
  const words = q.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const has = (t) => words.every((w) => t.includes(w));
  const out = [];
  const num = /^(?:제)?(\d{1,3})(?:조)?$/.exec(q.trim());
  for (const a of law.articles) if ((num && a.n === num[1]) || has(`${artName(a.n)} ${a.t}`)) out.push({ href: `#/a/${a.n}`, t: `${artName(a.n)} ${a.t === artName(a.n) || a.n === "전문" ? "" : a.t}`, s: "조문", w: num && a.n === num[1] ? 0 : 1 });
  for (const { ch, sec } of secOf.values()) {
    if (has(`${ch.title} ${sec.title}`)) out.push({ href: `#/s/${sec.id}`, t: sec.title, s: `${ch.no}. ${ch.title}`, w: 1 });
    else if (has((sec.text ??= sectionText(sec)))) {
      const at = Math.max(0, sec.text.indexOf(words[0]) - 24);
      out.push({ href: `#/s/${sec.id}`, t: sec.title, s: `…${sec.text.slice(at, at + 80)}…`, w: 3 });
    }
  }
  for (const [id, { block: b }] of caseOf) if (has(`${id} ${b.name}`)) out.push({ href: `#/case/${encodeURIComponent(id)}`, t: b.name, s: `${b.result} ${id}`, w: 2 });
  return out.sort((a, b) => a.w - b.w).slice(0, 40);
}
function drawHits() {
  const q = $("#q").value, hits = findHits(q);
  sel = 0;
  $("#hits").innerHTML = hits.length
    ? hits.map((x, i) => `<li role="option" aria-selected="${i === 0}"><a href="${x.href}" tabindex="-1"><b>${esc(x.t)}</b><span>${esc(x.s)}</span></a></li>`).join("")
    : q.trim() ? '<li class="empty">찾은 것이 없습니다. 낱말을 줄여 보세요.</li>' : "";
}
$("#q").oninput = drawHits;
$("#q").onkeydown = (e) => {
  const items = $$("#hits [role=option]");
  if (e.isComposing || !items.length) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    items.forEach((x, i) => x.setAttribute("aria-selected", i === sel));
    items[sel].scrollIntoView({ block: "nearest" });
  } else if (e.key === "Enter") {
    e.preventDefault();
    $("a", items[sel]).click();
  }
};
$("#open-search").onclick = openSearch;

/* ---------- 이동 ---------- */
function route() {
  $$("dialog[open]").forEach((d) => d.close());
  watch.forEach((io) => io.disconnect());
  guides.forEach((g) => g.pause());
  clearTimeout(placeTimer);
  placeTimer = 0;
  watch = [];
  guides = [];
  open = null;
  document.title = TITLE;
  $("#back").hidden = !jumped;
  jumped = false;
  let [, page = "", arg = ""] = decodeURIComponent(location.hash).split("/");
  let nav = "home", place = history.state?.place;
  if (page === "continue") {
    const last = lastPlace();
    [page, arg, place] = last ? ["c", last.ch.id, last.p] : ["", "", null];
    history.replaceState({ place }, "", last ? `#/c/${arg}` : "#/");
  }
  if (page === "c") chapter(chapters.find((c) => c.id === arg) ?? chapters[0], null, place);
  else if (page === "s" && secOf.has(arg)) chapter(secOf.get(arg).ch, `s-${arg}`, place);
  else if (page === "case" && (caseOf.has(arg) || lineOf.has(arg))) chapter((caseOf.get(arg) ?? lineOf.get(arg)).ch, `case-${arg}`, place);
  else if (page === "articles" || page === "a") articles(arg), (nav = "articles");
  else if (page === "cases") cases(), (nav = "cases");
  else home(), scrollTo(0, 0);
  $$("[data-nav]").forEach((a) => (a.dataset.nav === nav ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
}

// 글 속 연결을 따라갔으면 ‘보던 곳으로’ 단추를 띄운다. 떠나기 전 자리는 그 방문 기록에 적혀 있다.
let jumped = false;
const goBack = () => !$("#back").hidden && history.back();
$("#back").onclick = goBack;

document.addEventListener("click", (e) => {
  const b = e.target.closest("button.art");
  if (b) return openArticle(b.dataset.a, Number(b.dataset.p));
  if (e.target.matches("dialog")) e.target.close(); // 바깥을 누르면 닫는다
  // 이미 그 자리의 주소면 hashchange가 일어나지 않으므로 직접 옮긴다.
  const a = e.target.closest('a[href^="#/"]');
  if (!a) return;
  keepPlace();
  jumped = !!open && !!a.closest(".body section, #article, #search");
  if (a.getAttribute("href") === location.hash) {
    e.preventDefault();
    history.replaceState(null, "");
    route();
  }
});

/* ---------- 단축키: 한글 입력 상태에서도 되도록 글자가 아니라 자판 위치(code)로 읽는다 ---------- */
const go = (hash) => {
  keepPlace();
  if (location.hash !== hash) location.hash = hash;
  else history.replaceState(null, ""), route();
};
const here = () => $$(".sec").findLastIndex((el) => el.getBoundingClientRect().top < 120);
const moveSec = (d) => {
  const list = $$(".sec");
  if (!list.length) return;
  const at = here();
  const el = d < 0 && at >= 0 && list[at].getBoundingClientRect().top < 16 ? list[at] : list[at + d];
  if (el) el.scrollIntoView();
  else if (d < 0) scrollTo(0, 0);
};
const moveChap = (d) => {
  const id = $(".sec")?.dataset.sec;
  const next = id && chapters[chapters.indexOf(secOf.get(id).ch) + d];
  if (next) go(`#/c/${next.id}`);
};
const guideHere = () => {
  const mid = innerHeight / 2;
  return guides
    .map((g) => ({ g, r: g.el.getBoundingClientRect() }))
    .filter(({ r }) => r.bottom > 60 && r.top < innerHeight - 40)
    .sort((a, b) => Math.abs((a.r.top + a.r.bottom) / 2 - mid) - Math.abs((b.r.top + b.r.bottom) / 2 - mid))[0]?.g;
};
const size = (d) => {
  const p = placeNow();
  store.size = Math.max(-2, Math.min(4, store.size + d));
  applySize();
  goPlace(p);
  save();
};
const KEYS = {
  KeyJ: () => moveSec(1),
  KeyK: () => moveSec(-1),
  KeyN: () => moveChap(1),
  KeyP: () => moveChap(-1),
  ArrowRight: () => guideHere()?.step(1),
  ArrowLeft: () => guideHere()?.step(-1),
  KeyG: () => guideHere()?.toggle(),
  KeyR: () => go(lastPlace() ? "#/continue" : `#/c/${chapters[0].id}`),
  KeyB: goBack,
  KeyH: () => go("#/"),
  KeyA: () => go("#/articles"),
  KeyC: () => go("#/cases"),
  KeyD: () => {
    const dark = (store.theme ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark";
    store.theme = document.documentElement.dataset.theme = dark ? "light" : "dark";
    save();
  },
  Equal: () => size(1),
  NumpadAdd: () => size(1),
  Minus: () => size(-1),
  NumpadSubtract: () => size(-1),
};
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || !chapters) return;
  if (e.target.closest("input, textarea, select") || $("dialog[open]")) return;
  if (e.code === "Slash") {
    e.preventDefault();
    return e.shiftKey ? $("#help").showModal() : openSearch();
  }
  const run = KEYS[e.code];
  if (!run || (e.shiftKey && e.code !== "Equal")) return;
  if (e.code.startsWith("Arrow") && !guideHere()) return;
  e.preventDefault();
  run();
});

/* ---------- 앱 설치와 새 내용 알림 ---------- */
const toast = (text, label, run) => {
  const t = $("#toast");
  t.innerHTML = `<span>${esc(text)}</span><button type="button">${esc(label)}</button>`;
  $("button", t).onclick = run;
  t.hidden = false;
};
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.search === "?sw")) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (had) toast("내용이 새로 바뀌었습니다.", "다시 열기", () => (keepPlace(), location.reload()));
  });
  navigator.serviceWorker.register("sw.js");
}
if (standalone) navigator.storage?.persist?.(); // 저장 공간이 모자랄 때 기록이 지워지지 않게

try {
  await load();
  history.scrollRestoration = "manual";
  addEventListener("hashchange", route);
  route();
} catch (err) {
  console.error(err);
  app.innerHTML = '<p class="loading">내용을 불러오지 못했습니다. 연결을 확인하고 새로고침해 주세요.</p>';
}
