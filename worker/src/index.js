import { verifyTx, makeKey, checkKey, PayError } from "./core.js";

const DEFAULT_ORIGINS = ["https://tickrscan.xyz", "https://www.tickrscan.xyz"];
function allowOrigin(req, env) {
  const o = req.headers.get("Origin") || "";
  const list = env.ALLOWED_ORIGINS ? env.ALLOWED_ORIGINS.split(",").map((s) => s.trim()) : DEFAULT_ORIGINS;
  if (list.includes(o)) return o;
  if (env.ALLOW_LOCALHOST === "1" && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o)) return o;
  return null;
}
const json = (body, status, origin) => new Response(JSON.stringify(body), { status, headers: {
  "content-type": "application/json", "cache-control": "no-store",
  ...(origin ? { "access-control-allow-origin": origin, "vary": "Origin" } : {}) } });

// Per-IP rate limit using the Cache API (free, no KV writes). Per-colo, best-effort.
async function rateLimited(req, bucket, max) {
  if (typeof caches === "undefined") return false;
  const ip = req.headers.get("CF-Connecting-IP") || "0";
  const win = Math.floor(Date.now() / 60000);
  const k = new Request(`https://rl.local/${bucket}/${ip}/${win}`);
  const hit = await caches.default.match(k); const n = hit ? +(await hit.text()) : 0;
  if (n >= max) return true;
  await caches.default.put(k, new Response(String(n + 1), { headers: { "cache-control": "max-age=70" } }));
  return false;
}

export default {
  async fetch(req, env) {
    const origin = allowOrigin(req, env);
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { status: origin ? 204 : 403, headers: origin ? {
      "access-control-allow-origin": origin, "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "content-type", "access-control-max-age": "86400", "vary": "Origin" } : {} });
    if (req.headers.get("Origin") && !origin) return json({ ok: false, error: "origin_not_allowed" }, 403, null);
    if (!env.PRO_SECRET) return json({ ok: false, error: "not_configured" }, 500, origin);

    try {
      if (url.pathname === "/verify" && req.method === "POST") {
        if (await rateLimited(req, "v", 6)) return json({ ok: false, error: "rate_limited", message: "Too many attempts, wait a minute." }, 429, origin);
        const body = await req.json().catch(() => ({}));
        const chain = String(body.chain || ""); const txid = String(body.txid || "").trim().toLowerCase();
        const kvKey = `tx:${chain}:${txid}`;
        if (/^0x[0-9a-f]{64}$/.test(txid) && await env.TXS.get(kvKey)) throw new PayError("used", "This transaction was already used to activate Pro", 409);
        const r = await verifyTx({ chain, txid, env });
        if (await env.TXS.get(kvKey)) throw new PayError("used", "This transaction was already used to activate Pro", 409);
        const key = await makeKey(env.PRO_SECRET, r);
        await env.TXS.put(kvKey, JSON.stringify({ at: Date.now(), token: r.token, cents: r.cents, months: r.months }));
        const chk = await checkKey(env.PRO_SECRET, key);
        return json({ ok: true, key, exp: chk.exp, months: r.months, token: r.token, amount: (r.cents / 100).toFixed(2) }, 200, origin);
      }
      if (url.pathname === "/check" && req.method === "GET") {
        if (await rateLimited(req, "c", 30)) return json({ ok: false, error: "rate_limited" }, 429, origin);
        return json({ ok: true, ...(await checkKey(env.PRO_SECRET, url.searchParams.get("key"))) }, 200, origin);
      }
      return json({ ok: false, error: "not_found" }, 404, origin);
    } catch (e) {
      if (e instanceof PayError) return json({ ok: false, error: e.code, message: e.message }, e.status, origin);
      return json({ ok: false, error: "server_error" }, 500, origin);
    }
  },
};
