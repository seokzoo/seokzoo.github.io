Fear Sniper (피어 스나이퍼) - today's action page
==================================================

URL: https://seokzoo.github.io/action/

A static rules calculator: it replays the strategy from 2011-01 on daily data, derives the
current state (holding, entry price, armed flag, cooldown) and shows what to do at the next
session's open. Not investment advice.

Files
-----
  index.html, style.css, app.js   UI (vanilla JS, canvas/SVG charts, no external libraries)
  engine.js                       strategy engine (pure ES module, shared by the UI and tests)
  engine.test.mjs                 unit tests: node --test action/engine.test.mjs
  scripts/fetch_data.py           writes data/prices.json, data/nfci.json, data/meta.json
  data/                           committed JSON the page reads (no API keys anywhere)

Data pipeline
-------------
  .github/workflows/update-action-data.yml runs on weekdays after the US close (and on demand),
  fetches data, runs the engine tests and commits action/data if it changed. A successful run
  triggers the existing Pages deploy workflow through workflow_run.

  Prices: yfinance, auto_adjust=True (open and close adjusted by the same factor), aligned on
  the SOXX calendar. NFCI: FRED CSV (no key); the Chicago Fed CSV is the fallback, and the
  source with the most recent observation wins.

  Local refresh:  python3 action/scripts/fetch_data.py   (needs yfinance, pandas)

Rule interpretation (engine.js DEFAULTS)
----------------------------------------
  - Signals on day D's close, fills at the open of D+1. Cost 0.1% per side on traded value.
  - RSI(14) is Wilder's by default (simple-average RSI can be selected in the page settings).
  - NFCI for day D = latest Friday observation with Friday + 5 days <= D (Wednesday release).
    The current vintage is used; revisions are ignored.
  - Weight w = clamp(1.2 / SOXL 20-day annualised log-return stdev, 30%, 100%); rest in SGOV.
  - Armed once SOXX closes above SMA20 on/after the entry day; sells after 2 consecutive
    closes below SMA20 while armed. A close exactly on SMA20 resets the count.
  - Stop: SOXL close <= entry open x 0.7. Takes priority over the SMA20 sell. Buy signals are
    ignored on the 10 trading days after the stop decision day (D+1 .. D+10).
  - Buy signals while holding SOXL are ignored (no add, no rebalancing).
  - Idle asset: SOXX if SOXX close > SMA200, otherwise SGOV. SGOV listed 2020-06; before that
    BIL, rescaled to join SGOV, stands in for the cash leg.

Validation (2011-01 .. 2026-11, data fetched 2026-12-17)
--------------------------------------------------------
                 this engine     original
  CAGR           +51.2%          +53.8%
  Max drawdown   -57.4%          -58.3%
  Sharpe         1.02            1.04
  Trades / win   33 / 70%        33 / 70%
  Final multiple 719x            941x

  Trade count and win rate match exactly; the remaining gap in the multiple is consistent with
  cash-leg (BIL vs other proxy), dividend adjustment and NFCI vintage differences.
  Note: the local fetch could not reach FRED, so the committed NFCI file came from the Chicago
  Fed CSV (last observation 2026-04-24). The scheduled workflow will replace it with FRED data;
  the page shows a warning while the latest NFCI observation is over 3 weeks old.
