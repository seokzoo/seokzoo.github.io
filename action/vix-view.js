// VIX tab: SVIX / SGOV switching. Fills the same page sections as the SOXX tab.
import { runVixStrategy, periodStats, VIX_DEFAULTS, NO_AUX } from "./vix-engine.js";
import { $, NAME, f1, f2, pct, spct, signed, mult, kdate, esc, staleBanner, showAction, svgBullet, svgSpark, gauge } from "./ui.js";

const LS_KEY = "vixAction.settings.v1";
const WHY = { LEVEL: "VIX 하락", RATIO: "기간구조 역전", PREM: "실현변동성 상승", HEAT: "SPY 과열" };

let DATA = null;
let MODEL = null; // model replay
let PLAIN = null; // same rule without the two SPY indicators, for the comparison row
let USER = null; // replay with the user's real position on the last day, or MODEL
let settings = load();

function load() {
  try {
    return { pos: "model", ...JSON.parse(localStorage.getItem(LS_KEY) || "{}") };
  } catch {
    return { pos: "model" };
  }
}

function compute(data) {
  if (!data.vix || !data.synth) throw new Error("VIX data missing");
  DATA = data;
  MODEL = runVixStrategy(data.vix, data.synth, data.prices);
  PLAIN = runVixStrategy(data.vix, data.synth, data.prices, NO_AUX);
  USER = settings.pos === "model" ? MODEL : runVixStrategy(data.vix, data.synth, data.prices, {}, { type: settings.pos, entryPrice: settings.entryPrice });
  return MODEL;
}

const today = () => USER.days.at(-1);
const signedPt = (x) => signed(x, 1);

// ---------- action ----------
function describe(day) {
  switch (day.action.type) {
    case "BUY":
      return { cls: "t-buy t-svix", kind: "▲ 매수", title: "SVIX 매수 (비중 100%)", sub: "보유 중인 SGOV 전량 매도 후 매수", alloc: { SVIX: 1 } };
    case "SELL":
      return { cls: "t-sell", kind: "▼ 매도", title: "SVIX 전량 매도 → SGOV", alloc: { CASH: 1 } };
    case "HOLD_SVIX":
      return { cls: "t-hold", kind: "● 유지", title: "유지: SVIX", alloc: { SVIX: 1 } };
    default:
      return { cls: "t-hold", kind: "● 유지", title: "유지: SGOV", alloc: { CASH: 1 } };
  }
}

function reason(day) {
  const { ind: I, cond: C, action: a } = day;
  const o = USER.opts;
  if (a.missing) return "VIX 또는 VIX3M 종가가 비어 있어 판정을 보류하고 기존 보유를 유지합니다";
  if (a.type === "BUY")
    return `${I.vix > o.vixEnter ? `VIX ${f1(I.vix)} > ${o.vixEnter}` : `SPY 50일선 대비 ${spct(I.gap)} < ${spct(o.dipMax, 0)}`}, VIX/VIX3M ${f2(I.ratio)} < ${o.ratioMax}, VIX − 실현변동성 ${signedPt(I.prem)} > ${signedPt(o.premMin)}, SPY 30일 ${spct(I.heat)} < ${spct(o.heatMax, 0)}`;
  if (a.type === "SELL") {
    const t = {
      LEVEL: `VIX ${f1(I.vix)} ≤ ${o.vixExit}`,
      RATIO: `VIX/VIX3M ${f2(I.ratio)} ≥ ${o.ratioMax}`,
      PREM: `VIX − 실현변동성 ${signedPt(I.prem)} ≤ ${signedPt(o.premMin)}`,
      HEAT: `SPY 30일 ${spct(I.heat)} ≥ ${spct(o.heatMax, 0)}`,
    };
    return a.why.map((k) => t[k]).join(", ");
  }
  if (a.type === "HOLD_SVIX") return C.dip ? "보유 조건 4/4 유지 (SPY 눌림 구간이라 VIX 수준 면제)" : `보유 조건 4/4 유지 (VIX > ${o.vixExit})`;
  return `매수 조건 ${C.count}/4 충족`;
}

function renderBanners() {
  const last = DATA.vix.dates.at(-1);
  const out = [staleBanner(last)];
  if (today().action.missing) out.push(`<div class="banner bad">⚠ 마지막 거래일의 VIX 지표가 비어 있습니다. 데이터가 채워질 때까지 신호를 신뢰하지 마세요.</div>`);
  if (settings.pos !== "model") out.push(`<div class="banner info">내 포지션 수동 입력 기준으로 계산 중입니다 (설정에서 변경).</div>`);
  $("#banners").innerHTML = out.join("");
}

function renderAction() {
  const day = today();
  showAction(day.date, describe(day), reason(day));
}

// ---------- gauges ----------
function renderGauges() {
  const day = today();
  const { ind: I, cond: C } = day;
  const o = USER.opts;
  const held = day.state.held === "SVIX";
  const last60 = (f) => USER.days.slice(-60).map(f);
  const miss = [!C.level && "VIX", !C.ratio && "기간구조", !C.prem && "프리미엄", !C.heat && "과열"].filter(Boolean);
  $("#proximity").innerHTML = held
    ? `보유 조건: ${[C.levelHold, C.ratio, C.prem, C.heat].filter(Boolean).length}/4 유지 <span class="muted">(하나라도 깨지면 매도)</span>`
    : `매수 신호 근접도: ${C.count}/4 충족${miss.length ? ` <span class="muted">(${miss.join("·")} 미충족)</span>` : ""}`;

  const thr = held ? o.vixExit : o.vixEnter;
  const vixMet = I.vix > thr;
  const g = [
    gauge({
      title: "VIX",
      value: f2(I.vix),
      badge: C.dip && !vixMet ? `<span class="badge met">✓ 면제</span>` : undefined,
      met: vixMet,
      bullet: svgBullet({ min: 10, max: 50, value: I.vix, thr, dir: "ge", marks: [held ? o.vixEnter : o.vixExit] }),
      dist: vixMet ? `${held ? "매도선" : "매수선"} ${thr} 위 (여유 ${f1(I.vix - thr)})` : held ? `매도선 ${thr} 이하` : `${thr} 초과까지 +${f1(thr - I.vix)}`,
      note: C.dip ? "SPY 눌림 구간이라 VIX 수준은 보지 않음" : `매수는 ${o.vixEnter} 초과, 매도는 ${o.vixExit} 이하`,
      spark: svgSpark(last60((d) => d.ind.vix), thr),
      focus: true,
    }),
    gauge({
      title: "기간구조 VIX ÷ VIX3M",
      value: f2(I.ratio),
      unit: ` · VIX3M ${f2(I.vix3m)}`,
      met: C.ratio,
      bullet: svgBullet({ min: 0.7, max: 1.3, value: I.ratio, thr: o.ratioMax, dir: "le" }),
      dist: C.ratio ? `${o.ratioMax} 미만 (여유 ${f2(o.ratioMax - I.ratio)})` : `${o.ratioMax} 미만까지 −${f2(I.ratio - o.ratioMax)}`,
      note: "1에 가깝거나 넘으면 단기 공포가 진행 중",
      spark: svgSpark(last60((d) => d.ind.ratio), o.ratioMax),
      focus: true,
    }),
    gauge({
      title: "프리미엄 VIX − 실현변동성",
      value: signedPt(I.prem),
      unit: ` · SPY 20일 ${f1(I.rv)}`,
      met: C.prem,
      bullet: svgBullet({ min: -20, max: 20, value: I.prem, thr: o.premMin, dir: "ge" }),
      dist: C.prem ? `${signedPt(o.premMin)} 초과 (여유 ${f1(I.prem - o.premMin)})` : `${signedPt(o.premMin)} 초과까지 +${f1(o.premMin - I.prem)}`,
      note: "실제 변동보다 VIX가 비쌀 때 SVIX가 유리",
      spark: svgSpark(last60((d) => d.ind.prem), o.premMin),
      focus: true,
    }),
    gauge({
      title: "SPY 30일 수익률 (과열)",
      value: spct(I.heat),
      met: C.heat,
      bullet: svgBullet({ min: -15, max: 15, value: I.heat * 100, thr: o.heatMax * 100, dir: "le" }),
      dist: C.heat ? `${spct(o.heatMax, 0)} 미만 (여유 ${pct(o.heatMax - I.heat)})` : `${spct(o.heatMax, 0)} 미만까지 −${pct(I.heat - o.heatMax)}`,
      note: "급반등 뒤에는 SVIX의 추가 수익이 낮음",
      spark: svgSpark(last60((d) => d.ind.heat), o.heatMax),
      focus: true,
    }),
    gauge({
      title: "SPY vs 50일선 (눌림)",
      value: spct(I.gap),
      unit: ` · 50일선 ${f2(I.ma)}`,
      badge: `<span class="badge ${C.dip ? "met" : "info"}">${C.dip ? "✓ 눌림" : "참고"}</span>`,
      bullet: svgBullet({ min: -10, max: 10, value: I.gap * 100, thr: o.dipMax * 100, dir: "le" }),
      dist: C.dip ? `${spct(o.dipMax, 0)} 아래 → VIX 수준 면제` : `${spct(o.dipMax, 0)} 아래로 내려가면 VIX 수준 면제`,
      note: "나머지 세 조건은 그대로 적용",
      spark: svgSpark(last60((d) => d.ind.gap), o.dipMax),
    }),
  ];
  const e = day.state.entry;
  if (held && e?.price) {
    const pnl = I.svix / e.price - 1;
    g.push(
      gauge({
        title: "SVIX 수익률",
        value: spct(pnl),
        unit: ` · 진입가 ${f2(e.price)}`,
        badge: `<span class="badge info">참고</span>`,
        bullet: svgBullet({ min: -50, max: 50, value: pnl * 100, thr: 0 }),
        dist: "고정 손절선 없음 · 위 조건으로만 매도",
      }),
    );
  }
  $("#gauges").innerHTML = g.join("");
}

// ---------- state ----------
function renderState() {
  const day = today();
  const S = day.state;
  const alloc = (a) => Object.keys(a).map((k) => `${NAME[k]} 100%`).join("");
  const items = [["다음 시가 이후 보유", alloc(describe(day).alloc)]];
  if (settings.pos === "model") items.push(["오늘까지 보유", alloc(day.holding)]);
  items.push(["SVIX 종가", f2(day.ind.svix)]);
  if (S.held === "SVIX" && S.entry) {
    if (S.entry.date) items.push(["진입일", S.entry.date]);
    if (S.entry.price) items.push(["진입가", f2(S.entry.price)], ["현재 수익률", spct(day.ind.svix / S.entry.price - 1)]);
  }
  const t = MODEL.trades.at(-1);
  if (settings.pos === "model" && t) items.push(["최근 모델 거래", `${t.entryDate} → ${t.exitDate ?? "보유 중"} (${spct(t.ret)})`]);
  $("#state").innerHTML = items.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("");
}

// ---------- charts ----------
function chartSpecs() {
  const days = MODEL.days;
  const o = MODEL.opts;
  const end = days.length - 1;
  const held = days.map((d) => !!d.holding.SVIX);
  const markers = days.flatMap((d, i) => (d.executed ? [{ i, kind: d.executed === "BUY" ? "buy" : "sell" }] : []));
  const bands = [{ on: held, color: "--svix", alpha: 0.13 }];
  const specs = [
    {
      title: `SVIX (▲매수 ▼매도, 음영 = 보유 · ${MODEL.realStart.slice(0, 7)} 이전 합성)`,
      h: 190,
      log: "auto",
      bands,
      series: [{ v: days.map((d) => d.ind.svix), color: "--svix", w: 1.6 }],
      markers,
      markerOn: (k) => days[k].ind.svix,
      buyColor: "--svix",
    },
    {
      title: `VIX · ${o.vixEnter} 초과 음영(매수) · 점선 ${o.vixExit}(매도)`,
      h: 110,
      zone: { thr: o.vixEnter, dir: "ge" },
      series: [{ v: days.map((d) => d.ind.vix), color: "--ink", w: 1.3 }],
      segs: [{ a: 0, b: end, y: o.vixExit, color: "--bad", dash: [4, 3] }],
    },
    {
      title: `VIX ÷ VIX3M · ${o.ratioMax} 미만 음영`,
      h: 90,
      zone: { thr: o.ratioMax, dir: "le" },
      series: [{ v: days.map((d) => d.ind.ratio), color: "--ink", w: 1.3 }],
    },
    {
      title: `VIX − SPY 20일 실현변동성(포인트) · ${signedPt(o.premMin)} 초과 음영`,
      h: 90,
      zone: { thr: o.premMin, dir: "ge" },
      series: [{ v: days.map((d) => d.ind.prem), color: "--ink", w: 1.3 }],
    },
    {
      title: "SPY · 50일선",
      h: 110,
      log: "auto",
      series: [
        { v: days.map((d) => d.ind.ma), color: "--sma20", w: 1.2 },
        { v: days.map((d) => d.ind.spy), color: "--soxx", w: 1.4 },
      ],
    },
    {
      title: `SPY 30일 수익률(%) · ${Math.round(o.heatMax * 100)} 미만 음영`,
      h: 80,
      zone: { thr: o.heatMax * 100, dir: "le" },
      series: [{ v: days.map((d) => (d.ind.heat == null ? null : d.ind.heat * 100)), color: "--ink", w: 1.3 }],
    },
    {
      title: "매수 조건 타임라인 / 보유 자산",
      h: 91,
      strip: {
        labels: ["수준", "구조", "프리미엄", "과열X", "4/4"],
        rows: ["level", "ratio", "prem", "heat", "all"].map((k) => days.map((d) => d.cond[k])),
        hold: days.map((d) => (d.holding.SVIX ? "SVIX" : "CASH")),
      },
      xAxis: true,
    },
  ];
  const legend = [
    ["--svix", "SVIX"],
    ["--sgov", "SGOV"],
    ["--soxx", "SPY"],
    ["--sma20", "50일선"],
    ["--met", "조건 충족"],
    ["--bad", "매도선"],
  ];
  return { specs, legend };
}

const JUDGE = { BUY: "▲ SVIX 매수 신호", SELL: "▼ SVIX 매도 신호", HOLD_SVIX: "SVIX 유지", HOLD_CASH: "SGOV 유지" };

function tipHtml(d, pin, isLatest) {
  const ok = (b) => (b ? `<span class="ok">✓</span>` : `<span class="muted">✗</span>`);
  const { ind: I, cond: C } = d;
  const synth = d.date < MODEL.realStart;
  return `<div><span class="t-date">${kdate(d.date)}</span>${isLatest ? ` <span class="muted">(최신)</span>` : ""}${
    pin ? `<span class="pin">📌 고정됨 · 다시 탭하면 해제</span>` : ""
  }</div>
  <div class="t-grid num">
    <span>SVIX ${f2(I.svix)}${synth ? " (합성)" : ""}</span><span>VIX ${f2(I.vix)} ${ok(C.level)}${C.dip ? " (눌림 면제)" : ""}</span><span>VIX/VIX3M ${f2(I.ratio)} ${ok(C.ratio)}</span>
    <span>VIX−실현 ${signedPt(I.prem)} ${ok(C.prem)}</span><span>SPY 30일 ${spct(I.heat)} ${ok(C.heat)}</span><span>50일선 ${spct(I.gap)}</span>
  </div>
  <div class="t-grid"><span>보유: <b>${NAME[Object.keys(d.holding)[0]]}</b></span><span>판정: <b>${JUDGE[d.action.type]}</b>${
    d.action.type === "SELL" ? ` (${d.action.why.map((k) => WHY[k]).join("·")})` : ""
  }</span></div>`;
}

// ---------- backtest ----------
function renderBacktest() {
  const D = DATA.vix.dates;
  const st = MODEL.stats;
  const o = MODEL.opts;
  $("#btnote").textContent = `${MODEL.days[0].date} ~ ${MODEL.days.at(-1).date} · 매매비용 편도 ${o.cost * 100}% · 신호는 종가, 체결은 다음 거래일 시가 · SVIX 보유 기간은 전체의 ${pct(st.strategy.exposure, 0)}, 나머지는 SGOV(${MODEL.cash.sgovStart} 이전 BIL)`;
  const row = (name, s, extra = "") =>
    `<tr><td>${name}</td><td class="${s.cagr < 0 ? "neg" : ""}">${spct(s.cagr)}</td><td class="neg">${pct(s.mdd)}</td><td>${s.sharpe.toFixed(2)}</td><td>${mult(s.final)}</td><td>${extra}</td></tr>`;
  const tr = (s) => `${s.trades}회 · ${pct(s.winRate, 0)}`;
  const p = (name, from, to) => {
    const s = periodStats(MODEL, D, from, to);
    return row(name, s, tr(s));
  };
  $("#stats").innerHTML = `<thead><tr><th></th><th>연평균</th><th>최대 낙폭</th><th>샤프</th><th>최종</th><th>거래 / 승률</th></tr></thead><tbody>
    ${row("<b>전략</b>", st.strategy, tr(st.strategy))}
    ${row("보조 지표 없이", PLAIN.stats.strategy, tr(PLAIN.stats.strategy))}
    ${row("SVIX 보유", st.SVIX)}
    ${row("UVIX 보유", st.UVIX)}
    ${row("SPY 보유", st.SPY)}
    <tr class="sub"><td colspan="6">전략 기간별</td></tr>
    ${p("2011~2018 합성", "2011-01-01", "2018-12-31")}
    ${p("2019~현재", "2018-12-31")}
    ${p("2022.3~ 실제 가격", MODEL.realStart)}</tbody>`;
  const trades = MODEL.trades.slice().reverse();
  $("#tradecount").textContent = `(${MODEL.trades.filter((t) => !t.open).length}회${MODEL.trades.some((t) => t.open) ? " + 보유 중 1" : ""})`;
  $("#trades").innerHTML = `<thead><tr><th>신호일</th><th>진입일</th><th>진입가</th><th>청산일</th><th>청산가</th><th>매도 사유</th><th>가격</th><th>수익률</th></tr></thead><tbody>${trades
    .map(
      (t) =>
        `<tr><td>${t.signalDate}</td><td>${t.entryDate}</td><td>${f2(t.entryPrice)}</td><td>${t.exitDate ?? "보유 중"}</td><td>${f2(t.exitPrice)}</td><td>${
          t.open ? "–" : t.why.map((k) => WHY[k]).join("·")
        }</td><td>${t.synthetic ? "합성" : "실제"}</td><td class="${t.ret > 0 ? "pos" : "neg"}">${spct(t.ret)}</td></tr>`,
    )
    .join("")}</tbody>`;
}

function equitySeries() {
  const cut = (v) => v.slice(MODEL.s0);
  return [
    { name: "SPY 보유", v: cut(MODEL.bench.SPY), color: "--soxx", w: 1.2 },
    { name: "SVIX 보유", v: cut(MODEL.bench.SVIX), color: "--svix", w: 1.2 },
    { name: "전략", v: cut(MODEL.equity), color: "--ink", w: 1.8 },
  ];
}

function renderSources() {
  const m = DATA.meta;
  const o = VIX_DEFAULTS;
  $("#sources").textContent = `데이터: VIX·VIX3M·SPY·SVIX·UVIX Yahoo Finance(수정주가), 상장 전 합성 가격은 Cboe SHORTVOL 지수와 VIXY 시가 기반 · 갱신 ${m.updatedAt?.replace("T", " ").replace("Z", " UTC")} · 파라미터: VIX > ${o.vixEnter}(매도 ≤ ${o.vixExit}) 또는 SPY가 50일선 ${spct(o.dipMax, 0)} 아래, VIX/VIX3M < ${o.ratioMax}, VIX − 실현변동성 > ${signedPt(o.premMin)}, SPY 30일 < ${spct(o.heatMax, 0)}`;
}

// ---------- settings ----------
function initSettings(onChange) {
  const form = $("#vixSettings");
  const toggle = () => ($("#svixFields").style.display = form.pos.value === "svix" ? "flex" : "none");
  const sync = () => {
    form.pos.value = settings.pos;
    form.entryPrice.value = settings.entryPrice ?? "";
    toggle();
  };
  form.addEventListener("change", toggle);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    settings = { pos: form.pos.value, entryPrice: form.entryPrice.value || null };
    localStorage.setItem(LS_KEY, JSON.stringify(settings));
    onChange();
  });
  $("#vixReset").addEventListener("click", () => {
    localStorage.removeItem(LS_KEY);
    settings = load();
    sync();
    onChange();
  });
  sync();
}

export const vixView = { compute, summary: () => describe(today()), renderBanners, renderAction, renderGauges, renderState, renderBacktest, renderSources, chartSpecs, tipHtml, equitySeries, initSettings };
