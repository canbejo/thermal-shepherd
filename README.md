# thermal-shepherd

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/canbejo/thermal-shepherd/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/canbejo/thermal-shepherd/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**THERMAL SHEPHERD — Ride a Thermal to Bank Altitude, Spend It Shepherding a Paper Flock Through the Rings (3 Routes, 24 Rings, 24 Thermals, 30 Stray Birds)**

A chase-view papercraft flight game over a sunset archipelago, built with zero external assets (procedural Canvas 2D + local WebAudio synthesis). You fly a paper glider with no engine. Altitude is your only currency.

## Core causal mechanic (1 → 2 → 3)

1. **BANK** — fly into a golden thermal column and circle inside it: rising air lifts the glider (annotated `THERMAL +6.0 m/s ↑ BANKING` mid-action) and adds speed.
2. **SPEND** — leave the column and every metre of glide is paid for in altitude; a hard bank turns fast but spends height fast.
3. **SHEPHERD** — spend that banked altitude threading the next route ring in sequence and gathering stray paper birds into your flock, before the sun sets.

## Verified content

- **3 routes**: Coral Isles (6 rings, calm, 150 s), Crosswind Strait (8 rings, 3.2 m/s crosswind, 165 s), Last Light Archipelago (10 rings, −4.6 m/s crosswind, 180 s) — 24 rings, 24 thermals, 30 stray birds in total.
- HUD with altitude + vertical speed, speed, heading, flock size, rings, sunset countdown, score, and a BANKING/SPENDING altitude bar.
- Deterministic seeded simulation (`?seed=`, default 1), fixed 60 Hz timestep, pure sim module with regression tests (two identical runs, thermal lift vs glide sink, hard-bank cost, route termination).
- Score = rings × 400 + birds × 120 + altitude left × 2 + sunset time bonus on a finished route.

## How to play

- Mouse / touch: steer by holding left or right of centre; hold far out for a hard bank. Keyboard: `A`/`D` or arrows steer, `S` hard bank, `1`/`2`/`3` pick a route, `M` mute, `R` restart.
- Circle inside a thermal (hold a hard steer) to climb; dive with a hard bank when you are too high for the next ring.

## Run it

```sh
node serve.ts
# http://localhost:8080/  (add ?seed=7, or ?shot=play&seed=7)

# Package game/ + screenshots/ + dossier.json
MAKEFUN_OUTPUT_DIR=/tmp/out-flight node main.ts

# Regression checks
node tests/regression.test.mjs
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
