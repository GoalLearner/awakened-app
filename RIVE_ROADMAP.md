# Rive + Blender roadmap (plan only)

Written 2026-12-05 on branch rive-rewards. Nothing here is built. Effort is Claude working time; "exports" are Rive CLI
publishes (on the Cadet plan from 2026-12-05). Heat risk = how much the phone works while it plays.

## First: the Rive splash (resolved 2026-12-05)
Every .riv exported on Rive's Free plan opens on Rive's splash: about 2.3 s of an opaque black card, every time the
file loads. The account moved to the Cadet plan on 2026-12-05 and all four rigs were re-exported without it, so the
reward rigs play and the battle rigs no longer wait off the screen. The splash is baked in at export, so these files
stay clean after the plan ends; a rig exported after that on the Free plan would carry it again, and the guard
(lib/rewardRive.js, lib/fighterRive.js) refuses such a file. Plan any new rig or re-export while Cadet is active
(it renews 2027-01-05).

## Batch 2
**Built 2026-12-05 (owner: "Do 1-6"), committed locally, not yet in a build.** The six that were built: the STRIKE (1), the
streak flame (6), the Status-tab hunter breathing (2, on the Status tab rather than home), ARISE shadow smoke (in place of
4: the pets have no rig yet), the Wardrobe medallion (3, a ring of light on the medallion rather than a moving skin) and
the logo (5). Where they differ from the plan below:
- STRIKE: inputs are trigger `strike` and number `tier` (1 = the strike that crosses the day's 100); the XP rise and the
  day bar stay HTML; up to 3 play at once on a strike-all instead of one instance fired again.
- Hunter: one rig for every skin. The player's own picture goes in as a referenced image (`hunter`), two breaths, then the
  picture; at most once in 20 s, only once the picture is on the screen.
- Contracts and hooks: RIVE_ASSET_GUIDE.md, "Batch 2"; progress and publishes: RIVE_PROGRESS.md.

### 1. The daily tap-reward: the STRIKE
Vows are gone. What players do most each day is the STRIKE on the Hunts tab: a boss whose Apple Health number is met
is struck, its XP rises off the row and fills the day's 100 XP bar.
- The moment: the tap on STRIKE. A slash crosses the boss's row, the row's sigil cracks, the XP number lifts off and
  flies into the day bar, the bar fills with a short pulse; on the strike that completes the day's 100, a brighter
  sweep across the bar. Strike-all plays the slash down each row in turn, about 80 ms apart, with one bar pulse at the end.
- Rive: one rig, `strike`: inputs number `xp`, bool `dayDone`, trigger `strike`; events `hit` (haptic) and `settled`.
  The XP number stays HTML (it already rises); the rig draws the slash, the crack and the bar's sweep.
- Hooks: `_rhStrikeOne` (app.js ~47087) and `_hxStrike` (~46597); the day bar's fill already animates in CSS.
- Effort: about 1 day. Exports: 1 (plus 1 for a revision). Heat: low. One rig per tap, 0.6 s, play-then-rest;
  strike-all reuses the one instance by firing it again rather than making one per row.
- Note: it is on the most-used screen, so it gets the warm-up at app open (not at the tap), and reduced motion keeps
  today's CSS rise.

### 2. The hunter idling on the home screen
- The battle rig (`avatar-base`, and the Juggernaut look for those wearing it) on the Status tab's hunter
  (`#sc-avatar-img` in `.sc-avatar-row`, app.js ~49028).
- Behaviour: when the Status tab opens, it plays one short breath-and-shift loop (about 3 s, twice), then rests on its
  last frame and stops drawing. It plays again on a tap, on returning to the tab, and after a rank-up. It never runs
  while off the screen (IntersectionObserver) or while the app is in the background (visibilitychange): paused, not
  hidden.
- Exports: 0 if the battle rig's existing idle is enough (it is the same file); 1 if it gets a home-only `idle_home`
  animation. Effort: about 1 day. Heat: low if it rests; this is the one most at risk of becoming an idle loop (W714), so
  the test pins that it has stopped drawing 7 s after the tab opens.

### 3. Wardrobe preview with moving skins
- In `openWardrobe` (app.js ~69579): the selected skin plays a 2 s turn and pose, then rests. Other skins in the grid
  stay pictures.
- The hard part is art, not code: each skin needs its own rig (cut into parts, meshes, bones), like the Juggernaut.
  Exports: 1 per skin (about 45 skins today: the base and premium lists plus 18 earned; start with the 9 premium skins, 9 exports). Effort: about
  half a day per skin with a clean layered source picture, about a day with a flat one. Heat: low (one rig on screen).
- A cheaper first step: one shared "presentation" rig (a light sweep, a pedestal turn, sparks) with the skin's
  picture swapped in at runtime, the same trick as the relic reveal. 1 export, about 1 day, every skin at once.

### 4. Pets and Shadow Army companions
- Shadows already drop from boss kills (W1047, app.js ~9460) and stand behind the hunter in battle (slots at ~21769).
- Plan: one shared rig, `shadow`: a smoke body with the shadow's picture swapped in, inputs `rise` (the ARISE moment),
  `idle` (a single sway, then rest), `fade`. The ARISE ceremony uses `rise`; the army behind the hunter in battle stays
  pictures (eight rigs at once would be too much).
- Exports: 1. Effort: about 1.5 days. Heat: medium during ARISE (several at once), low otherwise. Per-shadow bespoke
  rigs: 1 export and about half a day each, only for the rarest.

### 5. The intro logo forging in
- `#awakened-splash` (index.html; app.js ~128 lifts it after 1.8 s). The logo's letters are struck in from sparks, the
  mark cools from orange to steel, then rests; the splash lifts as it does today.
- Exports: 1. Effort: about 1 day (the logo becomes vector paths: the CLI's `svg` command converts it). Heat: low,
  but it plays while the app loads, so it must not slow start-up: the runtime is loaded only after first paint, and if
  it is not ready by 600 ms the static logo stays. It needs a paid-plan export (a Free-plan file would open on Rive's
  own splash).

### 6. A streak flame that grows with the streak and flickers when at risk
- The co-op pact flame (`_pfFlame`, app.js ~11563): tiers SPARK, KINDLING, FLAME, BLAZE, INFERNO by streak length;
  state `safe` or `risk`.
- Rig `flame`: number `tier` (0 to 4) sets the size and colour; bool `risk`. Safe: it settles into its tier and rests
  (no loop). At risk: it gutters, three slow flickers, then rests low; it plays again each time the screen opens, not
  forever. A tier-up plays a flare.
- Exports: 1. Effort: about 1 day. Heat: low; the friend list can show many flames, so only the first one on the screen
  is a rig and the rest stay the SVG.

Status 2026-12-05: all six built and shipped in build 739 (RIVE_PROGRESS.md). Batch 3 then added the LEVEL UP card, the
Shadow Army roster wisps, the win-screen payout and the header XP bar; the Ascent battle screen was left out on purpose.

### Batch 2 totals
About 6.5 days of work and 5 exports (more with bespoke skins or shadows). Suggested order: STRIKE (the daily moment),
streak flame, home hunter, shadows, wardrobe presentation rig, logo.

## Blender (art tool only: renders become pictures and video; nothing 3D ships in the app)
Blender is free; it runs on the PC (Ryzen 5 3600, RTX 2060 Super: GPU rendering with Cycles is fine). Times are
Claude-driven through Blender's Python scripting, with the owner checking the look.

### A. A matching relic and weapon icon set
- Why: 111 relics drawn by AI at different angles and lights; one set rendered at one fixed angle and light reads as a
  collection. One scene: a three-quarter angle, a warm key and a cool rim light, a dark plate, the same lens, rendered at
  512 px and exported as .webp at the size the app uses today.
- The models: each relic needs a 3D model. Options, cheapest first: an image-to-3D generator from the current art (costs
  credits per model: an owner decision), or kitbashed from a free library (CC0 sites), or modelled by hand (slow).
- Time: the scene and render script, 1 day; per relic, about 20 to 40 minutes with a generated model, 1 to 3 hours by hand.
  A first set of 20 (the most seen) in about 2 days with generated models. Rendering: under a minute an icon.
- Use: relic cards, the reveal (the rig swaps the art in, so it needs no new export), the shop and the Collection.

### B. Battle backgrounds split into near, mid and far layers
- Why: the battle camera (Phase 3) already moves; three layers sliding at different speeds give depth for free.
- 26 arena backgrounds today (assets/arena). Two ways: rebuild each as a simple 3D scene and render each layer alone
  (best parallax, about half a day each), or cut the existing picture into three layers and fill the gaps behind them
  (about 1 to 2 hours each, Blender used only for the fill and a check of the depth).
- Time: the cut-and-fill route, the 6 most-played arenas in about 1.5 days; all 26 in about 5 days. Each background becomes
  3 .webp files (about 1.5x today's size).
- Use: the battle stage (the camera code takes layers with a small change), the hunt intro, the floor select.

### C. Cinematic renders
- App Store preview video (15 to 30 s, 886x1920): Blender as the editor and compositor for real screen captures, with
  a rendered title card and transitions. About 1 day. Apple wants the app's real screens, so no 3D scenes in it.
- TikTok clips (9:16, 10 to 20 s): a set of 5 from the same captures plus rendered flourishes (a relic turning, the
  rank letter cracking). About 1 day for the template, then about 1 hour a clip.
- The Juggernaut's form-4 transformation video: the one piece that needs a real 3D model of the Juggernaut (generated
  from its art, then rigged in Blender), a 6 to 8 s transformation, rendered at 1080x1920. About 3 to 4 days; render time
  about 2 to 4 hours on the RTX 2060 Super. Use: in-game as a video when form 4 first appears, plus marketing.
- Total for C: about 5 to 6 days.
