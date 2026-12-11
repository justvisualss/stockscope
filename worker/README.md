# TickrScan payment Worker

Verifies USDT/USDC payments sent straight to the TickrScan wallet and issues signed Pro keys. No payment gateway.

- Wallet (receive only): `0x48c0bdc31c91cc108fe0fd7c71ee65003fe44895` on BNB Smart Chain, Base and Ethereum.
- Price: 4.99 per month. Each 4.99 = 1 month (31 days), up to 12 months per transaction.
- Accepted tokens (decimals checked on-chain with `decimals()`):

| Chain | Token | Contract | Decimals | Confirmations |
|---|---|---|---|---|
| BSC | USDT (Binance-Peg BSC-USD) | 0x55d398326f99059fF775485246999027B3197955 | 18 | 15 |
| BSC | USDC (Binance-Peg) | 0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d | 18 | 15 |
| Base | USDC (Circle native) | 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913 | 6 | 10 |
| Ethereum | USDT (Tether) | 0xdAC17F958D2ee523a2206206994597C13D831ec7 | 6 | 12 |
| Ethereum | USDC (Circle) | 0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48 | 6 | 12 |

Base USDT is not accepted: Tether lists no official Base contract. The BSC tokens are Binance-pegged (neither Circle nor Tether lists a native BSC contract), but they are the standard USDT/USDC on BSC.

## API

- `POST /verify` body `{"chain":"bsc|base|eth","txid":"0x..."}` → `{ok:true,key,exp,months,token,amount}` or `{ok:false,error,message}`.
  Checks: receipt status 0x1, ERC-20 Transfer log from an accepted token to the wallet, amount ≥ 4.99, confirmations, block time within 7 days, TXID not already used (KV `TXS`).
- `GET /check?key=...` → `{ok:true,pro:true|false,exp}`.
- Key format: `base64url(JSON{exp,txid,chain,m}).base64url(HMAC-SHA256(PRO_SECRET))`.
- CORS: only `ALLOWED_ORIGINS` (default https://tickrscan.xyz, https://www.tickrscan.xyz); localhost only when `ALLOW_LOCALHOST="1"`.
- Rate limit: per IP per minute via the Cache API (6/min verify, 30/min check). Best effort, per data center.

## Deploy (Cloudflare free tier)

```bash
cd worker
npx wrangler login
npx wrangler kv namespace create TXS        # paste the printed id into wrangler.toml (kv_namespaces.id)
npx wrangler secret put PRO_SECRET          # paste a long random string, e.g. from: openssl rand -base64 48
npx wrangler deploy                         # prints https://tickrscan-pay.<subdomain>.workers.dev
```

Then set `WORKER_URL` at the top of `public/assets/common.js` to that URL and publish the site. While it is empty, the pricing page shows "Payments opening soon" and hides the payment steps.

Optional: override RPCs with comma-separated `RPC_BSC`, `RPC_BASE`, `RPC_ETH` vars (first is primary, the rest are fallbacks).
Never set `TEST_WALLET` in production; it is only for tests. Never commit `PRO_SECRET`. Rotating `PRO_SECRET` invalidates all issued keys.

## Test locally

```bash
cd worker
node test/find-txs.mjs      # picks real recent USDC transfers on Base and BSC from public RPC -> test/fixtures.json
node test/worker.test.mjs   # runs the Worker handler in Node with an in-memory KV
```

## Limits (be honest)

- Pro gating runs in the browser of a static site. A skilled user can bypass it (edit localStorage or the JS). The key stops casual sharing of fake status, not a determined user. Real protection needs server-side features.
- The key lives in one browser's localStorage. Clearing site data or switching device loses it; the buyer can re-send the TXID only if you clear its KV entry manually.
- KV is eventually consistent: two simultaneous `/verify` calls for the same TXID from different regions could both succeed in a short window.
- Users who send the wrong token, wrong network, or below 4.99 are not credited automatically; handle those by hand if you choose.
