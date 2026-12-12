// ===== Pro payments: set to the deployed payment server URL. Empty = "payments opening soon" =====
const WORKER_URL = "https://tickrscan-pay.tickrscan.workers.dev";
const PAY_WALLET = "0x48c0bdc31c91cc108fe0fd7c71ee65003fe44895";

// ===== Site settings: change name / AdSense ID here =====
const SITE = { name: "Tickr", accent: "Scan", adsenseClient: "" /* e.g. "ca-pub-1234567890" after AdSense approval */ };

// Base URL of the site (works from / and from /stock/, /blog/ sub-folders)
const BASE = new URL("..", document.currentScript.src).href;
const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ===== Theme: dark by default, light if the device prefers it on first visit; choice saved on this device =====
function getTheme() { try { return localStorage.getItem("theme") || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"); } catch { return "dark"; } }
function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = t === "light" ? "#ffffff" : "#0f1420";
  const b = document.getElementById("thm"); if (b) { b.textContent = t === "light" ? "☾" : "☀"; b.setAttribute("aria-label", t === "light" ? "Switch to dark theme" : "Switch to light theme"); }
}
applyTheme(getTheme());
const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

// ===== US market status (computed on your device from New York time; site data stays end-of-day) =====
const NYSE_HOLIDAYS = ["2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25", "2026-06-19", "2026-07-03", "2026-09-07", "2026-11-26", "2026-12-25",
  "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18", "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24"];
function marketStatus(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now).map((x) => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`, mins = +p.hour * 60 + +p.minute;
  const label = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric" }).format(now);
  let st = "Closed", cls = "closed";
  if (["Sat", "Sun"].includes(p.weekday) || NYSE_HOLIDAYS.includes(date)) st = NYSE_HOLIDAYS.includes(date) ? "Closed (holiday)" : "Closed";
  else if (mins >= 240 && mins < 570) [st, cls] = ["Pre-market", "pre"];
  else if (mins >= 570 && mins < 960) [st, cls] = ["Open", "open"];
  else if (mins >= 960 && mins < 1200) [st, cls] = ["After-hours", "post"];
  return { st, cls, label, date };
}

// ===== Watchlist (saved only in this browser) =====
const WL = {
  get() { try { return JSON.parse(localStorage.getItem("watchlist") || "[]"); } catch { return []; } },
  set(a) { localStorage.setItem("watchlist", JSON.stringify([...new Set(a)])); document.dispatchEvent(new CustomEvent("watchlist")); },
  has(t) { return WL.get().includes(t); },
  toggle(t) { const a = WL.get(); WL.set(a.includes(t) ? a.filter((x) => x !== t) : [...a, t]); return WL.has(t); },
};
const starBtn = (t) => { const on = WL.has(t); return `<button type="button" class="star${on ? " on" : ""}" data-wl="${esc(t)}" aria-pressed="${on}" aria-label="${on ? "Remove " + esc(t) + " from" : "Add " + esc(t) + " to"} watchlist" title="Watchlist">${on ? "★" : "☆"}</button>`; };
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-wl]"); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const on = WL.toggle(b.dataset.wl);
  document.querySelectorAll(`[data-wl="${CSS.escape(b.dataset.wl)}"]`).forEach((x) => { x.classList.toggle("on", on); x.textContent = on ? "★" : "☆"; x.setAttribute("aria-pressed", on); x.setAttribute("aria-label", (on ? "Remove " + b.dataset.wl + " from" : "Add " + b.dataset.wl + " to") + " watchlist"); });
}, true);
const qs = new URLSearchParams(location.search);
const slug = (t) => String(t).toUpperCase().replace(/[^A-Z0-9-]/g, "-");
const stockUrl = (t) => `${BASE}stock/${slug(t)}.html`;
let _stocks = null;
async function loadStocks() {
  if (_stocks) return _stocks;
  const r = await fetch(BASE + "data/stocks.json", { cache: "no-cache" });
  _stocks = await r.json();
  return _stocks;
}
async function loadMeta() { try { return await (await fetch(BASE + "data/meta.json", { cache: "no-cache" })).json(); } catch { return {}; } }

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
// TickrScore badge (rule-based checklist, not advice)
const scoreLabel = (v) => (v == null ? "" : v >= 70 ? "Strong" : v >= 50 ? "Fair" : "Weak");
const fmtScore = (v) => (v == null ? '<span class="muted">-</span>' : `<span class="sc sc-${scoreLabel(v).toLowerCase()}">${v}</span>`);

// ===== Phase 2 nav extras: inline on mobile, "More" menu on desktop =====
const MORE_LINKS = [["etf.html", "ETF"], ["charts.html", "Charts"], ["crypto.html", "Crypto"], ["forex.html", "Forex"], ["news.html", "News"], ["help.html", "Help"]];
const navMore = (active, cls) => MORE_LINKS.map(([u, t]) => `<a href="${BASE}${u}" class="${cls}${active === u ? " on" : ""}"${active === u ? ' aria-current="page"' : ""}>${t}</a>`).join("");
const navMoreMenu = (active) => `<details class="more${MORE_LINKS.some(([u]) => u === active) ? " on" : ""}"><summary>More</summary><div class="mm">${navMore(active, "")}</div></details>`;
document.addEventListener("click", (e) => { document.querySelectorAll("details.more[open]").forEach((d) => { if (!d.contains(e.target)) d.open = false; }); });

function header(active) {
  const links = [["index.html", "Home"], ["screener.html", "Screener"], ["map.html", "Maps"], ["groups.html", "Groups"], ["insider.html", "Insider"], ["calendar.html", "Calendar"],
    ["watchlist.html", "Watchlist"], ["portfolio.html", "Portfolio"], ["blog/index.html", "Blog"], ["pricing.html", "Pro"]];
  const h = document.createElement("header");
  const ms = marketStatus();
  h.innerHTML = `<a class="brand" href="${BASE}index.html">${SITE.name}<span>${SITE.accent}</span></a>
  <div class="hx"><span class="mkt ${ms.cls}" id="mkt" title="US market hours (New York time), worked out on your device. TickrScan data is end-of-day."><span class="lbl">US market </span><b>${ms.st}</b> · ${ms.label}</span><button type="button" class="thm" id="thm"></button></div>
  <nav aria-label="Main">${links.map(([u, t]) => `<a href="${BASE}${u}" class="${active === u ? "on" : ""}"${active === u ? ' aria-current="page"' : ""}>${t}</a>`).join("")}${navMore(active, "xm")}</nav>${navMoreMenu(active)}
  <div class="search"><input id="q" placeholder="Search ticker or company" autocomplete="off" aria-label="Search ticker or company"><div class="sugg" id="sugg" hidden></div></div>`;
  document.body.prepend(h); document.body.classList.add("hd");
  applyTheme(getTheme());
  $("#thm").onclick = () => { const t = getTheme() === "light" ? "dark" : "light"; localStorage.setItem("theme", t); applyTheme(t); document.dispatchEvent(new CustomEvent("theme", { detail: t })); };
  setInterval(() => { const m = marketStatus(), el = $("#mkt"); if (el) { el.className = "mkt " + m.cls; el.innerHTML = `<span class="lbl">US market </span><b>${m.st}</b> · ${m.label}`; } }, 60000);
  const on = h.querySelector("nav a.on"); if (on) on.scrollIntoView({ block: "nearest", inline: "center" });
  const q = $("#q"), sg = $("#sugg");
  q.addEventListener("input", async () => {
    const v = q.value.trim().toUpperCase();
    if (!v) return (sg.hidden = true);
    const d = await loadStocks();
    const m = d.filter((s) => s.t.startsWith(v)).slice(0, 6).concat(d.filter((s) => !s.t.startsWith(v) && (s.n || "").toUpperCase().includes(v)).slice(0, 6));
    sg.innerHTML = m.map((s) => `<div data-t="${s.t}"><b>${s.t}</b> <span class="muted">${s.n}</span></div>`).join("");
    sg.hidden = !m.length;
  });
  sg.addEventListener("click", (e) => { const d = e.target.closest("div[data-t]"); if (d) location.href = stockUrl(d.dataset.t); });
  q.addEventListener("keydown", (e) => { if (e.key === "Enter" && q.value.trim()) location.href = stockUrl(q.value.trim()); });
  if (!document.title.includes(SITE.name)) document.title = (document.title ? document.title + " | " : "") + SITE.name + SITE.accent;
  const f = document.createElement("footer");
  f.innerHTML = `Data is end-of-day and for information only, not investment advice. Sources: Nasdaq, SEC EDGAR, Yahoo Finance. <span id="upd"></span><br><a href="${BASE}about.html">About</a> · <a href="${BASE}contact.html">Contact</a> · <a href="${BASE}blog/index.html">Blog</a> · <a href="${BASE}methodology.html">Data & Methodology</a> · <a href="${BASE}editorial-policy.html">Editorial Policy</a> · <a href="${BASE}privacy-policy.html">Privacy</a> · <a href="${BASE}cookie-policy.html">Cookies</a> · <a href="${BASE}terms-of-use.html">Terms</a> · <a href="${BASE}refund-policy.html">Refund Policy</a> · <a href="${BASE}disclaimer.html">Disclaimer</a> · <a href="${BASE}pricing.html">Pro</a>`;
  document.body.append(f);
  loadMeta().then((m) => m.updated && ($("#upd").textContent = "Updated " + m.updated));
  // Ads: only when an AdSense ID is set, and never for Pro users.
  proP().then((pro) => {
    if (SITE.adsenseClient && !pro) {
      const s = document.createElement("script");
      s.async = true; s.crossOrigin = "anonymous";
      s.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + SITE.adsenseClient;
      document.head.append(s);
    }
    document.querySelectorAll(".ad").forEach((el) => {
      if (SITE.adsenseClient && !pro) {
        el.innerHTML = `<ins class="adsbygoogle" style="display:block" data-ad-client="${SITE.adsenseClient}" data-ad-format="auto" data-full-width-responsive="true"></ins>`;
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } else el.remove();
    });
    if (pro) { const b = $(".brand", h); if (b && !$(".hb", b)) b.insertAdjacentHTML("beforeend", '<span class="pro hb" title="Pro is active in this browser">PRO</span>'); }
  });
  installApp();
}

// ===== Installable web app (PWA) =====
function installApp() {
  if (!document.querySelector('link[rel="manifest"]')) {
    const l = document.createElement("link"); l.rel = "manifest"; l.href = BASE + "manifest.webmanifest"; document.head.append(l);
    const tc = document.createElement("meta"); tc.name = "theme-color"; tc.content = getTheme() === "light" ? "#ffffff" : "#0f1420"; document.head.append(tc);
    const ai = document.createElement("link"); ai.rel = "apple-touch-icon"; ai.href = BASE + "assets/icon-192.png"; document.head.append(ai);
  }
  if ("serviceWorker" in navigator) navigator.serviceWorker.register(BASE + "sw.js").catch(() => {});
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  if (standalone || localStorage.getItem("noInstall") > Date.now()) return;
  const bar = document.createElement("div");
  bar.className = "install"; bar.hidden = true;
  bar.innerHTML = `<img src="${BASE}assets/icon-192.png" alt="" width="36" height="36"><div><b>Install ${SITE.name}${SITE.accent}</b><br><span class="muted" id="insTxt">Free app. Opens full screen, no app store.</span></div><button class="btn" id="insBtn">Install</button><button class="x" id="insX" aria-label="Close">×</button>`;
  document.body.append(bar);
  let ev = null;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); ev = e; bar.hidden = false; });
  if (ios && !standalone) { $("#insTxt").textContent = "Tap Share, then 'Add to Home Screen'."; $("#insBtn").hidden = true; setTimeout(() => (bar.hidden = false), 4000); }
  $("#insBtn").onclick = async () => { if (!ev) return; ev.prompt(); await ev.userChoice; ev = null; bar.hidden = true; };
  $("#insX").onclick = () => { bar.hidden = true; localStorage.setItem("noInstall", Date.now() + 7 * 864e5); };
}

// ===== Pro status: key saved on this device, re-checked with the payment server at most once per day =====
// Note: client-side gating on a static site can be bypassed by a determined user.
async function isPro() {
  let key; try { key = localStorage.getItem("proKey"); } catch { return false; }
  if (!key) return false;
  let c = null; try { c = JSON.parse(localStorage.getItem("proCheck") || "null"); } catch {}
  const now = Date.now();
  if (c && c.key === key && now - c.at < 864e5) return !!c.pro && c.exp * 1000 > now;
  if (!WORKER_URL) return !!(c && c.pro && c.exp * 1000 > now);
  try {
    const r = await (await fetch(WORKER_URL.replace(/\/$/, "") + "/check?key=" + encodeURIComponent(key))).json();
    const pro = !!(r.ok && r.pro);
    localStorage.setItem("proCheck", JSON.stringify({ key, at: now, pro, exp: r.exp || 0 }));
    return pro;
  } catch { return !!(c && c.pro && c.exp * 1000 > now); } // offline: keep last known state
}

// ===== Pro helpers =====
let _proP = null;
const proP = () => (_proP ||= isPro()); // one check per page load
const proInfo = () => { try { const k = localStorage.getItem("proKey"), c = JSON.parse(localStorage.getItem("proCheck") || "null"); return k ? { key: k, exp: (c && c.key === k && c.exp) || keyExp(k), pro: !!(c && c.key === k && c.pro) } : null; } catch { return null; } };
function keyExp(key) { try { let p = String(key).split(".")[0].replace(/-/g, "+").replace(/_/g, "/"); p += "===".slice((p.length + 3) % 4); return JSON.parse(atob(p)).exp || 0; } catch { return 0; } }
// Validate a pasted key with the payment server; save it only if it is valid Pro.
async function restoreProKey(key) {
  key = String(key || "").trim();
  if (!key || !key.includes(".")) return { pro: false, reason: "malformed" };
  const r = await (await fetch(WORKER_URL.replace(/\/$/, "") + "/check?key=" + encodeURIComponent(key))).json();
  if (r.ok && r.pro) { localStorage.setItem("proKey", key); localStorage.setItem("proCheck", JSON.stringify({ key, at: Date.now(), pro: true, exp: r.exp || keyExp(key) })); _proP = Promise.resolve(true); }
  return { pro: !!(r.ok && r.pro), exp: r.exp, reason: r.reason };
}
const LOCK = '<svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true" style="vertical-align:-1px"><path fill="currentColor" d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5zm-3 8V7a3 3 0 1 1 6 0v3H9z"/></svg>';
function downloadCSV(name, head, rows) {
  const q = (v) => { v = v == null ? "" : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const csv = [head, ...rows].map((r) => r.map(q).join(",")).join("\r\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = name.replace(/\.csv$/, "") + "-" + new Date().toISOString().slice(0, 10) + ".csv"; document.body.append(a); a.click(); a.remove();
}
// Pro-only "Export CSV" button. get() returns [headerRow, rows]. Free users are sent to the Pro page.
function csvButton(host, name, get) {
  const b = document.createElement("button"); b.type = "button"; b.className = "btn ghost csvb"; b.textContent = "Export CSV"; host.append(b);
  proP().then((p) => { if (!p) { b.innerHTML = LOCK + ' Export CSV <span class="pro">PRO</span>'; b.title = "CSV export is part of Pro"; b.classList.add("locked"); } });
  b.onclick = async () => { if (!(await proP())) return (location.href = BASE + "pricing.html#mypro"); const [h, r] = get(); downloadCSV(name, h, r); };
  return b;
}

/* Cloudflare Web Analytics: cookieless, aggregate page views only */
(function(){ if (location.hostname !== "tickrscan.xyz" && location.hostname !== "www.tickrscan.xyz") return;
  var s=document.createElement("script"); s.defer=true; s.src="https://static.cloudflareinsights.com/beacon.min.js";
  s.setAttribute("data-cf-beacon",'{"token": "4d675a78aa6943cd93af27b553353f33"}'); document.head.appendChild(s); })();
