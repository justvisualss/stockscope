#!/usr/bin/env python3
"""Build SEO pages from public/data/stocks.json (run after build_data.py).

Outputs:
  public/stock/<TICKER>.html   one static, crawlable page per stock (title, meta, JSON-LD, stats, TickrScore)
  public/blog/<slug>.html      articles from content/blog/*.html, plus blog/index.html
  public/sitemap.xml, public/robots.txt
Set SITE_URL (e.g. https://tickrscan.xyz) to change canonical URLs; default is the GitHub Pages URL.
No dependencies beyond the standard library.
"""
import html, json, os, re, glob, datetime as dt

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, "public")
DEFAULT_URL = "https://justvisualss.github.io/stockscope"
SITE_URL = os.environ.get("SITE_URL", "").strip().rstrip("/") or DEFAULT_URL
NAME = "TickrScan"
RULES = ["P/E between 0 and 25", "Price/FCF between 0 and 25", "EPS growth over 10% (last FY)", "Sales growth over 5% (last FY)",
         "Return on equity over 15%", "Net margin over 10%", "Current ratio over 1.2", "LT debt/equity under 1",
         "Price above 200-day SMA", "RSI(14) between 35 and 70"]
e = html.escape


def slug(t):
    return re.sub(r"[^A-Z0-9-]", "-", str(t).upper())


def big(v):
    if v is None: return "-"
    a = abs(v)
    for d, s in ((1e12, "T"), (1e9, "B"), (1e6, "M"), (1e3, "K")):
        if a >= d: return f"{v / d:.2f}{s}"
    return f"{v:.0f}"


def n(v, d=2): return "-" if v is None else f"{v:.{d}f}"
def p(v): return "-" if v is None else f'<span class="{"up" if v > 0 else "down" if v < 0 else ""}">{v:.2f}%</span>'
def label(sc): return "Strong" if sc >= 70 else "Fair" if sc >= 50 else "Weak"


def head(title, desc, path, extra=""):
    url = f"{SITE_URL}/{path}"
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{e(title)}</title><meta name="description" content="{e(desc)}"><link rel="canonical" href="{url}">
<meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}"><meta property="og:url" content="{url}"><meta property="og:image" content="{SITE_URL}/assets/icon-512.png">
<meta name="twitter:card" content="summary"><link rel="stylesheet" href="../assets/style.css">{extra}</head><body>"""


def stock_page(s, peers):
    t, nm = s["t"], s.get("n", s["t"])
    sc = s.get("sc")
    title = f"{t} Stock Price, Chart, TickrScore & Fundamentals - {nm} | {NAME}"
    desc = (f"{nm} ({t}) at ${n(s.get('price'))}: TickrScore {sc}/100 ({label(sc)}), " if sc is not None else f"{nm} ({t}) at ${n(s.get('price'))}: ") + \
        f"P/E {n(s.get('pe'))}, market cap {big(s.get('mcap'))}, RSI {n(s.get('rsi'), 1)}. Free chart, peers and fundamentals."
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE_URL + "/"},
            {"@type": "ListItem", "position": 2, "name": s.get("sec") or "Stocks", "item": f"{SITE_URL}/screener.html"},
            {"@type": "ListItem", "position": 3, "name": t, "item": f"{SITE_URL}/stock/{slug(t)}.html"}]},
        {"@type": "Corporation", "name": nm, "tickerSymbol": t, "url": f"{SITE_URL}/stock/{slug(t)}.html"}]}
    K = [("Market Cap", big(s.get("mcap"))), ("P/E", n(s.get("pe"))), ("EPS", n(s.get("eps"))), ("P/S", n(s.get("ps"))), ("P/B", n(s.get("pb"))), ("P/FCF", n(s.get("pfcf"))),
         ("Revenue", big(s.get("rev"))), ("Net Income", big(s.get("ni"))), ("Dividend %", p(s.get("dy"))), ("ROE", p(s.get("roe"))), ("Net Margin", p(s.get("nm"))), ("LT Debt/Eq", n(s.get("ltde"))),
         ("RSI (14)", n(s.get("rsi"), 1)), ("SMA200", p(s.get("sma200"))), ("52W High", p(s.get("h52"))), ("Perf Year", p(s.get("pY"))), ("Beta", n(s.get("beta"))), ("Avg Volume", big(s.get("avgv")))]
    kv = "".join(f"<div><span>{k}</span><b>{v}</b></div>" for k, v in K)
    if sc is not None:
        b = s.get("scb", "")
        ck = "".join(f'<li><span class="{"y" if c == "1" else "n" if c == "0" else "u"}">{"✔" if c == "1" else "✘" if c == "0" else "–"}</span> {r}</li>' for r, c in zip(RULES, b))
        score = f'<div style="font-size:18px">TickrScore <span class="sc sc-{label(sc).lower()}">{sc}</span> <b>{label(sc)}</b> <span class="muted">({s.get("scn")} checks passed)</span></div><ul class="ck">{ck}</ul><p class="muted" style="font-size:12px">A rule-based checklist, not a recommendation. <a href="../blog/tickrscore-explained.html">How it works</a></p>'
    else:
        score = '<p class="muted">Not enough data for a TickrScore.</p>'
    trend = "above" if (s.get("sma200") or 0) > 0 else "below"
    about = (f"{e(nm)} ({t}) is listed on {e(s.get('ex', ''))} in the {e(s.get('sec', ''))} sector ({e(s.get('ind', ''))}), based in {e(s.get('cty', ''))}. "
             f"The stock last closed at ${n(s.get('price'))}, {trend} its 200-day moving average, with a one-year performance of {n(s.get('pY'))}%. "
             f"Market capitalization is {big(s.get('mcap'))}" + (f" and the trailing P/E ratio is {n(s.get('pe'))}." if s.get("pe") else "."))
    pr = "".join(f'<tr><td><a href="{slug(x["t"])}.html"><b>{x["t"]}</b></a></td><td class="l">{e(x.get("n", ""))[:40]}</td><td>{big(x.get("mcap"))}</td><td>{n(x.get("pe"))}</td><td>{n(x.get("price"))}</td></tr>' for x in peers)
    return head(title, desc, f"stock/{slug(t)}.html", f'<script type="application/ld+json">{json.dumps(ld)}</script><script src="../assets/lwc.js"></script>') + f"""
<main>
  <div class="panel">
    <div class="bar" style="justify-content:space-between">
      <div><h1 style="margin:0;font-size:24px"><span id="tk">{t}</span> <span id="nm" style="font-size:16px;font-weight:400">{e(nm)}</span></h1><div class="muted" id="cls">{e(s.get('sec', ''))} · {e(s.get('ind', ''))} · {e(s.get('cty', ''))} · {e(s.get('ex', ''))}</div></div>
      <div style="text-align:right"><span id="px" style="font-size:24px;font-weight:800">{n(s.get('price'))}</span> <span id="ch" style="font-size:16px">{p(s.get('chg'))}</span></div>
    </div>
    <div class="tabs" id="rng"></div>
    <div id="chart"></div>
  </div>
  <div class="panel" id="scw">{score}</div>
  <div class="ad"></div>
  <div class="panel"><div class="kv" id="kv">{kv}</div></div>
  <div class="panel"><h2 style="font-size:16px;margin:0 0 6px">About {t}</h2><p>{about}</p></div>
  <div class="panel"><b>Peers in <span id="indn">{e(s.get('ind', ''))}</span></b><table class="grid mini" id="peers"><tr><th>Ticker</th><th class="l">Company</th><th>Mkt Cap</th><th>P/E</th><th>Price</th></tr>{pr}</table></div>
</main>
<script>window.TICKER = {json.dumps(t)};</script><script src="../assets/common.js"></script><script src="../assets/quote.js"></script></body></html>"""


def blog():
    posts = []
    for f in sorted(glob.glob(os.path.join(ROOT, "content", "blog", "*.html"))):
        raw = open(f, encoding="utf-8").read()
        meta = dict(re.findall(r"<!--\s*(\w+):\s*(.*?)\s*-->", raw[:800]))
        body = re.sub(r"<!--.*?-->\s*", "", raw, flags=re.S)
        sl = os.path.splitext(os.path.basename(f))[0]
        posts.append((meta.get("date", "2026-12-06"), sl, meta.get("title", sl), meta.get("description", ""), body))
    posts.sort(reverse=True)
    os.makedirs(os.path.join(PUB, "blog"), exist_ok=True)
    for d, sl, ti, de, body in posts:
        ld = {"@context": "https://schema.org", "@type": "Article", "headline": ti, "description": de, "datePublished": d, "dateModified": d,
              "author": {"@type": "Organization", "name": NAME}, "publisher": {"@type": "Organization", "name": NAME, "logo": {"@type": "ImageObject", "url": f"{SITE_URL}/assets/icon-512.png"}},
              "mainEntityOfPage": f"{SITE_URL}/blog/{sl}.html"}
        open(os.path.join(PUB, "blog", f"{sl}.html"), "w", encoding="utf-8").write(
            head(f"{ti} | {NAME}", de, f"blog/{sl}.html", f'<script type="application/ld+json">{json.dumps(ld)}</script>') +
            f'<main><article><p class="muted"><a href="index.html">Learn</a> · {d}</p><h1>{e(ti)}</h1>{body}<p><a class="btn" href="../screener.html">Try the free screener</a></p></article><div class="ad"></div></main><script src="../assets/common.js"></script><script>header("blog/index.html");</script></body></html>')
    items = "".join(f'<div class="panel"><a href="{sl}.html"><h2 style="margin:0 0 4px;font-size:18px">{e(ti)}</h2></a><p class="muted" style="margin:0">{d} · {e(de)}</p></div>' for d, sl, ti, de, _ in posts)
    open(os.path.join(PUB, "blog", "index.html"), "w", encoding="utf-8").write(
        head(f"Learn Stock Screening: Guides & Market Basics | {NAME}", "Simple guides to stock screening, TickrScore, RSI, moving averages, P/E and more.", "blog/index.html") +
        f'<main><article><h1>Learn</h1><p>Plain-English guides to screening stocks on your phone.</p></article><div style="max-width:760px;margin:0 auto">{items}</div></main><script src="../assets/common.js"></script><script>header("blog/index.html");</script></body></html>')
    return posts


def main():
    rows = json.load(open(os.path.join(PUB, "data", "stocks.json")))
    os.makedirs(os.path.join(PUB, "stock"), exist_ok=True)
    by_ind = {}
    for s in rows:
        by_ind.setdefault(s.get("ind"), []).append(s)
    for v in by_ind.values():
        v.sort(key=lambda x: -(x.get("mcap") or 0))
    for s in rows:
        peers = [x for x in by_ind.get(s.get("ind"), []) if x["t"] != s["t"]][:8]
        open(os.path.join(PUB, "stock", f"{slug(s['t'])}.html"), "w", encoding="utf-8").write(stock_page(s, peers))
    posts = blog()
    today = dt.date.today().isoformat()
    urls = [("", "1.0", "daily"), ("screener.html", "0.9", "daily"), ("map.html", "0.8", "daily"), ("groups.html", "0.6", "daily"),
            ("blog/index.html", "0.7", "weekly"), ("pricing.html", "0.4", "monthly"), ("about.html", "0.3", "monthly")]
    urls += [(f"blog/{sl}.html", "0.7", "monthly") for _, sl, *_ in posts]
    urls += [(f"stock/{slug(s['t'])}.html", "0.6", "daily") for s in sorted(rows, key=lambda x: -(x.get("mcap") or 0))]
    sm = "".join(f"<url><loc>{SITE_URL}/{u}</loc><lastmod>{today}</lastmod><changefreq>{c}</changefreq><priority>{pr}</priority></url>" for u, pr, c in urls)
    open(os.path.join(PUB, "sitemap.xml"), "w").write(f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{sm}</urlset>')
    open(os.path.join(PUB, "robots.txt"), "w").write(f"User-agent: *\nAllow: /\nDisallow: /quote.html\nSitemap: {SITE_URL}/sitemap.xml\n")
    if SITE_URL != DEFAULT_URL:  # custom domain: point hand-written canonicals at it
        for f in glob.glob(os.path.join(PUB, "*.html")):
            c = open(f, encoding="utf-8").read()
            open(f, "w", encoding="utf-8").write(c.replace(DEFAULT_URL, SITE_URL))
        host = SITE_URL.split("://", 1)[1]
        open(os.path.join(PUB, "CNAME"), "w").write(host + "\n")
    print("pages", len(rows), "posts", len(posts), "site", SITE_URL)


if __name__ == "__main__":
    main()
