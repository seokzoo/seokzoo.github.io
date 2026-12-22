Action Now - today's action page (SOXX tab: Fear Sniper / VIX tab: SVIX switching)
==================================================================================

URL: https://seokzoo.github.io/action/

A static rules calculator: it replays each strategy from 2011-01 on daily data, derives the
current state and shows what to do at the next session's open. Not investment advice.
/action/ opens the SOXX tab, /action/#vix the VIX tab.

Files
-----
  index.html, style.css           page (vanilla JS, canvas/SVG charts, no external libraries)
  app.js                          tabs, shared charts and the SOXX tab
  vix-view.js                     the VIX tab
  ui.js                           formatting and gauge helpers shared by both tabs
  engine.js, vix-engine.js        strategy engines (pure ES modules, shared by the UI and tests)
  *.test.mjs                      node --test action/engine.test.mjs action/vix-engine.test.mjs
  scripts/fetch_data.py           writes data/prices.json, nfci.json, vix.json, meta.json
  scripts/build_svix_history.py   one-off: writes data/svix_synthetic.json (not run daily)
  data/                           committed JSON the page reads (no API keys anywhere)

Data pipeline
-------------
  .github/workflows/update-action-data.yml runs on weekdays after the US close (and on demand),
  fetches data, runs the engine tests and commits action/data if it changed. A successful run
  triggers the existing Pages deploy workflow through workflow_run.

  Prices: yfinance, auto_adjust=True (open and close adjusted by the same factor), aligned on
  the SOXX calendar. NFCI: the Chicago Fed data API
  (api.data.chicagofed.org/NFCI/nfci-data-series-csv.csv, no key) first, then FRED, then the
  legacy chicagofed.org CSV (frozen at 2026-04-24). FRED tends to time out from GitHub Actions.
  VIX tab: ^VIX, ^VIX3M, SPY, SVIX, UVIX from yfinance; gaps in the two indices are filled from
  Cboe's CSV. If this part fails, the old vix.json stays and the SOXX tab still updates.

  Local refresh:  python3 action/scripts/fetch_data.py   (needs yfinance, pandas)

SOXX tab: rule interpretation (engine.js DEFAULTS)
--------------------------------------------------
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

SOXX tab: validation (2011-01 .. 2026-11, data fetched 2026-12-17)
------------------------------------------------------------------
                 this engine     original
  CAGR           +51.2%          +53.8%
  Max drawdown   -57.4%          -58.3%
  Sharpe         1.02            1.04
  Trades / win   33 / 70%        33 / 70%
  Final multiple 719x            941x

  Trade count and win rate match exactly; the remaining gap in the multiple is consistent with
  cash-leg (BIL vs other proxy), dividend adjustment and NFCI vintage differences.

VIX tab: rules (vix-engine.js VIX_DEFAULTS)
-------------------------------------------
  Hold SVIX (100%) while all four are true at the close, otherwise SGOV:
    1. Level    VIX > 20 to enter, VIX > 17 to keep holding. Waived while SPY closes more than
                1% below its 50-day average (dip).
    2. Curve    VIX / VIX3M < 0.98
    3. Premium  VIX - 20-day realised vol of SPY > -2   (close-to-close, annualised, in points)
    4. Heat     SPY 30-day return < 7%                  (no position after a relief rally)
  The dip waiver and the heat filter are the auxiliary indicators; NO_AUX switches both off.
  Fills at the next open, 0.1% per side on each leg, same as the SOXX tab. No stop: the four
  conditions are the only exit. UVIX is never bought (see below).

  Prices before 2022-03-30 are synthetic (SVIX did not exist): Cboe SHORTVOL, the index SVIX
  tracks, minus 6% a year (the gap the real fund showed), opens from VIXY's overnight return.

VIX tab: validation (2011-01-03 .. 2026-12-21)
----------------------------------------------
                          CAGR     Max DD   Sharpe  Trades / win
  Strategy                +49.1%   -31.9%   1.43    158 / 68%
    2011-2018 synthetic   +34.9%   -29.1%   1.30
    2019-                 +64.8%   -31.9%   1.55
    2022-04- real SVIX    +58.3%   -31.3%   1.62
  Without the indicators  +33.4%   -38.0%   1.04    97 / 63%
  SVIX buy and hold        +9.4%   -92.9%   0.50

  How the core rule was chosen: about 110,000 filter/size combinations were screened. The 200
  best of 2011-2018 averaged a Sharpe of 1.24 there and 0.13 afterwards, so the best backtest was
  not used; the rule sits inside a plateau instead.
  How the indicators were chosen: 136 features (NFCI and its sub-indices, SKEW, VVIX, MOVE, implied
  correlation, VIX6M/1Y, credit, rates, dollar, gold, sector and trend measures) were tested as an
  extra filter and as an extra reason to hold. SPY heat and SPY dip improved both halves over a wide
  range of thresholds. Redoing the search on 400 randomly shifted SPY series never matched the real
  result (best Sharpe: 95th percentile 1.20, actual 1.47). A third indicator only traded CAGR for
  Sharpe. Moving any one threshold a step leaves Sharpe between 1.08 and 1.45.

  Expect less live. Re-choosing from past data only, each year of 2015-2026:
                                      Sharpe     CAGR      Max DD
    thresholds, no indicators         0.7-0.8    22-23%    -45% .. -61%
    thresholds, these two indicators  1.1-1.2    31-39%    -41% .. -52%
    the indicator itself as well      0.6-0.9    9-26%     -25% .. -33%

  NFCI was rejected: a 4-week fall in NFCI as an extra reason to hold gives CAGR 54%, Sharpe 1.19
  on today's revised series, but Sharpe 0.59 and an 80% drawdown on the values actually published
  each week (ALFRED vintages, 2011-05 on). The revisions leak the future. The SOXX tab only uses the
  sign of the NFCI level: replayed on the same vintages its trades and results do not change.

  Sensitivity               CAGR     Max DD   Sharpe
  Fill at the next close    +29.5%   -46.8%   0.97
  Cost 0.3% per side        +37.7%   -36.9%   1.18
  UVIX 30% if ratio > 1.1   +58.4%   -31.9%   1.51    without 2020-03: +49.2%, 1.39
  Actual SVXY (-1x) prices  +48.2%   -31.9%   1.40    for 2011-10 .. 2018-02
  Worst day while holding: -21% (2021-01-27). In SGOV on 2018-02-05 and 2024-08-05.
