// ===== Site settings: change name / AdSense ID here =====
const SITE = { name: "Stock", accent: "Scope", adsenseClient: "" /* e.g. "ca-pub-1234567890" after AdSense approval */ };

const $ = (s, el = document) => el.querySelector(s);
const qs = new URLSearchParams(location.search);
let _stocks = null;
async function loadStocks() {
  if (_stocks) return _stocks;
  const r = await fetch("data/stocks.json", { cache: "no-cache" });
  _stocks = await r.json();
  return _stocks;
}
async function loadMeta() { try { return await (await fetch("data/meta.json", { cache: "no-cache" })).json(); } catch { return {}; } }

function fmtBig(v) {
  if (v == null) return "-";
  const a = Math.abs(v);
  if (a >= 1e12) return (v / 1e12).toFixed(2) + "T";
  if (a >= 1e9) return (v / 1e9).toFixed(2) + "B";
  if (a >= 1e6) return (v / 1e6).toFixed(2) + "M";
  if (a >= 1e3) return (v / 1e3).toFixed(1) + "K";
  return (+v).toFixed(0);
}
const fmtN = (v, d = 2) => (v == null ? "-" : (+v).toFixed(d));
const fmtP = (v) => (v == null ? "-" : `<span class="${v > 0 ? "up" : v < 0 ? "down" : ""}">${(+v).toFixed(2)}%</span>`);
const fmtInt = (v) => (v == null ? "-" : Math.round(v).toLocaleString("en-US"));

function header(active) {
  const links = [["index.html", "Home"], ["screener.html", "Screener"], ["map.html", "Maps"], ["groups.html", "Groups"], ["pricing.html", "Pro"]];
  const h = document.createElement("header");
  h.innerHTML = `<a class="brand" href="index.html">${SITE.name}<span>${SITE.accent}</span></a>
  <nav>${links.map(([u, t]) => `<a href="${u}" class="${active === u ? "on" : ""}">${t}</a>`).join("")}</nav>
  <div class="search"><input id="q" placeholder="Search ticker or company" autocomplete="off"><div class="sugg" id="sugg" hidden></div></div>`;
  document.body.prepend(h);
  const q = $("#q"), sg = $("#sugg");
  q.addEventListener("input", async () => {
    const v = q.value.trim().toUpperCase();
    if (!v) return (sg.hidden = true);
    const d = await loadStocks();
    const m = d.filter((s) => s.t.startsWith(v)).slice(0, 6).concat(d.filter((s) => !s.t.startsWith(v) && (s.n || "").toUpperCase().includes(v)).slice(0, 6));
    sg.innerHTML = m.map((s) => `<div data-t="${s.t}"><b>${s.t}</b> <span class="muted">${s.n}</span></div>`).join("");
    sg.hidden = !m.length;
  });
  sg.addEventListener("click", (e) => { const d = e.target.closest("div[data-t]"); if (d) location.href = "quote.html?t=" + d.dataset.t; });
  q.addEventListener("keydown", (e) => { if (e.key === "Enter" && q.value.trim()) location.href = "quote.html?t=" + q.value.trim().toUpperCase(); });
  document.title = (document.title ? document.title + " - " : "") + SITE.name + SITE.accent;
  const f = document.createElement("footer");
  f.innerHTML = `Data is end-of-day and for information only, not investment advice. Sources: Nasdaq, SEC EDGAR, Yahoo Finance. <span id="upd"></span> · <a href="about.html">About & Privacy</a>`;
  document.body.append(f);
  loadMeta().then((m) => m.updated && ($("#upd").textContent = "Updated " + m.updated));
  if (SITE.adsenseClient) {
    const s = document.createElement("script");
    s.async = true; s.crossOrigin = "anonymous";
    s.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + SITE.adsenseClient;
    document.head.append(s);
  }
  document.querySelectorAll(".ad").forEach((el) => {
    if (SITE.adsenseClient && !localStorage.getItem("pro")) {
      el.innerHTML = `<ins class="adsbygoogle" style="display:block" data-ad-client="${SITE.adsenseClient}" data-ad-format="auto" data-full-width-responsive="true"></ins>`;
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } else el.textContent = localStorage.getItem("pro") ? "" : "Advertisement";
  });
}
