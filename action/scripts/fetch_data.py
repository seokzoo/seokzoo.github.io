#!/usr/bin/env python3
"""Fetch market data for the Action Now page (SOXX and VIX tabs).

Writes (relative to this file's parent dir, i.e. action/data/):
  prices.json  - daily adjusted OHLC (open/close only) for SOXX, SOXL, SGOV, BIL, ^VIX
                 aligned on the SOXX trading calendar
  nfci.json    - weekly Chicago Fed NFCI (observation date = Friday)
  vix.json     - VIX tab: ^VIX, ^VIX3M, SPY, SVIX and UVIX on the same calendar, from 2010-06
  meta.json    - last update time and last trading date

No API keys are used: prices come from yfinance, NFCI from the Chicago Fed data API (fallbacks: FRED, legacy CSV).
If the VIX tab's download fails, the previous vix.json is kept so the SOXX tab still updates.
"""
from __future__ import annotations

import io
import json
import math
import sys
import time
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pandas as pd
import yfinance as yf

START = "2009-01-01"
TICKERS = ["SOXX", "SOXL", "SGOV", "BIL", "^VIX"]
VIX_START = "2010-06-01"  # enough warm-up for 20-day volatility before 2011
VIX_TICKERS = ["^VIX", "^VIX3M", "SPY", "SVIX", "UVIX"]
CBOE_CSV = "https://cdn.cboe.com/api/global/us_indices/daily_prices/{}_History.csv"
# NFCI sources, tried in order. The Chicago Fed data API is the publisher's own feed and is
# reachable from GitHub Actions; FRED often times out there; the legacy CSV stopped updating.
NFCI_SOURCES = {
    "chicagofed-api": "https://api.data.chicagofed.org/NFCI/nfci-data-series-csv.csv",
    "fred": "https://fred.stlouisfed.org/graph/fredgraph.csv?id=NFCI",
    "chicagofed-legacy": "https://www.chicagofed.org/-/media/publications/nfci/nfci-data-series-csv.csv",
}
NFCI_FRESH_DAYS = 14  # stop at the first source whose last observation is this recent
OUT_DIR = Path(__file__).resolve().parent.parent / "data"


def rnd(x: float | None, sig: int = 7):
    if x is None or (isinstance(x, float) and math.isnan(x)):
        return None
    if x == 0:
        return 0.0
    digits = sig - int(math.floor(math.log10(abs(x)))) - 1
    return round(float(x), max(digits, 2))


def retry(fn, tries=4, wait=5):
    for i in range(tries):
        try:
            return fn()
        except Exception as e:  # noqa: BLE001
            if i == tries - 1:
                raise
            print(f"retry {i + 1}: {e}", file=sys.stderr)
            time.sleep(wait * (i + 1))


def fetch_prices() -> dict:
    df = retry(
        lambda: yf.download(
            TICKERS,
            start=START,
            auto_adjust=True,  # adjusts O/H/L/C together for splits & distributions
            progress=False,
            group_by="ticker",
            threads=False,
        )
    )
    soxx = df["SOXX"].dropna(subset=["Close"])
    if len(soxx) < 1000:
        raise RuntimeError("SOXX history looks too short")
    dates = soxx.index
    out: dict = {"dates": [d.strftime("%Y-%m-%d") for d in dates]}
    for t in TICKERS:
        sub = df[t].reindex(dates)
        key = t.replace("^", "")
        entry = {"c": [rnd(v) for v in sub["Close"].tolist()]}
        if t != "^VIX":
            entry["o"] = [rnd(v) for v in sub["Open"].tolist()]
        out[key] = entry
    return out


def fetch_vix(calendar: list[str]) -> dict:
    """VIX tab data on the SOXX calendar. Gaps in Yahoo's VIX/VIX3M are filled from Cboe's own CSV."""
    df = retry(
        lambda: yf.download(VIX_TICKERS, start=VIX_START, auto_adjust=True, progress=False, group_by="ticker", threads=False)
    )
    dates = pd.DatetimeIndex([d for d in calendar if d >= VIX_START])
    out: dict = {"dates": [d.strftime("%Y-%m-%d") for d in dates]}
    for t in VIX_TICKERS:
        sub = df[t].reindex(dates)
        close = sub["Close"]
        key = t.replace("^", "")
        if t.startswith("^") and close.isna().any():
            try:
                raw = pd.read_csv(io.StringIO(retry(lambda: _get(CBOE_CSV.format(key), timeout=30), tries=2)))
                cboe = pd.Series(raw["CLOSE"].values, index=pd.to_datetime(raw["DATE"], format="%m/%d/%Y"))
                close = close.fillna(cboe.reindex(dates))
            except Exception as e:  # noqa: BLE001
                print(f"Cboe {key} fallback failed: {e}", file=sys.stderr)
        if key in ("VIX", "VIX3M", "SPY") and close.notna().sum() < 1000:
            raise RuntimeError(f"{key} history looks too short")
        entry = {"c": [rnd(v) for v in close.tolist()]}
        if key == "SVIX":
            if close.notna().sum() < 250:
                raise RuntimeError("SVIX history looks too short")
            entry["o"] = [rnd(v) for v in sub["Open"].tolist()]
        out[key] = entry
    return out


def _get(url: str, timeout: int = 60) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (fear-sniper-data)"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode()


def _parse_nfci(raw: str) -> pd.DataFrame:
    df = pd.read_csv(io.StringIO(raw))
    if "Friday_of_Week" in df.columns:  # Chicago Fed layout
        df = df[["Friday_of_Week", "NFCI"]]
        df.columns = ["date", "v"]
        df["date"] = pd.to_datetime(df["date"], format="%m/%d/%Y").dt.strftime("%Y-%m-%d")
    else:  # FRED layout: observation_date,NFCI
        df = df.iloc[:, :2]
        df.columns = ["date", "v"]
    df = df[pd.to_numeric(df["v"], errors="coerce").notna()]
    return df[df["date"] >= "2008-01-01"]


def fetch_nfci() -> tuple[dict, str]:
    """Use the first source with a recent observation; otherwise the freshest one that worked."""
    best, best_src = None, None
    fresh_cutoff = (datetime.now(timezone.utc) - timedelta(days=NFCI_FRESH_DAYS)).strftime("%Y-%m-%d")
    for src, url in NFCI_SOURCES.items():
        try:
            df = _parse_nfci(retry(lambda: _get(url, timeout=30), tries=2))
        except Exception as e:  # noqa: BLE001
            print(f"NFCI source {src} failed: {e}", file=sys.stderr)
            continue
        last = df["date"].iloc[-1]
        print(f"NFCI source {src}: last observation {last}")
        if best is None or last > best["date"].iloc[-1]:
            best, best_src = df, src
        if last >= fresh_cutoff:
            break
    if best is None:
        raise RuntimeError("all NFCI sources failed")
    return {"dates": best["date"].tolist(), "v": [round(float(x), 5) for x in best["v"]]}, best_src


def write_if_changed(path: Path, obj) -> bool:
    text = json.dumps(obj, separators=(",", ":"))
    if path.exists() and path.read_text() == text:
        return False
    path.write_text(text)
    return True


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    prices = fetch_prices()
    nfci, nfci_src = fetch_nfci()
    changed = write_if_changed(OUT_DIR / "prices.json", prices)
    changed |= write_if_changed(OUT_DIR / "nfci.json", nfci)
    try:
        changed |= write_if_changed(OUT_DIR / "vix.json", fetch_vix(prices["dates"]))
    except Exception as e:  # noqa: BLE001
        print(f"::warning::VIX tab data not updated, keeping the previous file: {e}", file=sys.stderr)
    if changed or not (OUT_DIR / "meta.json").exists():
        meta = {
            "updatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "lastDate": prices["dates"][-1],
            "nfciLastObs": nfci["dates"][-1],
            "sources": {"prices": "Yahoo Finance via yfinance (auto_adjust=True)", "nfci": NFCI_SOURCES[nfci_src]},
        }
        (OUT_DIR / "meta.json").write_text(json.dumps(meta, indent=1))
    print(f"lastDate={prices['dates'][-1]} nfci={nfci['dates'][-1]} changed={changed}")


if __name__ == "__main__":
    main()
