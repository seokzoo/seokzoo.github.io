// Fear Sniper strategy engine (pure ES module; runs in the browser and in Node for tests).
// Every signal is judged on day D's close and executed at the open of D+1.

export const DEFAULTS = {
  start: "2011-01-01",
  rsiPeriod: 14,
  rsiMethod: "wilder", // "wilder" | "sma"
  rsiMax: 40,
  vixMin: 25,
  nfciMax: 0,
  nfciLagDays: 5, // Friday observation -> usable from the following Wednesday
  volTarget: 1.2,
  wMin: 0.3,
  wMax: 1.0,
  stopLoss: 0.7, // close <= entry * 0.7
  cooldownDays: 10, // buy signals ignored on the 10 trading days after the stop-out decision day
  belowDays: 2, // consecutive closes below SMA20 (after arming) to sell
  cost: 0.001, // one-way
};

// ---------- indicators ----------

export function sma(arr, n) {
  const out = new Array(arr.length).fill(null);
  let sum = 0,
    cnt = 0;
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i];
    if (v == null) {
      sum = 0;
      cnt = 0;
      continue;
    }
    sum += v;
    cnt++;
    if (cnt > n) {
      sum -= arr[i - n];
      cnt = n;
    }
    if (cnt === n) out[i] = sum / n;
  }
  return out;
}

export function rsi(closes, n = 14, method = "wilder") {
  const out = new Array(closes.length).fill(null);
  let start = closes.findIndex((v) => v != null);
  if (start < 0) return out;
  const gains = [],
    losses = [];
  let avgG = 0,
    avgL = 0;
  for (let i = start + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    const g = Math.max(d, 0),
      l = Math.max(-d, 0);
    gains.push(g);
    losses.push(l);
    const k = gains.length;
    if (method === "sma") {
      if (k >= n) {
        let sg = 0,
          sl = 0;
        for (let j = k - n; j < k; j++) {
          sg += gains[j];
          sl += losses[j];
        }
        out[i] = sl === 0 ? 100 : 100 - 100 / (1 + sg / sl);
      }
    } else {
      if (k < n) {
        avgG += g;
        avgL += l;
        continue;
      }
      if (k === n) {
        avgG = (avgG + g) / n;
        avgL = (avgL + l) / n;
      } else {
        avgG = (avgG * (n - 1) + g) / n;
        avgL = (avgL * (n - 1) + l) / n;
      }
      out[i] = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
    }
  }
  return out;
}

// Annualised stdev (sample) of the last n daily log returns.
export function realizedVol(closes, n = 20) {
  const out = new Array(closes.length).fill(null);
  const r = closes.map((c, i) => (i > 0 && c != null && closes[i - 1] != null ? Math.log(c / closes[i - 1]) : null));
  for (let i = n; i < closes.length; i++) {
    const w = r.slice(i - n + 1, i + 1);
    if (w.some((x) => x == null)) continue;
    const m = w.reduce((a, b) => a + b, 0) / n;
    const v = w.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1);
    out[i] = Math.sqrt(v) * Math.sqrt(252);
  }
  return out;
}

const addDays = (iso, k) => {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + k);
  return d.toISOString().slice(0, 10);
};

// For each trading date, the latest NFCI value that had been published by then
// (observation Friday + lagDays <= date).
export function alignNfci(dates, nfci, lagDays = 5) {
  const avail = nfci.dates.map((d) => addDays(d, lagDays));
  const val = [],
    obs = [],
    pub = [];
  let j = -1;
  for (const d of dates) {
    while (j + 1 < avail.length && avail[j + 1] <= d) j++;
    val.push(j >= 0 ? nfci.v[j] : null);
    obs.push(j >= 0 ? nfci.dates[j] : null);
    pub.push(j >= 0 ? avail[j] : null);
  }
  return { val, obs, pub };
}

// Cash leg: SGOV where it exists, BIL (rescaled to join SGOV) before that.
export function cashSeries(prices) {
  const n = prices.dates.length;
  const s = prices.SGOV,
    b = prices.BIL;
  const first = s.c.findIndex((v) => v != null);
  const scale = first >= 0 && b.c[first] ? s.c[first] / b.c[first] : 1;
  const o = new Array(n),
    c = new Array(n);
  for (let i = 0; i < n; i++) {
    if (first >= 0 && i >= first && s.c[i] != null) {
      o[i] = s.o[i] ?? s.c[i];
      c[i] = s.c[i];
    } else {
      o[i] = b.o[i] != null ? b.o[i] * scale : null;
      c[i] = b.c[i] != null ? b.c[i] * scale : null;
    }
  }
  return { o, c, sgovStart: first >= 0 ? prices.dates[first] : null };
}

export function computeIndicators(prices, nfci, opt = {}) {
  const o = { ...DEFAULTS, ...opt };
  const soxx = prices.SOXX.c;
  return {
    rsi: rsi(soxx, o.rsiPeriod, o.rsiMethod),
    sma20: sma(soxx, 20),
    sma200: sma(soxx, 200),
    vol20: realizedVol(prices.SOXL.c, 20),
    vix: prices.VIX.c,
    nfci: alignNfci(prices.dates, nfci, o.nfciLagDays),
  };
}

// ---------- strategy replay ----------

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/**
 * Replays the rules over the whole history.
 * override (optional) forces the user's real position:
 *   { type: "soxl", entryDate, entryPrice }  -> treated as bought at the open of entryDate
 *   { type: "flat" }                         -> treated as not holding SOXL on the last day
 * Returns { days, trades, equity, bench, stats, cash }.
 */
export function runStrategy(prices, nfci, opt = {}, override = null) {
  const o = { ...DEFAULTS, ...opt };
  const D = prices.dates;
  const n = D.length;
  const ind = computeIndicators(prices, nfci, o);
  const cash = cashSeries(prices);
  const px = {
    SOXL: prices.SOXL,
    SOXX: prices.SOXX,
    CASH: { o: cash.o, c: cash.c },
  };
  const s0 = D.findIndex((d) => d >= o.start);
  if (s0 < 0) throw new Error("no data after start");

  let ovIdx = -1;
  if (override?.type === "soxl" && override.entryDate) {
    ovIdx = D.findIndex((d) => d >= override.entryDate);
  } else if (override?.type === "flat") ovIdx = n - 1;

  // state
  let mode = "IDLE"; // IDLE | IN_SOXL
  let idleAsset = "CASH";
  let entry = null; // { date, price, weight, signalDate }
  let armed = false,
    below = 0,
    cooldown = 0; // trading days left during which buy signals are ignored
  let pending = null; // target allocation to execute next open
  let shares = { CASH: 1 / cash.c[s0] }; // equity = 1 at first close, parked in cash
  let curTarget = { CASH: 1 };

  const days = [];
  const trades = [];
  const equity = new Array(n).fill(null);
  let lastTradeOpen = null;

  const value = (i, field) =>
    Object.entries(shares).reduce((a, [k, q]) => a + q * (px[k][field][i] ?? px[k].c[i - 1] ?? 0), 0);

  for (let i = s0; i < n; i++) {
    let executed = null;
    // 1) execute pending order at today's open
    if (pending && i > s0) {
      const vOpen = value(i, "o");
      let turnover = 0;
      const keys = new Set([...Object.keys(shares), ...Object.keys(pending.target)]);
      for (const k of keys) {
        const cur = (shares[k] || 0) * px[k].o[i];
        turnover += Math.abs((pending.target[k] || 0) * vOpen - cur);
      }
      const vNet = vOpen - turnover * o.cost;
      shares = {};
      for (const [k, w] of Object.entries(pending.target)) if (w > 0) shares[k] = (w * vNet) / px[k].o[i];
      curTarget = pending.target;
      executed = pending;
      if (pending.kind === "BUY") {
        entry.price = prices.SOXL.o[i];
        entry.date = D[i];
        lastTradeOpen = { entryDate: D[i], entryPrice: entry.price, weight: entry.weight, signalDate: entry.signalDate };
      } else if ((pending.kind === "SELL" || pending.kind === "STOP") && lastTradeOpen) {
        const exitPrice = prices.SOXL.o[i];
        const ret = (exitPrice * (1 - o.cost)) / (lastTradeOpen.entryPrice * (1 + o.cost)) - 1;
        trades.push({ ...lastTradeOpen, exitDate: D[i], exitPrice, ret, reason: pending.kind, win: ret > 0 });
        lastTradeOpen = null;
      }
      pending = null;
    }

    // user override of the real position
    if (i === ovIdx) {
      if (override.type === "soxl") {
        mode = "IN_SOXL";
        const p = Number(override.entryPrice) || prices.SOXL.o[i];
        entry = { date: D[i], price: p, weight: override.weight ?? null, signalDate: null, manual: true };
        armed = false;
        below = 0;
        cooldown = 0;
      } else if (override.type === "flat") {
        if (mode === "IN_SOXL") {
          mode = "IDLE";
          entry = null;
          armed = false;
          below = 0;
        }
        curTarget = { [idleAsset]: 1 };
      }
    }

    equity[i] = value(i, "c");
    const holding = { ...curTarget };

    // 2) indicators & conditions at today's close
    const c = prices.SOXX.c[i];
    const I = {
      soxx: c,
      soxl: prices.SOXL.c[i],
      rsi: ind.rsi[i],
      vix: ind.vix[i],
      nfci: ind.nfci.val[i],
      nfciObs: ind.nfci.obs[i],
      nfciPub: ind.nfci.pub[i],
      sma20: ind.sma20[i],
      sma200: ind.sma200[i],
      vol20: ind.vol20[i],
    };
    I.w = I.vol20 != null ? clamp(o.volTarget / Math.max(I.vol20, 1e-9), o.wMin, o.wMax) : null;
    I.gap20 = I.sma20 ? c / I.sma20 - 1 : null;
    I.gap200 = I.sma200 ? c / I.sma200 - 1 : null;
    const cond = {
      rsi: I.rsi != null && I.rsi <= o.rsiMax,
      vix: I.vix != null && I.vix >= o.vixMin,
      nfci: I.nfci != null && I.nfci <= o.nfciMax,
    };
    cond.count = (cond.rsi ? 1 : 0) + (cond.vix ? 1 : 0) + (cond.nfci ? 1 : 0);
    cond.all = cond.count === 3;
    const wantIdle = I.sma200 != null && c > I.sma200 ? "SOXX" : "CASH";

    // 3) decide
    let action;
    const cooldownBefore = cooldown;
    if (mode === "IN_SOXL") {
      if (c > I.sma20) {
        armed = true;
        below = 0;
      } else if (c < I.sma20) below++;
      else below = 0;
      const stopPx = entry.price * o.stopLoss;
      I.stopPx = stopPx;
      I.pnl = I.soxl / entry.price - 1;
      if (I.soxl <= stopPx) {
        action = { type: "STOP", to: wantIdle, reason: `SOXL 종가 ${fmt(I.soxl)} ≤ 손절가 ${fmt(stopPx)} (진입가×${o.stopLoss})` };
        mode = "IDLE";
        idleAsset = wantIdle;
        cooldown = o.cooldownDays;
        entry = null;
        armed = false;
        below = 0;
        pending = { kind: "STOP", target: { [wantIdle]: 1 } };
      } else if (armed && below >= o.belowDays) {
        action = { type: "SELL", to: wantIdle, reason: `20일선 회복 후 ${below}거래일 연속 20일선 아래 마감` };
        mode = "IDLE";
        idleAsset = wantIdle;
        entry = null;
        armed = false;
        below = 0;
        pending = { kind: "SELL", target: { [wantIdle]: 1 } };
      } else {
        action = {
          type: "HOLD_SOXL",
          reason: cond.all ? "보유 중 매수 신호 재발생 → 무시(추가 매수 없음)" : armed ? `armed · 20일선 아래 ${below}일` : "20일선 위 마감 대기(미 armed)",
        };
      }
    } else {
      if (cooldown > 0) cooldown--; // today's decision is inside the cooldown window
      const inCooldown = cooldownBefore > 0;
      if (cond.all && !inCooldown && I.w != null) {
        action = { type: "BUY", w: I.w, from: idleAsset, reason: `RSI ${I.rsi.toFixed(1)} ≤ ${o.rsiMax}, VIX ${I.vix.toFixed(1)} ≥ ${o.vixMin}, NFCI ${I.nfci.toFixed(2)} ≤ ${o.nfciMax}` };
        mode = "IN_SOXL";
        entry = { date: null, price: null, weight: I.w, signalDate: D[i] };
        armed = false;
        below = 0;
        pending = { kind: "BUY", target: { SOXL: I.w, CASH: 1 - I.w } };
      } else if (wantIdle !== idleAsset || !sameTarget(curTarget, { [wantIdle]: 1 })) {
        action = {
          type: "SWITCH",
          from: idleAsset,
          to: wantIdle,
          reason: `SOXX ${wantIdle === "SOXX" ? ">" : "≤"} 200일선`,
          ignoredBuy: cond.all && inCooldown,
        };
        idleAsset = wantIdle;
        pending = { kind: "SWITCH", target: { [wantIdle]: 1 } };
      } else {
        action = {
          type: "HOLD_IDLE",
          asset: idleAsset,
          reason: cond.all && inCooldown ? `매수 신호 발생했으나 손절 쿨다운 중 → 무시` : `매수 조건 ${cond.count}/3 충족`,
          ignoredBuy: cond.all && inCooldown,
        };
      }
    }

    days.push({
      i,
      date: D[i],
      ind: I,
      cond,
      holding,
      equity: equity[i],
      action,
      state: {
        mode,
        idleAsset,
        entry: entry ? { ...entry } : null,
        armed,
        below,
        cooldown,
      },
      executed: executed?.kind ?? null,
    });
  }
  if (lastTradeOpen) trades.push({ ...lastTradeOpen, exitDate: null, exitPrice: null, ret: prices.SOXL.c[n - 1] / lastTradeOpen.entryPrice - 1, open: true });

  const bench = {
    SOXL: D.map((_, i) => (i >= s0 ? prices.SOXL.c[i] / prices.SOXL.c[s0] : null)),
    SOXX: D.map((_, i) => (i >= s0 ? prices.SOXX.c[i] / prices.SOXX.c[s0] : null)),
  };
  const stats = {
    strategy: perf(D, equity, s0),
    SOXL: perf(D, bench.SOXL, s0),
    SOXX: perf(D, bench.SOXX, s0),
  };
  const closed = trades.filter((t) => !t.open);
  stats.strategy.trades = closed.length;
  stats.strategy.winRate = closed.length ? closed.filter((t) => t.win).length / closed.length : null;
  return { days, trades, equity, bench, stats, cash, s0, opts: o, ind };
}

function sameTarget(a, b) {
  const ka = Object.keys(a).filter((k) => a[k] > 0),
    kb = Object.keys(b).filter((k) => b[k] > 0);
  return ka.length === kb.length && ka.every((k) => Math.abs(a[k] - (b[k] || 0)) < 1e-9);
}

export function perf(dates, eq, s0) {
  const e = eq.slice(s0);
  const rets = [];
  for (let i = 1; i < e.length; i++) rets.push(e[i] / e[i - 1] - 1);
  const years = (Date.parse(dates[dates.length - 1]) - Date.parse(dates[s0])) / (365.25 * 864e5);
  const final = e[e.length - 1] / e[0];
  let peak = -Infinity,
    mdd = 0;
  for (const v of e) {
    peak = Math.max(peak, v);
    mdd = Math.min(mdd, v / peak - 1);
  }
  const m = rets.reduce((a, b) => a + b, 0) / rets.length;
  const sd = Math.sqrt(rets.reduce((a, b) => a + (b - m) ** 2, 0) / (rets.length - 1));
  return { final, cagr: final ** (1 / years) - 1, mdd, sharpe: (m / sd) * Math.sqrt(252), years };
}

function fmt(x) {
  return x == null ? "–" : x.toFixed(2);
}

// ---------- calendar helpers ----------

function easter(y) {
  const a = y % 19,
    b = Math.floor(y / 100),
    c = y % 100,
    d = Math.floor(b / 4),
    e = b % 4,
    f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30,
    i = Math.floor(c / 4),
    k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7,
    m = Math.floor((a + 11 * h + 22 * l) / 451),
    month = Math.floor((h + l - 7 * m + 114) / 31),
    day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(y, month - 1, day));
}

const iso = (d) => d.toISOString().slice(0, 10);
const nthDow = (y, m, dow, nth) => {
  const d = new Date(Date.UTC(y, m, 1));
  const shift = (dow - d.getUTCDay() + 7) % 7;
  return new Date(Date.UTC(y, m, 1 + shift + 7 * (nth - 1)));
};
const lastDow = (y, m, dow) => {
  const d = new Date(Date.UTC(y, m + 1, 0));
  return new Date(Date.UTC(y, m, d.getUTCDate() - ((d.getUTCDay() - dow + 7) % 7)));
};
const observed = (d) => {
  const w = d.getUTCDay();
  if (w === 6) return new Date(d.getTime() - 864e5);
  if (w === 0) return new Date(d.getTime() + 864e5);
  return d;
};

export function nyseHolidays(y) {
  const g = easter(y);
  const list = [
    observed(new Date(Date.UTC(y, 0, 1))),
    nthDow(y, 0, 1, 3),
    nthDow(y, 1, 1, 3),
    new Date(g.getTime() - 2 * 864e5),
    lastDow(y, 4, 1),
    observed(new Date(Date.UTC(y, 5, 19))),
    observed(new Date(Date.UTC(y, 6, 4))),
    nthDow(y, 8, 1, 1),
    nthDow(y, 10, 4, 4),
    observed(new Date(Date.UTC(y, 11, 25))),
  ];
  return new Set(list.map(iso).filter((d) => d.startsWith(String(y))));
}

export function isTradingDay(isoDate) {
  const d = new Date(isoDate + "T00:00:00Z");
  const w = d.getUTCDay();
  if (w === 0 || w === 6) return false;
  return !nyseHolidays(d.getUTCFullYear()).has(isoDate);
}

export function nextTradingDay(isoDate) {
  let d = addDays(isoDate, 1);
  while (!isTradingDay(d)) d = addDays(d, 1);
  return d;
}

// Trading sessions strictly after `from` and up to and including `to`.
export function tradingDaysBetween(from, to) {
  let k = 0,
    d = from;
  while (d < to) {
    d = addDays(d, 1);
    if (isTradingDay(d)) k++;
  }
  return k;
}

// Most recent session whose close (16:00 ET, +30 min buffer for data) has passed at `now`.
export function lastCompletedSession(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  let d = `${parts.year}-${parts.month}-${parts.day}`;
  const mins = Number(parts.hour) * 60 + Number(parts.minute);
  if (!(isTradingDay(d) && mins >= 16 * 60 + 30)) {
    d = addDays(d, -1);
    while (!isTradingDay(d)) d = addDays(d, -1);
  }
  return d;
}
