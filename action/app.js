import { runStrategy, DEFAULTS, nextTradingDay, lastCompletedSession, tradingDaysBetween } from "./engine.js";

const $ = (s) => document.querySelector(s);
const LS_KEY = "fearSniper.settings.v1";
const NAME = { SOXL: "SOXL", SOXX: "SOXX", CASH: "SGOV" };

// ---------- formatting ----------
const f1 = (x) => (x == null ? "–" : x.toFixed(1));
const f2 = (x) => (x == null ? "–" : x.toFixed(2));
const pct = (x, d = 1) => (x == null ? "–" : `${(x * 100).toFixed(d)}%`);
const spct = (x, d = 1) => (x == null ? "–" : `${x > 0 ? "+" : ""}${(x * 100).toFixed(d)}%`);
const signed = (x, d = 1) => (x == null ? "–" : `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x).toFixed(d)}`);
const mult = (x) => (x >= 100 ? `${Math.round(x).toLocaleString()}배` : `${x.toFixed(1)}배`);
const wk = ["일", "월", "화", "수", "목", "금", "토"];
const kdate = (d) => (d ? `${d.slice(0, 4)}.${d.slice(5, 7)}.${d.slice(8)} (${wk[new Date(d + "T00:00:00Z").getUTCDay()]})` : "–");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

// ---------- state ----------
let DATA = null; // { prices, nfci, meta }
let MODEL = null; // model replay (backtest + charts)
let USER = null; // replay with the user's real position (action card), or MODEL
let settings = loadSettings();
let range = 126;
let hover = null,
  pinned = false;

function loadSettings() {
  try {
    return { pos: "model", rsi: "wilder", ...JSON.parse(localStorage.getItem(LS_KEY) || "{}") };
  } catch {
    return { pos: "model", rsi: "wilder" };
  }
}

// ---------- boot ----------
async function boot() {
  try {
    const meta = await fetch("data/meta.json", { cache: "no-store" }).then((r) => r.json());
    const v = encodeURIComponent(meta.updatedAt || Date.now());
    const [prices, nfci] = await Promise.all([
      fetch(`data/prices.json?v=${v}`).then((r) => r.json()),
      fetch(`data/nfci.json?v=${v}`).then((r) => r.json()),
    ]);
    DATA = { prices, nfci, meta };
  } catch (e) {
    $("#action").innerHTML = `<p class="banner bad">데이터를 불러오지 못했습니다: ${esc(e.message)}</p>`;
    return;
  }
  initSettingsForm();
  initRange();
  compute();
  new ResizeObserver(() => drawCharts()).observe($("#charts"));
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => renderAll());
}

function compute() {
  const opt = { rsiMethod: settings.rsi };
  MODEL = runStrategy(DATA.prices, DATA.nfci, opt);
  USER = MODEL;
  if (settings.pos === "soxl" && settings.entryDate) {
    USER = runStrategy(DATA.prices, DATA.nfci, opt, {
      type: "soxl",
      entryDate: settings.entryDate,
      entryPrice: Number(settings.entryPrice) || null,
      weight: Number(settings.weight) ? Number(settings.weight) / 100 : null,
    });
  } else if (settings.pos === "flat") {
    USER = runStrategy(DATA.prices, DATA.nfci, opt, { type: "flat" });
  }
  renderAll();
}

function renderAll() {
  renderBanners();
  renderAction();
  renderGauges();
  renderState();
  buildCharts();
  renderBacktest();
  renderSources();
}

// ---------- banners ----------
function renderBanners() {
  const last = DATA.prices.dates.at(-1);
  const expected = lastCompletedSession(new Date());
  const lag = tradingDaysBetween(last, expected);
  const out = [];
  if (lag >= 2)
    out.push(`<div class="banner bad">⚠ 데이터가 오래되었습니다: 마지막 종가 ${kdate(last)}, 이후 ${lag}거래일이 반영되지 않았습니다. 아래 액션은 최신 시장을 반영하지 않습니다.</div>`);
  else if (lag === 1) out.push(`<div class="banner info">최근 거래일(${kdate(expected)}) 종가가 아직 반영되지 않았습니다. 데이터는 매일 미국 장 마감 후 자동 갱신됩니다.</div>`);
  const nf = USER.days.at(-1).ind;
  if (nf.nfciObs && (Date.parse(last) - Date.parse(nf.nfciObs)) / 864e5 > 21)
    out.push(`<div class="banner warn">⚠ NFCI 최신 관측치가 ${kdate(nf.nfciObs)}입니다(3주 이상 경과). NFCI 데이터 소스 갱신을 확인하세요.</div>`);
  if (settings.pos !== "model") out.push(`<div class="banner info">내 포지션 수동 입력 기준으로 계산 중입니다 (설정에서 변경).</div>`);
  $("#banners").innerHTML = out.join("");
}

// ---------- action card ----------
function describeAction(day) {
  const a = day.action;
  const st = day.state;
  switch (a.type) {
    case "BUY":
      return {
        cls: "t-buy",
        kind: "▲ 매수",
        title: `SOXL 매수 (비중 ${Math.round(a.w * 100)}%, 나머지 SGOV)`,
        sub: a.from && a.from !== "CASH" ? `보유 중인 ${NAME[a.from]} 전량 매도 후 매수` : "",
        alloc: { SOXL: a.w, CASH: 1 - a.w },
      };
    case "SELL":
      return { cls: "t-sell", kind: "▼ 매도", title: `SOXL 전량 매도 → ${NAME[a.to]}`, alloc: { [a.to]: 1 } };
    case "STOP":
      return { cls: "t-stop", kind: "✕ 손절", title: `손절: SOXL 전량 매도 → ${NAME[a.to]}`, sub: `이후 ${st.cooldown}거래일 동안 매수 신호 무시`, alloc: { [a.to]: 1 } };
    case "SWITCH":
      return { cls: "t-switch", kind: "⇄ 교체", title: `대기 자산 교체: ${NAME[a.from]} → ${NAME[a.to]}`, alloc: { [a.to]: 1 } };
    case "HOLD_SOXL": {
      const w = st.entry?.weight;
      return { cls: "t-hold", kind: "● 유지", title: w ? `유지: SOXL ${Math.round(w * 100)}% + SGOV` : "유지: SOXL", alloc: w ? { SOXL: w, CASH: 1 - w } : null };
    }
    default:
      return { cls: "t-hold", kind: "● 유지", title: `유지: ${NAME[a.asset]}`, alloc: { [a.asset]: 1 } };
  }
}

function allocBar(alloc) {
  const color = { SOXL: "var(--soxl)", SOXX: "var(--soxx)", CASH: "var(--sgov)" };
  const parts = Object.entries(alloc).filter(([, w]) => w > 0.0001);
  return `<div class="alloc" role="img" aria-label="${parts.map(([k, w]) => `${NAME[k]} ${Math.round(w * 100)}%`).join(", ")}">${parts
    .map(([k, w]) => `<span style="width:${w * 100}%;background:${color[k]}"></span>`)
    .join("")}</div><div class="alloc-legend">${parts.map(([k, w]) => `<span><i class="dot" style="background:${color[k]}"></i>${NAME[k]} ${Math.round(w * 100)}%</span>`).join("")}</div>`;
}

// With a manual "holding SOXL" position, an exit the rules already called for is still owed.
function overdueExit() {
  if (settings.pos !== "soxl" || !settings.entryDate) return null;
  const last = USER.days.at(-1);
  if (last.state.mode === "IN_SOXL" || ["SELL", "STOP"].includes(last.action.type)) return null;
  return USER.days.findLast((d) => d.date >= settings.entryDate && (d.action.type === "SELL" || d.action.type === "STOP")) ?? null;
}

function renderAction() {
  const day = USER.days.at(-1);
  let d = describeAction(day);
  const od = overdueExit();
  if (od) {
    const to = day.state.idleAsset;
    d = {
      cls: od.action.type === "STOP" ? "t-stop" : "t-sell",
      kind: od.action.type === "STOP" ? "✕ 손절 (미이행)" : "▼ 매도 (미이행)",
      title: `SOXL 전량 매도 → ${NAME[to]}`,
      sub: `규칙상 ${kdate(od.date)} 종가에 ${od.action.type === "STOP" ? "손절" : "매도"} 신호가 이미 발생했습니다`,
      alloc: { [to]: 1 },
    };
  }
  const exec = nextTradingDay(day.date);
  const el = $("#action");
  el.className = `card action-card ${d.cls}`;
  el.innerHTML = `
    <div class="when"><span>기준 <b>${kdate(day.date)} 종가</b></span><span>체결 예정 <b>${kdate(exec)} 시가</b></span></div>
    <span class="kind">${d.kind}</span>
    <div class="title">${esc(d.title)}</div>
    ${d.sub ? `<p class="reason"><b>${esc(d.sub)}</b></p>` : ""}
    <p class="reason muted">사유: ${esc(od ? od.action.reason : day.action.reason)}</p>
    ${d.alloc ? allocBar(d.alloc) : ""}`;
}

// ---------- gauges ----------
function svgBullet({ min, max, value, thr, dir, marks = [] }) {
  const W = 200,
    H = 26,
    pad = 4;
  const x = (v) => pad + ((Math.min(max, Math.max(min, v)) - min) / (max - min)) * (W - 2 * pad);
  let zone = "";
  if (thr != null && dir) {
    const [a, b] = dir === "le" ? [x(min), x(thr)] : [x(thr), x(max)];
    zone = `<rect x="${a}" y="7" width="${b - a}" height="10" fill="var(--met-bg)"/>`;
  }
  const met = thr == null ? null : dir === "le" ? value <= thr : value >= thr;
  const mcol = met == null ? "var(--ink)" : met ? "var(--met)" : "var(--unmet)";
  const vx = value == null ? null : x(value);
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
    <rect x="${pad}" y="10" width="${W - 2 * pad}" height="4" rx="2" fill="var(--grid)"/>
    ${zone}
    ${thr != null ? `<line x1="${x(thr)}" x2="${x(thr)}" y1="3" y2="21" stroke="var(--ink)" stroke-width="1.5"/>` : ""}
    ${marks.map((m) => `<line x1="${x(m)}" x2="${x(m)}" y1="6" y2="18" stroke="var(--muted)" stroke-dasharray="2 2"/>`).join("")}
    ${vx != null ? `<path d="M${vx - 6} 2 L${vx + 6} 2 L${vx} 11 Z" fill="${mcol}"/><rect x="${vx - 1.5}" y="8" width="3" height="12" fill="${mcol}"/>` : ""}
  </svg>
  <div class="small muted" style="display:flex;justify-content:space-between;font-size:.68rem"><span>${min}</span><span>${max}</span></div>`;
}

function svgSpark(vals, thr) {
  const W = 200,
    H = 34;
  const v = vals.filter((x) => x != null);
  if (v.length < 2) return "";
  let lo = Math.min(...v, thr ?? Infinity),
    hi = Math.max(...v, thr ?? -Infinity);
  if (hi === lo) hi = lo + 1;
  const y = (t) => H - 2 - ((t - lo) / (hi - lo)) * (H - 4);
  const pts = vals.map((t, i) => (t == null ? null : `${(i / (vals.length - 1)) * W},${y(t)}`)).filter(Boolean);
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true" style="margin-top:4px">
    ${thr != null ? `<line x1="0" x2="${W}" y1="${y(thr)}" y2="${y(thr)}" stroke="var(--muted)" stroke-dasharray="3 3"/>` : ""}
    <polyline points="${pts.join(" ")}" fill="none" stroke="var(--ink)" stroke-width="1.4" vector-effect="non-scaling-stroke"/>
    <circle cx="${pts.at(-1).split(",")[0]}" cy="${pts.at(-1).split(",")[1]}" r="2.5" fill="var(--ink)"/>
  </svg><div class="g-note">최근 60거래일</div>`;
}

function gauge({ title, value, unit = "", met, badge, bullet, dist, note, spark, focus, dim }) {
  const b = badge ?? (met == null ? "" : met ? `<span class="badge met">✓ 충족</span>` : `<span class="badge">✗ 미충족</span>`);
  return `<div class="gauge ${focus ? "focus" : ""} ${dim ? "dim" : ""}">
    <div class="g-head"><span>${title}</span>${b}</div>
    <div class="g-val num">${value}<small>${unit}</small></div>
    ${bullet ?? ""}
    ${dist ? `<p class="g-dist num">${dist}</p>` : ""}
    ${note ? `<p class="g-note">${note}</p>` : ""}
    ${spark ?? ""}
  </div>`;
}

function renderGauges() {
  const days = USER.days;
  const day = days.at(-1);
  const I = day.ind,
    C = day.cond,
    S = day.state,
    o = USER.opts;
  const last60 = (f) => days.slice(-60).map(f);
  const inSoxl = S.mode === "IN_SOXL";
  const miss = [];
  if (!C.rsi) miss.push("RSI");
  if (!C.vix) miss.push("VIX");
  if (!C.nfci) miss.push("NFCI");
  $("#proximity").innerHTML = `매수 신호 근접도: <span class="${C.all ? "ok" : ""}">${C.count}/3 충족</span>${miss.length ? ` <span class="muted">(${miss.join("·")} 미충족)</span>` : ""}${
    S.cooldown > 0 ? ` <span class="muted">· 쿨다운 중</span>` : ""
  }${inSoxl ? ` <span class="muted">· SOXL 보유 중이라 매수 신호는 무시</span>` : ""}`;

  const g = [];
  const nf = I.nfci;
  g.push(
    gauge({
      title: `SOXX RSI(${o.rsiPeriod}) · ${o.rsiMethod === "sma" ? "단순" : "Wilder"}`,
      value: f1(I.rsi),
      met: C.rsi,
      bullet: svgBullet({ min: 0, max: 100, value: I.rsi, thr: o.rsiMax, dir: "le" }),
      dist: C.rsi ? `임계 ${o.rsiMax} 이하 (여유 ${f1(o.rsiMax - I.rsi)})` : `RSI ${f1(I.rsi)} → ${o.rsiMax}까지 −${f1(I.rsi - o.rsiMax)}`,
      spark: svgSpark(last60((d) => d.ind.rsi), o.rsiMax),
      focus: !inSoxl,
      dim: inSoxl,
    }),
  );
  g.push(
    gauge({
      title: "VIX",
      value: f2(I.vix),
      met: C.vix,
      bullet: svgBullet({ min: 0, max: 80, value: I.vix, thr: o.vixMin, dir: "ge" }),
      dist: C.vix ? `임계 ${o.vixMin} 이상 (여유 ${f1(I.vix - o.vixMin)})` : `VIX ${f2(I.vix)} → ${o.vixMin}까지 +${f2(o.vixMin - I.vix)}`,
      spark: svgSpark(last60((d) => d.ind.vix), o.vixMin),
      focus: !inSoxl,
      dim: inSoxl,
    }),
  );
  const nmin = Math.min(-1, Math.floor(nf ?? 0)),
    nmax = Math.max(1, Math.ceil(nf ?? 0));
  g.push(
    gauge({
      title: "NFCI (금융여건)",
      value: nf == null ? "–" : nf.toFixed(3),
      met: C.nfci,
      bullet: svgBullet({ min: nmin, max: nmax, value: nf, thr: o.nfciMax, dir: "le" }),
      dist: C.nfci ? `0 이하 (여유 ${Math.abs(nf).toFixed(3)})` : `0까지 −${nf?.toFixed(3)}`,
      note: `관측일 ${I.nfciObs ?? "–"}(금) · 반영 ${I.nfciPub ?? "–"}부터`,
      spark: svgSpark(last60((d) => d.ind.nfci), o.nfciMax),
      focus: !inSoxl,
      dim: inSoxl,
    }),
  );
  g.push(
    gauge({
      title: "SOXX vs 20일선",
      value: spct(I.gap20),
      unit: ` · 20일선 ${f2(I.sma20)}`,
      badge: inSoxl
        ? `<span class="badge ${S.armed ? "met" : ""}">${S.armed ? "✓ armed" : "✗ 미 armed"}</span>`
        : `<span class="badge info">참고</span>`,
      bullet: svgBullet({ min: -15, max: 15, value: I.gap20 * 100, thr: 0 }),
      dist: inSoxl
        ? `20일선 아래 연속 마감 ${S.below}/${o.belowDays}일${S.armed ? "" : " · 20일선 위 마감 후 armed"}`
        : `${I.gap20 >= 0 ? "20일선 위" : "20일선 아래"} · SOXL 보유 시 매도 판정용`,
      spark: svgSpark(last60((d) => (d.ind.gap20 == null ? null : d.ind.gap20 * 100)), 0),
      focus: inSoxl,
      dim: !inSoxl,
    }),
  );
  const above = I.gap200 != null && I.gap200 > 0;
  g.push(
    gauge({
      title: "SOXX vs 200일선",
      value: spct(I.gap200),
      unit: ` · 200일선 ${f2(I.sma200)}`,
      badge: `<span class="badge ${above ? "met" : ""}">${above ? "▲ SOXX" : "▼ SGOV"}</span>`,
      bullet: svgBullet({ min: -40, max: 40, value: I.gap200 * 100, thr: 0, dir: "ge" }),
      dist: `200일선 ${above ? "위 → 대기 자산 SOXX" : "아래 → 대기 자산 SGOV"}`,
      spark: svgSpark(last60((d) => (d.ind.gap200 == null ? null : d.ind.gap200 * 100)), 0),
      focus: !inSoxl,
      dim: inSoxl,
    }),
  );
  g.push(
    gauge({
      title: "SOXL 변동성(20일)",
      value: pct(I.vol20, 0),
      unit: ` → 진입 비중 ${pct(I.w, 0)}`,
      badge: `<span class="badge info">비중</span>`,
      bullet: svgBullet({ min: 0, max: 400, value: I.vol20 * 100, marks: [120, 400] }),
      dist: `w = clamp(${o.volTarget} ÷ ${f2(I.vol20)}, ${o.wMin * 100}~${o.wMax * 100}%) = ${pct(I.w, 0)}`,
      note: "변동성 120% 이하 → 100%, 400% 이상 → 30%",
      spark: svgSpark(last60((d) => (d.ind.vol20 == null ? null : d.ind.vol20 * 100))),
      dim: inSoxl,
    }),
  );
  if (inSoxl && S.entry?.price) {
    const pnl = I.soxl / S.entry.price - 1;
    const stopGap = I.soxl / (S.entry.price * o.stopLoss) - 1;
    g.push(
      gauge({
        title: "SOXL 손절 거리",
        value: spct(pnl),
        unit: ` · 진입가 ${f2(S.entry.price)}`,
        badge: `<span class="badge ${stopGap > 0 ? "" : "met"}">${stopGap > 0 ? "안전" : "손절"}</span>`,
        bullet: svgBullet({ min: -50, max: 100, value: pnl * 100, thr: -30, dir: "le" }),
        dist: `손절가 ${f2(S.entry.price * o.stopLoss)}까지 ${spct(-stopGap / (1 + stopGap))}`,
        focus: true,
      }),
    );
  }
  if (S.cooldown > 0) {
    g.push(
      gauge({
        title: "손절 쿨다운",
        value: `${S.cooldown}`,
        unit: "거래일 남음",
        badge: `<span class="badge">매수 무시 중</span>`,
        bullet: svgBullet({ min: 0, max: o.cooldownDays, value: S.cooldown }),
        focus: true,
      }),
    );
  }
  $("#gauges").innerHTML = g.join("");
}

// ---------- state ----------
function renderState() {
  const day = USER.days.at(-1);
  const S = day.state,
    I = day.ind,
    o = USER.opts;
  const items = [];
  const od = overdueExit();
  const hold = od ? { [S.idleAsset]: 1 } : describeAction(day).alloc;
  const fmtAlloc = (a) => (a ? Object.entries(a).filter(([, w]) => w > 0).map(([k, w]) => `${NAME[k]} ${Math.round(w * 100)}%`).join(" + ") : "SOXL (비중 미입력)");
  items.push(["다음 시가 이후 보유", fmtAlloc(hold)]);
  if (settings.pos === "model") items.push(["오늘까지 보유", fmtAlloc(day.holding)]);
  items.push(["모드", S.mode === "IN_SOXL" ? "SOXL 보유" : "대기"]);
  if (S.mode === "IN_SOXL" && S.entry) {
    items.push(["진입일", S.entry.date ?? `${nextTradingDay(day.date)} (예정)`]);
    if (S.entry.price) {
      items.push(["진입가", f2(S.entry.price)]);
      items.push(["SOXL 종가", f2(I.soxl)]);
      items.push(["현재 수익률", spct(I.soxl / S.entry.price - 1)]);
      items.push(["손절가 (×0.7)", f2(S.entry.price * o.stopLoss)]);
      items.push(["손절가까지", spct(S.entry.price * o.stopLoss / I.soxl - 1)]);
    }
    if (S.entry.weight) items.push(["진입 비중", pct(S.entry.weight, 0)]);
    items.push(["armed", S.armed ? "예 (20일선 위 마감 이력)" : "아니오"]);
    items.push(["20일선 아래 연속", `${S.below}일`]);
  }
  items.push(["쿨다운 잔여", S.cooldown > 0 ? `${S.cooldown}거래일` : "없음"]);
  const lastTrade = MODEL.trades.at(-1);
  if (settings.pos === "model" && lastTrade) items.push(["최근 모델 거래", `${lastTrade.entryDate} → ${lastTrade.exitDate ?? "보유 중"} (${spct(lastTrade.ret)})`]);
  $("#state").innerHTML = items.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("");
}

// ---------- charts ----------
const PANELS = [];

function initRange() {
  $("#range").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    range = b.dataset.r === "all" ? "all" : Number(b.dataset.r);
    for (const x of $("#range").querySelectorAll("button")) x.classList.toggle("on", x === b);
    drawCharts();
  });
}

function visibleRange() {
  const n = MODEL.days.length;
  const a = range === "all" ? 0 : Math.max(0, n - range);
  return [a, n - 1];
}

function buildCharts() {
  const days = MODEL.days;
  const o = MODEL.opts;
  const col = (k) => cssVar(k);
  const trades = MODEL.trades;
  const markers = [];
  for (const d of days) {
    if (d.executed === "BUY") markers.push({ i: d.i - MODEL.s0, kind: "buy" });
    else if (d.executed === "SELL") markers.push({ i: d.i - MODEL.s0, kind: "sell" });
    else if (d.executed === "STOP") markers.push({ i: d.i - MODEL.s0, kind: "stop" });
  }
  const holdSoxl = days.map((d) => (d.holding.SOXL || 0) > 0);
  const idx = Object.fromEntries(days.map((d, k) => [d.date, k]));
  const entryLines = trades.map((t) => ({ a: idx[t.entryDate], b: t.exitDate ? idx[t.exitDate] : days.length - 1, entry: t.entryPrice, stop: t.entryPrice * o.stopLoss }));

  const specs = [
    {
      title: "SOXX · 20일선 · 200일선 (▲매수 ▼매도 ✕손절, 음영 = SOXL 보유)",
      h: 190,
      log: "auto",
      bands: [{ on: holdSoxl, color: "--soxl", alpha: 0.13 }],
      series: [
        { v: days.map((d) => d.ind.sma200), color: "--sma200", w: 1.2 },
        { v: days.map((d) => d.ind.sma20), color: "--sma20", w: 1.2 },
        { v: days.map((d) => d.ind.soxx), color: "--soxx", w: 1.6 },
      ],
      markers,
      markerOn: (k) => days[k].ind.soxx,
    },
    {
      title: `RSI(${o.rsiPeriod}) · ≤ ${o.rsiMax} 음영`,
      h: 90,
      fixed: [0, 100],
      zone: { thr: o.rsiMax, dir: "le" },
      series: [{ v: days.map((d) => d.ind.rsi), color: "--ink", w: 1.3 }],
    },
    {
      title: `VIX · ≥ ${o.vixMin} 음영`,
      h: 90,
      zone: { thr: o.vixMin, dir: "ge" },
      series: [{ v: days.map((d) => d.ind.vix), color: "--ink", w: 1.3 }],
    },
    {
      title: "NFCI (발표 반영일 기준, 주간) · ≤ 0 음영",
      h: 80,
      zone: { thr: o.nfciMax, dir: "le" },
      series: [{ v: days.map((d) => d.ind.nfci), color: "--ink", w: 1.4, step: true }],
    },
    {
      title: "신호 타임라인: RSI · VIX · NFCI · 3개 충족 / 보유 자산",
      h: 78,
      strip: {
        rows: [days.map((d) => d.cond.rsi), days.map((d) => d.cond.vix), days.map((d) => d.cond.nfci), days.map((d) => d.cond.all)],
        hold: days.map((d) => (d.holding.SOXL > 0 ? "SOXL" : d.holding.SOXX > 0 ? "SOXX" : "CASH")),
      },
    },
    {
      title: "SOXL (로그) · 진입가 / 손절선",
      h: 130,
      log: true,
      bands: [{ on: holdSoxl, color: "--soxl", alpha: 0.1 }],
      series: [{ v: days.map((d) => d.ind.soxl), color: "--soxl", w: 1.4 }],
      segs: entryLines.flatMap((t) => [
        { a: t.a, b: t.b, y: t.entry, color: "--ink", dash: [] },
        { a: t.a, b: t.b, y: t.stop, color: "--bad", dash: [4, 3] },
      ]),
    },
    {
      title: "SOXL 20일 변동성(좌, %) · 계산 비중 w(우, %)",
      h: 100,
      series: [{ v: days.map((d) => (d.ind.vol20 == null ? null : d.ind.vol20 * 100)), color: "--soxl", w: 1.3 }],
      right: { v: days.map((d) => (d.ind.w == null ? null : d.ind.w * 100)), color: "--sgov", w: 1.3, fixed: [0, 110] },
      xAxis: true,
    },
  ];
  const root = $("#charts");
  root.innerHTML = "";
  PANELS.length = 0;
  for (const sp of specs) {
    const div = document.createElement("div");
    div.className = "panel";
    div.innerHTML = `<div class="p-title">${esc(sp.title)}</div><canvas class="base"></canvas><canvas class="ov"></canvas>`;
    root.appendChild(div);
    const p = { sp, div, base: div.querySelector(".base"), ov: div.querySelector(".ov"), col };
    PANELS.push(p);
    bindPointer(p);
  }
  $("#legend").innerHTML = [
    ["--soxx", "SOXX"],
    ["--sma20", "20일선"],
    ["--sma200", "200일선"],
    ["--soxl", "SOXL"],
    ["--sgov", "SGOV / 비중 w"],
    ["--met", "조건 충족"],
  ]
    .map(([c, t]) => `<span><i class="dot" style="background:var(${c})"></i>${t}</span>`)
    .join("");
  hover = null;
  pinned = false;
  drawCharts();
  renderTip(null);
}

const PAD = { l: 6, r: 44, t: 16, b: 4 };

function setupCanvas(c, w, h) {
  const dpr = window.devicePixelRatio || 1;
  c.width = Math.round(w * dpr);
  c.height = Math.round(h * dpr);
  c.style.height = h + "px";
  const ctx = c.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

function drawCharts() {
  if (!PANELS.length) return;
  const [a, b] = visibleRange();
  for (const p of PANELS) drawPanel(p, a, b);
  drawOverlay();
}

function niceTicks(lo, hi, n = 3) {
  const span = hi - lo;
  const step0 = span / n;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= n + 0.5) ?? mag * 10;
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}

function drawPanel(p, a, b) {
  const { col } = p;
  const sp = { ...p.sp, log: p.sp.log === "auto" ? b - a > 600 : p.sp.log };
  const extra = sp.xAxis ? 16 : 0;
  const W = p.div.clientWidth,
    H = sp.h + extra;
  const ctx = setupCanvas(p.base, W, H);
  setupCanvas(p.ov, W, H);
  const iw = W - PAD.l - PAD.r,
    ih = sp.h - PAD.t - PAD.b;
  const X = (k) => PAD.l + ((k - a) / Math.max(1, b - a)) * iw;
  p.geom = { a, b, X, iw, W, H, ih };
  ctx.font = "10px -apple-system, system-ui, sans-serif";
  ctx.textBaseline = "middle";

  // holding bands
  for (const band of sp.bands ?? []) {
    ctx.fillStyle = col(band.color);
    ctx.globalAlpha = band.alpha;
    let s = null;
    for (let k = a; k <= b + 1; k++) {
      const on = k <= b && band.on[k];
      if (on && s == null) s = k;
      if (!on && s != null) {
        ctx.fillRect(X(s) - iw / (b - a + 1) / 2, PAD.t, X(k - 1) - X(s) + iw / (b - a + 1), ih);
        s = null;
      }
    }
    ctx.globalAlpha = 1;
  }

  if (sp.strip) return drawStrip(p, ctx, a, b, X, iw, ih);

  // y domain
  let lo = Infinity,
    hi = -Infinity;
  for (const s of sp.series) for (let k = a; k <= b; k++) if (s.v[k] != null) (lo = Math.min(lo, s.v[k])), (hi = Math.max(hi, s.v[k]));
  for (const sg of sp.segs ?? []) if (sg.b >= a && sg.a <= b) (lo = Math.min(lo, sg.y)), (hi = Math.max(hi, sg.y));
  if (sp.zone) (lo = Math.min(lo, sp.zone.thr)), (hi = Math.max(hi, sp.zone.thr));
  if (sp.fixed) [lo, hi] = sp.fixed;
  if (!isFinite(lo)) (lo = 0), (hi = 1);
  if (sp.log) (lo = Math.log(lo)), (hi = Math.log(hi));
  const padY = (hi - lo) * 0.06 || 1;
  if (!sp.fixed) (lo -= padY), (hi += padY);
  const tr = (v) => (sp.log ? Math.log(v) : v);
  const Y = (v) => PAD.t + ih - ((tr(v) - lo) / (hi - lo)) * ih;
  p.geom.Y = Y;

  // grid + ticks
  ctx.strokeStyle = col("--grid");
  ctx.fillStyle = col("--muted");
  ctx.lineWidth = 1;
  const ticks = sp.log ? niceTicks(Math.exp(lo), Math.exp(hi), 3).filter((t) => t > 0) : niceTicks(lo, hi, 3);
  let logTicks = sp.log ? [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].filter((t) => Math.log(t) >= lo && Math.log(t) <= hi) : null;
  if (logTicks && logTicks.length > 5) logTicks = logTicks.filter((t) => Number.isInteger(Math.log10(t)));
  for (const t of logTicks && logTicks.length >= 2 ? logTicks : ticks) {
    const y = Y(t);
    if (y < PAD.t - 1 || y > PAD.t + ih + 1) continue;
    ctx.beginPath();
    ctx.moveTo(PAD.l, y);
    ctx.lineTo(PAD.l + iw, y);
    ctx.stroke();
    ctx.fillText(fmtTick(t), PAD.l + iw + 4, y);
  }

  // zone
  if (sp.zone) {
    const y0 = Y(sp.zone.thr);
    ctx.fillStyle = col("--met");
    ctx.globalAlpha = 0.1;
    if (sp.zone.dir === "le") ctx.fillRect(PAD.l, y0, iw, PAD.t + ih - y0);
    else ctx.fillRect(PAD.l, PAD.t, iw, y0 - PAD.t);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = col("--met");
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(PAD.l, y0);
    ctx.lineTo(PAD.l + iw, y0);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // series
  const line = (s, Yf) => {
    ctx.strokeStyle = col(s.color);
    ctx.lineWidth = s.w;
    ctx.beginPath();
    let pen = false,
      prevY = null;
    for (let k = a; k <= b; k++) {
      const v = s.v[k];
      if (v == null) {
        pen = false;
        continue;
      }
      const x = X(k),
        y = Yf(v);
      if (!pen) ctx.moveTo(x, y);
      else if (s.step) {
        ctx.lineTo(x, prevY);
        ctx.lineTo(x, y);
      } else ctx.lineTo(x, y);
      pen = true;
      prevY = y;
    }
    ctx.stroke();
  };
  for (const s of sp.series) line(s, Y);

  for (const sg of sp.segs ?? []) {
    if (sg.b < a || sg.a > b) continue;
    ctx.strokeStyle = col(sg.color);
    ctx.lineWidth = 1;
    ctx.setLineDash(sg.dash);
    ctx.beginPath();
    ctx.moveTo(X(Math.max(a, sg.a)), Y(sg.y));
    ctx.lineTo(X(Math.min(b, sg.b)), Y(sg.y));
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (sp.right) {
    const [rlo, rhi] = sp.right.fixed;
    const YR = (v) => PAD.t + ih - ((v - rlo) / (rhi - rlo)) * ih;
    line(sp.right, YR);
    ctx.fillStyle = col(sp.right.color);
    for (const t of [30, 100]) ctx.fillText(`w ${t}%`, PAD.l + 3, YR(t) + (t === 100 ? 8 : -6));
  }

  // markers
  for (const m of sp.markers ?? []) {
    if (m.i < a || m.i > b) continue;
    const x = X(m.i),
      y = Y(sp.markerOn(m.i));
    ctx.fillStyle = m.kind === "buy" ? col("--soxl") : col("--bad");
    ctx.strokeStyle = col("--card");
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (m.kind === "buy") {
      ctx.moveTo(x, y + 5);
      ctx.lineTo(x - 6, y + 15);
      ctx.lineTo(x + 6, y + 15);
    } else if (m.kind === "sell") {
      ctx.moveTo(x, y - 5);
      ctx.lineTo(x - 6, y - 15);
      ctx.lineTo(x + 6, y - 15);
    }
    if (m.kind === "stop") {
      ctx.strokeStyle = col("--bad");
      ctx.lineWidth = 2.5;
      ctx.moveTo(x - 5, y - 15);
      ctx.lineTo(x + 5, y - 5);
      ctx.moveTo(x + 5, y - 15);
      ctx.lineTo(x - 5, y - 5);
      ctx.stroke();
    } else {
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  if (sp.xAxis) drawXAxis(ctx, a, b, X, sp.h);
}

function drawStrip(p, ctx, a, b, X, iw, ih) {
  const { sp, col } = p;
  const rows = sp.strip.rows;
  const labels = ["RSI", "VIX", "NFCI", "3/3"];
  const rh = 11,
    gap = 2;
  const cw = Math.max(1, iw / (b - a + 1));
  let y = PAD.t;
  ctx.fillStyle = col("--muted");
  rows.forEach((r, ri) => {
    ctx.fillStyle = col("--grid");
    ctx.fillRect(PAD.l, y, iw, rh);
    ctx.fillStyle = col("--met");
    ctx.globalAlpha = ri === 3 ? 1 : 0.55;
    for (let k = a; k <= b; k++) if (r[k]) ctx.fillRect(X(k) - cw / 2, y, Math.max(cw, 1.5), rh);
    ctx.globalAlpha = 1;
    ctx.fillStyle = col("--muted");
    ctx.fillText(labels[ri], PAD.l + iw + 4, y + rh / 2);
    y += rh + gap;
  });
  y += 2;
  const cm = { SOXL: col("--soxl"), SOXX: col("--soxx"), CASH: col("--sgov") };
  for (let k = a; k <= b; k++) {
    ctx.fillStyle = cm[sp.strip.hold[k]];
    ctx.fillRect(X(k) - cw / 2, y, Math.max(cw, 1.5) + 0.5, rh);
  }
  ctx.fillStyle = col("--muted");
  ctx.fillText("보유", PAD.l + iw + 4, y + rh / 2);
  p.geom.Y = null;
}

function drawXAxis(ctx, a, b, X, top) {
  const days = MODEL.days;
  const span = b - a;
  const yearly = span > 600;
  ctx.fillStyle = cssVar("--muted");
  ctx.textAlign = "center";
  let lastX = -1e9;
  for (let k = a + 1; k <= b; k++) {
    const d = days[k].date,
      pd = days[k - 1].date;
    const isTick = yearly ? d.slice(0, 4) !== pd.slice(0, 4) : d.slice(0, 7) !== pd.slice(0, 7);
    if (!isTick) continue;
    const x = X(k);
    if (x - lastX < 40) continue;
    ctx.fillText(yearly ? d.slice(0, 4) : d.slice(2, 7).replace("-", "."), x, top + 8);
    lastX = x;
  }
  ctx.textAlign = "start";
}

function fmtTick(t) {
  const a = Math.abs(t);
  if (a >= 1000) return `${(t / 1000).toFixed(1)}k`;
  if (a >= 10) return t.toFixed(0);
  if (a >= 1) return t.toFixed(1);
  return t.toFixed(2);
}

function drawOverlay() {
  for (const p of PANELS) {
    if (!p.geom) continue;
    const ctx = p.ov.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, p.geom.W, p.geom.H);
    if (hover == null || hover < p.geom.a || hover > p.geom.b) continue;
    const x = p.geom.X(hover);
    ctx.strokeStyle = cssVar("--cross");
    ctx.lineWidth = 1;
    ctx.setLineDash(pinned ? [] : [3, 3]);
    ctx.beginPath();
    ctx.moveTo(x, PAD.t - 4);
    ctx.lineTo(x, p.sp.h - PAD.b);
    ctx.stroke();
    ctx.setLineDash([]);
    if (p.geom.Y) {
      for (const s of p.sp.series) {
        const v = s.v[hover];
        if (v == null) continue;
        ctx.fillStyle = cssVar(s.color);
        ctx.beginPath();
        ctx.arc(x, p.geom.Y(v), 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function bindPointer(p) {
  const idxAt = (e) => {
    const r = p.ov.getBoundingClientRect();
    const { a, b, iw } = p.geom;
    const k = Math.round(a + ((e.clientX - r.left - PAD.l) / iw) * (b - a));
    return Math.max(a, Math.min(b, k));
  };
  p.ov.addEventListener("pointermove", (e) => {
    if (pinned || e.pointerType === "touch") return;
    hover = idxAt(e);
    drawOverlay();
    renderTip(hover);
  });
  p.ov.addEventListener("pointerleave", (e) => {
    if (pinned || e.pointerType === "touch") return;
    hover = null;
    drawOverlay();
    renderTip(null);
  });
  p.ov.addEventListener("click", (e) => {
    const k = idxAt(e);
    if (pinned && hover === k) {
      pinned = false;
      hover = null;
    } else {
      pinned = true;
      hover = k;
    }
    drawOverlay();
    renderTip(hover);
  });
}

const ACTION_LABEL = { BUY: "▲ SOXL 매수 신호", SELL: "▼ SOXL 매도 신호", STOP: "✕ 손절 신호", SWITCH: "⇄ 대기 자산 교체", HOLD_SOXL: "SOXL 유지", HOLD_IDLE: "유지" };

function renderTip(k) {
  const el = $("#tip");
  if (k == null) {
    const d = MODEL.days.at(-1);
    el.innerHTML = tipHtml(d, false, true);
    return;
  }
  el.innerHTML = tipHtml(MODEL.days[k], pinned, false);
}

function tipHtml(d, pin, isLatest) {
  const ok = (b) => (b ? `<span class="ok">✓</span>` : `<span class="muted">✗</span>`);
  const I = d.ind,
    C = d.cond;
  const hold = Object.entries(d.holding)
    .filter(([, w]) => w > 0)
    .map(([k, w]) => `${NAME[k]} ${Math.round(w * 100)}%`)
    .join(" + ");
  return `<div><span class="t-date">${kdate(d.date)}</span>${isLatest ? ` <span class="muted">(최신)</span>` : ""}${
    pin ? `<span class="pin">📌 고정됨 · 다시 탭하면 해제</span>` : ""
  }</div>
  <div class="t-grid num">
    <span>SOXX ${f2(I.soxx)}</span><span>SMA20 ${f2(I.sma20)}</span><span>SMA200 ${f2(I.sma200)}</span><span>SOXL ${f2(I.soxl)}</span>
    <span>RSI ${f1(I.rsi)} ${ok(C.rsi)}</span><span>VIX ${f2(I.vix)} ${ok(C.vix)}</span><span>NFCI ${I.nfci?.toFixed(3) ?? "–"} ${ok(C.nfci)}</span>
    <span>변동성 ${pct(I.vol20, 0)} · w ${pct(I.w, 0)}</span>
  </div>
  <div class="t-grid"><span>보유: <b>${hold}</b></span><span>판정: <b>${ACTION_LABEL[d.action.type]}</b>${d.action.type === "HOLD_IDLE" ? ` ${NAME[d.action.asset]}` : ""}</span>${
    d.state.mode === "IN_SOXL" ? `<span>armed ${d.state.armed ? "예" : "아니오"} · 20일선 아래 ${d.state.below}일</span>` : ""
  }${d.state.cooldown ? `<span>쿨다운 ${d.state.cooldown}일</span>` : ""}</div>`;
}

// ---------- backtest ----------
function renderBacktest() {
  const st = MODEL.stats;
  const first = MODEL.days[0].date,
    last = MODEL.days.at(-1).date;
  $("#btnote").textContent = `${first} ~ ${last} · 매매비용 편도 ${MODEL.opts.cost * 100}% · 신호는 종가, 체결은 다음 거래일 시가 · SGOV 상장(${MODEL.cash.sgovStart}) 이전은 BIL로 대체 · 원본 수치: 연 +53.8%, MDD −58.3%, 샤프 1.04, 33회·70%, 941배 (2011.1~2026.11)`;
  const row = (name, s, extra = "") =>
    `<tr><td>${name}</td><td>${spct(s.cagr)}</td><td class="neg">${pct(s.mdd)}</td><td>${s.sharpe.toFixed(2)}</td><td>${mult(s.final)}</td><td>${extra}</td></tr>`;
  $("#stats").innerHTML = `<thead><tr><th></th><th>연평균</th><th>최대 낙폭</th><th>샤프</th><th>최종</th><th>거래 / 승률</th></tr></thead><tbody>
    ${row("<b>전략</b>", st.strategy, `${st.strategy.trades}회 · ${pct(st.strategy.winRate, 0)}`)}
    ${row("SOXL 보유", st.SOXL)}
    ${row("SOXX 보유", st.SOXX)}</tbody>`;
  drawEquity();
  const tr = MODEL.trades.slice().reverse();
  $("#tradecount").textContent = `(${MODEL.trades.filter((t) => !t.open).length}회${MODEL.trades.some((t) => t.open) ? " + 보유 중 1" : ""})`;
  const why = { SELL: "20일선 매도", STOP: "손절" };
  $("#trades").innerHTML = `<thead><tr><th>신호일</th><th>진입일</th><th>진입가</th><th>청산일</th><th>청산가</th><th>사유</th><th>비중</th><th>수익률</th></tr></thead><tbody>${tr
    .map(
      (t) =>
        `<tr><td>${t.signalDate ?? "–"}</td><td>${t.entryDate}</td><td>${f2(t.entryPrice)}</td><td>${t.exitDate ?? "보유 중"}</td><td>${f2(t.exitPrice)}</td><td>${
          t.open ? "–" : why[t.reason]
        }</td><td>${pct(t.weight, 0)}</td><td class="${t.ret > 0 ? "pos" : "neg"}">${spct(t.ret)}</td></tr>`,
    )
    .join("")}</tbody>`;
}

function drawEquity() {
  const wrap = $("#equity");
  wrap.innerHTML = `<div class="panel"><div class="p-title">자산 곡선 (시작 = 1, 로그)</div><canvas class="base"></canvas></div><div class="legend"><span><i class="dot" style="background:var(--ink)"></i>전략</span><span><i class="dot" style="background:var(--soxl)"></i>SOXL 보유</span><span><i class="dot" style="background:var(--soxx)"></i>SOXX 보유</span></div>`;
  const p = {
    sp: {
      h: 200,
      log: true,
      xAxis: true,
      series: [
        { v: MODEL.bench.SOXX.slice(MODEL.s0), color: "--soxx", w: 1.2 },
        { v: MODEL.bench.SOXL.slice(MODEL.s0), color: "--soxl", w: 1.2 },
        { v: MODEL.equity.slice(MODEL.s0), color: "--ink", w: 1.8 },
      ],
    },
    div: wrap.querySelector(".panel"),
    base: wrap.querySelector("canvas"),
    ov: document.createElement("canvas"),
    col: cssVar,
  };
  drawPanel(p, 0, MODEL.days.length - 1);
  EQUITY_PANEL = p;
}
let EQUITY_PANEL = null;
new ResizeObserver(() => EQUITY_PANEL && drawPanel(EQUITY_PANEL, 0, MODEL.days.length - 1)).observe(document.body);

// ---------- settings ----------
function initSettingsForm() {
  const form = $("#settings");
  const sync = () => {
    form.pos.value = settings.pos;
    form.rsi.value = settings.rsi;
    form.entryDate.value = settings.entryDate ?? "";
    form.entryPrice.value = settings.entryPrice ?? "";
    form.weight.value = settings.weight ?? "";
    toggleFields();
  };
  const toggleFields = () => ($("#soxlFields").style.display = form.pos.value === "soxl" ? "flex" : "none");
  form.addEventListener("change", toggleFields);
  form.entryDate.addEventListener("change", () => {
    // prefill the open price of that day (adjusted) when empty
    const k = DATA.prices.dates.indexOf(form.entryDate.value);
    if (k >= 0 && !form.entryPrice.value) form.entryPrice.value = DATA.prices.SOXL.o[k];
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const pos = form.pos.value;
    if (pos === "soxl" && !form.entryDate.value) {
      alert("진입일을 입력하세요.");
      return;
    }
    settings = { pos, rsi: form.rsi.value, entryDate: form.entryDate.value || null, entryPrice: form.entryPrice.value || null, weight: form.weight.value || null };
    localStorage.setItem(LS_KEY, JSON.stringify(settings));
    compute();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  $("#reset").addEventListener("click", () => {
    localStorage.removeItem(LS_KEY);
    settings = loadSettings();
    sync();
    compute();
  });
  sync();
}

function renderSources() {
  const m = DATA.meta;
  $("#sources").innerHTML = `데이터: 가격 Yahoo Finance(수정주가), NFCI ${m.sources?.nfci?.includes("chicagofed") ? "시카고 연준" : "FRED"} · 갱신 ${m.updatedAt?.replace("T", " ").replace("Z", " UTC")} · 기본 파라미터: RSI ≤ ${DEFAULTS.rsiMax}, VIX ≥ ${DEFAULTS.vixMin}, NFCI ≤ ${DEFAULTS.nfciMax}, 손절 −30%, 쿨다운 ${DEFAULTS.cooldownDays}거래일`;
}

boot();
