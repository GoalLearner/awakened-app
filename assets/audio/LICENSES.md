# assets/audio — music + SFX licenses

Every file that ships in this folder MUST have an entry here (repo policy: no file
without a license line). Cues without a generated file fall back to procedural Web
Audio synthesis (nothing to license).

## Music

| Slot file | Status | License line |
|---|---|---|
| `battle_loop.m4a` (+`.mp3` twin) | SHIPPING (48s gapless loop, 0.75MB) | battle_loop — Suno (paid plan) generation, commercial license, 2026-06-11 |
| `boss_loop.m4a` (+`.mp3` twin) | SHIPPING (48s gapless loop, 0.76MB) | boss_loop — Suno (paid plan) generation, commercial license, 2026-06-11 |
| `arena_menu.m4a` (+`.mp3` twin) | SHIPPING (60s gapless lofi loop, 0.94MB) | arena_menu — Suno (paid plan) generation, commercial license, 2026-06-11 |
| `victory_sting.m4a` (+`.mp3` twin) | SHIPPING (6s sting, candidate A; B archived) | victory_sting — Suno (paid plan) generation, commercial license, 2026-06-11 |
| `defeat_sting.m4a` (+`.mp3` twin) | SHIPPING (4s sting, cut at the bell ~4.3–8.3s) | defeat_sting — Suno (paid plan) generation, commercial license, 2026-06-11 |

## Ascent music (W1430, 2026-12-03; lazy: each fight decodes its own, never the Arena at open)

| Slot file | Status | License line |
|---|---|---|
| `first_awakened_phase2.m4a` (+`.mp3` twin) | SHIPPING (floor 100 part 2, after the unbind; Suno "The First Awakened - Unbound") | first_awakened_phase2 — Suno (paid plan) generation, commercial license, 2026-12-03 |
| `f101_loop.m4a` (+`.mp3` twin) | SHIPPING (floor 101, the Two Claimants; Suno "The Two Claimants") | f101_loop — Suno (paid plan) generation, commercial license, 2026-12-03 |
| `f102_loop.m4a` (+`.mp3` twin) | SHIPPING (floor 102, King Black Dragon; Suno "King Black Dragon") | f102_loop — Suno (paid plan) generation, commercial license, 2026-12-03 |
| `f103_loop_1.m4a` (+`.mp3` twin) | SHIPPING (floor 103, form 1 (Dormant), -14 LUFS; Suno "Eternal Juggernaut I - The Seals, 35-83 s") | f103_loop_1 — Suno (paid plan) generation, commercial license, 2026-12-03 |
| `f103_loop_2.m4a` (+`.mp3` twin) | SHIPPING (floor 103, form 2 (Awakened), -12.5 LUFS; Suno "Eternal Juggernaut I - The Seals, 129-177 s") | f103_loop_2 — Suno (paid plan) generation, commercial license, 2026-12-03 |
| `f103_loop_3.m4a` (+`.mp3` twin) | SHIPPING (floor 103, form 3 (Berserker), -12 LUFS; Suno "Eternal Juggernaut II - Unchained, 35-83 s") | f103_loop_3 — Suno (paid plan) generation, commercial license, 2026-12-03 |
| `f103_loop_4.m4a` (+`.mp3` twin) | SHIPPING (floor 103, form 4 (Ultimate Evolution), -11 LUFS; Suno "Eternal Juggernaut II - Unchained, 104-152 s") | f103_loop_4 — Suno (paid plan) generation, commercial license, 2026-12-03 |
| `boss_loop_d.m4a` (+`.mp3` twin) | SHIPPING (bosses 30 and 40; Suno "Ascent Boss - Revenant") | boss_loop_d — Suno (paid plan) generation, commercial license, 2026-12-03 |
| `boss_loop_c.m4a` (+`.mp3` twin) | SHIPPING (bosses 50 and 60; Suno "Ascent Boss - Reaver") | boss_loop_c — Suno (paid plan) generation, commercial license, 2026-12-03 |
| `boss_loop_b.m4a` (+`.mp3` twin) | SHIPPING (bosses 70 and 80; Suno "Ascent Boss - Tyrant") | boss_loop_b — Suno (paid plan) generation, commercial license, 2026-12-03 |
| `boss_loop_a.m4a` (+`.mp3` twin) | SHIPPING (boss 90; Suno "Ascent Boss - Harbinger") | boss_loop_a — Suno (paid plan) generation, commercial license, 2026-12-03 |
| `battle_loop_d.m4a` (+`.mp3` twin) | SHIPPING (floors 21-40; Suno "Ascent Battle - The Climb") | battle_loop_d — Suno (paid plan) generation, commercial license, 2026-12-03 |
| `battle_loop_b.m4a` (+`.mp3` twin) | SHIPPING (floors 41-80; Suno "Ascent Battle - The Storm") | battle_loop_b — Suno (paid plan) generation, commercial license, 2026-12-03 |
| `battle_loop_s.m4a` (+`.mp3` twin) | SHIPPING (floors 81-99; Suno "Ascent Battle - The Peaks") | battle_loop_s — Suno (paid plan) generation, commercial license, 2026-12-03 |
| `beyond_loop.m4a` (+`.mp3` twin) | SHIPPING (the tower once floor 100 is beaten, -14 LUFS; Suno "Beyond the Summit") | beyond_loop — Suno (paid plan) generation, commercial license, 2026-12-03 |
| `hall_loop.m4a` (+`.mp3` twin) | SHIPPING (the Hall of the Awakened, -14 LUFS; Suno "Hall of the Awakened") | hall_loop — Suno (paid plan) generation, commercial license, 2026-12-03 |
| `boss_victory_sting.m4a` (+`.mp3` twin) | SHIPPING (a boss win (bosses 10-90, 101-103), precached; Suno "Ascent Victory") | boss_victory_sting — Suno (paid plan) generation, commercial license, 2026-12-03 |
| `boss_defeat_sting.m4a` (+`.mp3` twin) | SHIPPING (a boss loss, precached; Suno "Ascent Defeat") | boss_defeat_sting — Suno (paid plan) generation, commercial license, 2026-12-03 |

Takes chosen (one of two per song) by measuring Suno's own player: the steadiest loudness window, length, level;
stings by a quick onset. Song ids + the runner-ups: `audio-originals/w1430-ascent/PICKS.txt` (prompts in PROMPTS.md there).
Cut with `C:/dev/awk-music/cut.py` (same recipe as process-battle-audio.js: ebur128 window, 1 s tail-to-head
crossfade, levelled to -12 LUFS unless noted, limiter 0.89, AAC 128k + mp3 twin). Loops 64 s, floor 103 48 s, stings ~6 s.
`first_awakened_loop` / `first_awakened_win` (W537, 2026-06-28, Suno) ship as `.mp3` only.

## Battle SFX (file-preferred; synth fallback when absent)

| Slot file | Status | License line |
|---|---|---|
| `sfx_lunge.m4a` (+`.mp3`) | SHIPPING | sfx_lunge — Suno (paid plan) generation, commercial license, 2026-06-11 |
| `sfx_hit_normal.m4a` (+`.mp3`) | SHIPPING | sfx_hit_normal — Suno (paid plan) generation, commercial license, 2026-06-11 |
| `sfx_hit_crit.m4a` (+`.mp3`) | SHIPPING | sfx_hit_crit — Suno (paid plan) generation, commercial license, 2026-06-11 |
| `sfx_miss_dodge.m4a` (+`.mp3`) | SHIPPING | sfx_miss_dodge — Suno (paid plan) generation, commercial license, 2026-06-11 |
| `sfx_hp_drain.m4a` (+`.mp3`) | SHIPPING | sfx_hp_drain — Suno (paid plan) generation, commercial license, 2026-06-11 |
| `sfx_ko.m4a` (+`.mp3`) | SHIPPING | sfx_ko — Suno (paid plan) generation, commercial license, 2026-06-11 |
| `sfx_boss_intro.m4a` (+`.mp3`) | SHIPPING | sfx_boss_intro — Suno (paid plan) generation, commercial license, 2026-06-11 |
| `sfx_rank_up.m4a` (+`.mp3`) | SHIPPING (main screen) | sfx_rank_up — Suno (paid plan) generation, commercial license, 2026-06-11 |
| `sfx_achievement.m4a` (+`.mp3`) | SHIPPING (main screen) | sfx_achievement — Suno (paid plan) generation, commercial license, 2026-06-11 |
| `sfx_stat_up.m4a` (+`.mp3`) | SHIPPING (main screen) | sfx_stat_up — Suno (paid plan) generation, commercial license, 2026-06-11 |
| `sfx_rare_drop.m4a` (+`.mp3`) | SHIPPING (main screen) | sfx_rare_drop — Suno (paid plan) generation, commercial license, 2026-06-11 |
| `sfx_perfect_day.m4a` (+`.mp3`) | SHIPPING (main screen; candidate B — "Glorious" take — chosen by loudness consistency, A archived) | sfx_perfect_day — Suno (paid plan) generation, commercial license, 2026-06-11 |
| `sfx_hall_greeting.m4a` (+`.mp3`) | SHIPPING (once-daily first-tap greeting) | sfx_hall_greeting — Suno (paid plan) generation, commercial license, 2026-06-11 |
| `sfx_habit_check.m4a` (+`.mp3`) | SHIPPING (habit check; W303 batch, 2026-06-14) | sfx_habit_check — generated with the June SFX prompt set (Suno per the batch); license line backfilled 2026-12-03, confirm the source date |
| `sfx_heal.m4a` (+`.mp3`) | SHIPPING (W303 batch, 2026-06-14) | sfx_heal — generated with the June SFX prompt set (Suno per the batch); license line backfilled 2026-12-03, confirm the source date |
| `sfx_status_burn.m4a` (+`.mp3`) | SHIPPING (W303 batch, 2026-06-14) | sfx_status_burn — generated with the June SFX prompt set (Suno per the batch); license line backfilled 2026-12-03, confirm the source date |
| `sfx_status_stun.m4a` (+`.mp3`) | SHIPPING (W303 batch, 2026-06-14) | sfx_status_stun — generated with the June SFX prompt set (Suno per the batch); license line backfilled 2026-12-03, confirm the source date |
| `sfx_cauterize.m4a` (+`.mp3`) | SHIPPING (W303 batch, 2026-06-14) | sfx_cauterize — generated with the June SFX prompt set (Suno per the batch); license line backfilled 2026-12-03, confirm the source date |
| `sfx_hit_slice.m4a` (+`.mp3`) | SHIPPING (W302 batch, 2026-06-14) | sfx_hit_slice — generated with the June SFX prompt set (Suno per the batch); license line backfilled 2026-12-03, confirm the source date |
| `sfx_hit_burst.m4a` (+`.mp3`) | SHIPPING (W302 batch, 2026-06-14) | sfx_hit_burst — generated with the June SFX prompt set (Suno per the batch); license line backfilled 2026-12-03, confirm the source date |
| `sfx_hit_heavy.m4a` (+`.mp3`) | SHIPPING (W302 batch, 2026-06-14) | sfx_hit_heavy — generated with the June SFX prompt set (Suno per the batch); license line backfilled 2026-12-03, confirm the source date |
| `sfx_hit_magic.m4a` (+`.mp3`) | SHIPPING (W302 batch, 2026-06-14) | sfx_hit_magic — generated with the June SFX prompt set (Suno per the batch); license line backfilled 2026-12-03, confirm the source date |
| `sfx_hit_arrow.m4a` (+`.mp3`) | SHIPPING (W302 batch, 2026-06-14) | sfx_hit_arrow — generated with the June SFX prompt set (Suno per the batch); license line backfilled 2026-12-03, confirm the source date |
| `sfx_mythic_reveal.m4a` (+`.mp3`) | SHIPPING (W296 Nightfall mythic reveal, 2026-06-14) | sfx_mythic_reveal — generated with the June SFX prompt set (Suno per the batch); license line backfilled 2026-12-03, confirm the source date |
| `sfx_hit_execute.m4a` (+`.mp3`) | SHIPPING (W755, owner-generated Suno one-shot, 2026-07-22) | sfx_hit_execute — Suno (paid plan) generation, commercial license, 2026-07-22 |
| `sfx_bleed_apply.m4a` (+`.mp3`) | SHIPPING (W755, owner-generated Suno one-shot, 2026-07-22) | sfx_bleed_apply — Suno (paid plan) generation, commercial license, 2026-07-22 |
| `sfx_finisher_stop.m4a` (+`.mp3`) | SHIPPING (W755, owner-generated Suno one-shot, 2026-07-22) | sfx_finisher_stop — Suno (paid plan) generation, commercial license, 2026-07-22 |
| `sfx_heartbeat.m4a` (+`.mp3`) | SHIPPING (W755, owner-generated Suno one-shot, 2026-07-22) | sfx_heartbeat — Suno (paid plan) generation, commercial license, 2026-07-22 |
| `sfx_phase_shift.m4a` (+`.mp3`) | SHIPPING (Phase II and ENRAGED (W1431; Suno Sounds one-shot, 3.6 s, -14 LUFS)) | sfx_phase_shift — Suno (paid plan) generation, commercial license, 2026-12-03 |
| `sfx_seal_break.m4a` (+`.mp3`) | SHIPPING (each Juggernaut evolution, Eternal Form's last seal (W1431; Suno Sounds one-shot, 2.8 s, -15 LUFS)) | sfx_seal_break — Suno (paid plan) generation, commercial license, 2026-12-03 |
| `sfx_surge_full.m4a` (+`.mp3`) | SHIPPING (the Surge filling (W1431; Suno Sounds one-shot, 2.4 s, -16 LUFS)) | sfx_surge_full — Suno (paid plan) generation, commercial license, 2026-12-03 |
| `sfx_stamp.m4a` (+`.mp3`) | SHIPPING (the result stamp: BOSS SLAIN / FLOOR CLEARED / DEFEAT (W1431; Suno Sounds one-shot, 1.5 s, -14 LUFS)) | sfx_stamp — Suno (paid plan) generation, commercial license, 2026-12-03 |

Cues still procedural (no file yet): ui_tap, ui_denied, text_blip, super_effective,
not_effective, status_buff, dot_tick.
Drop `sfx_<cue>.m4a`(+`.mp3`) here, add to `_AUD.slots` + `_AUD_FILE_CUES` in app.js,
the verify gate list, and sw.js PRECACHE_ASSETS — then add the license row.

Source + processing:
- Originals (full-length Suno generations) are archived locally in `audio-originals/`
  (gitignored — same convention as `avatar-originals-rgb/`). Do not delete.
  `victory_sting_b` (the runner-up candidate) is archived there too — swap by re-running
  the trim and copying over `victory_sting.m4a`/`.mp3`.
- Loops: `scripts/process-battle-audio.js` — steadiest-loudness window (ebur128 scan),
  1s tail→head crossfade for gapless buffer looping, AAC/m4a 128k.
  - battle_loop: 199.9s source → 72–120s. boss_loop: 144.1s → 66–114s.
  - arena_menu: 199.8s source → 72–132s (60s body — menu ambience breathes slower).
- One-shots: `scripts/process-sting-audio.js` — loudness-onset (or manual start) cut,
  leading-silence strip, tail fade, limiter, AAC/m4a 128k.
  - victory: candidate A chosen over B (louder peak −10.5 vs −12.2 LUFS; ends in true
    silence inside 6s). defeat: manual cut 4.3s (the bell) after auto-onset sliced mid-phrase.
- `.mp3` twins are decode-fallbacks for iOS WKWebView (W246 chain); transcoded from the m4a.
