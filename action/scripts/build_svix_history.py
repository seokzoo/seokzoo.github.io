#!/usr/bin/env python3
"""Build the one-off synthetic SVIX / UVIX history used before the real funds listed (2022-03-30).

Writes data/svix_synthetic.json: {dates, svixO, svixC, uvixC}, 2011-01-03 .. 2022-03-30, scaled so
that the last row equals the funds' real (adjusted) close on their first trading day. The engine
rescales it again at runtime, so later splits of the real funds do not matter. Run it only to
regenerate the file; the daily job does not need it.

  close: Cboe SHORTVOL index (the index SVIX tracks; UVIX = -2x its daily return) minus DRAG a year.
         The real funds trailed the index by about 6% a year from 2022-04 to 2026-12.
  open:  previous close x (1 - VIXY overnight return). Against the real SVIX the correlation of
         overnight returns is 0.99. VIXY starts 2011-01-04; before that the open is null.
"""
from __future__ import annotations

import io
import json
from pathlib import Path

import pandas as pd
import yfinance as yf

from fetch_data import OUT_DIR, _get, retry, rnd

SHORTVOL = "https://cdn.cboe.com/api/global/us_indices/daily_prices/SHORTVOL_History.csv"
LISTED = "2022-03-30"
DRAG = 0.06  # per year


def main() -> None:
    raw = pd.read_csv(io.StringIO(retry(lambda: _get(SHORTVOL))))
    index = pd.Series(raw["SHORTVOL"].values, index=pd.to_datetime(raw["DATE"], format="%m/%d/%Y"))
    px = retry(
        lambda: yf.download(["SOXX", "VIXY", "SVIX", "UVIX"], start="2010-12-31", end="2022-04-05", auto_adjust=True, progress=False, group_by="ticker", threads=False)
    )
    dates = px["SOXX"]["Close"].dropna().loc[:LISTED].index
    r = index.reindex(dates).pct_change()
    if r.iloc[1:].isna().any():
        raise RuntimeError("SHORTVOL has gaps on the trading calendar")
    vixy = px["VIXY"].reindex(dates)
    night = vixy["Open"] / vixy["Close"].shift(1) - 1

    def build(lev: float, last: float):
        c = (1 + (lev * r).fillna(0) - DRAG / 252).cumprod()
        c *= last / c.iloc[-1]
        o = c.shift(1) * (1 - lev * night)
        return o, c

    so, sc = build(1, float(px["SVIX"]["Close"].loc[LISTED]))
    _, uc = build(-2, float(px["UVIX"]["Close"].loc[LISTED]))
    keep = dates >= "2011-01-01"
    out = {
        "dates": [d.strftime("%Y-%m-%d") for d in dates[keep]],
        "svixO": [rnd(v) for v in so[keep]],
        "svixC": [rnd(v) for v in sc[keep]],
        "uvixC": [rnd(v) for v in uc[keep]],
    }
    path: Path = OUT_DIR / "svix_synthetic.json"
    path.write_text(json.dumps(out, separators=(",", ":"), allow_nan=False))
    print(f"{path.name}: {len(out['dates'])} rows, {out['dates'][0]} .. {out['dates'][-1]}")


if __name__ == "__main__":
    main()
