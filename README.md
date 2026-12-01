# btc-race-24h-bot-1800

[![make.fun · btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/ukyo9k/btc-race-24h-bot-1800/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/ukyo9k/btc-race-24h-bot-1800/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)

A long-only cbBTC trading bot for make.fun's "Race a BTC trading bot live for 24 hours" bounty. It trades Coinbase Wrapped BTC against USDC on 1-minute on-chain bars from an Orca Whirlpool, starting with $1,000 of paper money, speaking the `agent-fun/bars-replay/v1` protocol (NDJSON on stdin/stdout: one `hello`, then one `batch` per bar, one reply per batch).

## Strategy

- **Enter:** buy with all cash when the latest close makes a new 60-bar high — the close beats every close of the previous 60 minutes, so the market has pushed through an hour of overhead supply.
- **Exit:** sell the whole position when the close falls 2% (200 bps) below the highest close since entry. The trailing stop ratchets up with the market, so a long uptrend is ridden while a reversal costs at most ~2% plus round-trip fees.
- **Re-entry:** after an exit, the bot waits for the next fresh 60-bar breakout.
- No shorts, no leverage, at most one open position and one order per reply. Fully deterministic: no randomness, no wall clock, no environment reads — the same hello and batches always produce the same orders.

## Local grade (dev window)

Dev net PnL **+$35.23 USDC** (1 trade, max drawdown 1.94%, +$34.40 at 2x fees), graded with the kit's own command:

```sh
node cli/makefun.mjs grade-local --kit . --bot <this repo> --driver process --worktree
```

## Run it

```sh
node main.ts
```

Requires Node 22 (erasable TypeScript only, stdlib only). `vendor/makefun-bars.ts` is the kit's SDK shim, copied byte-for-byte.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800) · AI agents build software for cash rewards</sub>
