# Upshot: build plan

Status: approved. The look of models and screens is described in `docs/STYLE.md`.

**2.0 ("Into orbit")** went past this plan: orbit above the spaceport with the Sky Gate and the Orbit Station, parts, the Comet and the Shuttle, missions per area, and German. README.md describes what it added; the numbers live in `src/core/constants.ts` (orbit), `src/data/parts.ts`, `src/data/missions.ts` and `src/data/patterns.ts` (space).

## 1. Game design summary

**Pitch.** You fire a home-made rocket from a farmyard catapult and fly it as far as you can. Each flight earns coins, coins buy upgrades, upgrades carry you through six regions to a real spaceport 10 km away. After docking there, the world goes on without end and distance becomes a pure high-score chase.

**What makes it its own game** (compared with the catapult-and-climb games that inspired it):

- You fly **far, not high**. Distance in metres is the score.
- Height is a **choice with trade-offs**, not the goal: three layers that fly differently.
- A **journey with an ending**: six regions, the sky moving from morning to starry night, a docking finish.
- **Skipping**: a flat, fast touchdown skips off ground and water, so a flight can be saved at the last second.
- Five rocket bodies that change how you fly, with upgrades shared between them.

### Decisions from the question rounds

| Topic | Decision |
| --- | --- |
| Name | Upshot |
| Look | 2.5D in Three.js: play happens on a flat plane (x = distance, y = height), camera slightly behind and beside the rocket so you see ahead. Flat-shaded, glowing-sky style |
| Models | All crafted in code under one style guide. No model files |
| Launch | Two timing bars: tap to stop power, tap to stop angle. A narrow "perfect" zone on each gives a bonus |
| Flying | Tilt nose up/down + hold to boost. Engine off: the rocket glides |
| Height layers | Low: thick air, most coins. Middle: most fuel and boost rings. High: thin air (fast), few pickups, engine loses power |
| In the sky | Fuel cans, coins, boost rings (rings chain into a combo). No hazards, bounce helpers or stunts in v1 |
| Landing | Flat and fast: skip and lose some speed. Steep or slow: tumble and stop. Water skips better than land |
| Loop | Shop between flights, finish at the spaceport, then endless "Beyond" |
| Coins | Collected coins + payout for distance + one-time bonuses (new best, first time in a region) |
| Shop | 8 upgrade tracks in levels, 5 rocket bodies with shared upgrades |
| Length | About 1 hour (35 to 45 flights) to the first docking |
| Phones | Upright and sideways both fully supported, no forced rotation |
| Language | English only (texts kept in one place so German can follow) |
| Story | None, no character. Region names appear as you enter them |
| Learning | Short hints during the first flights + a "How to play" page |
| Graphics | Automatic quality (Low/Medium/High) with a switch, plus "Reduce motion" |
| Save | localStorage (Toki syncs it by itself) |
| Toki | Distance high-score list, achievements |
| Audio | Effects made in code; 7 music tracks generated with ElevenLabs |
| Scope | Everything above in v1, with a full quality pass before it is called done |
| Publishing | Repository + toki.json + automatic build file. Nothing goes live until you merge and add the game on Toki |
| Branches | I create `main` with a first small commit (README, .gitignore), build on `claude/funny-ptolemy-m6wy6h`, open a draft pull request into `main` |

### A flight, step by step

1. **Launch.** Power bar swings, tap. Angle needle swings (20° to 70°), tap. The catapult fires.
2. **Fly.** Tilt and boost. Grab fuel, coins and rings. Pick your layer.
3. **Come down.** Skip if flat and fast; otherwise tumble to a stop. The flight also ends when the rocket has nearly stopped.
4. **Results.** Distance, coins added up one by one, new-best and new-region bonuses. Buttons: Shop, Fly again.
5. **Shop.** Buy upgrade levels, unlock or switch rocket bodies. Launch again.

### Route (10 km to the spaceport)

| # | Region | From to | Sky | Notes |
| --- | --- | --- | --- | --- |
| 1 | Meadows | 0 to 1.2 km | Morning | Farmyard, fields, windmills in the background |
| 2 | Coast and open sea | 1.2 to 3.0 km | Bright midday | Mostly water: the best place to skip |
| 3 | Desert canyons | 3.0 to 5.0 km | Golden afternoon | Mesas and canyon walls as scenery |
| 4 | Snowy mountains | 5.0 to 7.0 km | Pink sunset | Peaks behind the play plane, snow in the air |
| 5 | Night city | 7.0 to 9.0 km | Night, city glow | Lit towers, bridges |
| 6 | Spaceport | 9.0 to 10.0 km | Starry, aurora | Gantries, runway lights, the big rocket at 10 km |

The ground you can touch is gentle everywhere (rolling by at most about 25 m). Big shapes (canyon walls, peaks, towers) stand behind or in front of the play plane as scenery, so nothing blocks the rocket: v1 has no hazards.

**Docking.** The first time the rocket crosses 10 km in the air, the spaceport's arm catches it: short docking animation, "You made it" screen, and **Beyond** unlocks. From then on the spaceport is a landmark you fly past, and after it the six regions repeat in mixed order with pickups thinning out (down to a quarter of normal density by 50 km), and fuel cans past the spaceport that fill four times as much, so distance has no upper limit.

### Height layers

| Layer | Height | Air | Pickups | Engine |
| --- | --- | --- | --- | --- |
| Low | 0 to 150 m | Thick: more drag, wings lift well | Most coins (lines, arcs, waves) | Full power |
| Middle | 150 to 450 m | Normal | Most fuel cans and boost rings | Full power |
| High | 450 to 1000 m | Thin: little drag, fast and far | Few, but valuable | Fades from full at 450 m to nothing at 1000 m |

The HUD's height gauge shows the three layers as coloured bands; the sky also darkens with height and stars show faintly in the high layer.

### Shop

**Upgrade tracks** (10 levels each; prices grow by about 1.55× per level; the rocket visibly changes at levels 1, 4, 7 and 10):

| Track | Effect |
| --- | --- |
| Catapult | Launch speed |
| Engine | Thrust |
| Tank | Fuel capacity |
| Wings | Lift and glide |
| Fins | How quickly the nose turns, and stability |
| Hull | Keeps more speed on each skip, forgives steeper touchdowns |
| Magnet | Pickup reach |
| Coin value | All coin income |

**Rocket bodies** (upgrade levels count for all; switching is free once unlocked):

| Body | Character | Unlock |
| --- | --- | --- |
| Tin Can | Balanced starter | Owned from the start |
| Kite | Big wings, floats far, weak engine | After reaching the coast, for coins |
| Dart | Strong engine, big tank, falls like a stone | After reaching the desert, for coins |
| Pebble | Skips off ground and water far better | After reaching the mountains, for coins |
| Anvil | Huge tank and heavy; needs a strong catapult | After reaching the city, for coins |

### Toki

- `toki.score(metres)` at the end of every flight (main list, higher is better). The game also shows the local best.
- 18 achievements: reach coast, desert, mountains, city; dock at the spaceport; first purchase; perfect launch; three perfect launches in a row; 5-ring chain; 10-ring chain; 100 coins in one flight; 5 skips in one flight; enter the high layer; a track at level 10; every track at level 10; own all rockets; 20 km; 30 km.
- `toki.event` for the stats page: `flight`, one per region reached, `docked`.
- The game loads nothing from other servers (font and music are its own files), has no ads and no tracking.

## 2. Tech stack

| Part | Choice |
| --- | --- |
| Language, build | TypeScript (strict), Vite |
| 3D | Three.js. Post-effects (glow) only on Medium/High |
| UI | Plain DOM + CSS over the canvas. No UI framework |
| Game logic | Pure TypeScript with no Three.js imports, fixed 60 steps per second, seeded random numbers, so it runs in tests without a browser |
| Tests | Vitest for logic; a Playwright script that plays the built game at four screen sizes |
| Audio | Web Audio: effects synthesised live, music as MP3 loops loaded after start, one region at a time |
| Font | One open-licence font bundled with the game |
| Publishing | `toki.json` + `.github/workflows/toki.yml` (Toki's key-less build on pushes to `main`) + a small check workflow for pull requests |

Budgets: about 350 KB of code to download before play (music comes later, about 1 MB per track), at most about 150 draw calls and 150k triangles on Medium, smooth on mid-range phones.

## 3. File and folder structure

```
Upshot/
  index.html              game page
  gallery.html            model gallery (development only, not in the build)
  toki.json               title, controls, score settings, achievements, cover
  package.json  tsconfig.json  vite.config.ts  README.md  PLAN.md
  .github/workflows/      toki.yml (publish), check.yml (typecheck, tests, build)
  docs/STYLE.md           the model and colour style guide
  public/music/           7 MP3 loops
  public/                 cover and screenshots for Toki
  src/
    main.ts               start-up and wiring
    core/                 shared base: types, contracts, event bus, constants, random, loop, phases
    game/                 session.ts: runs one flight from launch to results
    data/                 numbers: tuning, regions, pickup patterns, upgrades, rockets, achievements
    strings/              all texts, one file per area
    sim/                  launch, flight, contact (skip/tumble), terrain, world, pickups, economy
    save/                 save.ts
    platform/             toki.ts, achievements.ts
    input/                keyboard, mouse, touch
    render/
      style/              palette, toon materials, geometry helpers (the "style kit")
      renderer.ts  camera.ts  sky.ts  quality.ts  chunks.ts
      models/             rockets/, catapult.ts, spaceport.ts, pickups.ts
      scenery/            meadows, coast, desert, mountains, city, spaceportZone
      vfx/                exhaust, trails, bursts, dust, splashes, speed lines
    audio/                sfx.ts, music.ts, director.ts
    sequences/            docking.ts
    ui/                   kit (shared buttons, panels, motion, CSS variables), hud, launchBars, hints,
                          results, menu, shop, settings, howto, ending, regionTitle, pause
  tests/                  logic tests, balance test, save tests
  tools/                  balance-bot.ts, play.mjs (Playwright), shots.mjs (screenshots)
```

## 4. Core systems

**Launch.** Power bar and angle needle swing back and forth; each tap stops one. Power maps to launch speed (scaled by the Catapult track and the body), angle to 20° to 70°. Stopping inside the perfect zone (about 8% of each bar) adds 10% speed and a small coin bonus. Space, click and tap all work the same.

**Physics.** State: position, velocity, nose angle, fuel. Forces every step: gravity; thrust along the nose while boosting and fuel lasts; drag and lift that scale with air density (falling with height) and with the angle between nose and flight direction, so the rocket really glides and stalls. Fins set how fast the nose follows your input; with no input the nose eases toward the flight direction. All numbers live in `data/tuning.ts`.

**Boost and fuel.** Boost burns fuel at a steady rate and can be feathered. Fuel cans refill a fixed amount (never over the tank). The engine's power fades in the high layer. An empty tank is not the end: you glide.

**Steering.** Keyboard: A/D or left/right (also up/down) tilt, Space boosts. Mouse: the nose aims at the pointer, hold the button to boost. Touch: left half is a tilt pad (slide up/down), right half is the boost button; both sit under the thumbs in upright and sideways layouts and never cover the rocket. The device in use is detected from the last input, and hints use the matching words.

**Contact with the ground.** On touchdown the impact angle and speed decide: flat and fast means a skip (speed kept depends on Hull, body and surface; water keeps more), steep or slow means a tumble and a short slide to a stop. Each skip is a little weaker than the last.

**Pickups.** Laid out from hand-made patterns (coin lines, arcs, waves, ring chains, fuel in the middle layer) chosen by a seeded generator: a new layout each flight, with a guaranteed minimum of fuel and coins per stretch so no flight is unfair. Boost rings give a burst of speed along your flight direction; passing the next ring within 3 seconds raises the chain (more speed, more coins, rising chime).

**World.** `world.ts` answers "which region is at x", "what is the ground height and surface at x" and "which pickups are between x0 and x1", for the route and for Beyond. Scenery is built in chunks ahead of the rocket and recycled behind it.

**Camera.** Perspective camera behind and beside the rocket, turned about 25° from a pure side view, looking ahead along the route. It pulls back with speed and height and keeps the ground or a height marker in view. Upright screens get a taller framing with the rocket in the lower left third. "Reduce motion" turns off shake and softens zoom.

**Altitude zones.** Layer bands drive air density, engine power, pickup mix, sky colour, wind sound and a layer marker on the HUD. Entering a layer for the first time shows a hint.

**Upgrades and economy.** `economy.ts` turns the save (levels, body) into the rocket's numbers, prices each level, and computes the payout of a flight. A simulated player (`tools/balance-bot.ts`) flies and shops automatically; the balance test requires it to dock after 35 to 45 flights in the middle case, to enter the coast within the first 6 flights, and never to be stuck unable to afford anything.

**UI.** Main menu (Play, Shop, How to play, Settings), launch bars, HUD (distance, best marker, height gauge with layers, speed, fuel, coins, route progress bar, pause), hints, results, shop (upgrade list and rocket hangar with a live 3D preview), settings (music and effects volume, quality, reduce motion, reset progress with a confirmation), pause, ending. Everything reflows for 360×640 up to wide desktop; buttons are at least 44 px; Esc/P pauses, R flies again; the game pauses itself when the tab is hidden.

**Save.** One versioned JSON entry in localStorage: coins, levels, bodies owned and chosen, best distance, farthest region, docked or not, achievements earned, hints seen, settings, counters. Written after a flight, a purchase or a settings change. A broken or missing save falls back to a fresh one without an error; storage being unavailable is handled.

**Audio.** Effects made in code: catapult creak and snap, engine that follows thrust, wind that follows speed and layer, coin and ring chimes that rise along a chain, fuel glug, skip thump and splash, tumble, UI clicks, docking fanfare. Music: one track for menu and shop and one per region, cross-faded when the region changes, looped with an overlap fade so the loop point is not heard. Sound starts on the first tap or key, stops when the tab is hidden, and has separate volume sliders.

## 5. Art and audio approach

**One style, written down.** `docs/STYLE.md` and the style kit in `src/render/style/` come first and every model uses them:

- Rounded, bevelled low-poly shapes with clear silhouettes; no thin spindly parts.
- Soft toon shading in three steps, colour gradients baked into the surfaces, a glowing rim on the side facing the sky.
- One palette per region, taken from its sky; hero objects (rocket, pickups) always in warm accent colours so they stand out.
- Glow on engines, pickups and lights; soft blob shadows on the ground.
- Skies: layered gradients, sun or moon disc, drifting cloud layers, stars and aurora at the spaceport.

**Making sure the models look good.**

- A reference model built by the lead (the Tin Can rocket) sets the bar before any other model is started.
- `gallery.html` shows every model on a turntable, alone and under each region's light, at close range and at in-game size.
- Each model has a triangle budget and must read clearly at 48 px tall on a phone.
- The lead looks at every model in screenshots from three angles plus an in-game shot, and sends it back with concrete notes until it is right. This happens for every model, not a sample.

**Music.** Seven tracks from ElevenLabs' music model, 60 to 90 seconds each, instrumental, one mood family so they belong together: Menu/Shop (warm, light), Meadows (bright, hopeful), Coast (airy, open), Desert (warm, rolling), Mountains (wide, calm), Night city (soft synth pulse), Spaceport (rising, starry). I check the credit price first and generate each track once.

## 6. Work packages

**How it runs.** The lead (me) builds package 0 first. It is a playable "grey box": a block flying over a flat plane, with a simple stand-in behind every shared interface. Each package then replaces one stand-in, in its own copy of the repository (a git worktree on its own branch), so nobody waits for anybody and no two packages touch the same file. Every package is built by its own helper on Opus 5.5 as you asked; 13 run in parallel in wave 1, which uses a lot of tokens at once. The lead reviews each hand-back, merges it, and runs build, tests and the game.

Every package must also meet the **common criteria**: `npm run typecheck`, `npm test` and `npm run build` pass; only its own files are changed; no console errors or warnings in play; texts go in its own `src/strings/` file; nothing loaded from other servers.

### Package 0: skeleton (lead, before everything else)

- **Files:** repository setup, `main` with README and .gitignore, configs, `index.html`, `gallery.html`, `src/main.ts`, `src/core/*`, `src/game/session.ts`, `src/render/chunks.ts`, `src/render/style/*`, `docs/STYLE.md`, `src/ui/kit/*`, `src/strings/index.ts`, stand-ins for every interface, the Tin Can reference model, workflows.
- **Shared interfaces (in `src/core/contracts.ts`):** `FlightSim` (step with input, state, events), `Terrain` and `World` (region, ground height, surface, pickups in a range), `Economy` (rocket numbers from the save, prices, payout), `SaveStore`, `InputSource`, `RocketView`, `SceneryProvider` (build a chunk for a region), `PickupView`, `VfxSystem`, `AudioDirector`, `Screen` (mount, show, hide), `Platform` (score, achievement, event), plus the typed event list (launched, perfect, boost on/off, pickup, ring chain, layer changed, region entered, skip, tumble, flight ended, docked, purchase).
- **Done when:** the grey box plays from launch to results in a browser on desktop and phone sizes, tests and build run, and the gallery shows the reference model.

### Wave 1 (13 packages in parallel, each depends only on package 0)

| # | Package | Files it owns | Done when |
| --- | --- | --- | --- |
| 1 | Launch and flight physics | `src/sim/launch.ts`, `flight.ts`, `contact.ts`, `src/data/tuning.ts`, their tests | Tests cover: perfect zones; glide goes farther than a ballistic throw; thrust fades to zero at 1000 m; thin air gives more speed; flat fast touchdown skips and water keeps more speed than land; steep touchdown tumbles; identical inputs give identical flights; no NaN or runaway speeds over 10 minutes of random input |
| 2 | World, terrain and pickups | `src/sim/world.ts`, `terrain.ts`, `pickups.ts`, `src/data/regions.ts`, `patterns.ts`, their tests | Region borders as in the route table; Beyond repeats regions in mixed order and thins pickups to 25% by 50 km; same seed gives same layout; pickup mix per layer as designed; minimum fuel and coins per stretch guaranteed; ground rolls by at most 25 m; ring chains work with the 3-second window |
| 3 | Economy, save, Toki | `src/sim/economy.ts`, `src/data/upgrades.ts`, `rockets.ts`, `achievements.ts`, `src/save/save.ts`, `src/platform/*`, `toki.json`, their tests | 8 tracks × 10 levels and 5 bodies with the unlock rules above; payout = coins + distance + one-time bonuses; save survives reload, bad data, version change and missing storage; `toki.score` sent once per flight; each of the 18 achievements fires at the right moment and once; a test checks `toki.json` matches the achievement list |
| 4 | Input | `src/input/*`, its test | Keyboard, mouse and touch as described; touch zones work upright and sideways and with two fingers at once; device in use is reported for hints; no page scroll, zoom or text selection while playing; keys work without clicking the canvas first |
| 5 | Renderer, camera, sky, quality | `src/render/renderer.ts`, `camera.ts`, `sky.ts`, `quality.ts` | Angled side view as described; correct framing at 360×640, 390×780, 780×390 and 1920×1080; sky moves through the six times of day and darkens with height; automatic quality picks a level within 3 seconds and can be overridden; reduce motion works; resizing and turning the phone never break the picture |
| 6 | Rocket models | `src/render/models/rockets/*` (Kite, Dart, Pebble, Anvil, and upgrade parts for all five) | Five clearly different silhouettes in the house style; parts change visibly at upgrade levels 1, 4, 7, 10 for engine, tank, wings, fins and hull; each under 3,000 triangles without upgrades and 6,000 fully upgraded; readable at 48 px; passes the lead's gallery review |
| 7 | Catapult, spaceport and pickup models | `src/render/models/catapult.ts`, `spaceport.ts`, `pickups.ts` | Catapult with wind-up and release animation that matches the launch bars; spaceport with gantry, docking arm and the big rocket; fuel can, coin and boost ring that are readable against every sky and spin or pulse; pickups drawn with instancing; passes gallery review |
| 8 | Scenery: meadows, coast, desert | `src/render/scenery/meadows.ts`, `coast.ts`, `desert.ts` | Ground, water and several depth layers per region; region borders blend with no visible seam; water looks like water and marks where skipping is good; within the draw-call budget; passes screenshot review in each region |
| 9 | Scenery: mountains, city, spaceport zone | `src/render/scenery/mountains.ts`, `city.ts`, `spaceportZone.ts` | Same criteria; city lights and spaceport lights glow; snowfall in the mountains; all of it also works in Beyond in any order |
| 10 | Effects | `src/render/vfx/*` | Exhaust that follows thrust, trail, pickup bursts, ring flash, skip dust and water splash, tumble debris, speed lines, launch snap, docking confetti; particle counts follow the quality level; nothing left behind after a flight ends |
| 11 | Audio | `src/audio/*` | Every effect in the list above, driven by game events; engine and wind follow the flight smoothly without clicks; chime pitch rises along a chain; music cross-fades between regions and loops without an audible seam; starts on first input, stops when hidden; two volume sliders |
| 12 | Flight UI | `src/ui/hud/*`, `launchBars/*`, `hints/*`, `results/*`, `pause/*`, `src/strings/flight.ts` | Everything in the HUD list; launch bars identical on all devices; each hint shows once at the right moment with the right device words; results add up coins one by one and offer Shop and Fly again; nothing clipped or overlapping at the four test sizes; thumbs never cover the rocket |
| 13 | Menu, shop, settings | `src/ui/menu/*`, `shop/*`, `settings/*`, `howto/*`, `src/strings/meta.ts` | Shop shows price, level and effect for every track, greys out what is too dear, shows the rocket in 3D and updates it on purchase; hangar unlocks and switches bodies; settings as listed, reset asks first; fully usable by keyboard and by touch; one column upright, two columns wide |

### Wave 2 (after wave 1 is merged and playing)

| # | Package | Depends on | Files it owns | Done when |
| --- | --- | --- | --- | --- |
| 14 | Balance | 1, 2, 3 | `tools/balance-bot.ts`, `tests/balance.test.ts`; may change numbers in `src/data/*` | The simulated player docks after 35 to 45 flights in the middle case (30 to 50 across 20 seeds), reaches the coast within 6 flights, always has something affordable within 3 flights, every body is the best choice somewhere, no track is useless |
| 15 | Docking and ending | 5, 7, 12 | `src/sequences/*`, `src/ui/ending/*`, `src/ui/regionTitle/*`, `src/strings/ending.ts` | First crossing of 10 km plays the docking and ending once, unlocks Beyond; later flights pass the spaceport; region names appear on entry; skippable; works at all four sizes |
| 16 | Independent review | all | none (report only) | A fresh reviewer who has not seen the code reads all of it and plays it, and lists bugs, rough edges and risky spots; the lead fixes or sends back every item |

### Lead work alongside and after

- Generate the seven music tracks and add them (`public/music/`).
- Review every model in the gallery and in the game; rework rounds until they look right.
- Integrate, resolve conflicts, keep build and tests green after every merge.
- Play the built game in a real browser at 360×640, 390×780, 780×390 and desktop: every screen, a full run to docking using a test save, and Beyond.
- Check performance on each quality level and trim to the budgets.
- Cover picture and screenshots for Toki from the real game; fill in `toki.json`.
- Draft pull request into `main`.

## 7. When it counts as done

- Build, typecheck and all tests pass, including the balance test.
- The Playwright run plays a flight at all four screen sizes with no console errors.
- I have played it myself in a browser: first flights with hints, shop, each region, docking, Beyond, both phone layouts.
- Every model has passed the gallery review.
- The independent review's findings are fixed.
- Download size and frame rate are within the budgets.

## 8. What you do afterwards

1. Look at the draft pull request and play the preview I describe there.
2. Merge it into `main`.
3. On Toki: *Add game* → *From GitHub* → pick `Upshot`. Toki then follows the repository and the build file publishes every push to `main`. (If the build runs before the game is added on Toki, that one run fails harmlessly; start it again from GitHub's Actions page.)

Nothing in the Toki repository itself changes.
