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
