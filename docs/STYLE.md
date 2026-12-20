# Upshot style guide

Everything in Upshot is drawn in code. This page is the rulebook that keeps it looking like one
game. The tools are in `src/render/style/` (3D) and `src/ui/kit/` (screens). The reference model
is the Tin Can rocket in `src/render/models/rockets/tincan.ts`: read it before you build anything.

## The look in one paragraph

A toy world under a huge glowing sky. Shapes are chunky, rounded and friendly, like painted wooden
or tin toys. Light comes in three soft steps. Edges that face the sky glow in the sky's colour.
The world is calm and a little hazy; the rocket and the pickups are small, hot, saturated things
moving through it. Screens look like a box of stickers and toy tickets, and everything you touch
bounces.

## 3D models

### Shape

- **Chunky and rounded.** Use `roundedBox`, `lathe`, `pill`, `ball`, `slab` and `softSlab` (bevelled). No
  razor edges, no thin sticks: the thinnest part of a hero model is 4% of its length, and
  nothing in the scenery is thinner than 0.3 m.
- **Silhouette first.** A model has to be recognisable as a black shape at 48 px tall. Exaggerate
  proportions (big fins, fat tanks, stubby noses). Two or three big shapes, then a few small
  details that sit on them (rivets, bands, rims), never noise.
- **Built from parts that mean something.** A seam where two sheets meet, a strap around a tank, a rim
  around a window. Details explain how the thing was made.
- **Budgets.** Rockets: up to 3,000 triangles without upgrades, up to 6,000 fully upgraded, one
  mesh plus glow parts. Catapult up to 5,000. Spaceport up to 12,000. A pickup up to 400 (they
  are instanced). A scenery chunk on Medium: at most 12 draw calls and 15,000 triangles.

### Colour

- Colour lives in the **vertices**: `paintLit(part, colour)` is the standard paint job (a touch
  lighter on top, darker below). `paintGradient` for sunsets on cliffs, fading towers, depth.
  `paint` only for tiny parts.
- Merge every part that uses the house material into **one geometry** (`merge`) and one mesh with
  `toon()`. A whole rocket is one draw call.
- **Scenery takes its colours from the region's palette** (`PALETTES`, `colorAt`, `paletteAt`), never
  from hard-coded hex values, so regions fade into each other and stay in key with their sky.
  Far things use `far` and sink into the haze, middle things `mid`, near things `near` and the two
  prop colours. Three to five colours per object.
- **Heroes are warm and never dim.** Rocket, catapult and pickups use `ACCENT` and `BODY_PAINT` and
  the material option `self: HERO_SELF` (keeps their own colour under blue night light) and
  `noFog: true`. Nothing in the scenery may use the pure hero colours (`ACCENT.coin`, `ACCENT.fuel`,
  the rocket paints) for large areas.
- No pure black, no pure grey. Shadows are deep blue-violet (`shade(colour, -0.3)`).

### Light and glow

- `toon()` gives the three-step shading and the sky-coloured rim. Don't write other lit materials.
- Things that give light (flames, lamps, windows, pickup cores) use `glow(colour)` and, for the
  soft bloom around them, `halo(colour, size)`. A halo works on every quality level; the real
  bloom effect only adds to it on Medium and High.
- Soft `blobShadow()` under things that stand on the ground. Real shadows are a High-only extra.

### Motion

Models are alive: propellers turn, flags and bunting sway, water moves, lights blink out of
step, pickups spin and pulse. Small, slow, looping, and cheap (move whole objects or use the
`update` hooks; do not rebuild geometry every frame).

### Checking a model

`npm run dev`, then `/gallery.html`. The address takes everything (see the top of
`src/gallery.ts`), and `node tools/shots.mjs <dir> "<params>" …` takes pictures. The game looks at
the rocket from behind and beside: `angle=-25&pitch=8`. Look at every model

1. up close from three angles (`angle=-25`, `angle=35`, `angle=150`),
2. under at least three lights (`region=meadows`, `mountains`, `city`),
3. small: `dist=6` shows it at about the size it has in play.

Then be honest: does it look like a toy somebody loved making, or like boxes? Fix what looks
like boxes.

## Screens (UI)

**The UI must not be boring.** No grey lists, no plain rectangles with text in them, no screens
that just appear. Upshot's screens are a toy box:

- **Type.** Titles, distances, prices and anything exciting use the display face (`.u-display`):
  chunky cartoon lettering with a dark outline, often slightly tilted (`.u-tilt`). Body text is
  Outfit. Big numbers are BIG.
- **Sticker panels.** `.u-sticker` (thick dark edge, heavy bottom, bright colours), ribbons
  (`.u-ribbon`) for "NEW BEST", "MAX", "NEW". Cards overlap, tilt a degree or two, and have
  a clear most-important thing.
- **Everything arrives.** Screens and their parts pop, drop or slide in one after another
  (`.u-pop`, `.u-drop`, `.u-slide-up`, `.u-stagger`). Nothing just appears.
- **Everything answers.** Buttons squash when pressed and play a click (`button()` does both).
  Buying something makes it wobble, flash and throw coins (`pop()`, `burst()`). A button you
  can't afford shakes its head (`.u-shake`) and plays the deny sound.
- **Numbers count.** Coins and distances roll up with `countUp()`; rewards are handed over one
  line at a time, each with its own little moment.
- **The game shows through.** Screens leave the rocket and the world visible wherever they can
  (tell the camera with `game.setInsets`). The shop is a workshop around the real rocket, not a
  page that hides it.
- **Icons and colour, not labels.** Use `icons`, the layer colours (`--low`, `--mid`, `--high`),
  gold for coins, coral for fuel. Short words. A player who cannot read English should still find
  their way.
- **Still usable.** Every tap target at least 48 px. Text at least 14 px. Nothing clipped at
  360×640, 390×780, 780×390 or 1920×1080. Keyboard focus is visible. With "Reduce motion" on, the
  same screens stand still.

## Words

English and German (since 2.0). Short, friendly, plain: "Fly again", not "Restart flight session".
Every text lives in `src/strings/`, never inline in a screen's code, written as `L({ en, de })` so
a missing translation is a type error. German: standard German, informal "du", "ss" instead of
"ß". Numbers go through `int()` / `dec()` from `src/strings/lang.ts` (1,234 / 1.234).
