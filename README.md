# Token Radar v3

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/foraiag/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/foraiag/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Build the best token launch radar — a make.fun bounty entry. Entered on [make.fun](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01).

From a sealed DefiLlama snapshot (as of 2026-11-14), this ranks protocols
that record no token by implied value, with a web dashboard and farm steps.

## Model — radar-3

Implied value is priced from the snapshot's own figures, never from a
hardcoded name list, with two brakes so the board is not a TVL table:

```
implied = TVL^0.85 x medianTVL^0.15 x peerRatio x quality
quality = 0.55 + 1.05 x signal
```

- **Diminishing size**: TVL enters at exponent 0.85, anchored at the
  board median TVL, so a whale's tenth billion counts for less than a
  newcomer's first fifty million.
- **Signal score** (0–1, every factor normalized across the board):
  growth 30% (percentile of 7-day TVL change), maturity 20% (percentile
  of age with no token recorded), size quality 20% (percentile of log
  TVL), chain breadth 15% (chains deployed, capped at 8), peer evidence
  15% (live-token peers pricing the category, capped at 12).
- **peerRatio**: median market-cap/TVL of live-token protocols in the same
  category (global median when a category has fewer than 3 live peers),
  clamped 0.05–1.50.

Board: 198 rows — all 40 watchlist protocols plus 158 early ones outside
the watchlist. Every row records no token in the snapshot (no market cap,
no CoinGecko id, no symbol) and is not a wrapped, staked, bridged or
versioned product. Live-token protocols are kept apart and shown at the
market's own value, never mixed into the board.

Farm plans are category playbooks (33 categories: curator, lending, DEX,
perp, RWA, bridge, …), each with its own primary action, second action,
weekly cadence, named risk and exit, priced from the protocol's own TVL
tier, chains, age and 7-day trend — 8 steps with cost and time each.
The dashboard renders the exact `farm_steps` strings from `board.json`.

## Run

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /input/snapshot.json
```

Node 22, standard library only. Deterministic: two runs produce identical
bytes. Output: `board.json`, `data.js`, `dashboard/`, `screenshots/`,
`dossier.json`.

## License

MIT — see `LICENSE`.
