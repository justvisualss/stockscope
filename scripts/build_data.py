#!/usr/bin/env python3
"""Daily data builder. Free sources only, no API keys.
- Nasdaq public screener: universe, price, change, volume, market cap, sector, industry, country, IPO year
- Yahoo chart endpoint: 1y daily OHLCV -> technicals + chart history
- SEC XBRL frames: fundamentals (EPS, revenue, margins, ROE, debt...)
Outputs: public/data/stocks.json, public/data/history/<T>.json, public/data/meta.json
Usage: python scripts/build_data.py [--limit N] [--workers 8]
"""
import argparse, json, math, os, sys, time, urllib.request, urllib.parse, gzip, io, datetime as dt
from concurrent.futures import ThreadPoolExecutor

OUT = os.path.join(os.path.dirname(__file__), "..", "public", "data")
SEC_UA = os.environ.get("SEC_USER_AGENT", "StockScreener research contact@example.com")
BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"


def get(url, ua=BROWSER_UA, tries=4, timeout=30):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": ua, "Accept": "application/json, text/plain, */*", "Accept-Encoding": "gzip"})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                data = r.read()
                if r.headers.get("Content-Encoding") == "gzip":
                    data = gzip.decompress(data)
                return json.loads(data)
        except Exception as e:
            if i == tries - 1:
                print("FAIL", url[:90], e, file=sys.stderr)
                return None
            time.sleep(1.5 * (i + 1))


def num(s):
    if s is None:
        return None
    s = str(s).replace("$", "").replace(",", "").replace("%", "").strip()
    try:
        v = float(s)
        return v if math.isfinite(v) else None
    except ValueError:
        return None


# ---------- 1. universe from Nasdaq screener ----------
def load_universe():
    rows = {}
    for ex in ("nasdaq", "nyse", "amex"):
        d = get(f"https://api.nasdaq.com/api/screener/stocks?tableonly=true&download=true&exchange={ex}")
        for r in (d or {}).get("data", {}).get("rows", []) or []:
            t = r["symbol"].strip().upper().replace("/", "-")
            if not t or "^" in t:
                continue
            rows[t] = {
                "t": t, "n": r.get("name", "").replace(" Common Stock", "").replace(" Ordinary Shares", "").strip(),
                "ex": ex.upper(), "sec": r.get("sector") or "", "ind": r.get("industry") or "",
                "cty": r.get("country") or "", "price": num(r.get("lastsale")), "chg": num(r.get("pctchange")),
                "vol": num(r.get("volume")), "mcap": num(r.get("marketCap")), "ipo": num(r.get("ipoyear")),
            }
    return rows


# ---------- 2. technicals from Yahoo ----------
def sma(a, n):
    return sum(a[-n:]) / n if len(a) >= n else None


def rsi(c, n=14):
    if len(c) < n + 1:
        return None
    g = l = 0.0
    for i in range(1, n + 1):
        d = c[i] - c[i - 1]
        g += max(d, 0); l += max(-d, 0)
    g /= n; l /= n
    for i in range(n + 1, len(c)):
        d = c[i] - c[i - 1]
        g = (g * (n - 1) + max(d, 0)) / n
        l = (l * (n - 1) + max(-d, 0)) / n
    return 100.0 if l == 0 else 100 - 100 / (1 + g / l)


def pct(a, b):
    return (a / b - 1) * 100 if a and b else None


def technicals(t, spy_ret):
    sym = t.replace(".", "-")
    d = get(f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(sym)}?range=2y&interval=1d", tries=3)
    try:
        res = d["chart"]["result"][0]
        q = res["indicators"]["quote"][0]
        ts = res["timestamp"]
    except Exception:
        return None, None
    bars = [(ts[i], q["open"][i], q["high"][i], q["low"][i], q["close"][i], q["volume"][i]) for i in range(len(ts))
            if None not in (q["open"][i], q["high"][i], q["low"][i], q["close"][i])]
    if len(bars) < 20:
        return None, None
    c = [b[4] for b in bars]; h = [b[2] for b in bars]; lo = [b[3] for b in bars]; v = [b[5] or 0 for b in bars]
    last = c[-1]
    trs = [max(h[i] - lo[i], abs(h[i] - c[i - 1]), abs(lo[i] - c[i - 1])) for i in range(1, len(c))]
    rets = [c[i] / c[i - 1] - 1 for i in range(1, len(c))]
    def vol(n):
        r = rets[-n:]
        if len(r) < 2: return None
        m = sum(r) / len(r)
        return math.sqrt(sum((x - m) ** 2 for x in r) / (len(r) - 1)) * 100
    yr = dt.datetime.fromtimestamp(bars[-1][0], dt.timezone.utc).year
    ytd_base = next((b[4] for b in reversed(bars) if dt.datetime.fromtimestamp(b[0], dt.timezone.utc).year < yr), None)
    w52 = c[-252:]; h52 = max(h[-252:]); l52 = min(lo[-252:])
    beta = None
    if spy_ret:
        n = min(len(rets), len(spy_ret), 252)
        a, b = rets[-n:], spy_ret[-n:]
        if n > 60:
            ma, mb = sum(a) / n, sum(b) / n
            cov = sum((a[i] - ma) * (b[i] - mb) for i in range(n)); var = sum((x - mb) ** 2 for x in b)
            beta = cov / var if var else None
    avgv = sma(v, 63)
    s20, s50, s200 = sma(c, 20), sma(c, 50), sma(c, 200)
    tech = {
        "sma20": pct(last, s20), "sma50": pct(last, s50), "sma200": pct(last, s200),
        "rsi": rsi(c[-120:]), "atr": sum(trs[-14:]) / 14 if len(trs) >= 14 else None,
        "pW": pct(last, c[-6]) if len(c) > 5 else None, "pM": pct(last, c[-22]) if len(c) > 21 else None,
        "pQ": pct(last, c[-64]) if len(c) > 63 else None, "pH": pct(last, c[-127]) if len(c) > 126 else None,
        "pY": pct(last, c[-253]) if len(c) > 252 else None, "pYTD": pct(last, ytd_base),
        "h52": pct(last, h52), "l52": pct(last, l52), "hi20": pct(last, max(h[-20:])), "lo20": pct(last, min(lo[-20:])),
        "hi50": pct(last, max(h[-50:])), "lo50": pct(last, min(lo[-50:])), "ath": pct(last, max(h)), "atl": pct(last, min(lo)),
        "volW": vol(5), "volM": vol(21), "beta": beta, "avgv": avgv, "relv": (v[-1] / avgv) if avgv else None,
        "gap": pct(bars[-1][1], c[-2]), "chgo": pct(last, bars[-1][1]),
        "price": last, "chg": pct(last, c[-2]), "vol": v[-1],
    }
    tech = {k: (round(x, 4) if isinstance(x, float) else x) for k, x in tech.items()}
    hist = [[b[0], round(b[1], 4), round(b[2], 4), round(b[3], 4), round(b[4], 4), int(b[5] or 0)] for b in bars[-504:]]
    return tech, hist


# ---------- 3. fundamentals from SEC frames ----------
FRAMES = {
    "eps": ("EarningsPerShareDiluted", "USD-per-shares", "dur"),
    "rev": ("Revenues", "USD", "dur"), "rev2": ("RevenueFromContractWithCustomerExcludingAssessedTax", "USD", "dur"),
    "ni": ("NetIncomeLoss", "USD", "dur"), "gp": ("GrossProfit", "USD", "dur"), "oi": ("OperatingIncomeLoss", "USD", "dur"),
    "ocf": ("NetCashProvidedByUsedInOperatingActivities", "USD", "dur"), "capex": ("PaymentsToAcquirePropertyPlantAndEquipment", "USD", "dur"),
    "div": ("PaymentsOfDividends", "USD", "dur"), "dps": ("CommonStockDividendsPerShareDeclared", "USD-per-shares", "dur"),
    "eq": ("StockholdersEquity", "USD", "inst"), "assets": ("Assets", "USD", "inst"), "ca": ("AssetsCurrent", "USD", "inst"),
    "cl": ("LiabilitiesCurrent", "USD", "inst"), "ltd": ("LongTermDebtNoncurrent", "USD", "inst"), "liab": ("Liabilities", "USD", "inst"),
    "cash": ("CashAndCashEquivalentsAtCarryingValue", "USD", "inst"), "inv": ("InventoryNet", "USD", "inst"),
}


def frame(tag, unit, period):
    d = get(f"https://data.sec.gov/api/xbrl/frames/us-gaap/{tag}/{unit}/{period}.json", ua=SEC_UA)
    time.sleep(0.15)
    return {x["cik"]: x["val"] for x in (d or {}).get("data", [])}


def fundamentals():
    today = dt.date.today()
    years = [today.year - 1, today.year - 2, today.year - 3, today.year - 4, today.year - 6]
    by = {}
    for y in years:
        for k, (tag, unit, kind) in FRAMES.items():
            if y in (today.year - 4, today.year - 6) and k not in ("eps", "rev", "rev2"):
                continue
            per = f"CY{y}" if kind == "dur" else f"CY{y}Q4I"
            by[(k, y)] = frame(tag, unit, per)
            if not by[(k, y)] and y == today.year - 1:
                print("empty frame", k, y, file=sys.stderr)
    tick = get("https://www.sec.gov/files/company_tickers_exchange.json", ua=SEC_UA)
    cik_of = {r[2].upper().replace(".", "-"): r[0] for r in tick["data"]} if tick else {}
    shares = {}
    d = get("https://data.sec.gov/api/xbrl/frames/dei/EntityCommonStockSharesOutstanding/shares/CY%dQ3I.json" % today.year, ua=SEC_UA) or \
        get("https://data.sec.gov/api/xbrl/frames/dei/EntityCommonStockSharesOutstanding/shares/CY%dQ2I.json" % today.year, ua=SEC_UA)
    for x in (d or {}).get("data", []):
        shares[x["cik"]] = x["val"]
    return by, cik_of, shares, years


def fund_for(cik, by, years, shares):
    def g(k, y):
        v = by.get((k, y), {}).get(cik)
        if v is None and k == "rev":
            v = by.get(("rev2", y), {}).get(cik)
        return v
    y0 = next((y for y in years[:2] if g("eps", y) is not None or g("rev", y) is not None), None)
    if y0 is None:
        return {}
    y1, y3, y5 = y0 - 1, y0 - 3, y0 - 5
    e, r, ni = g("eps", y0), g("rev", y0), g("ni", y0)
    f = {"fy": y0, "eps": e, "rev": r, "ni": ni, "gp": g("gp", y0), "oi": g("oi", y0), "ocf": g("ocf", y0), "capex": g("capex", y0),
         "eq": g("eq", y0), "assets": g("assets", y0), "ca": g("ca", y0), "cl": g("cl", y0), "ltd": g("ltd", y0),
         "liab": g("liab", y0), "cash": g("cash", y0), "inv": g("inv", y0), "dps": g("dps", y0), "div": g("div", y0),
         "shares": shares.get(cik)}
    def growth(a, b, yrs=1):
        if a is None or b is None or b <= 0 or a <= 0:
            return (a / b - 1) * 100 if a is not None and b and b > 0 and yrs == 1 else None
        return ((a / b) ** (1 / yrs) - 1) * 100
    f["epsG"] = growth(e, g("eps", y1)); f["epsG3"] = growth(e, g("eps", y3), 3); f["epsG5"] = growth(e, g("eps", y5), 5)
    f["revG"] = growth(r, g("rev", y1)); f["revG3"] = growth(r, g("rev", y3), 3); f["revG5"] = growth(r, g("rev", y5), 5)
    return f


def derive(s, f):
    p, mcap = s.get("price"), s.get("mcap")
    out = {}
    def div(a, b, m=1):
        return round(a / b * m, 4) if a is not None and b not in (None, 0) else None
    if f:
        out["pe"] = div(p, f["eps"]) if f.get("eps") and f["eps"] > 0 else None
        out["eps"] = f.get("eps"); out["fy"] = f.get("fy")
        out["ps"] = div(mcap, f.get("rev")); out["pb"] = div(mcap, f.get("eq")) if (f.get("eq") or 0) > 0 else None
        out["pc"] = div(mcap, f.get("cash"))
        fcf = (f["ocf"] - (f.get("capex") or 0)) if f.get("ocf") is not None else None
        out["pfcf"] = div(mcap, fcf) if fcf and fcf > 0 else None
        out["roa"] = div(f.get("ni"), f.get("assets"), 100); out["roe"] = div(f.get("ni"), f.get("eq"), 100) if (f.get("eq") or 0) > 0 else None
        ic = (f.get("eq") or 0) + (f.get("ltd") or 0)
        out["roic"] = div(f.get("oi"), ic, 100) if ic > 0 else None
        out["cr"] = div(f.get("ca"), f.get("cl")); out["qr"] = div((f.get("ca") or 0) - (f.get("inv") or 0), f.get("cl")) if f.get("ca") else None
        out["ltde"] = div(f.get("ltd") or 0, f.get("eq")) if (f.get("eq") or 0) > 0 else None
        out["de"] = div(f.get("liab"), f.get("eq")) if (f.get("eq") or 0) > 0 and f.get("liab") else None
        out["gm"] = div(f.get("gp"), f.get("rev"), 100); out["om"] = div(f.get("oi"), f.get("rev"), 100); out["nm"] = div(f.get("ni"), f.get("rev"), 100)
        out["dy"] = div(f.get("dps"), p, 100) if f.get("dps") else (div(f.get("div"), mcap, 100) if f.get("div") else 0)
        out["payout"] = div(f.get("div"), f.get("ni"), 100) if (f.get("ni") or 0) > 0 and f.get("div") else (0 if not f.get("div") else None)
        for k in ("epsG", "epsG3", "epsG5", "revG", "revG3", "revG5"):
            out[k] = round(f[k], 2) if f.get(k) is not None else None
        out["rev"] = f.get("rev"); out["ni"] = f.get("ni"); out["shares"] = f.get("shares")
    return out


# TickrScore: transparent 10-rule checklist (no AI, no paid API). Not investment advice.
SCORE_RULES = [
    ("val", "P/E between 0 and 25", lambda s: s.get("pe") is not None and 0 < s["pe"] <= 25, "pe"),
    ("val", "Price/FCF between 0 and 25", lambda s: s.get("pfcf") is not None and 0 < s["pfcf"] <= 25, "pfcf"),
    ("gro", "EPS growth over 10% (last FY)", lambda s: s.get("epsG") is not None and s["epsG"] > 10, "epsG"),
    ("gro", "Sales growth over 5% (last FY)", lambda s: s.get("revG") is not None and s["revG"] > 5, "revG"),
    ("pro", "Return on equity over 15%", lambda s: s.get("roe") is not None and s["roe"] > 15, "roe"),
    ("pro", "Net margin over 10%", lambda s: s.get("nm") is not None and s["nm"] > 10, "nm"),
    ("hea", "Current ratio over 1.2", lambda s: s.get("cr") is not None and s["cr"] > 1.2, "cr"),
    ("hea", "LT debt/equity under 1", lambda s: s.get("ltde") is not None and 0 <= s["ltde"] < 1, "ltde"),
    ("mom", "Price above 200-day SMA", lambda s: s.get("sma200") is not None and s["sma200"] > 0, "sma200"),
    ("mom", "RSI(14) between 35 and 70", lambda s: s.get("rsi") is not None and 35 <= s["rsi"] <= 70, "rsi"),
]


def score(s):
    have = [(g, ok(s)) for g, _, ok, f in SCORE_RULES if s.get(f) is not None]
    if len(have) < 6:
        return {}
    passed = sum(1 for _, x in have if x)
    out = {"sc": round(100 * passed / len(have)), "scn": f"{passed}/{len(have)}"}
    out["scb"] = "".join("1" if (s.get(f) is not None and ok(s)) else ("0" if s.get(f) is not None else "-") for g, _, ok, f in SCORE_RULES)
    return out


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--limit", type=int, default=0); ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--min-mcap", type=float, default=0)
    a = ap.parse_args()
    os.makedirs(os.path.join(OUT, "history"), exist_ok=True)
    t0 = time.time()
    uni = load_universe(); print("universe", len(uni))
    if not uni:
        sys.exit("universe empty, keeping previous data")
    tickers = sorted(uni, key=lambda t: -(uni[t]["mcap"] or 0))
    if a.min_mcap:
        tickers = [t for t in tickers if (uni[t]["mcap"] or 0) >= a.min_mcap]
    if a.limit:
        tickers = tickers[: a.limit]
    _, spy_hist = technicals("SPY", None)
    spy_ret = [spy_hist[i][4] / spy_hist[i - 1][4] - 1 for i in range(1, len(spy_hist))] if spy_hist else None
    if spy_hist:
        json.dump(spy_hist, open(os.path.join(OUT, "history", "SPY.json"), "w"), separators=(",", ":"))
    by, cik_of, shares, years = fundamentals(); print("fundamentals loaded", time.time() - t0)

    def work(t):
        tech, hist = technicals(t, spy_ret)
        if hist:
            json.dump(hist, open(os.path.join(OUT, "history", f"{t}.json"), "w"), separators=(",", ":"))
        return t, tech
    done = 0
    with ThreadPoolExecutor(a.workers) as ex:
        for t, tech in ex.map(work, tickers):
            if tech:
                uni[t].update({k: v for k, v in tech.items() if v is not None})
            done += 1
            if done % 500 == 0:
                print("tech", done, round(time.time() - t0))
    rows = []
    for t in tickers:
        s = uni[t]
        cik = cik_of.get(t)
        if cik:
            s.update({k: v for k, v in derive(s, fund_for(cik, by, years, shares)).items() if v is not None})
        if s.get("price") and s.get("mcap") is None and s.get("shares"):
            s["mcap"] = s["price"] * s["shares"]
        s.update(score(s))
        rows.append({k: v for k, v in s.items() if v not in (None, "")})
    json.dump(rows, open(os.path.join(OUT, "stocks.json"), "w"), separators=(",", ":"))
    json.dump({"updated": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d %H:%M UTC"), "count": len(rows)}, open(os.path.join(OUT, "meta.json"), "w"))
    print("done", len(rows), round(time.time() - t0), "s")


if __name__ == "__main__":
    main()
