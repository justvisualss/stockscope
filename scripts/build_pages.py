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


def head(title, desc, path, extra="", up="../", img=None, kind="website"):
    url = f"{SITE_URL}/{path}" if path != "index.html" else f"{SITE_URL}/"
    img = img or f"{SITE_URL}/assets/icon-512.png"
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{e(title)}</title><meta name="description" content="{e(desc)}"><link rel="canonical" href="{url}">
<meta property="og:type" content="{kind}"><meta property="og:site_name" content="{NAME}"><meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}"><meta property="og:url" content="{url}"><meta property="og:image" content="{img}">
<meta name="twitter:card" content="summary_large_image"><link rel="stylesheet" href="{up}assets/style.css">{extra}</head><body>"""


CODES = {"P": "Buy", "S": "Sale", "A": "Award", "M": "Option exercise", "F": "Tax withholding", "G": "Gift", "D": "Disposition", "C": "Conversion", "X": "Option exercise", "J": "Other"}


def insider_html(t, rows):
    """Latest Form 4 rows for one ticker (from data/insider.json), static on the stock page."""
    if not rows:
        return ""
    tr = "".join(f'<tr><td class="l">{e(r.get("td") or "-")}</td><td class="l">{e(r.get("ins", ""))[:40]}</td><td class="l">{e(CODES.get(r.get("code"), r.get("code") or "-"))}</td>'
                 f'<td>{big(r.get("sh"))}</td><td>{n(r.get("px"))}</td><td>{("$" + big(r["val"])) if r.get("val") else "-"}</td><td><a href="{e(r["url"])}" rel="noopener" target="_blank">SEC</a></td></tr>' for r in rows[:5])
    return (f'<div class="panel"><h2 style="font-size:16px;margin:0 0 6px">Recent insider transactions</h2><div style="overflow-x:auto"><table class="grid mini"><tr><th class="l">Traded</th><th class="l">Insider</th><th class="l">Type</th><th>Shares</th><th>Price</th><th>Value</th><th>Filing</th></tr>{tr}</table></div>'
            f'<p class="muted" style="font-size:12px">From SEC Form 4 filings. <a href="../insider.html?t={e(t)}">More insider trades</a></p></div>')


def stock_page(s, peers, ins=""):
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
  {ins}
  <div class="panel"><b>Peers in <span id="indn">{e(s.get('ind', ''))}</span></b><table class="grid mini" id="peers"><tr><th>Ticker</th><th class="l">Company</th><th>Mkt Cap</th><th>P/E</th><th>Price</th></tr>{pr}</table></div>
</main>
<script>window.TICKER = {json.dumps(t)};</script><script src="../assets/common.js"></script><script src="../assets/quote.js"></script></body></html>"""


CATS = {
    "stock-screening": ("Stock Screening", "Guides to using a stock screener: filters, scores, ready-made screens, mobile screening and common mistakes."),
    "technical-analysis": ("Charts & Technical Analysis", "Plain-English guides to moving averages, RSI, heat maps and reading market charts."),
}
FOOT = '<script src="{up}assets/common.js"></script><script>header("blog/index.html");</script></body></html>'


def read_src(folder):
    out = []
    for f in sorted(glob.glob(os.path.join(ROOT, "content", folder, "*.html"))):
        raw = open(f, encoding="utf-8").read()
        meta = dict(re.findall(r"<!--\s*(\w+):\s*(.*?)\s*-->", raw[:1500]))
        meta["body"] = re.sub(r"<!--.*?-->\s*", "", raw, flags=re.S)
        meta["slug"] = os.path.splitext(os.path.basename(f))[0]
        meta.setdefault("title", meta["slug"]); meta.setdefault("description", ""); meta.setdefault("date", "2026-12-06")
        meta.setdefault("updated", meta["date"]); meta.setdefault("category", "stock-screening")
        out.append(meta)
    return out


def card(m, up):
    img = f'<img src="{up}assets/blog/{m["image"]}" alt="{e(m.get("alt", ""))}" width="1200" height="675" loading="lazy">' if m.get("image") else ""
    cat = CATS.get(m["category"], ("", ""))[0]
    return (f'<a class="bcard" href="{up}blog/{m["slug"]}.html" data-s="{e((m["title"] + " " + m["description"]).lower())}">{img}'
            f'<div><span class="bcat">{e(cat)}</span><h3>{e(m["title"])}</h3><p>{e(m["description"])}</p><time datetime="{m["date"]}">{m["date"]}</time></div></a>')


def blog():
    posts = sorted(read_src("blog"), key=lambda m: m["date"], reverse=True)
    os.makedirs(os.path.join(PUB, "blog"), exist_ok=True)
    css = '<link rel="stylesheet" href="{up}assets/blog.css">'
    org = {"@type": "Organization", "name": NAME, "url": SITE_URL + "/", "logo": {"@type": "ImageObject", "url": f"{SITE_URL}/assets/icon-512.png"}}
    order = sorted(posts, key=lambda m: m["date"])
    for i, m in enumerate(posts):
        sl, cat = m["slug"], m["category"]
        cname = CATS.get(cat, ("Blog", ""))[0]
        img = f"{SITE_URL}/assets/blog/{m['image']}" if m.get("image") else None
        ld = {"@context": "https://schema.org", "@graph": [
            {"@type": "BlogPosting", "headline": m["title"], "description": m["description"], "datePublished": m["date"], "dateModified": m["updated"],
             "author": org, "publisher": org, "mainEntityOfPage": f"{SITE_URL}/blog/{sl}.html", **({"image": img} if img else {})},
            {"@type": "BreadcrumbList", "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE_URL + "/"},
                {"@type": "ListItem", "position": 2, "name": "Blog", "item": f"{SITE_URL}/blog/"},
                {"@type": "ListItem", "position": 3, "name": cname, "item": f"{SITE_URL}/blog/category/{cat}/"},
                {"@type": "ListItem", "position": 4, "name": m["title"]}]}]}
        hero = (f'<img class="hero" src="../assets/blog/{m["image"]}" alt="{e(m.get("alt", ""))}" width="1200" height="675" fetchpriority="high">'
                + (f'<p class="credit">{m["credit"]}</p>' if m.get("credit") else "")) if m.get("image") else ""
        upd = f' · Updated <time datetime="{m["updated"]}">{m["updated"]}</time>' if m["updated"] != m["date"] else ""
        k = order.index(m)
        prv, nxt = (order[k - 1] if k > 0 else None), (order[k + 1] if k + 1 < len(order) else None)
        pn = ('<nav class="prevnext">' + (f'<a href="{prv["slug"]}.html">← {e(prv["title"])}</a>' if prv else "<span></span>")
              + (f'<a href="{nxt["slug"]}.html">{e(nxt["title"])} →</a>' if nxt else "") + "</nav>")
        rel = [x for x in posts if x["category"] == cat and x is not m][:3]
        rel += [x for x in posts if x is not m and x not in rel][:3 - len(rel)]
        open(os.path.join(PUB, "blog", f"{sl}.html"), "w", encoding="utf-8").write(
            head(f"{m['title']} | {NAME}", m["description"], f"blog/{sl}.html", css.format(up="../") + f'<script type="application/ld+json">{json.dumps(ld)}</script>', img=img, kind="article") +
            f'<main class="blog"><nav class="crumbs" aria-label="Breadcrumb"><a href="../index.html">Home</a> › <a href="./">Blog</a> › <a href="category/{cat}/">{e(cname)}</a></nav>'
            f'<article><p class="bcat">{e(cname)}</p><h1>{e(m["title"])}</h1><p class="meta">By TickrScan Editorial · Published <time datetime="{m["date"]}">{m["date"]}</time>{upd} · <a href="../editorial-policy.html">How we write</a></p>'
            f'{hero}{m["body"]}<div class="note">Educational content only, not investment advice. See our <a href="../disclaimer.html">financial disclaimer</a>.</div>'
            f'<p><a class="btn" href="../screener.html">Open the free TickrScan screener</a></p></article>{pn}'
            f'<section class="related"><h2>Related articles</h2><div class="bgrid">{"".join(card(x, "../") for x in rel)}</div></section></main>' + FOOT.format(up="../"))
    # blog home
    feat = [m for m in posts if m.get("featured") == "yes"][:2] or posts[:2]
    chips = "".join(f'<a class="chip" href="category/{c}/">{e(n)}</a>' for c, (n, _) in CATS.items() if any(p["category"] == c for p in posts))
    ld = {"@context": "https://schema.org", "@type": "Blog", "name": f"{NAME} Blog", "url": f"{SITE_URL}/blog/", "publisher": org,
          "blogPost": [{"@type": "BlogPosting", "headline": m["title"], "url": f"{SITE_URL}/blog/{m['slug']}.html", "datePublished": m["date"]} for m in posts]}
    open(os.path.join(PUB, "blog", "index.html"), "w", encoding="utf-8").write(
        head(f"TickrScan Blog: Stock Screener Guides & Market Basics", "Plain-English guides to stock screeners, filters, TickrScore, RSI, moving averages and stock heat maps, from the TickrScan team.", "blog/",
             css.format(up="../") + f'<script type="application/ld+json">{json.dumps(ld)}</script>') +
        f'<main class="blog"><nav class="crumbs" aria-label="Breadcrumb"><a href="../index.html">Home</a> › Blog</nav><div class="bhead"><h1>TickrScan Blog</h1>'
        f'<p>Clear, sourced guides to stock screening and market data. Educational only, never buy or sell tips.</p><div class="chips">{chips}</div>'
        f'<input id="bq" type="search" placeholder="Search articles" aria-label="Search articles"></div>'
        f'<h2>Featured</h2><div class="bgrid feat">{"".join(card(m, "../") for m in feat)}</div>'
        f'<h2>All articles</h2><div class="bgrid" id="ball">{"".join(card(m, "../") for m in posts)}</div><p id="bnone" class="muted" hidden>No articles match.</p></main>'
        '<script>bq.oninput=()=>{const v=bq.value.trim().toLowerCase();let n=0;document.querySelectorAll("#ball .bcard").forEach(c=>{const h=!v||c.dataset.s.includes(v);c.hidden=!h;n+=h});bnone.hidden=n>0;document.querySelector(".feat").hidden=!!v};</script>'
        + FOOT.format(up="../"))
    # category pages (only categories that have posts)
    cats = []
    for c, (n, d) in CATS.items():
        items = [m for m in posts if m["category"] == c]
        if not items:
            continue
        cats.append(c)
        os.makedirs(os.path.join(PUB, "blog", "category", c), exist_ok=True)
        ld = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE_URL + "/"},
            {"@type": "ListItem", "position": 2, "name": "Blog", "item": f"{SITE_URL}/blog/"},
            {"@type": "ListItem", "position": 3, "name": n}]}
        open(os.path.join(PUB, "blog", "category", c, "index.html"), "w", encoding="utf-8").write(
            head(f"{n} Guides | {NAME} Blog", d, f"blog/category/{c}/", css.format(up="../../../") + f'<script type="application/ld+json">{json.dumps(ld)}</script>', up="../../../") +
            f'<main class="blog"><nav class="crumbs" aria-label="Breadcrumb"><a href="../../../index.html">Home</a> › <a href="../../">Blog</a> › {e(n)}</nav>'
            f'<div class="bhead"><h1>{e(n)}</h1><p>{e(d)}</p></div><div class="bgrid">{"".join(card(m, "../../../") for m in items)}</div></main>' + FOOT.format(up="../../../"))
    return posts, cats


def pages():
    """Trust & policy pages from content/pages/*.html -> public/<slug>.html"""
    out = []
    for m in read_src("pages"):
        sl = m["slug"]
        ld = {"@context": "https://schema.org", "@type": "WebPage", "name": m["title"], "url": f"{SITE_URL}/{sl}.html", "dateModified": m["updated"],
              "isPartOf": {"@type": "WebSite", "name": NAME, "url": SITE_URL + "/"}}
        upd = f'<p class="meta">Last updated <time datetime="{m["updated"]}">{m["updated"]}</time></p>'
        open(os.path.join(PUB, f"{sl}.html"), "w", encoding="utf-8").write(
            head(m["title"] if NAME in m["title"] else f"{m['title']} | {NAME}", m["description"], f"{sl}.html", '<link rel="stylesheet" href="assets/blog.css">' + f'<script type="application/ld+json">{json.dumps(ld)}</script>', up="") +
            f'<main class="blog"><article><h1>{e(m.get("h1", m["title"]))}</h1>{upd}{m["body"]}</article></main><script src="assets/common.js"></script><script>header("{sl}.html");</script></body></html>')
        out.append(sl)
    return out


def main():
    rows = json.load(open(os.path.join(PUB, "data", "stocks.json")))
    os.makedirs(os.path.join(PUB, "stock"), exist_ok=True)
    by_ind = {}
    for s in rows:
        by_ind.setdefault(s.get("ind"), []).append(s)
    for v in by_ind.values():
        v.sort(key=lambda x: -(x.get("mcap") or 0))
    ins = {}
    try:
        for r in json.load(open(os.path.join(PUB, "data", "insider.json"))).get("rows", []):
            ins.setdefault(r.get("t"), []).append(r)
        for v in ins.values():
            v.sort(key=lambda r: (r.get("td") or "", r.get("val") or 0), reverse=True)
    except (OSError, ValueError):
        pass
    for s in rows:
        peers = [x for x in by_ind.get(s.get("ind"), []) if x["t"] != s["t"]][:8]
        open(os.path.join(PUB, "stock", f"{slug(s['t'])}.html"), "w", encoding="utf-8").write(stock_page(s, peers, insider_html(s["t"], ins.get(s["t"]))))
    posts, cats = blog()
    trust = pages()
    today = dt.date.today().isoformat()
    urls = [("", "1.0", "daily"), ("screener.html", "0.9", "daily"), ("map.html", "0.8", "daily"), ("groups.html", "0.6", "daily"),
            ("insider.html", "0.7", "daily"), ("calendar.html", "0.7", "daily"), ("watchlist.html", "0.5", "monthly"), ("portfolio.html", "0.5", "monthly"),
            ("blog/", "0.7", "weekly"), ("pricing.html", "0.4", "monthly"),
            ("etf.html", "0.7", "daily"), ("charts.html", "0.7", "daily"), ("crypto.html", "0.7", "daily"), ("forex.html", "0.6", "daily"), ("news.html", "0.6", "daily")]
    urls += [(f"{sl}.html", "0.3", "monthly") for sl in trust]
    urls += [(f"blog/category/{c}/", "0.5", "weekly") for c in cats]
    urls += [(f"blog/{m['slug']}.html", "0.7", "monthly", m["updated"]) for m in posts]
    urls += [(f"stock/{slug(s['t'])}.html", "0.6", "daily") for s in sorted(rows, key=lambda x: -(x.get("mcap") or 0))]
    sm = "".join(f"<url><loc>{SITE_URL}/{x[0]}</loc><lastmod>{x[3] if len(x) > 3 else today}</lastmod><changefreq>{x[2]}</changefreq><priority>{x[1]}</priority></url>" for x in urls)
    open(os.path.join(PUB, "sitemap.xml"), "w").write(f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{sm}</urlset>')
    open(os.path.join(PUB, "robots.txt"), "w").write(
        "# Search and user-directed AI retrieval crawlers are explicitly allowed.\n"
        "# Training crawlers (GPTBot, ClaudeBot, Google-Extended) follow the default rule below, unchanged.\n"
        "User-agent: OAI-SearchBot\nUser-agent: Claude-SearchBot\nUser-agent: Claude-User\nAllow: /\nDisallow: /quote.html\n\n"
        f"User-agent: *\nAllow: /\nDisallow: /quote.html\n\nSitemap: {SITE_URL}/sitemap.xml\n")
    if SITE_URL != DEFAULT_URL:  # custom domain: point hand-written canonicals at it
        for f in glob.glob(os.path.join(PUB, "*.html")):
            c = open(f, encoding="utf-8").read()
            open(f, "w", encoding="utf-8").write(c.replace(DEFAULT_URL, SITE_URL))
        host = SITE_URL.split("://", 1)[1]
        open(os.path.join(PUB, "CNAME"), "w").write(host + "\n")
    print("pages", len(rows), "posts", len(posts), "cats", cats, "trust", trust, "site", SITE_URL)


if __name__ == "__main__":
    main()
