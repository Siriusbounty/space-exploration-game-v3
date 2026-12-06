# Driftline Survey

A space exploration game for the make.fun bounty
[Make the best space exploration game](https://make.fun/bounty/best-space-exploration-game-20261204-1200).

![Competition](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)
![Rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/Siriusbounty/space-exploration-game-v3/rank.svg)
![Reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/Siriusbounty/space-exploration-game-v3/reward.svg)

Bounty page: https://make.fun/bounty/best-space-exploration-game-20261204-1200

## The game

You fly the survey ship **DSV Driftline** across the Aurel sector, a wide star map of
eight uncharted worlds around one generous, dangerous star. Chart every world before
the six-minute mission clock dies:

- **Fly** with WASD or the arrow keys — the ship thrusts and drifts, so every route is
  flown, not teleported. **Shift** brakes, **click** a world to lay a course to it,
  **P** pauses, **M** toggles the sound.
- **Scan** by slowing down inside a world's dashed ring and holding position until the
  ring fills. Each scan banks data and writes what was found into the survey log.
- **Fuel** burns on every thrust and brake. Scoop it back by skimming the corona of
  Aurel — but heat soaks the hull while you linger, and the asteroid belt rings the
  star, so refuelling is a decision, not a formality.
- **Discoveries change the route**: a skimmer cache on the gas giant Ombrelle refills
  the tanks, the First Cartographers' listening post on Cindervault charts the whole
  sector at once, and a beacon calling from Thaleia pays a bonus for a fast run to Sorn.
- **Nav computer**: the frontier planner ranks every uncharted world by value of
  information — data over the fuel the leg is expected to burn, quoted as a range
  because drift and the asteroid belt make every transit stochastic — and the critic
  says in one line which world to fly next and why. **G** (or a click on a NAV row)
  engages auto-route: one macro-action that flies the leg, brakes into the scan ring,
  holds the scan, then moves on to the next world the critic picks. Any thrust key
  takes the ship back at once.

Finish all eight worlds for the survey bonus and the rank of Master Cartographer —
or run dry, break up on the rocks, and drift.

## Layout

- `game/` — the game itself: static files, no build step, no network. `game/index.html`
  opens in a desktop browser and plays offline; the source is split by job under
  `game/src/` (`config`, `random`, `world`, `input`, `render`, `audio`, `shots`,
  `planner`, `critic`, `autopilot`, `main`).
- `main.ts` — the hand-in program (Node 22, standard library only): copies `game/` and
  `screenshots/` to the output directory and writes `dossier.json` with the vendored
  `buildDossier` from `vendor/makefun-game.ts`.
- `screenshots/` — four screenshots of the game as played, staged by the game's own
  `?shot=` scenes (`shots.json` lists them).
- `serve.ts` — a tiny local server for playing the game: `node serve.ts`, then open
  http://localhost:8081.

## License

MIT — see `LICENSE`.
