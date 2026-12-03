# Working on a package

Upshot is built as a skeleton plus work packages. The skeleton already plays: every part of the
game sits behind a contract with a simple stand-in. A package replaces stand-ins with the real
thing, in its own copy of the repository (a git worktree on its own branch), at the same time as
the other packages. You never see their work and they never see yours, which only works if
everyone keeps to these rules.

## Read first

- `PLAN.md` sections 1 and 4: what the game is and how each system should behave.
- `docs/STYLE.md`: the look of models and screens. It is binding.
- `src/core/types.ts`, `src/core/contracts.ts`, `src/core/events.ts`, `src/core/constants.ts`.
- For anything 3D: `src/render/contracts.ts`, `src/render/style/` and the reference model
  `src/render/models/rockets/tincan.ts`.
- For screens: `src/ui/contracts.ts` and `src/ui/kit/` (kit.css, dom.ts, icons.ts).
- `src/game/session.ts` and `src/render/view.ts` show how your part is called.

## Rules

1. **Only your files.** Add and change files only where your brief says. Never edit anything
   else: not `package.json`, not `src/core/`, not another package's folder, not the style kit or
   the UI kit. Helper files go inside your own folders.
2. **Keep the contract.** The factory names and signatures in the contracts are called by code
   you cannot see. Keep them exactly. If you think a contract or something outside your files is
   wrong or missing, do not change it: say so in your report under "Requests for the lead".
3. **No new dependencies.** Three.js (including `three/examples/jsm/…`) is all there is.
4. **Nothing from other servers.** No fonts, scripts, images or sounds loaded from outside.
5. **Texts** are English, short and friendly, and live in your file in `src/strings/` (screens)
   or next to your code when the brief gives you no strings file.
6. **No console noise.** No `console.log` left in; no errors or warnings while playing.
7. **Performance is part of done.** The game must stay smooth on a mid-range phone. No per-frame
   allocations in hot paths, no geometry rebuilt every frame, instancing for repeated things.
8. Temporary scripts and notes go in `.scratch/` (ignored by git). Screenshots go in `shots/`
   (ignored too).

## Checking your work

```bash
npm run typecheck
npm test
npm run build
node tools/play.mjs --shots          # plays the built game at 360×640, 390×780, 780×390 and 1920×1080 → shots/
node tools/shots.mjs shots/x "model=rocket:tincan&levels=4&angle=-25"   # pictures from the model gallery
```

`node_modules` is already there. Look at your screenshots yourself (open the PNG files) and
judge them as a player would; then fix what is weak and look again. Useful for testing in the
game: the address takes `?seed=7` (fixed pickup layout) and `?x=5200&y=300` (flights start
there, to see another region), and `window.__upshot` holds `game`, `store`, `bus`, `world`,
`economy`, `shop`, `quality` and `core` (for example
`__upshot.store.update(d => { d.coins = 99999 })`). To write your own browser check, copy the
way `tools/play.mjs` starts the preview server and Chromium, into `.scratch/`.

All four must pass before you finish: typecheck, tests, build, and `node tools/play.mjs` with
no console errors.

## Finishing

Commit everything on your worktree's branch (do not push):

```bash
git add -A && git commit -m "<what the package does>"
```

Then report, briefly:

- what you built and the files,
- how you checked it (numbers, what the screenshots showed),
- known weaknesses, honestly,
- requests for the lead (contract changes, things you noticed outside your files).
