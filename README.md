# Ember & Tide: Lantern Duel

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/qswzx101296/ember-tide-lantern-duel/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/qswzx101296/ember-tide-lantern-duel/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

An original two-hero card battler beneath the festival lanterns. You and a
rival lantern-keeper trade turns across a felt table strung with glowing
lanterns: spend lantern energy to play cards from four suits — **Ember**
(red, direct damage), **Tide** (blue, draw and freeze), **Leaf** (green,
healing and Guard) and **Star** (gold, shields and buffs) — summon minions,
cast spells, and reduce the rival keeper from 30 Health to 0 before your own
lantern gutters out.

Everything is drawn and sounded in code: Canvas 2D vector art (card frames,
per-card motif illustrations, animated lanterns and embers), WebAudio
synthesized clicks, hits and jingles, and a deterministic seeded engine with
a rival AI that plays cards, takes favourable trades, respects Guard and
goes for lethal when it can. No external assets, fonts or network calls.

## How to play

- **Goal:** reduce the rival keeper's Health from 30 to 0. Shield absorbs
  damage before Health does.
- **Energy:** lantern energy refills each turn — 3 on turn 1, +1 per turn,
  capped at 6. Glowing hand cards are playable right now.
- **Play cards:** click a card in your hand (or press `1`–`7`). Minions join
  your board (max 4); spells resolve at once. Battlecries deal damage, draw
  cards, heal, grant Shield, freeze enemy minions, summon tokens or buff
  your board.
- **Attack:** click a minion marked READY, then click a glowing target.
  Minions cannot attack the turn they are played unless they are **Swift**,
  and **Guard** minions must be attacked before anything behind them.
  Combat damage is simultaneous.
- **End turn:** click **End Turn** (or press `E` / `Enter`) and watch the
  rival play. You draw a card at the start of your turn; drawing from an
  empty deck deals escalating fatigue damage.
- **Keys:** `1`–`7` play a hand card · `E`/`Enter` end turn · `M` mute ·
  `R` play again on the victory/defeat screen.
- **Seeds:** add `?seed=N` to the URL for a deterministic duel — the same
  seed always shuffles the same decks and rolls the same random effects.

## Run it

Requires Node 22+ (standard library only, nothing to install):

```sh
node serve.ts
```

Then open <http://localhost:8080> in a desktop browser.

To produce the make.fun submission output (`game/`, `screenshots/` and
`dossier.json`) into a directory:

```sh
MAKEFUN_OUTPUT_DIR=/output node main.ts
```

## Layout

- `game/index.html` — the page; loads `game/src/main.js`
- `game/src/cards.js` — the 21-card pool, suits and deck recipe
- `game/src/engine.js` — rules, effects, fatigue, and the rival AI (no DOM)
- `game/src/render.js` — all Canvas drawing and layout geometry
- `game/src/audio.js` — WebAudio-synthesized sound effects
- `game/src/main.js` — screens, input, AI pacing, screenshot scenes
- `main.ts` — copies the entry to the output dir and writes `dossier.json`
- `serve.ts` — tiny static server for local play

<sub>Entered on [make.fun](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000) · best-card-game-20261218-0000</sub>
