#!/usr/bin/env python3
"""Fetch market data for the Fear Sniper action page.

Writes (relative to this file's parent dir, i.e. action/data/):
  prices.json  - daily adjusted OHLC (open/close only) for SOXX, SOXL, SGOV, BIL, ^VIX
                 aligned on the SOXX trading calendar
  nfci.json    - weekly Chicago Fed NFCI (observation date = Friday)
  meta.json    - last update time and last trading date

No API keys are used: prices come from yfinance, NFCI from FRED (fallback: Chicago Fed CSV).
"""
from __future__ import annotations

import io
import json
import math
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd
import yfinance as yf

START = "2009-01-01"
TICKERS = ["SOXX", "SOXL", "SGOV", "BIL", "^VIX"]
NFCI_URL = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=NFCI"
NFCI_FALLBACK_URL = "https://www.chicagofed.org/-/media/publications/nfci/nfci-data-series-csv.csv"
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


def _get(url: str, timeout: int = 60) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (fear-sniper-data)"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode()


def _nfci_fred() -> pd.DataFrame:
    df = pd.read_csv(io.StringIO(retry(lambda: _get(NFCI_URL), tries=3)))
    df = df.iloc[:, :2]
    df.columns = ["date", "v"]
    return df


def _nfci_chicagofed() -> pd.DataFrame:
    df = pd.read_csv(io.StringIO(retry(lambda: _get(NFCI_FALLBACK_URL), tries=3)))
    df = df[["Friday_of_Week", "NFCI"]]
    df.columns = ["date", "v"]
    df["date"] = pd.to_datetime(df["date"], format="%m/%d/%Y").dt.strftime("%Y-%m-%d")
    return df


def fetch_nfci() -> tuple[dict, str]:
    """Try FRED and the Chicago Fed CSV; keep whichever has the most recent observation."""
    best, best_src = None, None
    for src, fn in (("fred", _nfci_fred), ("chicagofed", _nfci_chicagofed)):
        try:
            df = fn()
        except Exception as e:  # noqa: BLE001
            print(f"NFCI source {src} failed: {e}", file=sys.stderr)
            continue
        df = df[pd.to_numeric(df["v"], errors="coerce").notna()]
        df = df[df["date"] >= "2008-01-01"]
        if best is None or df["date"].iloc[-1] > best["date"].iloc[-1]:
            best, best_src = df, src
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
    if changed or not (OUT_DIR / "meta.json").exists():
        meta = {
            "updatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "lastDate": prices["dates"][-1],
            "nfciLastObs": nfci["dates"][-1],
            "sources": {"prices": "Yahoo Finance via yfinance (auto_adjust=True)", "nfci": NFCI_URL if nfci_src == "fred" else NFCI_FALLBACK_URL},
        }
        (OUT_DIR / "meta.json").write_text(json.dumps(meta, indent=1))
    print(f"lastDate={prices['dates'][-1]} nfci={nfci['dates'][-1]} changed={changed}")


if __name__ == "__main__":
    main()
