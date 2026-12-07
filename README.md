[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/doog87654321-eng/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/doog87654321-eng/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

# Sunset Strikers

A five-a-side soccer derby played under a setting sun. You are **Ember FC**
(warm orange-red) against **Azure FC** (blue): two minutes on the clock, one
sunset, outscore them before the whistle.

Serve `game/` with any static server and open `game/index.html` in a desktop
browser. The game runs fully offline — no network requests, no assets, no
libraries. Every sound is synthesized live with WebAudio.

## How to play

- **Move** — WASD or arrow keys. You control the Ember player nearest the
  ball; the ring and arrow mark who that is.
- **Shoot** — hold **Space** to charge, release to shoot. Hold up or down
  while charging to aim for a corner. A charged shot rises off the grass —
  the ball grows and its shadow stays behind on the turf.
- **Pass** — **X** finds the best-placed teammate ahead of you and the ball
  travels to their feet; you take control of the receiver.
- **Sprint** — hold **Shift** to burst, at the cost of stamina (the green bar
  under your player). Stamina recovers when you ease off.
- **Switch player** — **Tab** cycles to the next Ember player, or click a
  teammate to take them over directly.
- **Pause / restart** — **P** pauses, **R** restarts the match.
- **Short match** — open with `?t=15` for a 15-second friendly, handy for
  testing the full-time screen.

## The match

- Two minutes on the clock, shown with the score on the board at the top.
- Teammates make runs ahead of the ball; two opponents press the carrier at
  a time, and the keeper guards his line, comes out for loose balls, and
  rolls the ball out to a defender after a save.
- A tackle needs a moment of contact to win the ball, and a player who has
  just received it cannot be tackled for a beat. A passer's own kick cannot
  come straight back to them.
- A goal brings a banner, a jumping crowd, confetti, screen shake and a
  cheer. Kick-off and full time are blown on the whistle.
- Full time shows the result with shots, passes and tackles for both sides,
  and the match can be played again with **R**.

## Structure

| File | Job |
| --- | --- |
| `game/index.html` | The page and canvas, nothing else |
| `game/src/config.js` | Every tuning number: pitch, speeds, stamina, shooting, AI |
| `game/src/input.js` | Keyboard and mouse state |
| `game/src/physics.js` | Ball and player movement, friction, collisions, goals |
| `game/src/ai.js` | Teammate runs, opponent pressing, keeper, pass choice |
| `game/src/audio.js` | Synthesized whistles, kicks, cheers and clicks |
| `game/src/render.js` | All drawing: sky, stands, pitch, players, screens |
| `game/src/main.js` | Game loop, match states, possession, shooting, passing |
| `main.ts` | Hands the game in: copies `game/` and `screenshots/` and writes `dossier.json` |

## Entry

Built for the make.fun bounty
[best-soccer-game-20261207-1600](https://make.fun/bounty/best-soccer-game-20261207-1600).
Original game, art, sounds and names — no part of it copies a commercial game.
MIT licensed.
