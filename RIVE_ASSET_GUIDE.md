# Rive rigs for the battle: the hand-off guide

The game side is done. A fighter becomes a Rive rig the moment its `.riv` file exists and its id is listed in
`assets/rive/manifest.json`. Until then every fighter is its picture, exactly as before. This guide is the part that
needs the Rive editor (rive.app, which needs an account; the free plan is enough for this), so it was not done here.

## What is already prepared

| Path | What it is |
|---|---|
| `assets/rive-src/eternal_juggernaut/*.png` | The Eternal Juggernaut (floor 103, form 1 picture) cut into 8 layers: `legs`, `torso`, `cape` (the loincloth), `head`, `arm_r`, `chain_r`, `arm_l`, `chain_l`. |
| `assets/rive-src/avatar-base/*.png` | The default hunter (`avatar-base.png`) cut into 7 layers: `legs`, `torso`, `cape` (the mantle), `head`, `arm_r`, `arm_l`, `weapon` (the satchel; a sword skin would put its blade here). |
| `.../layout.json` | Each layer's box, its pivot (where its bone should start, in the picture's pixels), its parent, and the stacking order back to front. |
| `.../_sheet.png` | Every layer on its own tile, for a quick look. |
| `.../_posed_check.png` | The arms swung 18 degrees and the head tipped, composited: proof that no holes open behind a moving limb. |
| `tools/rive/split_layers.py` | The script that cut them (`py -3.12 tools/rive/split_layers.py --check`). Edit its polygons to re-cut. |

Every layer PNG is the full size of the source picture (900 x 889 for the Juggernaut, 400 x 600 for the hunter), so
they stack in place on import with no offsets. Where a limb covered the body, the body was painted in underneath
(slightly darker, it sits in shadow), so a swinging arm never shows a hole.

## The contract the game expects

- File: `assets/rive/<characterId>.riv`
  - `eternal_juggernaut` for the Juggernaut (all four forms share one rig)
  - any other fighter: its picture's file name without the extension (`avatar-base`, `boss_37`, ...)
- Artboard: the default artboard. Bottom-centre aligned, contain fit: put the feet at the bottom centre.
- State machine named exactly `Battle`, with these inputs (names are case-sensitive):

| Input | Type | Fired when |
|---|---|---|
| `attack` | Trigger | this fighter starts a normal swing |
| `heavyAttack` | Trigger | this fighter starts a heavy, an execute, an ultimate (or a move named heavy / cleave / crush / slam / smash / quake / break) |
| `cast` | Trigger | this fighter casts (magic moves) or buffs itself |
| `guard` | Trigger | this fighter braces, guards or parries |
| `hit` | Trigger | this fighter is struck |
| `crit` | Trigger | this fighter is struck by a critical hit |
| `formChange` | Trigger | this boss changes form (the `form` number is set just before) |
| `death` | Trigger | this fighter goes down |
| `form` | Number | 0, 1, 2, 3: the Juggernaut's form (Dormant, Awakened, Berserker, Ultimate). Others can ignore it. |

- `Idle` is the default state (the entry state). Every trigger state should return to `Idle` on its own (an exit time
  at the end of its animation). `death` should stay down (no exit).
- The game moves the whole fighter (the lunge across the stage, the knockback, the shake). The rig animates the
  body inside its box: the wind-up, the swing, the flinch. Do not travel the whole character across the artboard
  in `attack`; keep it in place.
- The rig owns its own hit flash in Rive mode (the game's white silhouette flash is turned off for a rig, because
  the silhouette is cut from the still picture and would not match the rig's pose).

## Steps in the Rive editor

1. Sign in at rive.app and make a new file. Set the artboard to the picture's size (900 x 889 or 400 x 600).
2. Drag in every PNG from the character's `assets/rive-src/<id>/` folder (not the files starting with `_`). Order them
   by `order_back_to_front` in `layout.json` (the first is the back-most).
3. Bones: add a root bone at the `torso` pivot, then a bone for each layer starting at its `pivot`, parented as
   `layout.json` says (`head`, `arm_l`, `arm_r`, `cape` on `torso`; `chain_l` on `arm_l`; `weapon` on `arm_l`).
   Bind each image to its bone (rigid binding is enough; mesh deformation is optional for the cape).
4. Animations (each about 0.3 to 0.6 s, `Idle` loops):
   - `Idle`: a slow breath (torso scale 1.0 to 1.015 over 2.5 s, the head a degree behind).
   - `Attack`: wind-up back 0.1 s, swing forward 0.1 s, settle 0.2 s.
   - `HeavyAttack`: a longer wind-up (0.3 s, lean back, scale 1.05), then the swing.
   - `Cast`: arms up, a short hold, release.
   - `Guard`: arms in, a brace.
   - `Hit`: a flinch back, the head snaps; add a white flash by keying the images' opacity or a white solid on top.
   - `Crit`: a bigger flinch, a longer flash.
   - `FormChange`: the Juggernaut only: a roar, chains snapping. For the four forms, either swap the images by the
     `form` number (four solo groups, one per form) or tint them.
   - `Death`: a collapse that holds its last frame.
5. State machine `Battle`: add the inputs from the table. Entry -> `Idle`. From `Any State`, a transition to each
   animation state on its trigger; each returns to `Idle` at its end (`Death` does not).
6. Export: File > Export > for runtime (`.riv`). Save it as `assets/rive/<characterId>.riv`.
7. List the id in `assets/rive/manifest.json`:
   ```json
   { "characters": ["eternal_juggernaut"] }
   ```
8. Check it: run the app locally (`node serve.mjs`), open floor 103 (or any fight with that character) and play a
   turn. `FighterRive.state(document.getElementById('pkb-spot-b'))` in the console reads `rive` once the rig is on.
   If it reads `static`, the file failed to load (wrong name, wrong state machine name): the fighter keeps its
   picture, nothing breaks.

## Performance notes

- The Rive runtime (`lib/rive/rive.js`, 572 KB; `rive.wasm`, 915 KB; together about 510 KB gzipped) loads only when
  a listed rig is on the stage. With the manifest empty, it never loads.
- A playing state machine draws every frame on its canvas. Keep `Idle` simple (a few bones, no mesh deformation on
  the whole body) so a fight that waits on the player does not keep the phone busy. The canvas resolution is capped
  at 2x (`BATTLE_FEEL.rive.dprCap`).
- The wasm is served from the app itself (`lib/rive/rive.wasm`), never from a CDN, so it works offline.

## Shipping

`scripts/prep-local-build.sh` already copies `lib/rive/`, `assets/rive/manifest.json` and any `assets/rive/*.riv`
into the bundle. No native build change is needed: Rive here is a web runtime inside the existing WKWebView.
