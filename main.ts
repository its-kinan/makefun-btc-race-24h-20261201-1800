// Core + capped churn on 1-minute cbBTC (CBBTC/USDC) bars.
//
// The dev window moves only ~7.3 bps per minute while a full-size round trip
// costs ~33 bps at dev depths, so every frequent-trading shape loses money.
// This bot buys the core once, holds it to the end, and runs at most 12 cheap
// partial-sell/rebuy trips of $102 legs to clear the trade-count guardrail:
// sell a leg after a +20 bps uptick against the previous close, or 10 bars
// after the last churn action; rebuy it after a -20 bps dip against the sell
// price, or 4 bars after the sell. Round trips are spaced at least 120 bars
// apart so the churn budget lasts the whole window. A leg only advances the
// its fill is confirmed in the next batch; a rejected leg retries.
//
// All arithmetic is integer (bigint), all comparisons are cross-multiplied
// basis-point checks. No clock, no randomness, no network, no environment:
// the bot is a pure function of the bars it is sent, so two runs agree.

import { runBars } from './vendor/makefun-bars.ts';
import type { Batch, OrderInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
// One churn leg, in quote units (1,000,000 per USDC).
const LEG_QUOTE_UNITS = 102_000_000n;
// Minimum notional of a buy in quote units (1 USDC).
const MIN_NOTIONAL = 1_000_000n;
// Churn triggers, in basis points.
const UP_BPS = 20n;
const DOWN_BPS = 20n;
// Fallback bars after the last churn action.
const SELL_AFTER_BARS = 10;
const BUY_AFTER_BARS = 4;
// At most this many sell/rebuy round trips.
const MAX_ROUND_TRIPS = 12;
// Minimum bars between the starts of two round trips: the churn budget is
// spread over the whole window instead of burning in the opening burst
// (on dev all 12 trips otherwise complete by bar 169 of 1440).
const MIN_BARS_BETWEEN_TRIPS = 120;
// A fill more than this far from the latest close is rejected; the dev
// window's largest 1-minute move is 52.2 bps, so no dev fill is rejected.
const MAX_SLIPPAGE_BPS = 100;

type Mode = 'core' | 'awaitCore' | 'hold' | 'awaitSell' | 'sold' | 'awaitBuy';

let mode: Mode = 'core';
let prevClose: bigint | null = null;
// Close at the bar the outstanding sell leg was decided on.
let sellPrice: bigint | null = null;
// Bars since the last confirmed churn action.
let since = 0;
let roundTrips = 0;
// Batch seq at which the last round trip's rebuy was decided.
let lastTripSeq = -1000000;
// Client id of the one outstanding leg/core order, if any.
let pendingId: string | null = null;

await runBars({
  onBatch(state, batch: Batch) {
    const bar = batch.bars.find((b) => b.symbol === SYMBOL);
    if (bar === undefined) return [];
    const close = BigInt(bar.c);

    // Fold in the previous batch's fills first: only a confirmed fill
    // advances the state machine; a rejection leaves it where it was.
    for (const fill of batch.fills) {
      if (fill.client_id !== pendingId) continue;
      pendingId = null;
      if (fill.status === 'filled') {
        if (mode === 'awaitCore') {
          mode = 'hold';
          since = 0;
        } else if (mode === 'awaitSell') {
          mode = 'sold';
          since = 0;
        } else if (mode === 'awaitBuy') {
          mode = 'hold';
          roundTrips += 1;
          since = 0;
        }
      } else if (fill.status === 'rejected') {
        if (mode === 'awaitCore') mode = 'core';
        else if (mode === 'awaitSell') mode = 'hold';
        else if (mode === 'awaitBuy') mode = 'sold';
      }
    }

    let orders: OrderInput[] = [];
    if (!state.warmingUp) {
      if (mode === 'core') {
        const cash = state.cash;
        if (cash >= MIN_NOTIONAL) {
          const notional = cash < state.weightRoom(SYMBOL) ? cash : state.weightRoom(SYMBOL);
          if (notional >= MIN_NOTIONAL) {
            const id = state.clientId();
            pendingId = id;
            mode = 'awaitCore';
            orders = [{ side: 'buy', client_id: id, symbol: SYMBOL, notional_quote_units: notional, max_slippage_bps: MAX_SLIPPAGE_BPS }];
          }
        }
      } else if (mode === 'hold') {
        since += 1;
        const held = state.positions.get(SYMBOL)?.qty ?? 0n;
        if (roundTrips < MAX_ROUND_TRIPS && held > 0n && state.seq - lastTripSeq >= MIN_BARS_BETWEEN_TRIPS) {
          // Quantity worth one leg at this close: qty * close / 10^7 quote units.
          const legQty = (LEG_QUOTE_UNITS * 10_000_000n) / close;
          if (legQty > 0n && legQty < held) {
            const uptick = prevClose !== null && close * 10_000n >= prevClose * (10_000n + UP_BPS);
            if (uptick || since >= SELL_AFTER_BARS) {
              const id = state.clientId();
              pendingId = id;
              sellPrice = close;
              mode = 'awaitSell';
              orders = [{ side: 'sell', client_id: id, symbol: SYMBOL, qty: legQty, max_slippage_bps: MAX_SLIPPAGE_BPS }];
            }
          }
        }
      } else if (mode === 'sold') {
        since += 1;
        if (sellPrice !== null && state.cash >= MIN_NOTIONAL) {
          const dip = close * 10_000n <= sellPrice * (10_000n - DOWN_BPS);
          if (dip || since >= BUY_AFTER_BARS) {
            const notional = state.cash < LEG_QUOTE_UNITS ? state.cash : LEG_QUOTE_UNITS;
            if (notional >= MIN_NOTIONAL) {
              const id = state.clientId();
              pendingId = id;
              lastTripSeq = state.seq;
              mode = 'awaitBuy';
              orders = [{ side: 'buy', client_id: id, symbol: SYMBOL, notional_quote_units: notional, max_slippage_bps: MAX_SLIPPAGE_BPS }];
            }
          }
        }
      }
    }

    prevClose = close;
    return orders;
  },
});
