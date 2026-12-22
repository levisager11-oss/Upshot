# Upshot

A browser game for [Toki](https://playtoki.app): fire a home-made rocket from a catapult and fly it as far as you can. Grab fuel, coins and boost rings, skip off the sea, buy upgrades between flights, and reach the spaceport 10 km away. After that the world goes on without end, and the Sky Gate at the spaceport throws you up into orbit, where the Orbit Station waits.

Version 3.0 ("A whole new comic") changed the look, not the rules: distances, coins, speeds and lists are the same.

- **The world is a comic.** Ink lines, brushed surfaces, brighter skies, and people and animals along the whole way who get excited when the rocket comes by. Every rocket has its own animal pilot in an open cockpit.
- **Effects** are drawn like in a comic: flat layered flames, a scalloped trail of smoke, solid clouds and sound words (`src/render/vfx/`).
- **The feel** (`src/render/feel.ts`): knocks and punches of the camera, the rocket stretches and squashes, a crash runs in slow motion for a moment, phones buzz (setting `vibrate`). None of it touches the simulation.
- **The screens** are the pages of a comic: the menu is a cover, the workshop a mail-order catalogue, the results the last page with up to three snapshots of the player's own flight (`src/render/album.ts`).

Version 2.0 ("Into orbit") added:

- **Orbit.** Once docked, flying through the Sky Gate (9.5 km, a ring 230 m up) throws the rocket past the top of the sky. Above 1,600 m is space: no air (no lift, no drag, the nose stays where it is pointed), gravity at 40 %, the engine at full power. Star coins, fuel cells and satellites (fly close to tag them) lie along a lane that leads to the **Orbit Station** (32 km, 2,900 m up, a 40 m ring; since 2.0.1 a late-game goal: the station probe reaches it with the Comet or the Anvil from upgrade level 8, with the Shuttle from about level 6, not with the Tin Can or the Kite without parts); rocks knock speed off and spin the rocket. The first flight into the station's ring docks there (its own welcome and ending screen); later it is a pit stop (full tank, a push). Falling back is a re-entry into the normal sky. Space has a top too (3,800 m).
- **Parts.** Eight bolt-ons, two fitted at a time, each changing how a flight plays: booster, parachute, floats, spare tank, afterburner, ram scoop, solar wings, shield (`src/data/parts.ts`).
- **Two rockets.** The Comet keeps engine power in thin air; the Shuttle glides well and burns half the fuel in space.
- **Missions.** Four per area (the six regions and Orbit), with coin rewards and a bonus for each full list (`src/data/missions.ts`, `src/sim/missions.ts`). The next ones show in the menu, at the catapult and after a flight; the Missions panel lists them all.
- **German.** Every text is in English and German (`src/strings/`, `L({ en, de })`); Settings has a language switch.
- The save is version 2 (`src/save/save.ts` migrates 1.0 saves and credits the missions they have clearly done).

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
  `orbit.ts` lays out space (star coins, fuel cells, rocks, satellites); `missions.ts` decides which missions a flight finishes.
- `src/game/session.ts`: runs a flight from launch to results.
- `src/render/`: everything drawn in 3D (`style/`: materials, brushed surfaces and shapes; `scenery/`: the regions, with the people and animals in `kitA/life.ts`; `models/orbit.ts`: Sky Gate, Orbit Station, rocks and satellites; `models/rockets/addons.ts`: parts on the rockets). `src/ui/`: every screen (`missions/`: the Missions panel and the card at the catapult). `src/audio/`: sound and music (`public/music/orbit.mp3` plays in space).
- `src/ui/pics/`: small pictures of the rockets, pilots and places, taken from the game itself. Run `node tools/pictures.mjs` again after changing a model or a region, and `node tools/logo.mjs` after changing the masthead (`src/ui/kit/logo.ts`), which `index.html` holds a copy of.
- `src/strings/`: every text in English and German; `lang.ts` picks the language once at start.
- `toki.json` and `.github/workflows/toki.yml`: how the game gets onto Toki on every push to `main`.

## Speed and battery (2.0.2)

- **Frame pacing** (`src/render/pacing.ts`, used by the loop in `src/main.ts`): only drawing is paced; the logic
  always runs in fixed `SIM_DT` steps, so flights, missions and scores do not depend on the frame rate. Calm
  screens (menu, shop, results) draw 30 frames a second; play draws every frame the screen shows on computers and
  at most 60 on phones and tablets (coarse pointer); a paused flight draws nothing (only after a resize or a
  settings change). `?record=1` is never paced.
- **Battery saver** (Settings, saved as `settings.saver`): at most 30 frames a second everywhere and the Low level
  (pixel ratio 1, no glow, no real shadows, fewer particles); auto quality never raises it
  (`createQuality(setting, saver)` in `src/render/quality.ts`). Meanwhile the Graphics choice is dimmed and locked;
  turning the saver off brings it back.
- **Start-up**: `index.html` shows a splash (the menu's masthead, with its letters in the page) until the menu's first
  picture is drawn. The spaceport, Sky Gate, Orbit Station, space and the parachute are built in idle moments after
  the menu shows, or all at once when a flight starts (`later` in `src/render/view.ts`).
- **Toki's small box** (about 390x291 on a phone): the screens have `(max-height: 480px) and (max-width: 560px)`
  rules, and some `max-width: 360px` ones for 320x291. Check both sizes with real taps after layout changes.
  There, How to play cards scroll up and down when words and picture do not both fit (at 320 the picture sits
  smaller above the words), and result lines float their picture and amount so long labels wrap onto a second
  row (2.0.3).

- **The lightest level (3.0)** leaves out shadows on models, fine window detail and part of the crowd (`setPaintLevel`,
  `setTileFilter`, `Life.build(…, few)`). Where auto finds even that too slow, the 3D picture is drawn at 0.8 of its size
  (`LEAN` in `src/render/quality.ts`); the screens stay sharp. Models are joined corner by corner (`style/weld.ts`)
  before they go to the graphics chip.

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
