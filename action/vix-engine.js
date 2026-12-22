// VIX tab strategy engine: hold SVIX only while volatility is expensive but calm, otherwise SGOV.
// Pure ES module, shared by the UI and the tests. Judged on day D's close, executed at the open of D+1.
import { sma, realizedVol, cashSeries, perf } from "./engine.js";

export const NO_AUX = { dipMax: -Infinity, heatMax: Infinity }; // the rule without the two SPY indicators

export const VIX_DEFAULTS = {
  start: "2011-01-01",
  vixEnter: 20, // buy while VIX > 20 ...
  vixExit: 17, // ... and keep holding until VIX <= 17
  dipDays: 50, // the VIX level is waived while SPY closes more than 1% below its 50-day average
  dipMax: -0.01,
  ratioMax: 0.98, // VIX / VIX3M must stay below this (term structure not inverted)
  premMin: -2, // VIX - 20-day realised vol of SPY (points) must stay above this
  rvDays: 20,
  heatDays: 30, // no position after a relief rally: SPY's 30-day return must stay below 7%
  heatMax: 0.07,
  cost: 0.001, // one-way
};

// Joins the synthetic pre-listing series to the real one, scaling it to the first real close.
export function spliceSeries(dates, real, synth, synthDates) {
  const n = dates.length;
  const first = real.c.findIndex((v) => v != null);
  const at = new Map(synthDates.map((d, k) => [d, k]));
  const c = new Array(n).fill(null),
    o = new Array(n).fill(null);
  const join = first >= 0 ? synth.c[at.get(dates[first])] : null;
  const scale = join ? real.c[first] / join : 1;
  for (let i = 0; i < n; i++) {
    if (first >= 0 && i >= first) {
      c[i] = real.c[i];
      o[i] = real.o?.[i] ?? null;
      continue;
    }
    const k = at.get(dates[i]);
    if (k == null) continue;
    c[i] = synth.c[k] * scale;
    o[i] = synth.o?.[k] != null ? synth.o[k] * scale : null;
  }
  return { o, c, realStart: first >= 0 ? dates[first] : null };
}

/**
 * vixData: data/vix.json, synth: data/svix_synthetic.json, prices: data/prices.json (cash leg only).
 * override (optional) replaces the position held going into the last day's decision:
 *   { type: "svix" } | { type: "flat" }
 */
export function runVixStrategy(vixData, synth, prices, opt = {}, override = null) {
  const o = { ...VIX_DEFAULTS, ...opt };
  const D = vixData.dates;
  const n = D.length;
  const svix = spliceSeries(D, vixData.SVIX, { o: synth.svixO, c: synth.svixC }, synth.dates);
  const uvix = spliceSeries(D, vixData.UVIX, { c: synth.uvixC }, synth.dates);
  const cashAll = cashSeries(prices);
  const cashAt = new Map(prices.dates.map((d, k) => [d, k]));
  const cash = { o: D.map((d) => cashAll.o[cashAt.get(d)] ?? null), c: D.map((d) => cashAll.c[cashAt.get(d)] ?? null), sgovStart: cashAll.sgovStart };
  const px = { SVIX: svix, CASH: cash };
  const spy = vixData.SPY.c;
  const rv = realizedVol(spy, o.rvDays);
  const ma = sma(spy, o.dipDays);
  const s0 = D.findIndex((d) => d >= o.start);
  if (s0 < 0) throw new Error("no data after start");

  // last known price up to day i, so a missing quote never zeroes the position
  const close = (k, i) => {
    while (i >= 0 && px[k].c[i] == null) i--;
    return i >= 0 ? px[k].c[i] : null;
  };
  const open = (k, i) => px[k].o[i] ?? close(k, i - 1) ?? px[k].c[i];

  let held = "CASH"; // asset held after today's open
  let shares = 1 / close("CASH", s0);
  let entry = null; // { date, price, signalDate }
  let pending = null;
  const days = [],
    trades = [];
  const equity = new Array(n).fill(null);

  for (let i = s0; i < n; i++) {
    let executed = null;
    if (pending) {
      const v = shares * open(held, i) * (1 - 2 * o.cost); // sell one leg, buy the other
      const price = open(pending.to, i);
      if (pending.kind === "BUY") entry = { date: D[i], price: open("SVIX", i), signalDate: pending.signalDate };
      else {
        const exitPrice = open("SVIX", i);
        const ret = (exitPrice * (1 - o.cost)) / (entry.price * (1 + o.cost)) - 1;
        trades.push({ signalDate: entry.signalDate, entryDate: entry.date, entryPrice: entry.price, exitDate: D[i], exitPrice, ret, win: ret > 0, why: pending.why, synthetic: entry.date <= svix.realStart });
        entry = null;
      }
      held = pending.to;
      shares = v / price;
      executed = pending.kind;
      pending = null;
    }
    equity[i] = shares * close(held, i);

    if (override && i === n - 1) {
      held = override.type === "svix" ? "SVIX" : "CASH";
      if (override.type === "svix") entry = { date: null, price: Number(override.entryPrice) || null, manual: true };
      else entry = null;
    }

    const vix = vixData.VIX.c[i],
      vix3m = vixData.VIX3M.c[i];
    const I = { vix, vix3m, svix: svix.c[i], spy: spy[i], ma: ma[i], rv: rv[i] == null ? null : rv[i] * 100 };
    I.ratio = vix != null && vix3m != null ? vix / vix3m : null;
    I.prem = vix != null && I.rv != null ? vix - I.rv : null;
    I.gap = I.ma != null && I.spy != null ? I.spy / I.ma - 1 : null;
    I.heat = I.spy != null && spy[i - o.heatDays] != null ? I.spy / spy[i - o.heatDays] - 1 : null;
    const missing = [I.ratio, I.prem, I.gap, I.heat].includes(null);
    const dip = I.gap != null && I.gap < o.dipMax;
    const cond = {
      dip,
      level: dip || (vix != null && vix > o.vixEnter),
      levelHold: dip || (vix != null && vix > o.vixExit),
      ratio: I.ratio != null && I.ratio < o.ratioMax,
      prem: I.prem != null && I.prem > o.premMin,
      heat: I.heat != null && I.heat < o.heatMax,
    };
    cond.count = [cond.level, cond.ratio, cond.prem, cond.heat].filter(Boolean).length;
    cond.all = cond.count === 4;
    const why = missing ? [] : [!cond.levelHold && "LEVEL", !cond.ratio && "RATIO", !cond.prem && "PREM", !cond.heat && "HEAT"].filter(Boolean);

    let action;
    if (missing) action = { type: held === "SVIX" ? "HOLD_SVIX" : "HOLD_CASH", missing: true };
    else if (held === "SVIX") action = why.length ? { type: "SELL", why } : { type: "HOLD_SVIX" };
    else action = cond.all ? { type: "BUY" } : { type: "HOLD_CASH" };
    if (action.type === "BUY") pending = { kind: "BUY", to: "SVIX", signalDate: D[i] };
    else if (action.type === "SELL") pending = { kind: "SELL", to: "CASH", why };

    days.push({ i, date: D[i], ind: I, cond, holding: { [held]: 1 }, equity: equity[i], action, state: { held, entry: entry ? { ...entry } : null }, executed });
  }
  if (!override && entry) trades.push({ signalDate: entry.signalDate, entryDate: entry.date, entryPrice: entry.price, exitDate: null, exitPrice: null, ret: close("SVIX", n - 1) / entry.price - 1, open: true, synthetic: entry.date <= svix.realStart });

  const rel = (s) => D.map((_, i) => (i >= s0 && s.c[i] != null ? s.c[i] / s.c[s0] : null));
  const bench = { SVIX: rel(svix), UVIX: rel(uvix), SPY: rel(vixData.SPY) };
  const stats = { strategy: perf(D, equity, s0), SVIX: perf(D, bench.SVIX, s0), UVIX: perf(D, bench.UVIX, s0), SPY: perf(D, bench.SPY, s0) };
  const closed = trades.filter((t) => !t.open);
  stats.strategy.trades = closed.length;
  stats.strategy.winRate = closed.length ? closed.filter((t) => t.win).length / closed.length : null;
  stats.strategy.exposure = days.filter((d) => d.holding.SVIX).length / days.length;
  return { days, trades, equity, bench, stats, cash, s0, opts: o, realStart: svix.realStart };
}

// Performance of the strategy between two dates (inclusive), with trades counted by exit date.
export function periodStats(res, dates, from, to = "9999") {
  const a = dates.findIndex((d) => d >= from);
  let b = dates.length - 1;
  while (b > a && dates[b] > to) b--;
  const closed = res.trades.filter((t) => !t.open && t.exitDate >= from && t.exitDate <= to);
  return { ...perf(dates.slice(0, b + 1), res.equity.slice(0, b + 1), Math.max(a, res.s0)), from: dates[Math.max(a, res.s0)], to: dates[b], trades: closed.length, winRate: closed.length ? closed.filter((t) => t.win).length / closed.length : null };
}
