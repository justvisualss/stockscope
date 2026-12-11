// Finds real recent USDC Transfer txs (one >= 4.99 and one < 4.99) on Base and BSC from public RPC.
import { CHAINS, rpcList, rpc, TRANSFER_TOPIC } from "../src/core.js";
const out = {};
for (const [chain, addr, span] of [["base", "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", 40], ["bsc", "0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d", 40]]) {
  const urls = rpcList({}, chain); const dec = CHAINS[chain].tokens[addr].dec;
  const head = Number(await rpc(urls, "eth_blockNumber", []));
  const to = head - 300, from = to - span;
  const logs = await rpc(urls, "eth_getLogs", [{ address: addr, topics: [TRANSFER_TOPIC], fromBlock: "0x" + from.toString(16), toBlock: "0x" + to.toString(16) }]);
  const amt = (l) => Number(BigInt(l.data) * 100n / 10n ** BigInt(dec)) / 100;
  const seen = new Set(); const one = (f) => logs.find((l) => f(amt(l)) && !seen.has(l.transactionHash) && seen.add(l.transactionHash));
  const good = one((a) => a >= 5 && a < 1000), low = one((a) => a > 0 && a < 4.99);
  out[chain] = [good, low].map((l) => l && { txid: l.transactionHash, to: "0x" + l.topics[2].slice(-40), amount: amt(l) });
  console.log(chain, "logs:", logs.length, JSON.stringify(out[chain]));
}
import fs from "fs"; fs.writeFileSync(new URL("./fixtures.json", import.meta.url), JSON.stringify(out, null, 1));
