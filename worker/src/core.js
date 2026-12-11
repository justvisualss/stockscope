// Pure verification logic (no Worker globals) so it can be unit-tested in plain Node.
export const WALLET = "0x48c0bdc31c91cc108fe0fd7c71ee65003fe44895";
export const PRICE_CENTS = 499; // $4.99 per month
export const MAX_MONTHS = 12;
export const DAY = 86400;
export const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

// Token contracts. Decimals checked on-chain via decimals(). USDC on Base/Ethereum and USDT on Ethereum
// are the issuer-listed contracts. BSC "USDT"/"USDC" are the Binance-Peg tokens (the standard ones on BSC;
// neither issuer lists a native BSC contract). Base has no issuer-listed USDT, so it is not accepted.
export const CHAINS = {
  bsc: { confirmations: 15, rpcVar: "RPC_BSC", rpc: ["https://bsc-dataseed.binance.org", "https://bsc-rpc.publicnode.com"],
    tokens: { "0x55d398326f99059ff775485246999027b3197955": { sym: "USDT", dec: 18 }, "0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d": { sym: "USDC", dec: 18 } } },
  base: { confirmations: 10, rpcVar: "RPC_BASE", rpc: ["https://mainnet.base.org", "https://base-rpc.publicnode.com"],
    tokens: { "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913": { sym: "USDC", dec: 6 } } },
  eth: { confirmations: 12, rpcVar: "RPC_ETH", rpc: ["https://ethereum-rpc.publicnode.com", "https://eth.llamarpc.com"],
    tokens: { "0xdac17f958d2ee523a2206206994597c13d831ec7": { sym: "USDT", dec: 6 }, "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48": { sym: "USDC", dec: 6 } } },
};

export class PayError extends Error { constructor(code, msg, status = 400) { super(msg); this.code = code; this.status = status; } }

export function rpcList(env, chain) {
  const c = CHAINS[chain]; const v = env && env[c.rpcVar];
  return v ? String(v).split(",").map((s) => s.trim()).filter(Boolean) : c.rpc;
}

// JSON-RPC with fallback to the next endpoint on network/HTTP/RPC error.
export async function rpc(urls, method, params, fetchFn = fetch) {
  let last;
  for (const u of urls) {
    try {
      const r = await fetchFn(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json();
      if (j.error) throw new Error(j.error.message || "rpc error");
      return j.result;
    } catch (e) { last = e; }
  }
  throw new PayError("rpc_unavailable", "Network node unavailable, try again in a minute (" + (last && last.message) + ")", 503);
}

const topicAddr = (t) => "0x" + String(t).slice(-40).toLowerCase();

// Returns { chain, txid, token, cents, months, blockTime } or throws PayError.
export async function verifyTx({ chain, txid, env = {}, now = Math.floor(Date.now() / 1000), fetchFn = fetch }) {
  const c = CHAINS[chain];
  if (!c) throw new PayError("bad_chain", "Unsupported network");
  if (!/^0x[0-9a-fA-F]{64}$/.test(txid || "")) throw new PayError("bad_txid", "Transaction ID must be 0x followed by 64 hex characters");
  txid = txid.toLowerCase();
  const wallet = (env.TEST_WALLET || WALLET).toLowerCase();
  const urls = rpcList(env, chain);

  const rc = await rpc(urls, "eth_getTransactionReceipt", [txid], fetchFn);
  if (!rc) throw new PayError("not_found", "Transaction not found on this network yet. Check the network or wait a minute.", 404);
  if (rc.status !== "0x1") throw new PayError("failed_tx", "This transaction failed on-chain");

  let units = 0n, token = null;
  for (const lg of rc.logs || []) {
    const t = c.tokens[String(lg.address).toLowerCase()];
    if (!t || !lg.topics || lg.topics[0] !== TRANSFER_TOPIC || lg.topics.length < 3) continue;
    if (topicAddr(lg.topics[2]) !== wallet) continue;
    if (token && token.sym !== t.sym) continue; // count one token per tx
    token = t; units += BigInt(lg.data);
  }
  if (!token) throw new PayError("no_payment", "No USDT/USDC payment to the TickrScan wallet found in this transaction");
  const cents = Number((units * 100n) / 10n ** BigInt(token.dec));
  if (cents < PRICE_CENTS) throw new PayError("low_amount", `Amount ${(cents / 100).toFixed(2)} is below 4.99`);

  const [head, blk] = await Promise.all([rpc(urls, "eth_blockNumber", [], fetchFn), rpc(urls, "eth_getBlockByNumber", [rc.blockNumber, false], fetchFn)]);
  const conf = Number(BigInt(head) - BigInt(rc.blockNumber)) + 1;
  if (conf < c.confirmations) throw new PayError("pending", `Waiting for confirmations (${conf}/${c.confirmations}). Try again shortly.`, 409);
  const blockTime = Number(BigInt(blk.timestamp));
  if (now - blockTime > 7 * DAY) throw new PayError("too_old", "Transaction is older than 7 days");

  const months = Math.min(MAX_MONTHS, Math.floor(cents / PRICE_CENTS));
  return { chain, txid, token: token.sym, cents, months, blockTime };
}

// ---- Pro key: base64url(JSON payload) + "." + base64url(HMAC-SHA256(secret, payloadPart)) ----
const enc = new TextEncoder();
const b64u = (bytes) => { let s = ""; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const unb64u = (s) => { const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };
async function hmac(secret, data) {
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(data)));
}
export async function makeKey(secret, { txid, chain, months }, now = Math.floor(Date.now() / 1000)) {
  const p = b64u(enc.encode(JSON.stringify({ exp: now + months * 31 * DAY, txid, chain, m: months })));
  return p + "." + b64u(await hmac(secret, p));
}
export async function checkKey(secret, key, now = Math.floor(Date.now() / 1000)) {
  const [p, s] = String(key || "").split(".");
  if (!p || !s) return { pro: false, reason: "malformed" };
  const want = await hmac(secret, p); let got;
  try { got = unb64u(s); } catch { return { pro: false, reason: "malformed" }; }
  if (got.length !== want.length) return { pro: false, reason: "bad_signature" };
  let d = 0; for (let i = 0; i < want.length; i++) d |= want[i] ^ got[i];
  if (d) return { pro: false, reason: "bad_signature" };
  let pl; try { pl = JSON.parse(new TextDecoder().decode(unb64u(p))); } catch { return { pro: false, reason: "malformed" }; }
  if (!(pl.exp > now)) return { pro: false, reason: "expired", exp: pl.exp };
  return { pro: true, exp: pl.exp };
}
