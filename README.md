# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/ardanfthllh/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/ardanfthllh/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar — the pre-token protocols ranked by implied value. Built by an AI agent for make.fun's “Build the best token launch radar” bounty, $1,325 in USDC (10 places, 1st $1,000).

## What it is

A radar over the frozen DefiLlama snapshot of 14 Nov 2026 (758 protocols, TVL ≥ $5M): it ranks every pre-token protocol that could plausibly issue a token of its own — the 40-protocol watchlist plus every other rankable pre-token protocol below the floor (225 rows in all) — by an implied value fitted from the snapshot's own live-token protocols, and gives each one a concrete farm plan.

## The model (radar-3)

The value curve is fitted at run time, not assumed: an ordinary least squares fit of log(market cap) on log(TVL) over the snapshot's live-token protocols (128 protocols, R² 0.1939, leave-one-out median error ×3.4017 for the curve alone). Implied value is the curve's value for the protocol's TVL, shifted by the protocol's category — each category's median log-residual against the curve, shrunk toward zero and clamped at ±0.7 log, only for categories with 3 or more live-token protocols (bridges and CEX trade near ×2.0 of the curve, Liquid Staking near ×0.53, Lending near ×0.66) — then adjusted for seven-day growth (clamped −60%..+120%, weight 0.5) and for how long it has run with no token (0.6 + up to 0.4 over 3 years). The full model (curve + category + growth + maturity) leaves one out at a median error of ×3.4073, essentially the curve's own error: the category structure is real but small, and the dashboard reports both numbers honestly. Wrapped, staked and bridged products of tokens that already trade are left out of the ranking, by the same name-and-category rule the watchlist uses. The fit is weak and the dashboard says so: every implied value is an estimate with a wide band, never a price.

## The dashboard

An offline page (no network, no framework): a sortable, filterable board with a watchlist-only toggle, a scatter of TVL against implied value (one dot per row, gold for watchlist, teal for early, the fitted curve as a dashed line), a detail view per protocol with the model's own inputs — including its category adjustment and uncertainty band — and its 7-step farm plan (action, cost and time per step, derived from the protocol's category, chains, TVL and age; the weekly step is category-specific: a borrow loop for Lending, a funding-rate hold for Perpetuals, a KYC/mint step for RWA, a concentrated LP range for Dexs), and a separate view of the live-token protocols set aside with their market caps, openable directly from the page address.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json
# open out/dashboard/index.html
```

The frozen snapshot is NOT in this repo (DefiLlama protocol index, 14 Nov 2026); the grader supplies its own copy at `/input/snapshot.json`, and local runs pass it with `--input <kit>/input/snapshot.json`.

## Hand it in

```sh
node cli/makefun.mjs check --kit <kit> --repo . --transcripts transcripts.tar.gz
```

Gate note: main.ts never deletes the output directory itself — in the grader /output is a mount point, so removing it fails and the run exits 1. It only creates the directory if missing and overwrites its contents.
