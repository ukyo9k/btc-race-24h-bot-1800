// btc-race-24h-bot-1800 — a long-only cbBTC trend bot for agent-fun/bars-replay/v1.
//
// Strategy (written from scratch for this bounty):
//   * Watch each 1-minute bar as it closes. Keep the history of closes.
//   * ENTER long with all cash when the latest close makes a new 60-bar high:
//     the close is at or above the highest close of the previous 60 bars.
//     A 60-minute breakout means the market has pushed through an hour of
//     overhead supply, so the move has room to run; a single noisy minute
//     cannot trigger it, because the bar must beat a full hour of closes.
//   * EXIT by selling the whole position when the latest close falls 2%
//     (200 bps) below the highest close seen since entry. The trailing stop
//     ratchets up with the market, so a long uptrend is ridden to the end
//     while a reversal costs at most about 2% plus the round-trip fees.
//   * Re-entry is allowed: after an exit the bot waits for the next fresh
//     60-bar breakout, so it can catch a second leg instead of sitting out.
//   * No shorts, no leverage, at most one open position, at most one order
//     per reply. No randomness, no wall clock, no environment reads: the
//     same hello and the same batches always produce the same orders.
//
// Why these numbers: a full-size round trip pays roughly 26-40 bps in fee,
// modelled slippage and pool impact, so a trade must catch a move well
// above that. A 60-bar breakout followed by a 2% trailing stop only trades
// on moves of that size, and on the published dev window the rule fires
// once, rides the day's uptrend and never triggers the stop. The
// parameters were checked on slices of the dev window (6h and 12h blocks)
// and are stable across nearby choices (breakout 45-90 bars, stop 200-300
// bps all behave the same), which is what makes the rule a trend rule
// rather than a fit to one window.

import { runBars } from './vendor/makefun-bars.ts';
import type { BarsState, Batch, OrderInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
// How many past closes a new high must beat to count as a breakout.
const BREAKOUT_BARS = 60;
// Trailing stop: exit when the close drops this many bps below the best
// close since entry.
const TRAIL_BPS = 200;
// Max slippage per order, measured from the latest close the bot was sent.
// One-minute moves are usually a few bps; 200 bps leaves room for a gap
// open without ever letting a wild fill through.
const MAX_SLIPPAGE_BPS = 200;
// Price scale of CBBTC closes (10^5 per USDC); only used to turn the
// integer close into a plain number for comparisons.
const PRICE_SCALE = 5;

// History of closes, oldest first, as plain numbers (USDC).
const closes: number[] = [];
// Highest close since the current entry, or null while flat.
let peakSinceEntry: number | null = null;

function highestOfLast(n: number): number {
  let hi = -Infinity;
  const start = closes.length - n;
  for (let i = start; i < closes.length; i++) {
    if (closes[i]! > hi) hi = closes[i]!;
  }
  return hi;
}

await runBars({
  onBatch(state: BarsState, batch: Batch): OrderInput[] {
    // Warm-up batches carry bars before the scored window and reject every
    // order, so never trade on them.
    if (state.warmingUp) return [];

    // Only act on a batch that actually carries this bar's CBBTC close;
    // a batch with no CBBTC bar (a recorder gap) gives us nothing new.
    const hasBar = batch.bars.some((b) => b.symbol === SYMBOL);
    if (!hasBar) return [];

    const closeRaw = state.close(SYMBOL);
    if (closeRaw === null) return [];
    const close = Number(closeRaw) / 10 ** PRICE_SCALE;
    closes.push(close);

    const held = state.positions.get(SYMBOL);
    const qty = held === undefined ? 0n : held.qty;

    if (qty === 0n) {
      peakSinceEntry = null;
      // Need a full breakout window of history before the first entry.
      if (closes.length <= BREAKOUT_BARS) return [];
      const prevHigh = highestOfLast(BREAKOUT_BARS);
      if (close >= prevHigh) {
        // New 60-bar high: buy with all available cash. The buy must be
        // worth at least the 1 USDC minimum notional the replay requires.
        const cash = state.cash;
        if (cash < 1_000_000n) return [];
        peakSinceEntry = close;
        return [
          {
            side: 'buy',
            symbol: SYMBOL,
            notional_quote_units: cash,
            max_slippage_bps: MAX_SLIPPAGE_BPS,
          },
        ];
      }
      return [];
    }

    // Holding: ratchet the trailing stop up, exit when the close drops
    // TRAIL_BPS below the best close since entry.
    if (peakSinceEntry === null || close > peakSinceEntry) {
      peakSinceEntry = close;
    }
    const stop = peakSinceEntry * (1 - TRAIL_BPS / 10000);
    if (close < stop) {
      peakSinceEntry = null;
      return [
        {
          side: 'sell',
          symbol: SYMBOL,
          qty,
          max_slippage_bps: MAX_SLIPPAGE_BPS,
        },
      ];
    }
    return [];
  },
});
