const RULES = ["P/E between 0 and 25", "Price/FCF between 0 and 25", "EPS growth over 10% (last FY)", "Sales growth over 5% (last FY)", "Return on equity over 15%", "Net margin over 10%", "Current ratio over 1.2", "LT debt/equity under 1", "Price above 200-day SMA", "RSI(14) between 35 and 70"];
function scoreHtml(s) {
  if (s.sc == null) return '<p class="muted">Not enough data for a TickrScore.</p>';
  const b = s.scb || "";
  return `<div style="font-size:18px">TickrScore ${fmtScore(s.sc)} <b>${scoreLabel(s.sc)}</b> <span class="muted">(${s.scn} checks passed)</span></div><ul class="ck">${RULES.map((r, i) => `<li><span class="${b[i] === "1" ? "y" : b[i] === "0" ? "n" : "u"}">${b[i] === "1" ? "✔" : b[i] === "0" ? "✘" : "–"}</span> ${r}</li>`).join("")}</ul><p class="muted" style="font-size:12px">A rule-based checklist, not a recommendation. <a href="${BASE}blog/tickrscore-explained.html">How it works</a></p>`;
}
header("");
const T = window.TICKER || (qs.get("t") || "AAPL").toUpperCase().replace(".", "-");
Promise.all([loadStocks(), fetch(`${BASE}data/history/${T}.json`).then((r) => (r.ok ? r.json() : [])).catch(() => [])]).then(([data, hist]) => {
  const s = data.find((x) => x.t === T);
  if (!s) { $("#tk").textContent = T + " not found"; return; }
  $("#tk").textContent = s.t; $("#nm").textContent = s.n;
  if (!$("#wlb")) $("#px").insertAdjacentHTML("beforebegin", `<span id="wlb">${starBtn(s.t)}</span> `);
  $("#cls").innerHTML = `<a href="${BASE}screener.html?f=sec_${encodeURIComponent(s.sec)}">${s.sec}</a> · <a href="${BASE}screener.html?f=ind_${encodeURIComponent(s.ind)}">${s.ind}</a> · ${s.cty} · ${s.ex}`;
  $("#px").textContent = fmtN(s.price); $("#ch").innerHTML = fmtP(s.chg);
  if (!window.TICKER) document.title = `${s.t} ${s.n} stock price, chart and fundamentals | TickrScan`;
  $("#scw").innerHTML = scoreHtml(s);
  const K = [["Market Cap", fmtBig(s.mcap)], ["P/E", fmtN(s.pe)], ["EPS (FY" + (s.fy || "") + ")", fmtN(s.eps)], ["P/S", fmtN(s.ps)], ["P/B", fmtN(s.pb)], ["P/FCF", fmtN(s.pfcf)],
    ["Revenue", fmtBig(s.rev)], ["Net Income", fmtBig(s.ni)], ["Shs Outstand", fmtBig(s.shares)], ["Dividend %", fmtP(s.dy)], ["Payout", fmtP(s.payout)], ["Beta", fmtN(s.beta)],
    ["EPS gr. 1Y", fmtP(s.epsG)], ["EPS gr. 3Y", fmtP(s.epsG3)], ["EPS gr. 5Y", fmtP(s.epsG5)], ["Sales gr. 1Y", fmtP(s.revG)], ["Sales gr. 3Y", fmtP(s.revG3)], ["Sales gr. 5Y", fmtP(s.revG5)],
    ["ROA", fmtP(s.roa)], ["ROE", fmtP(s.roe)], ["ROIC", fmtP(s.roic)], ["Gross Margin", fmtP(s.gm)], ["Oper. Margin", fmtP(s.om)], ["Profit Margin", fmtP(s.nm)],
    ["Current Ratio", fmtN(s.cr)], ["Quick Ratio", fmtN(s.qr)], ["LT Debt/Eq", fmtN(s.ltde)], ["RSI (14)", fmtN(s.rsi, 1)], ["ATR", fmtN(s.atr)], ["Rel Volume", fmtN(s.relv)],
    ["SMA20", fmtP(s.sma20)], ["SMA50", fmtP(s.sma50)], ["SMA200", fmtP(s.sma200)], ["52W High", fmtP(s.h52)], ["52W Low", fmtP(s.l52)], ["Avg Volume", fmtBig(s.avgv)],
    ["Perf Week", fmtP(s.pW)], ["Perf Month", fmtP(s.pM)], ["Perf Quarter", fmtP(s.pQ)], ["Perf Half Y", fmtP(s.pH)], ["Perf Year", fmtP(s.pY)], ["Perf YTD", fmtP(s.pYTD)],
    ["Volatility W", fmtP(s.volW)], ["Volatility M", fmtP(s.volM)], ["Gap", fmtP(s.gap)], ["Volume", fmtInt(s.vol)], ["IPO", s.ipo || "-"], ["Price", fmtN(s.price)]];
  $("#kv").innerHTML = K.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join("");
  $("#indn").textContent = s.ind;
  const peers = data.filter((x) => x.ind === s.ind && x.t !== s.t).sort((a, b) => (b.mcap || 0) - (a.mcap || 0)).slice(0, 10);
  $("#peers").innerHTML = "<tr><th>Ticker</th><th>Company</th><th></th><th>Mkt Cap</th><th>P/E</th><th>Price</th><th>Change</th></tr>" + peers.map((p) => `<tr><td><a href="${stockUrl(p.t)}"><b>${p.t}</b></a></td><td>${p.n}</td><td></td><td>${fmtBig(p.mcap)}</td><td>${fmtN(p.pe)}</td><td>${fmtN(p.price)}</td><td>${fmtP(p.chg)}</td></tr>`).join("");
  if (!hist.length || !window.LightweightCharts) { $("#chart").innerHTML = '<p class="muted">Chart data not available yet.</p>'; return; }
  const el = $("#chart");
  const chartColors = () => ({ layout: { background: { color: cssVar("--panel") }, textColor: cssVar("--text") }, grid: { vertLines: { color: cssVar("--row") }, horzLines: { color: cssVar("--row") } }, rightPriceScale: { borderColor: cssVar("--line") }, timeScale: { borderColor: cssVar("--line") } });
  const chart = LightweightCharts.createChart(el, { ...chartColors(), autoSize: true, localization: { locale: "en-US" } });
  document.addEventListener("theme", () => chart.applyOptions(chartColors()));
  const candles = chart.addCandlestickSeries({ upColor: "#22c55e", downColor: "#ef4444", borderVisible: false, wickUpColor: "#22c55e", wickDownColor: "#ef4444" });
  const volS = chart.addHistogramSeries({ priceFormat: { type: "volume" }, priceScaleId: "" });
  volS.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
  const sma = (n, color) => { const s2 = chart.addLineSeries({ color, lineWidth: 1, priceLineVisible: false, lastValueVisible: false }); return [n, s2]; };
  const smas = [sma(20, "#a78bfa"), sma(50, "#f59e0b"), sma(200, "#3d8bfd")];
  const all = hist.map((b) => ({ time: b[0], open: b[1], high: b[2], low: b[3], close: b[4], v: b[5] }));
  function show(days) {
    const d = days ? all.slice(-days) : all;
    candles.setData(d);
    volS.setData(d.map((b) => ({ time: b.time, value: b.v, color: b.close >= b.open ? "rgba(34,197,94,.35)" : "rgba(239,68,68,.35)" })));
    const offset = all.length - d.length;
    smas.forEach(([n, ser]) => { const out = []; for (let i = Math.max(n - 1, offset); i < all.length; i++) { let t = 0; for (let j = i - n + 1; j <= i; j++) t += all[j].close; out.push({ time: all[i].time, value: t / n }); } ser.setData(out); });
    chart.timeScale().fitContent();
  }
  const R = [["1M", 22], ["3M", 63], ["6M", 126], ["1Y", 252], ["2Y", 0]];
  $("#rng").innerHTML = R.map(([l, d]) => `<button data-d="${d}" class="${l === "6M" ? "on" : ""}">${l}</button>`).join("") + '<span class="muted" style="margin-left:8px">SMA <span style="color:#a78bfa">20</span> <span style="color:#f59e0b">50</span> <span style="color:#3d8bfd">200</span></span>';
  $("#rng").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; [...$("#rng").querySelectorAll("button")].forEach((x) => x.classList.toggle("on", x === b)); show(+b.dataset.d); };
  show(126);
});
