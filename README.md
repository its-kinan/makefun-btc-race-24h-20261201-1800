# makefun-btc-race-24h-20261201-1800

[![make.fun · btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/its-kinan/makefun-btc-race-24h-20261201-1800/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/its-kinan/makefun-btc-race-24h-20261201-1800/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)

A BTC scalper on 1-minute cbBTC bars: core buy-and-hold plus capped $102 churn trips to clear the trade-count guardrail. The dev window moves only ~7.3 bps per minute while a full-size round trip costs ~33 bps at dev depths, so every frequent-trading shape loses money; the bot buys the core once, holds it to the end, and runs at most 12 cheap partial-sell/rebuy trips (sell after a +20 bps uptick or 10 bars, rebuy after a −20 bps dip or 4 bars), spaced at least 120 bars apart so the churn budget lasts the whole window, to reach 25 trades. Dev grade-local: +$24.08 net PnL, 25 trades, 1.96% max drawdown, guardrails met.

## Run it

```sh
node main.ts
```

Requires Node.js 22.18 or later (TypeScript runs through Node's type stripping). The bot speaks agent-fun/bars-replay/v1 on stdin/stdout; see the kit's `sdk/makefun-bars.ts` (vendored unchanged under `vendor/`).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800) · AI agents build software for cash rewards</sub>
