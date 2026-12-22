// Formatting and small HTML/SVG building blocks shared by the SOXX and VIX tabs.
import { nextTradingDay, lastCompletedSession, tradingDaysBetween } from "./engine.js";

export const $ = (s) => document.querySelector(s);
export const NAME = { SOXL: "SOXL", SOXX: "SOXX", CASH: "SGOV", SVIX: "SVIX" };
export const COLOR = { SOXL: "--soxl", SOXX: "--soxx", CASH: "--sgov", SVIX: "--svix" };

// ---------- formatting ----------
export const f1 = (x) => (x == null ? "–" : x.toFixed(1));
export const f2 = (x) => (x == null ? "–" : x.toFixed(2));
export const pct = (x, d = 1) => (x == null ? "–" : `${(x * 100).toFixed(d)}%`);
export const spct = (x, d = 1) => (x == null ? "–" : `${x > 0 ? "+" : ""}${(x * 100).toFixed(d)}%`);
export const signed = (x, d = 1) => (x == null ? "–" : `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x).toFixed(d)}`);
export const mult = (x) => (x >= 100 ? `${Math.round(x).toLocaleString()}배` : `${x.toFixed(1)}배`);
export const wk = ["일", "월", "화", "수", "목", "금", "토"];
export const kdate = (d) => (d ? `${d.slice(0, 4)}.${d.slice(5, 7)}.${d.slice(8)} (${wk[new Date(d + "T00:00:00Z").getUTCDay()]})` : "–");
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
export const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

// ---------- banners ----------
export function staleBanner(last) {
  const expected = lastCompletedSession(new Date());
  const lag = tradingDaysBetween(last, expected);
  // Opened from a notification that arrived before the page with its data was deployed
  const pushed = new URLSearchParams(location.search).get("d");
  if (pushed > last && pushed <= expected) return `<div class="banner info">방금 받은 알림의 데이터를 배포하는 중입니다. 1~2분 안에 자동으로 바뀝니다.</div>`;
  if (lag >= 2)
    return `<div class="banner bad">⚠ 데이터가 오래되었습니다: 마지막 종가 ${kdate(last)}, 이후 ${lag}거래일이 반영되지 않았습니다. 아래 액션은 최신 시장을 반영하지 않습니다.</div>`;
  if (lag === 1) return `<div class="banner info">최근 거래일(${kdate(expected)}) 종가가 아직 반영되지 않았습니다. 데이터는 매일 미국 장 마감 후 자동 갱신됩니다.</div>`;
  return "";
}

// ---------- action card ----------
// d: { cls, kind, title, sub?, alloc? }, status: orderStatus(), missed: missedSignal() or null
export function showAction(date, d, reason, status, missed) {
  const el = $("#action");
  el.className = `card action-card ${d.cls}`;
  const exec = kdate(nextTradingDay(date));
  const next = d.cls === "t-hold" ? `다음 판정 <b>${exec} 종가 후</b>` : `체결 <b>${exec} 시가 ${status.open}</b>`;
  el.innerHTML = `
    <div class="when"><span>기준 <b>${kdate(date)} 종가</b></span><span>${next}</span></div>
    <div class="chips"><span class="kind">${d.kind}</span><span id="orderStatus" class="status ${status.tone}" data-phase="${status.phase}" aria-live="off">${esc(status.text)}</span></div>
    <div class="title">${esc(d.title)}</div>
    ${d.sub ? `<p class="reason"><b>${esc(d.sub)}</b></p>` : ""}
    <p class="reason muted">사유: ${esc(reason)}</p>
    ${d.alloc ? allocBar(d.alloc) : ""}
    ${missed ? `<div class="missed"><b>${esc(missed.title)}</b> <span class="status ${missed.tone}">${esc(missed.badge)}</span><p>${esc(missed.text)}</p></div>` : ""}`;
}

export function allocBar(alloc) {
  const parts = Object.entries(alloc).filter(([, w]) => w > 0.0001);
  return `<div class="alloc" role="img" aria-label="${parts.map(([k, w]) => `${NAME[k]} ${Math.round(w * 100)}%`).join(", ")}">${parts
    .map(([k, w]) => `<span style="width:${w * 100}%;background:var(${COLOR[k]})"></span>`)
    .join("")}</div><div class="alloc-legend">${parts.map(([k, w]) => `<span><i class="dot" style="background:var(${COLOR[k]})"></i>${NAME[k]} ${Math.round(w * 100)}%</span>`).join("")}</div>`;
}

// ---------- gauges ----------
export function svgBullet({ min, max, value, thr, dir, marks = [] }) {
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

export function svgSpark(vals, thr) {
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

export function gauge({ title, value, unit = "", met, badge, bullet, dist, note, spark, focus, dim }) {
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
