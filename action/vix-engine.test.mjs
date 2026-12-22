// Run: node --test action/vix-engine.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { runVixStrategy, spliceSeries, periodStats, NO_AUX } from "./vix-engine.js";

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

const WARM = 60; // days before the scenario starts, enough for the 50-day average

// Calm SPY (realised vol near 0), VIX3M 25, SVIX flat at 10; `vix` fills the days after the warm-up.
function market(vix, { svixO, svixC, vix3m, spy } = {}) {
  const n = WARM + vix.length;
  const dates = weekdays("2023-01-02", n);
  const pad = (a, v) => new Array(WARM).fill(v).concat(a ?? new Array(vix.length).fill(v));
  const flat = new Array(n).fill(100);
  return {
    data: {
      dates,
      VIX: { c: pad(vix, 15) },
      VIX3M: { c: pad(vix3m, 25) },
      SPY: { c: flat.map((v, i) => spy?.[i - WARM] ?? v + (i % 2) * 0.01) },
      SVIX: { o: pad(svixO, 10), c: pad(svixC, 10) },
      UVIX: { c: flat },
    },
    synth: { dates: [], svixO: [], svixC: [], uvixC: [] },
    prices: { dates, SGOV: { o: flat, c: flat }, BIL: { o: flat, c: flat } },
  };
}
const run = (m, override) => runVixStrategy(m.data, m.synth, m.prices, { start: m.data.dates[0] }, override);
const types = (r) => r.days.slice(WARM).map((d) => d.action.type);

test("buys above 20, holds down to 17, sells at 17 or below", () => {
  const r = run(market([20, 20.5, 18, 17.1, 17, 18, 19]));
  assert.deepEqual(types(r), ["HOLD_CASH", "BUY", "HOLD_SVIX", "HOLD_SVIX", "SELL", "HOLD_CASH", "HOLD_CASH"]);
  assert.deepEqual(r.trades[0].why, ["LEVEL"]);
});

test("an inverted term structure blocks entry and forces an exit", () => {
  const r = run(market([24.6, 24, 24, 24.5]));
  assert.deepEqual(types(r), ["HOLD_CASH", "BUY", "HOLD_SVIX", "SELL"]); // 24.6/25 = 0.984, 24.5/25 = 0.98
  assert.deepEqual(r.days.at(-1).action.why, ["RATIO"]);
});

test("realised vol above VIX blocks entry", () => {
  const m = market([22, 22, 22]);
  m.data.SPY.c = m.data.SPY.c.map((v, i) => v * (1 + (i % 2) * 0.05));
  assert.deepEqual(types(run(m)), ["HOLD_CASH", "HOLD_CASH", "HOLD_CASH"]);
});

// A gentle slide keeps realised vol low while SPY drops more than 1% below its 50-day average.
const slide = [99.6, 99.2, 98.8, 98.4, 98.0, 97.6];

test("a dip in SPY waives the VIX level, but not the other conditions", () => {
  const calm = [18, 18, 18, 18, 18, 18];
  const r = run(market(calm, { spy: slide }));
  assert.equal(types(r)[0], "HOLD_CASH");
  const buy = r.days.find((d) => d.action.type === "BUY");
  assert.ok(buy && buy.ind.gap < -0.01 && buy.ind.vix < 20);
  assert.ok(!types(run(market(calm, { spy: slide, vix3m: calm }))).includes("BUY")); // ratio 1.0
  const plain = market(calm, { spy: slide });
  assert.ok(!runVixStrategy(plain.data, plain.synth, plain.prices, { start: plain.data.dates[0], ...NO_AUX }).days.some((d) => d.action.type === "BUY"));
});

test("a 7% rally in 30 days blocks entry and forces an exit", () => {
  const rally = [101.4, 102.8, 104.2, 105.6, 106.9, 107.2];
  const r = run(market([15, 22, 22, 22, 22, 22], { spy: rally }));
  assert.deepEqual(types(r), ["HOLD_CASH", "BUY", "HOLD_SVIX", "HOLD_SVIX", "HOLD_SVIX", "SELL"]);
  assert.deepEqual(r.days.at(-1).action.why, ["HEAT"]);
});

test("signals fill at the next open, with 0.1% on each leg", () => {
  // signal on day 0, buy at 11 on day 1; sell signal on day 2, sell at 13 on day 3
  const r = run(market([22, 22, 16, 15], { svixO: [10, 11, 12, 13], svixC: [10, 11.5, 12.5, 14] }));
  const t = r.trades[0];
  assert.equal(t.entryPrice, 11);
  assert.equal(t.exitPrice, 13);
  approx(r.equity.at(-1), (13 / 11) * 0.998 * 0.998);
  approx(r.equity.at(-3), (11.5 / 11) * 0.998);
});

test("no look-ahead: later data never changes earlier decisions", () => {
  const vix = [22, 21, 19, 23, 25, 24, 18, 16, 21, 22];
  const full = run(market(vix));
  for (let k = 1; k < vix.length; k++) assert.deepEqual(types(run(market(vix.slice(0, k)))), types(full).slice(0, k));
});

test("missing VIX3M keeps the position and is flagged", () => {
  const r = run(market([22, 22, 22], { vix3m: [25, 25, null] }));
  assert.equal(r.days.at(-1).action.type, "HOLD_SVIX");
  assert.equal(r.days.at(-1).action.missing, true);
});

test("manual position decides from what is really held", () => {
  const between = market([15, 18]); // 18 is above the exit line but below the entry line
  assert.equal(run(between, { type: "svix" }).days.at(-1).action.type, "HOLD_SVIX");
  assert.equal(run(between, { type: "flat" }).days.at(-1).action.type, "HOLD_CASH");
  assert.equal(run(market([15, 16]), { type: "svix" }).days.at(-1).action.type, "SELL");
  assert.equal(run(market([22, 22]), { type: "flat" }).days.at(-1).action.type, "BUY");
});

test("synthetic history is rescaled to the first real close", () => {
  const s = spliceSeries(["a", "b", "c", "d"], { c: [null, null, 50, 55], o: [null, null, 49, 51] }, { c: [1, 2, 4], o: [null, 1.5, 3] }, ["a", "b", "c"]);
  assert.deepEqual(s.c, [12.5, 25, 50, 55]);
  assert.deepEqual(s.o, [null, 18.75, 49, 51]);
  assert.equal(s.realStart, "c");
});

// Guards the committed history: a broken data refresh fails the workflow before it is published.
test("committed data reproduces the published backtest", { skip: !existsSync(new URL("./data/vix.json", import.meta.url)) }, () => {
  const read = (f) => JSON.parse(readFileSync(new URL(`./data/${f}`, import.meta.url)));
  const vix = read("vix.json");
  const r = runVixStrategy(vix, read("svix_synthetic.json"), read("prices.json"));
  assert.equal(r.days[0].date, "2011-01-03");
  assert.equal(r.realStart, "2022-03-30");
  assert.ok(r.equity.slice(r.s0).every((v) => v > 0));
  const s = periodStats(r, vix.dates, "2011-01-01", "2026-12-21");
  // published: +49.1%, 1.43, -31.9%, 158 trades. Loose bounds, so small vendor revisions do not block the daily job.
  approx(s.cagr, 0.491, 0.05);
  approx(s.sharpe, 1.43, 0.12);
  approx(s.mdd, -0.319, 0.05);
  approx(s.trades, 158, 8);
  // out of the market through the two volatility crashes
  for (const d of ["2018-02-05", "2018-02-06", "2024-08-05"]) assert.ok(r.days.find((x) => x.date === d).holding.CASH, d);
});
