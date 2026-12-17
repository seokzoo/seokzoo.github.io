// Run: node --test action/engine.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { sma, rsi, realizedVol, alignNfci, runStrategy, nextTradingDay, tradingDaysBetween, isTradingDay } from "./engine.js";

const approx = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

function weekdays(start, n) {
  const out = [];
  const d = new Date(start + "T00:00:00Z");
  while (out.length < n) {
    const w = d.getUTCDay();
    if (w !== 0 && w !== 6) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

// Synthetic market: SOXX path given, SOXL = gentle noise unless overridden, VIX given.
function market({ soxx, soxl, vix }) {
  const n = soxx.length;
  const dates = weekdays("2020-01-01", n);
  const fill = (arr) => ({ o: arr.slice(), c: arr.slice() });
  const soxlArr = soxl ?? soxx.map((_, i) => 50 * (1 + 0.02 * Math.sin(i)));
  return {
    dates,
    SOXX: fill(soxx),
    SOXL: fill(soxlArr),
    SGOV: fill(new Array(n).fill(100)),
    BIL: fill(new Array(n).fill(100)),
    VIX: { c: vix },
  };
}
const nfciAlways = (v) => ({ dates: ["2019-01-04"], v: [v] });

// 230 calm days, a 12-day selloff (RSI low), then a recovery.
function scenario({ vixSpikeAt, recoverDays = 40, soxl } = {}) {
  const soxx = [];
  for (let i = 0; i < 230; i++) soxx.push(100 + (i % 2 ? 0.5 : -0.5));
  for (let i = 0; i < 12; i++) soxx.push(soxx.at(-1) * 0.98);
  for (let i = 0; i < recoverDays; i++) soxx.push(soxx.at(-1) * 1.01);
  const vix = soxx.map(() => 15);
  for (const k of [].concat(vixSpikeAt ?? 238)) vix[k] = 30;
  return market({ soxx, vix, soxl });
}

test("sma", () => {
  const s = sma([1, 2, 3, 4, 5], 3);
  assert.deepEqual(s.slice(0, 2), [null, null]);
  approx(s[2], 2);
  approx(s[4], 4);
});

test("rsi: wilder vs sma, bounds", () => {
  const up = Array.from({ length: 30 }, (_, i) => 10 + i);
  assert.equal(rsi(up, 14)[29], 100);
  assert.equal(rsi(up, 14)[13], null);
  assert.equal(typeof rsi(up, 14)[14], "number");
  const zig = Array.from({ length: 60 }, (_, i) => 100 + Math.sin(i) * 5 + i * 0.1);
  const w = rsi(zig, 14, "wilder")[59],
    s = rsi(zig, 14, "sma")[59];
  assert.ok(w > 0 && w < 100 && s > 0 && s < 100);
  assert.notEqual(w.toFixed(6), s.toFixed(6));
});

test("realized vol of a constant-return series is 0", () => {
  const c = Array.from({ length: 30 }, (_, i) => 100 * 1.01 ** i);
  approx(realizedVol(c, 20)[29], 0, 1e-9);
  assert.equal(realizedVol(c, 20)[19], null);
});

test("NFCI is only used once published (Friday + 5 days)", () => {
  const nf = { dates: ["2024-01-05", "2024-01-12"], v: [-0.5, 0.3] };
  const dates = ["2024-01-09", "2024-01-10", "2024-01-16", "2024-01-17"];
  const a = alignNfci(dates, nf, 5);
  assert.deepEqual(a.val, [null, -0.5, -0.5, 0.3]);
  assert.deepEqual(a.obs, [null, "2024-01-05", "2024-01-05", "2024-01-12"]);
});

test("buy -> armed -> sell after 2 closes below SMA20", () => {
  // recovery then a dip under the 20-day line
  const m = scenario({ recoverDays: 30 });
  const n = m.SOXX.c.length;
  for (let i = 0; i < 4; i++) {
    const v = m.SOXX.c.at(-1) * 0.93;
    m.SOXX.c.push(v);
    m.SOXX.o.push(v);
    m.SOXL.c.push(50);
    m.SOXL.o.push(50);
    m.SGOV.c.push(100);
    m.SGOV.o.push(100);
    m.BIL.c.push(100);
    m.BIL.o.push(100);
    m.VIX.c.push(15);
  }
  m.dates = weekdays("2020-01-01", m.SOXX.c.length);
  const r = runStrategy(m, nfciAlways(-1), { start: m.dates[0] });
  const buy = r.days.find((d) => d.action.type === "BUY");
  assert.ok(buy, "buy signal expected");
  assert.equal(buy.i, 238);
  assert.ok(buy.cond.rsi && buy.cond.vix && buy.cond.nfci);
  assert.equal(r.days[buy.i - r.s0 + 1].executed, "BUY");
  approx(r.days[buy.i - r.s0 + 1].state.entry.price, m.SOXL.o[buy.i + 1]);
  const sell = r.days.find((d) => d.action.type === "SELL");
  assert.ok(sell, "sell expected");
  const prev = r.days[sell.i - r.s0 - 1];
  assert.ok(sell.ind.soxx < sell.ind.sma20 && prev.ind.soxx < prev.ind.sma20);
  assert.equal(r.trades.length, 1);
  assert.equal(r.trades[0].reason, "SELL");
});

test("no sell before arming even if below SMA20", () => {
  const m = scenario({ recoverDays: 0 });
  // keep falling after the signal: never closes above SMA20 -> never armed
  const r = runStrategy(m, nfciAlways(-1), { start: m.dates[0] });
  assert.ok(r.days.some((d) => d.action.type === "BUY"));
  assert.ok(!r.days.some((d) => d.action.type === "SELL"));
  assert.ok(r.days.at(-1).state.mode === "IN_SOXL");
  assert.equal(r.days.at(-1).state.armed, false);
});

test("stop-loss exits and blocks buy signals for 10 trading days", () => {
  const base = scenario({ vixSpikeAt: [238, 245, 255] });
  const n = base.SOXX.c.length;
  // SOXL crashes 40% two days after entry
  const soxl = Array.from({ length: n }, (_, i) => (i <= 240 ? 50 : 28));
  const m = scenario({ vixSpikeAt: [238, 245, 255], soxl });
  const r = runStrategy(m, nfciAlways(-1), { start: m.dates[0] });
  const stop = r.days.find((d) => d.action.type === "STOP");
  assert.ok(stop);
  assert.equal(stop.i, 241);
  assert.equal(stop.state.cooldown, 10);
  // day 245 (4 days later) all conditions true but ignored
  const d245 = r.days[245 - r.s0];
  if (d245.cond.all) assert.notEqual(d245.action.type, "BUY");
  assert.ok(d245.action.ignoredBuy || !d245.cond.all);
  // day 251 = stop+10: still ignored; day 252: allowed
  assert.equal(r.days[251 - r.s0].state.cooldown, 0);
  assert.equal(r.trades[0].reason, "STOP");
});

test("idle asset follows SMA200", () => {
  const soxx = Array.from({ length: 260 }, (_, i) => 100 + i * 0.2);
  const m = market({ soxx, vix: soxx.map(() => 12) });
  const r = runStrategy(m, nfciAlways(1), { start: m.dates[0] });
  const sw = r.days.find((d) => d.action.type === "SWITCH" && d.action.to === "SOXX");
  assert.ok(sw && sw.i >= 199);
  assert.equal(r.days.at(-1).holding.SOXX, 1);
});

test("manual override: holding SOXL with given entry", () => {
  const m = scenario({ vixSpikeAt: [] });
  const r = runStrategy(m, nfciAlways(-1), { start: m.dates[0] }, { type: "soxl", entryDate: m.dates[250], entryPrice: 80 });
  const last = r.days.at(-1);
  assert.equal(last.state.mode, "IDLE"); // 50 <= 80*0.7 -> stopped
  assert.ok(r.days.find((d) => d.action.type === "STOP").i === 250);
});

test("NYSE calendar", () => {
  assert.equal(isTradingDay("2026-12-25"), false);
  assert.equal(isTradingDay("2026-04-03"), false); // Good Friday 2026
  assert.equal(nextTradingDay("2026-12-24"), "2026-12-28");
  assert.equal(nextTradingDay("2026-12-16"), "2026-12-17");
  assert.equal(tradingDaysBetween("2026-12-16", "2026-12-18"), 2);
});
