# Blender to the 3D battle prototype: the export guide

The 3D battle view (`lib/battle3d.js`) is a prototype behind `DEBUG_3D_BATTLE`. It shows the two fighters as
rigged glTF models. The models in `assets/3d/` are stand-ins built from primitives by a script; this guide is how to
replace them with real models, and how the stand-ins were made.

## Turn the prototype on

Any one of:
- `?debug3d=1` on the app's URL (`http://localhost:8080/?debug3d=1` with `node serve.mjs`)
- `localStorage.setItem('DEBUG_3D_BATTLE', '1')` in the console, then reload
- `window.DEBUG_3D_BATTLE = true` before a fight starts

Then start any Ascent fight. `Battle3D.stats()` in the console reports frames per second, draw calls, triangles and
memory. It is not in the phone bundle unless the build is run with `BF_SHIP_3D=1 bash scripts/prep-local-build.sh`.

## What a model must have

| | |
|---|---|
| Format | glTF binary (`.glb`), one file per fighter, in `assets/3d/` |
| Up / forward | Y up (Blender's exporter default, "+Y Up" on). The character faces Blender's -Y (it becomes +Z in the app). |
| Scale | 1 unit = 1 metre. A hunter about 1.9 m tall; the Juggernaut 2.4 m. Feet on the ground at the origin. |
| Rig | One armature. Skinned meshes are fine; the stand-ins use rigid parts parented to bones (cheaper). |
| Clips | Actions named exactly `idle` (loops), `attack`, `hit`, `death` (each plays once). Add `cast` / `guard` if wanted. |
| Materials | Principled BSDF only (base colour, metallic, roughness, emission). One texture atlas per character at most 1024 x 1024. |
| Budget | About 10,000 triangles and 1 to 3 materials per fighter; under 1 MB per `.glb`. Fewer separate meshes = fewer draw calls (the stand-ins are 63 draw calls for both; one merged mesh per fighter would be 2 to 6). |

The event contract is the same as the Rive rigs: `attack` / `heavyAttack` / `cast` play `attack` (and lunge the
model toward the target), `hit` / `crit` play `hit`, `death` plays `death` and holds, `formChange` swells the
Juggernaut and turns its emission up per form.

## Export steps (Blender 4.x / 5.x)

1. Name the armature's actions `idle`, `attack`, `hit`, `death`. In the NLA editor, push each action down to its own
   track (the "Push Down" button), so every one exports, not only the active one. Mute the tracks.
2. Select the armature and its meshes.
3. File > Export > glTF 2.0 (.glb):
   - Format: glTF Binary (.glb)
   - Include: Selected Objects
   - Transform: +Y Up on
   - Data > Mesh: Apply Modifiers on; UVs, Normals on; Vertex Colors off
   - Data > Material: Export
   - Data > Shape Keys: off (unless the face uses them)
   - Animation: on; Mode: NLA Tracks; Always Sample Animations on; Group by NLA Track on
   - Compression: Draco off (the prototype's three.js bundle does not include the Draco decoder)
4. Save as `assets/3d/hunter.glb` or `assets/3d/juggernaut.glb` (or change `BATTLE_FEEL.debug3d.hunter` / `.foe` in
   `lib/battle3d.js`).
5. Check it: reload with `?debug3d=1`, start a fight, play a turn. `Battle3D.state()` reads `ready`; an error reads
   `error` and the fight goes back to the 2D pictures.

A quick still of any `.glb` at a frame of a clip, without the app:

```
blender --background --factory-startup --python tools/3d/preview_glb.py -- assets/3d/hunter.glb out.png attack 8
```

## How the stand-ins were made

`tools/3d/make_standins.py` builds both from primitives (no art needed), rigs them to a 12-bone humanoid, keys the
four clips and exports them:

```
blender --background --factory-startup --python tools/3d/make_standins.py -- C:\dev\awakened-battle-feel
```

Blender used: the portable 5.3.0 zip from download.blender.org, unpacked at `C:\dev\tools\blender-5.3.0-windows-x64`
(the winget installer needed admin rights).

## The three.js bundle

`lib/three/three-battle.min.js` holds only the parts of three.js r187 the prototype uses (`tools/3d/three-entry.mjs`
lists them), bundled and minified with esbuild: 638 KB, 161 KB gzipped (the full three.js module, three.module.js + three.core.js, is about 2.1 MB unminified, and GLTFLoader comes on top).
To rebuild after adding a piece to the entry file:

```
npm i --no-save three@0.187.0
npx esbuild tools/3d/three-entry.mjs --bundle --format=esm --minify --outfile=lib/three/three-battle.min.js
```
