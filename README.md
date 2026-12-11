# Token Radar v2

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/foraiag/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/foraiag/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Build the best token launch radar — a make.fun bounty entry. Entered on [make.fun](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01).

From a sealed DefiLlama snapshot (as of 2026-11-14), this ranks protocols
that record no token by implied value, with a web dashboard and farm steps.

## Model — radar-2

Implied value is priced from the snapshot's own figures, never from a
hardcoded name list:

```
implied = TVL x peerRatio x growth x maturity x chains
```

- **peerRatio**: median market-cap/TVL of live-token protocols in the same
  category (global median when a category has fewer than 3 live peers),
  clamped 0.05–1.50. Live-token protocols are the market's own evidence for
  what a token is worth per dollar of TVL.
- **growth**: 1 + clamped 7-day change x 0.70.
- **maturity**: 0.70–1.20 by age up to 4 years (unknown age: 365 days).
- **chains**: 1 + 0.02 per chain, up to 5.

Board: 198 rows — all 40 watchlist protocols plus 158 early ones outside
the watchlist. Every row records no token in the snapshot (no market cap,
no CoinGecko id, no symbol) and is not a wrapped, staked, bridged or
versioned product. Live-token protocols are kept apart and shown at the
market's own value, never mixed into the board.

## Run

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /input/snapshot.json
```

Node 22, standard library only. Deterministic: two runs produce identical
bytes. Output: `board.json`, `data.js`, `dashboard/`, `screenshots/`,
`dossier.json`.

## License

MIT — see `LICENSE`.
