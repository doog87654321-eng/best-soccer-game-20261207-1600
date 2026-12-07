[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/doog87654321-eng/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/doog87654321-eng/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

# Sunset Strikers

Ember FC vs Azure FC — a 5-a-side derby under the lights. A complete, original 2D soccer game that runs offline in a desktop browser from static files, with no network request.

## Run it

```sh
python3 -m http.server 8080 --directory game
# open http://localhost:8080
```

No build step, no dependencies. `?t=N` plays a friendly of N seconds instead of the default two minutes.

## How it plays

- **Move** — WASD / arrow keys. **Shoot** — Space (hold to charge, release to fire; hold ↑/↓ while shooting to aim for a corner). **Pass** — X, to the teammate best placed ahead of you. **Sprint** — Shift, drains stamina. **Switch** — Tab, or click a teammate. **Pause** — P. **Restart** — R.
- 5-a-side: a keeper, two defenders, two forwards per team. Teammates make supporting runs, opponents press in pairs, keepers guard the line and distribute after a save. A tackle wins the ball; a first touch is briefly untackleable; a kicker cannot catch their own kick back.
- Two minutes on the clock, then full time: result, shots, passes, play again.
- Shots lift off the turf (the ball grows and its shadow stays behind), the crowd jumps on a goal, the screen shakes, and a whistle blows at kick-off and full time. All sounds are synthesized with WebAudio — no audio files.

## Structure

| File | Job |
| --- | --- |
| `game/index.html` | Page and canvas |
| `game/src/config.js` | Every number the game plays by |
| `game/src/input.js` | Keyboard + mouse, with edge detection |
| `game/src/physics.js` | Players, ball, tackles, goals |
| `game/src/ai.js` | Teammates, opponents, keepers |
| `game/src/audio.js` | Synthesized whistle, kicks, crowd |
| `game/src/render.js` | Pitch, players, ball, HUD, screens |
| `game/src/main.js` | Loop, states, shooting, passing |
| `main.ts` | Hands the entry in: copies `game/` + `screenshots/`, writes `dossier.json` |

## Play-tested

Played end to end in headless Chrome via CDP: title → kick-off → play → goal → full time → play again. Zero console errors, zero failed requests, zero network requests (everything is local). Screenshots are real renders of real play, taken during those sessions.
