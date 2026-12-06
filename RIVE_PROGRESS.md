# Rive progress (branch rive-rewards, off battle-feel bd289f93)

Batch 1: relic drop reveal + rank-up / division-up rigs. Batch 2 + Blender: plan only (RIVE_ROADMAP.md).

## Rive CLI publishes (Free plan until 2026-12-05 PM, then Cadet)
| # | When (PST) | Project | Why |
|---|---|---|---|
| (before this batch) | 2026-12-05 AM | eternal_juggernaut, avatar-base | Phase 2 battle rigs: 2 used |
| 1 | 2026-12-05 3:23 PM | relic_reveal | the relic reveal rig |
| 2 | 2026-12-05 3:24 PM | rank_up | the rank-up / division-up rig |
| 3 | 2026-12-05 3:58 PM | relic_reveal | the burst flash made round (the rectangle showed its bottom edge on a phone) |
| 4 | 2026-12-05 4:15 PM | eternal_juggernaut | Cadet re-export, no splash |
| 5 | 2026-12-05 4:15 PM | avatar-base | Cadet re-export, no splash |
| 6 | 2026-12-05 4:15 PM | relic_reveal | Cadet re-export, no splash |
| 7 | 2026-12-05 4:15 PM | rank_up | Cadet re-export, no splash |

This batch: **7 of the 15 allowed, 8 left**. This month: 9 publishes in all (2 battle-rig publishes this morning plus
these 7). The Cadet plan's own monthly allowance is not shown by the CLI (`rive whoami` gives the account only).
The Free-plan exports are not kept in the repo; git history has them (battle-feel bd289f93 for the two battle rigs).
`--verify`, `inspect`, `--screenshot` and `--commands` (frame captures) do not publish; the clips were made with them.

## Resolved: the Rive splash screen (found on the Free plan, gone on Cadet)
Every .riv published from the Free plan carried Rive's splash (artboards Watermark, NuRiveWordmark01,
NuRiveBrandmark01): each time a file loaded, the runtime first drew about 2.2 to 2.3 s of an opaque black card. This
was also the "black flash on Windows Chrome" the battle rigs had been working around. The owner moved to the Cadet plan
(2026-12-05, renews 2027-01-05) and all four rigs were re-exported at 4:15 PM PST:
- CLI: the publish no longer reports a watermark; the files carry no Watermark / NuRive artboards (each about 14 KB
  smaller). Pixel sampling over 4 s from load: relic_reveal and rank_up 0% black, the Juggernaut and the hunter 1% (their
  own dark parts).
- Removed (only there for the splash): the battle rigs' off-screen holder and the CSS that hid the rig canvas until it
  drew; firstDrawMs 6 s -> 3 s. The rig canvas now goes straight into the fighter's box, see-through until it draws.
- Kept: the warm-ups (measured: first frame about 100-150 ms sooner on every rig); the reward rigs' notBefore (it waits
  for the badge's own slam, not for the splash); the splash guard, now in both modules, which refuses a splash-marked
  file and names it in the console. A test fails if any file in assets/rive/ carries the splash.
- The files stay clean after Cadet ends (the splash is baked in at export; the runtime never checks the account). A
  re-export on the Free plan would bring it back, and the guard would refuse that file.

## Measurements on the Cadet files (390x844, DPR 3, 4x CPU throttle, median of 3; perf2.cjs)
| Rig | Canvas px | First frame cold | First frame warmed | fps playing | p95 frame |
|---|---|---|---|---|---|
| Juggernaut | 440x560 | 583 ms | 437 ms | 33 | 50 ms |
| hunter | 300x400 | 252 ms | 137 ms | 41 | 33 ms |
| relic (rare) | 585x1143 | 124 ms | 44 ms | 44 | 50 ms |
| rank-up | 780x984 | 204 ms | 49 ms | 57 | 33 ms |
In the game, floor 103: the rigs take over from the pictures 708 / 840 ms after the fight mounts (warmed), 865 / 1009 ms
(cold); the rig canvases never pass 3-4% near-black pixels. After a reward rig rests: no draws, about 0.05% CPU.

## Steady state (first second after the first frame left out; in-game canvas sizes; 390x844, 4x CPU throttle)
| Rig | Canvas px | Software-rendered lab: fps / worst frame | Same browser on this PC's GPU: fps / worst frame |
|---|---|---|---|
| Juggernaut | 477x795 | 28.8 / 66.7 ms | 60 / 16.8 ms |
| hunter | 437x769 | 23.9 / 66.7 ms | 60 / 16.8 ms |
| relic (ultra-rare) | 585x1143 | 41.6 / 66.6 ms | 60 / 16.8 ms |
| rank-up | 780x984 | 56.8 / 33.4 ms | 60 / 16.8 ms |
Cause of the lab numbers: headless Chromium's default renderer is software (SwiftShader), so the CPU paints every canvas
pixel; the rigs draw 3-4 full-size layer pictures plus the mesh canvas per frame, and the cost follows pixel count
(at 1x the battle rigs run 59 / 53 fps). Mesh complexity is not it: 3-5 mesh draws and 9-15 small buffer updates a
frame, script 16-30% of the time. On the GPU path all four hold 60. Owner (2026-12-05): go on the GPU result, build,
and check smoothness on the iPhone. (The earlier first-frame table used smaller boxes than the game's; these are the
game's.)

## Settings preview (owner only)
Settings > HELP & ABOUT > "Preview reward animations": a common, a rare and an ultra-rare relic reveal, a rank-up to the
next letter, then both division screens, each after the one before is dismissed. Grants nothing (no souls, no seen
marks, no feed or guild rows, no review ask), touches no queue. Same owner/mod gate as the other preview rows.

## Daily tap-reward action (vows are gone)
The STRIKE on the Hunts tab (_rhStrikeOne / _hxStrike): a boss whose Apple Health number is met is struck, its XP rises
off the row and fills the day's 100.

## Where drops appear (all first rare+ relics funnel through openCardRevealModal -> #reveal-overlay)
1. Solo boss kills: rollBossDrop -> hunt results relic row (W980) + reveal overlay for a first rare/ultra/mythic
2. Co-op hunts and raids: rollBossDrop(source 'coop') -> co-op results tally + reveal overlay
3. Worldgate bounty relic: _wgGrantDrop -> reveal overlay (any rarity, first copy)
4. Co-op Gates loot: _ctGrantRelic -> reveal overlay (any rarity, first copy; helm too)
5. Ascent floor relics (earned): reveal overlay
6. QA forceDrop (owner tools)
Not drops: relic shop purchase (no reveal by design), shadow arise (own cinematic), card backgrounds.
Commons and duplicates on the hunt results screen are a text line only (no reveal), so they get no rig.

## Status
- [x] rigs built (tools/rive/build_reward_rigs.py), verified 0 errors / 0 warnings, published (2)
- [x] runtime module (lib/rewardRive.js) + hooks (reveal overlay, rank-up screen, division screen, warm-up at queue time)
- [x] splash guard (refuses a Free-plan file; the Cadet files pass and both rigs play)
- [x] canvas clipped to the screen + relic dpr 1.5 (relic fps at 4x throttle 25-33 -> 48-54)
- [x] tests: tests/e2e/reward-rive.spec.ts (9 pass), battle-feel splash-guard test added
- [x] clips (CLI frame captures, no publish), fps + idle measurements
- [x] Cadet republish (4), splash workarounds removed, re-measured
- [x] battle + reward suites (36 pass, 1 skipped as before; reward now 10 with the Settings preview test)
- [x] smoke 400 pass, 1 fail = W1428 (floor-103 balance sim, 0.06 vs <= 0.05), fails the same on untouched battle-feel bd289f93
- [ ] roadmap (RIVE_ROADMAP.md), RIVE_ASSET_GUIDE.md section, local commit
