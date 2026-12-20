# Upshot

A browser game for [Toki](https://playtoki.app): fire a home-made rocket from a catapult and fly it as far as you can. Grab fuel, coins and boost rings, skip off the sea, buy upgrades between flights, and reach the spaceport 10 km away. After that the world goes on without end.

Built with TypeScript, Vite and Three.js. Every model, sound effect and screen is made in code; the only asset files are the music loops and the fonts.

## Run it

```bash
npm install
npm run dev        # the game at http://localhost:5173/, the model gallery at /gallery.html
npm test           # logic tests
npm run typecheck
npm run build      # the game for the web, in dist/
node tools/play.mjs --shots   # plays the built game at four screen sizes
```

## How it is put together

- `PLAN.md`: the design and the build plan.
- `docs/STYLE.md`: the look of models and screens.
- `src/core/`: shared types, the contracts between the parts, the event bus.
- `src/sim/`: the game's logic (launch, flight, world, pickups, economy). No Three.js, runs in tests.
- `src/game/session.ts`: runs a flight from launch to results.
- `src/render/`: everything drawn in 3D. `src/ui/`: every screen. `src/audio/`: sound and music.
- `toki.json` and `.github/workflows/toki.yml`: how the game gets onto Toki on every push to `main`.

## Toki

- High-score lists: the main list is the distance of a flight; one list per rocket (`tincan`, `kite`,
  `dart`, `pebble`, `anvil`, `comet`, `shuttle`), `altitude` (highest point of a flight, m) and
  `space` (metres flown in space). All are sent by the session at the end of a flight.
- 30 achievements (`src/data/achievements.ts`, the same list as `toki.json`; a test keeps them equal).
- Stats moments (`toki.event`), each sent at most once per visit (`src/platform/achievements.ts`):

| Name | When |
| --- | --- |
| `game-start` | The game has loaded. |
| `launch` | The catapult fired (both launch taps done). |
| `boost` | The engine was used for the first time. |
| `skip` | The first skip off the ground or the sea. |
| `flight` | A flight ended (results). |
| `shop-buy` | Something was bought in the shop. |
| `mission-done` | A mission was finished. |
| `area-done` | Every mission of one area was finished. |
| `part-fitted` | A part was fitted to the rocket. |
| `new-rocket` | A new rocket was bought. |
| `region-coast`, `region-desert`, `region-mountains`, `region-city`, `region-spaceport` | A region reached for the first time. |
| `docked` | Docked at the spaceport. |
| `gate` | Flew through the Sky Gate. |
| `space` | Climbed into space. |
| `station` | Reached the Orbit Station. |
