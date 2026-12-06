// Screener filter definitions. Each option: [label, min, max] on a numeric field, or a category value.
const R = (lab, min, max) => [lab, min, max];
const under = (vals, unit = "") => vals.map((v) => R(`Under ${v}${unit}`, null, v));
const over = (vals, unit = "") => vals.map((v) => R(`Over ${v}${unit}`, v, null));
const pctOpts = (ups, downs) => [R("Positive (>0%)", 0, null), R("Negative (<0%)", null, 0), ...ups.map((v) => R(`Over +${v}%`, v, null)), ...downs.map((v) => R(`Under -${v}%`, null, -v))];
const ratio = (u, o) => [R("Low (<15)", 0, 15), R("Profitable (>0)", 0, null), R("High (>50)", 50, null), ...under(u), ...over(o)];
const growth = () => pctOpts([5, 10, 15, 20, 25, 30], [5, 10, 20]);
const margin = () => [R("Positive (>0%)", 0, null), R("Negative (<0%)", null, 0), R("High (>20%)", 20, null), ...over([5, 10, 15, 20, 30, 40, 50, 60, 70, 80, 90], "%"), ...under([0, 10, 20, 30], "%")];
const smaOpts = () => [R("Price above SMA", 0, null), R("Price below SMA", null, 0), R("Price 10% above SMA", 10, null), R("Price 20% above SMA", 20, null), R("Price 50% above SMA", 50, null), R("Price 10% below SMA", null, -10), R("Price 20% below SMA", null, -20), R("Price 50% below SMA", null, -50)];
const hiOpts = (f) => [R("New High (0-1% below)", -1, null), R("0-3% below High", -3, null), R("0-5% below High", -5, null), R("0-10% below High", -10, null), R("5%+ below High", null, -5), R("10%+ below High", null, -10), R("20%+ below High", null, -20), R("30%+ below High", null, -30), R("50%+ below High", null, -50)];
const loOpts = () => [R("New Low (0-1% above)", null, 1), R("0-3% above Low", null, 3), R("0-5% above Low", null, 5), R("0-10% above Low", null, 10), R("10%+ above Low", 10, null), R("20%+ above Low", 20, null), R("50%+ above Low", 50, null), R("100%+ above Low", 100, null)];

const FILTERS = [
  // TickrScore (rule-based 10-point checklist)
  { id: "score", tab: "Descriptive", label: "TickrScore", field: "sc", opts: [R("Strong (70+)", 70, null), R("Fair (50-69)", 50, 70), R("Weak (<50)", null, 50), R("80+", 80, null), R("90+", 90, null)] },
  // Descriptive
  { id: "exch", tab: "Descriptive", label: "Exchange", field: "ex", cat: true },
  { id: "sec", tab: "Descriptive", label: "Sector", field: "sec", cat: true },
  { id: "ind", tab: "Descriptive", label: "Industry", field: "ind", cat: true },
  { id: "geo", tab: "Descriptive", label: "Country", field: "cty", cat: true },
  { id: "cap", tab: "Descriptive", label: "Market Cap.", field: "mcap", opts: [R("Mega ($200bln+)", 2e11, null), R("Large ($10-200bln)", 1e10, 2e11), R("Mid ($2-10bln)", 2e9, 1e10), R("Small ($300mln-2bln)", 3e8, 2e9), R("Micro ($50-300mln)", 5e7, 3e8), R("Nano (<$50mln)", null, 5e7), R("+Large (>$10bln)", 1e10, null), R("+Mid (>$2bln)", 2e9, null), R("+Small (>$300mln)", 3e8, null), R("-Small (<$2bln)", null, 2e9)] },
  { id: "dy", tab: "Descriptive", label: "Dividend Yield", field: "dy", opts: [R("None (0%)", null, 0.0001), R("Positive (>0%)", 0.0001, null), R("High (>5%)", 5, null), R("Very High (>10%)", 10, null), ...over([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], "%")] },
  { id: "avgv", tab: "Descriptive", label: "Average Volume", field: "avgv", opts: [...under([50e3, 100e3, 500e3, 750e3, 1e6].map((x) => x)).map((o) => [o[0].replace(/\d+/, (m) => fmtBig(+m)), o[1], o[2]]), ...over([50e3, 100e3, 200e3, 300e3, 400e3, 500e3, 750e3, 1e6, 2e6]).map((o) => [o[0].replace(/\d+/, (m) => fmtBig(+m)), o[1], o[2]])] },
  { id: "relv", tab: "Descriptive", label: "Relative Volume", field: "relv", opts: [...over([10, 5, 3, 2, 1.5, 1, 0.75, 0.5, 0.25]), ...under([2, 1.5, 1, 0.75, 0.5, 0.25, 0.1])] },
  { id: "vol", tab: "Descriptive", label: "Current Volume", field: "vol", opts: [...under([50e3, 100e3, 500e3, 1e6]), ...over([0, 50e3, 100e3, 200e3, 500e3, 1e6, 2e6, 5e6, 10e6, 20e6])].map((o) => [o[0].replace(/\d+/, (m) => fmtBig(+m)), o[1], o[2]]) },
  { id: "price", tab: "Descriptive", label: "Price $", field: "price", opts: [...under([1, 2, 3, 4, 5, 7, 10, 15, 20, 30, 40, 50]).map((o) => ["Under $" + o[2], o[1], o[2]]), ...over([1, 2, 3, 4, 5, 7, 10, 15, 20, 30, 40, 50, 60, 70, 80, 90, 100]).map((o) => ["Over $" + o[1], o[1], o[2]]), R("$1 to $5", 1, 5), R("$5 to $10", 5, 10), R("$10 to $20", 10, 20), R("$20 to $50", 20, 50), R("$50 to $100", 50, 100)] },
  { id: "ipo", tab: "Descriptive", label: "IPO Year", field: "ipo", opts: [R("This year", new Date().getFullYear(), null), R("Last 3 years", new Date().getFullYear() - 3, null), R("Last 5 years", new Date().getFullYear() - 5, null), R("More than 10 years ago", null, new Date().getFullYear() - 10), R("More than 25 years ago", null, new Date().getFullYear() - 25)] },
  { id: "shout", tab: "Descriptive", label: "Shares Outstanding", field: "shares", opts: [...under([1e6, 5e6, 10e6, 50e6, 100e6]), ...over([1e6, 5e6, 10e6, 50e6, 100e6, 500e6, 1e9])].map((o) => [o[0].replace(/\d+/, (m) => fmtBig(+m)), o[1], o[2]]) },
  // Fundamental
  { id: "pe", tab: "Fundamental", label: "P/E", field: "pe", opts: ratio([5, 10, 15, 20, 25, 30, 35, 40, 45, 50], [5, 10, 15, 20, 25, 30, 35, 40, 45, 50]) },
  { id: "ps", tab: "Fundamental", label: "P/S", field: "ps", opts: [R("Low (<1)", 0, 1), R("High (>10)", 10, null), ...under([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), ...over([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])] },
  { id: "pb", tab: "Fundamental", label: "P/B", field: "pb", opts: [R("Low (<1)", 0, 1), R("High (>5)", 5, null), ...under([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), ...over([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])] },
  { id: "pc", tab: "Fundamental", label: "Price/Cash", field: "pc", opts: [R("Low (<3)", 0, 3), R("High (>50)", 50, null), ...under([1, 2, 3, 4, 5, 10]), ...over([1, 2, 3, 4, 5, 10, 20, 50])] },
  { id: "pfcf", tab: "Fundamental", label: "Price/Free Cash Flow", field: "pfcf", opts: [R("Low (<15)", 0, 15), R("High (>50)", 50, null), ...under([5, 10, 15, 20, 25, 30, 40, 50, 60, 70, 80, 90, 100]), ...over([5, 10, 15, 20, 25, 30, 40, 50, 60, 70, 80, 90, 100])] },
  { id: "epsG", tab: "Fundamental", label: "EPS Growth (last FY)", field: "epsG", opts: growth() },
  { id: "epsG3", tab: "Fundamental", label: "EPS Growth Past 3 Years", field: "epsG3", opts: growth() },
  { id: "epsG5", tab: "Fundamental", label: "EPS Growth Past 5 Years", field: "epsG5", opts: growth() },
  { id: "revG", tab: "Fundamental", label: "Sales Growth (last FY)", field: "revG", opts: growth() },
  { id: "revG3", tab: "Fundamental", label: "Sales Growth Past 3 Years", field: "revG3", opts: growth() },
  { id: "revG5", tab: "Fundamental", label: "Sales Growth Past 5 Years", field: "revG5", opts: growth() },
  { id: "roa", tab: "Fundamental", label: "Return on Assets", field: "roa", opts: margin() },
  { id: "roe", tab: "Fundamental", label: "Return on Equity", field: "roe", opts: margin() },
  { id: "roic", tab: "Fundamental", label: "Return on Invested Capital", field: "roic", opts: margin() },
  { id: "cr", tab: "Fundamental", label: "Current Ratio", field: "cr", opts: [R("High (>3)", 3, null), R("Low (<1)", null, 1), ...under([1, 0.5]), ...over([0.5, 1, 1.5, 2, 3, 4, 5, 10])] },
  { id: "qr", tab: "Fundamental", label: "Quick Ratio", field: "qr", opts: [R("High (>3)", 3, null), R("Low (<0.5)", null, 0.5), ...under([1, 0.5]), ...over([0.5, 1, 1.5, 2, 3, 4, 5, 10])] },
  { id: "ltde", tab: "Fundamental", label: "LT Debt/Equity", field: "ltde", opts: [R("High (>0.5)", 0.5, null), R("Low (<0.1)", null, 0.1), ...under([1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1]), ...over([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1])] },
  { id: "de", tab: "Fundamental", label: "Liabilities/Equity", field: "de", opts: [R("High (>2)", 2, null), R("Low (<0.5)", null, 0.5), ...under([1, 2, 3]), ...over([0.5, 1, 2, 3, 5])] },
  { id: "gm", tab: "Fundamental", label: "Gross Margin", field: "gm", opts: margin() },
  { id: "om", tab: "Fundamental", label: "Operating Margin", field: "om", opts: margin() },
  { id: "nm", tab: "Fundamental", label: "Net Profit Margin", field: "nm", opts: margin() },
  { id: "payout", tab: "Fundamental", label: "Payout Ratio", field: "payout", opts: [R("None (0%)", null, 0.0001), R("Positive (>0%)", 0.0001, null), R("Low (<20%)", 0, 20), R("High (>50%)", 50, null), ...over([10, 20, 30, 40, 50, 60, 70, 80, 90, 100], "%"), ...under([10, 20, 30, 40, 50, 60, 70, 80, 90, 100], "%")] },
  // Technical
  { id: "pW", tab: "Technical", label: "Performance (Week)", field: "pW", opts: pctOpts([5, 10, 15, 20, 30, 50], [5, 10, 15, 20, 30, 50]) },
  { id: "pM", tab: "Technical", label: "Performance (Month)", field: "pM", opts: pctOpts([10, 20, 30, 50], [10, 20, 30, 50]) },
  { id: "pQ", tab: "Technical", label: "Performance (Quarter)", field: "pQ", opts: pctOpts([10, 20, 30, 50], [10, 20, 30, 50]) },
  { id: "pH", tab: "Technical", label: "Performance (Half Year)", field: "pH", opts: pctOpts([10, 20, 30, 50, 100], [10, 20, 30, 50, 75]) },
  { id: "pY", tab: "Technical", label: "Performance (Year)", field: "pY", opts: pctOpts([10, 20, 30, 50, 100, 200, 300, 500], [10, 20, 30, 50, 75]) },
  { id: "pYTD", tab: "Technical", label: "Performance (YTD)", field: "pYTD", opts: pctOpts([5, 10, 20, 30, 50, 100], [5, 10, 20, 30, 50, 75]) },
  { id: "volW", tab: "Technical", label: "Volatility (Week)", field: "volW", opts: over([3, 4, 5, 6, 7, 8, 9, 10, 12, 15], "%") },
  { id: "volM", tab: "Technical", label: "Volatility (Month)", field: "volM", opts: over([2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15], "%") },
  { id: "rsi", tab: "Technical", label: "RSI (14)", field: "rsi", opts: [R("Overbought (90)", 90, null), R("Overbought (80)", 80, null), R("Overbought (70)", 70, null), R("Overbought (60)", 60, null), R("Oversold (40)", null, 40), R("Oversold (30)", null, 30), R("Oversold (20)", null, 20), R("Oversold (10)", null, 10), R("Not Overbought (<60)", null, 60), R("Not Oversold (>40)", 40, null)] },
  { id: "gap", tab: "Technical", label: "Gap", field: "gap", opts: pctOpts([1, 2, 3, 4, 5, 10, 20], [1, 2, 3, 4, 5, 10, 20]).map((o) => [o[0].replace("Over +", "Up ").replace("Under -", "Down "), o[1], o[2]]) },
  { id: "sma20", tab: "Technical", label: "20-Day SMA", field: "sma20", opts: smaOpts() },
  { id: "sma50", tab: "Technical", label: "50-Day SMA", field: "sma50", opts: smaOpts() },
  { id: "sma200", tab: "Technical", label: "200-Day SMA", field: "sma200", opts: smaOpts() },
  { id: "chg", tab: "Technical", label: "Change", field: "chg", opts: pctOpts([1, 2, 3, 4, 5, 10, 15, 20], [1, 2, 3, 4, 5, 10, 15, 20]).map((o) => [o[0].replace("Over +", "Up ").replace("Under -", "Down "), o[1], o[2]]) },
  { id: "chgo", tab: "Technical", label: "Change from Open", field: "chgo", opts: pctOpts([1, 2, 3, 4, 5, 10, 15, 20], [1, 2, 3, 4, 5, 10, 15, 20]).map((o) => [o[0].replace("Over +", "Up ").replace("Under -", "Down "), o[1], o[2]]) },
  { id: "hl20", tab: "Technical", label: "20-Day High", field: "hi20", opts: hiOpts() },
  { id: "ll20", tab: "Technical", label: "20-Day Low", field: "lo20", opts: loOpts() },
  { id: "hl50", tab: "Technical", label: "50-Day High", field: "hi50", opts: hiOpts() },
  { id: "ll50", tab: "Technical", label: "50-Day Low", field: "lo50", opts: loOpts() },
  { id: "hl52", tab: "Technical", label: "52-Week High", field: "h52", opts: hiOpts() },
  { id: "ll52", tab: "Technical", label: "52-Week Low", field: "l52", opts: loOpts() },
  { id: "ath", tab: "Technical", label: "2-Year High", field: "ath", opts: hiOpts() },
  { id: "beta", tab: "Technical", label: "Beta", field: "beta", opts: [...under([0, 0.5, 1, 1.5, 2]), ...over([0, 0.5, 1, 1.5, 2, 2.5, 3, 4]), R("0 to 0.5", 0, 0.5), R("0.5 to 1", 0.5, 1), R("1 to 1.5", 1, 1.5), R("1 to 2", 1, 2)] },
  { id: "atr", tab: "Technical", label: "Average True Range", field: "atr", opts: [...over([0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5]), ...under([0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5])] },
];

// Signals (Finviz-style presets)
const SIGNALS = {
  "": ["None (all stocks)"],
  gainers: ["Top Gainers", (s) => s.chg > 0, "chg", -1],
  losers: ["Top Losers", (s) => s.chg < 0, "chg", 1],
  newhigh: ["New High (52W)", (s) => s.h52 >= -0.5, "chg", -1],
  newlow: ["New Low (52W)", (s) => s.l52 != null && s.l52 <= 0.5, "chg", 1],
  active: ["Most Active", (s) => s.vol > 0, "vol", -1],
  unusual: ["Unusual Volume", (s) => s.relv >= 2, "relv", -1],
  volatile: ["Most Volatile", (s) => s.volW > 0, "volW", -1],
  overbought: ["Overbought", (s) => s.rsi >= 70, "rsi", -1],
  oversold: ["Oversold", (s) => s.rsi != null && s.rsi <= 30, "rsi", 1],
  gapup: ["Gap Up", (s) => s.gap >= 2, "gap", -1],
  gapdown: ["Gap Down", (s) => s.gap <= -2, "gap", 1],
  golden: ["Above SMA50 & SMA200", (s) => s.sma50 > 0 && s.sma200 > 0, "mcap", -1],
  // ---- TickrScan combo screens (several filters combined) ----
  topscore: ["★ Top TickrScore", (s) => s.sc >= 80 && s.mcap > 3e8, "sc", -1],
  qualityfair: ["★ Quality at a Fair Price", (s) => s.roe > 15 && s.nm > 10 && s.pe > 0 && s.pe < 22 && s.ltde < 1, "sc", -1],
  growthmom: ["★ Growth + Momentum", (s) => s.epsG > 20 && s.revG > 15 && s.sma50 > 0 && s.sma200 > 0, "pM", -1],
  oversoldq: ["★ Oversold Quality", (s) => s.roe > 15 && s.nm > 10 && s.rsi != null && s.rsi < 35, "rsi", 1],
  pullback: ["★ Pullback in Uptrend", (s) => s.sma200 > 5 && s.sma20 < 0 && s.rsi >= 35 && s.rsi <= 50, "sc", -1],
  breakout: ["★ Breakout Watch", (s) => s.h52 >= -3 && s.relv >= 1.5 && s.sma50 > 0, "relv", -1],
  divsafe: ["★ Safe Dividend", (s) => s.dy >= 3 && s.payout > 0 && s.payout < 70 && s.cr > 1 && s.epsG > 0, "dy", -1],
  cashmach: ["★ Cash Machines", (s) => s.pfcf > 0 && s.pfcf < 15 && s.om > 20, "pfcf", 1],
  compound: ["★ Low-Debt Compounders", (s) => s.ltde < 0.3 && s.roic > 15 && s.revG3 > 8, "roic", -1],
  turnaround: ["★ Turnaround", (s) => s.pY < -20 && s.pQ > 15 && s.sma50 > 0, "pQ", -1],
  pennyq: ["★ Under $10 with Profits", (s) => s.price < 10 && s.price > 1 && s.nm > 5 && s.epsG > 0, "sc", -1],
};

// Result views (columns): [header, field, formatter]
const L = (s) => `<a href="${stockUrl(s.t)}"><b>${s.t}</b></a>`;
const VIEWS = {
  Overview: [["Ticker", "t", L], ["Company", "n"], ["Score", "sc", fmtScore], ["Sector", "sec"], ["Industry", "ind"], ["Country", "cty"], ["Market Cap", "mcap", fmtBig], ["P/E", "pe", fmtN], ["Price", "price", fmtN], ["Change", "chg", fmtP], ["Volume", "vol", fmtInt]],
  Valuation: [["Ticker", "t", L], ["Company", "n"], ["Sector", "sec"], ["Market Cap", "mcap", fmtBig], ["P/E", "pe", fmtN], ["P/S", "ps", fmtN], ["P/B", "pb", fmtN], ["P/C", "pc", fmtN], ["P/FCF", "pfcf", fmtN], ["EPS", "eps", fmtN], ["EPS gr.", "epsG", fmtP], ["Sales gr.", "revG", fmtP], ["Price", "price", fmtN], ["Change", "chg", fmtP]],
  Financial: [["Ticker", "t", L], ["Company", "n"], ["Sector", "sec"], ["Market Cap", "mcap", fmtBig], ["Div Yield", "dy", fmtP], ["ROA", "roa", fmtP], ["ROE", "roe", fmtP], ["ROIC", "roic", fmtP], ["Curr R", "cr", fmtN], ["Quick R", "qr", fmtN], ["LTDebt/Eq", "ltde", fmtN], ["Gross M", "gm", fmtP], ["Oper M", "om", fmtP], ["Profit M", "nm", fmtP], ["Price", "price", fmtN]],
  Performance: [["Ticker", "t", L], ["Company", "n"], ["Sector", "sec"], ["Perf Week", "pW", fmtP], ["Perf Month", "pM", fmtP], ["Perf Quart", "pQ", fmtP], ["Perf Half", "pH", fmtP], ["Perf Year", "pY", fmtP], ["Perf YTD", "pYTD", fmtP], ["Volat W", "volW", fmtP], ["Volat M", "volM", fmtP], ["Rel Volume", "relv", fmtN], ["Avg Volume", "avgv", fmtBig], ["Price", "price", fmtN], ["Change", "chg", fmtP]],
  Technical: [["Ticker", "t", L], ["Company", "n"], ["Beta", "beta", fmtN], ["ATR", "atr", fmtN], ["SMA20", "sma20", fmtP], ["SMA50", "sma50", fmtP], ["SMA200", "sma200", fmtP], ["52W High", "h52", fmtP], ["52W Low", "l52", fmtP], ["RSI", "rsi", (v) => fmtN(v, 1)], ["Gap", "gap", fmtP], ["From Open", "chgo", fmtP], ["Price", "price", fmtN], ["Change", "chg", fmtP], ["Volume", "vol", fmtInt]],
};
