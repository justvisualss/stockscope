// Runs the real Worker fetch handler in plain Node with an in-memory KV, against REAL txs from public RPC.
// TEST_WALLET overrides the receiving wallet to each tx's real recipient. Run: node test/find-txs.mjs && node test/worker.test.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import worker from "../src/index.js";
import { makeKey, checkKey } from "../src/core.js";
const fx = JSON.parse(fs.readFileSync(new URL("./fixtures.json", import.meta.url)));
const kv = () => { const m = new Map(); return { get: async (k) => m.get(k) ?? null, put: async (k, v) => void m.set(k, v), m }; };
const KV = kv();
const env = (w) => ({ PRO_SECRET: "test-secret-not-real", TXS: KV, TEST_WALLET: w, ALLOW_LOCALHOST: "1" });
const call = async (e, path, opt = {}) => { const r = await worker.fetch(new Request("https://w.test" + path, { headers: { Origin: "http://localhost:8765", "content-type": "application/json" }, ...opt }), e); return { s: r.status, b: await r.json(), h: r.headers }; };
const verify = (e, chain, txid) => call(e, "/verify", { method: "POST", body: JSON.stringify({ chain, txid }) });
let pass = 0; const ok = (name, cond, info) => { assert.ok(cond, name + " " + JSON.stringify(info)); console.log("PASS", name, info ? JSON.stringify(info) : ""); pass++; };

for (const chain of ["base", "bsc"]) {
  const [good, low] = fx[chain];
  let r = await verify(env(good.to), chain, good.txid);
  ok(`${chain} valid tx (${good.amount} USDC) -> key`, r.s === 200 && r.b.ok && r.b.key && r.b.months >= 1 && r.b.months <= 12, { s: r.s, months: r.b.months, amount: r.b.amount, cors: r.h.get("access-control-allow-origin") });
  const c = await call(env(good.to), "/check?key=" + encodeURIComponent(r.b.key));
  ok(`${chain} /check valid key`, c.b.pro === true && c.b.exp > Date.now() / 1000, c.b);
  r = await verify(env(good.to), chain, good.txid);
  ok(`${chain} reused tx rejected`, r.s === 409 && r.b.error === "used", r.b);
  r = await verify(env("0x48c0bdc31c91cc108fe0fd7c71ee65003fe44895"), chain, fx[chain === "base" ? "bsc" : "base"][0].txid);
  ok(`${chain} tx not on this chain / wrong recipient rejected`, !r.b.ok, r.b);
  KV.m.clear();
  r = await verify(env(undefined), chain, good.txid); // real TickrScan wallet is not the recipient
  ok(`${chain} wrong recipient rejected`, r.s === 400 && r.b.error === "no_payment", r.b);
  r = await verify(env(low.to), chain, low.txid);
  ok(`${chain} low amount (${low.amount}) rejected`, r.s === 400 && r.b.error === "low_amount", r.b);
}
let r = await verify(env("0x0000000000000000000000000000000000000001"), "base", "0x1234");
ok("malformed txid rejected", r.b.error === "bad_txid", r.b);
r = await verify(env(undefined), "polygon", fx.base[0].txid);
ok("unsupported chain rejected", r.b.error === "bad_chain", r.b);
// key tampering / expiry
const k = await makeKey("s", { txid: "0xab", chain: "base", months: 2 });
ok("tampered key rejected", (await checkKey("s", k.slice(0, -2) + (k.endsWith("A") ? "BB" : "AA"))).pro === false);
ok("wrong secret rejected", (await checkKey("other", k)).pro === false);
ok("expired key rejected", (await checkKey("s", k, Math.floor(Date.now() / 1000) + 63 * 86400)).reason === "expired");
const bad = await worker.fetch(new Request("https://w.test/check?key=x", { headers: { Origin: "https://evil.example" } }), env());
ok("foreign origin blocked", bad.status === 403 && !bad.headers.get("access-control-allow-origin"));
console.log(`\nALL ${pass} TESTS PASSED`);
// RPC fallback: first endpoint dead, second works
{ const r = await verify({ ...env(fx.base[1].to), RPC_BASE: "https://127.0.0.1:9/dead,https://mainnet.base.org" }, "base", fx.base[1].txid);
  ok("RPC fallback to second endpoint", r.b.error === "low_amount", r.b); }
console.log(`ALL ${pass} TESTS PASSED (incl. fallback)`);
