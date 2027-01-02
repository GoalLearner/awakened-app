// ─────────────────────────────────────────────────────────────
// INCREMENT THIS VERSION NUMBER WITH EVERY NETLIFY DEPLOYMENT
const CACHE_VERSION = 'v7.278';
// ─────────────────────────────────────────────────────────────

const CACHE_NAME = 'awakened-cache-' + CACHE_VERSION;

// Assets to pre-cache during install (app shell for offline use)
const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/styles.css',
  '/app.js',
  '/lang/lang.js',
  '/lang/es.js', '/lang/fr.js', '/lang/de.js', '/lang/ja.js', '/lang/ko.js', '/lang/pt.js', '/lang/tl.js', '/lang/it.js',
  '/lib/economy.js',
  '/lib/drops.js',
  // W1188 — the battle FX: the Lottie player, Kenney's particles, the LottieFiles effects
  '/lib/lottie_light.min.js',
  '/assets/fx/k-slash_01.png',
  '/assets/fx/k-slash_02.png',
  '/assets/fx/k-slash_03.png',
  '/assets/fx/k-slash_04.png',
  '/assets/fx/k-scratch_01.png',
  '/assets/fx/k-twirl_01.png',
  '/assets/fx/k-twirl_02.png',
  '/assets/fx/k-trace_06.png',
  '/assets/fx/k-trace_07.png',
  '/assets/fx/k-spark_01.png',
  '/assets/fx/k-spark_02.png',
  '/assets/fx/k-spark_07.png',
  '/assets/fx/k-star_06.png',
  '/assets/fx/k-star_07.png',
  '/assets/fx/k-star_08.png',
  '/assets/fx/k-star_09.png',
  '/assets/fx/k-circle_02.png',
  '/assets/fx/k-circle_03.png',
  '/assets/fx/k-magic_03.png',
  '/assets/fx/k-magic_05.png',
  '/assets/fx/k-light_02.png',
  '/assets/fx/k-fire_01.png',
  '/assets/fx/k-fire_02.png',
  '/assets/fx/k-muzzle_02.png',
  '/assets/fx/k-scorch_02.png',
  '/assets/fx/k-dirt_02.png',
  '/assets/fx/k-smoke_10.png',
  '/assets/fx/k-flare_01.png',
  '/assets/fx/lottie/poof.json',
  '/assets/fx/lottie/explosion-red-particles.json',
  '/assets/fx/lottie/red-explosion.json',
  '/assets/fx/lottie/explosion-anisimov.json',
  '/assets/fx/lottie/fire-element.json',
  '/assets/fx/lottie/thunder-element.json',
  '/assets/fx/lottie/smoke-dust.json',
  '/assets/fx/lottie/sparkles-burst.json',
  '/assets/fx/lottie/golden-glow.json',
  '/assets/fx/lottie/charge-aura.json',
  '/assets/fx/lottie/fog-smoke.json',
  // W1237 — the sword pack's sheets + Kenney smoke
  '/assets/fx/ss/sw1.webp', '/assets/fx/ss/sw2.webp', '/assets/fx/ss/heavy.webp', '/assets/fx/ss/crit.webp', '/assets/fx/ss/star.webp',
  '/assets/fx/ss/stab.webp', '/assets/fx/ss/claw.webp', '/assets/fx/ss/flurry.webp', '/assets/fx/ss/spin.webp', '/assets/fx/ss/fire.webp',
  '/assets/fx/ss/bolt.webp', '/assets/fx/ss/boltspin.webp', '/assets/fx/ss/firespin.webp',
  '/assets/fx/ss/k-boom.webp', '/assets/fx/ss/k-puff.webp', '/assets/fx/ss/k-dust.webp',
  '/sandbox.js',
  '/auth.js',
  '/simulated-leaderboard.js',
  '/manifest.json',
  // Class avatar silhouettes
  '/avatar-base.png',
  '/avatar-warrior.png',
  '/avatar-ranger.png',
  '/avatar-mage.png',
  '/avatar-assassin.png',
  '/avatar-paladin.png',
  '/avatar-merchant.png',
  '/avatar-sage.png',
  // W711 — head-and-shoulders BUST portraits for the leaderboard crest + profile
  // medallion (8 class + 10 skin). Any user's board row can show a skin bust, so all 18
  // are precached (~410KB). Full-body sprites above stay for battle/PvP/home.
  '/assets/busts/avatar-base-bust.webp',
  '/assets/busts/avatar-warrior-bust.webp',
  '/assets/busts/avatar-ranger-bust.webp',
  '/assets/busts/avatar-mage-bust.webp',
  '/assets/busts/avatar-assassin-bust.webp',
  '/assets/busts/avatar-paladin-bust.webp',
  '/assets/busts/avatar-merchant-bust.webp',
  '/assets/busts/avatar-sage-bust.webp',
  '/assets/busts/avatar-skin-stardust-bust.webp',
  '/assets/busts/avatar-skin-dawnbringer-bust.webp',
  '/assets/busts/avatar-skin-nullprotocol-bust.webp',
  '/assets/busts/avatar-skin-nullprotocol-2-bust.webp',
  '/assets/busts/avatar-skin-emberforged-bust.webp',
  '/assets/busts/avatar-skin-voidtouched-bust.webp',
  '/assets/busts/avatar-skin-frostweaver-bust.webp',
  '/assets/busts/avatar-skin-tempest-bust.webp',
  '/assets/busts/avatar-skin-verdant-bust.webp',
  '/assets/busts/avatar-skin-huntmaster-bust.webp',     // W1105 — the Rising
  '/assets/busts/avatar-skin-vanguard-bust.webp',
  '/assets/busts/avatar-skin-ascendant-bust.webp',
  '/assets/busts/avatar-skin-stridewalker-bust.webp',
  '/assets/busts/avatar-skin-unbroken-bust.webp',
  '/assets/busts/avatar-skin-oathbound-bust.webp',
  '/assets/busts/avatar-skin-thirdblade-bust.webp',
  '/assets/busts/avatar-skin-triarch-bust.webp',
  '/assets/busts/avatar-skin-gatebreaker-bust.webp',
  '/assets/busts/avatar-skin-violetqueen-bust.webp',   // W1288
  '/assets/busts/avatar-skin-empress-bust.webp',   // W1565 — the Outsiders
  '/assets/busts/avatar-skin-drowned-bust.webp',
  '/assets/busts/avatar-skin-raven-bust.webp',
  '/assets/busts/avatar-skin-dragonblood-bust.webp',
  '/assets/busts/avatar-skin-ronin-bust.webp',
  '/assets/busts/avatar-skin-phoenixmonk-bust.webp',
  '/assets/busts/avatar-skin-starjudge-bust.webp',
  '/assets/busts/avatar-skin-yule-his-bust.webp',      // the Holiday Gate (Christmas 2026)
  '/assets/busts/avatar-skin-yule-hers-bust.webp',
  '/assets/badges/boss-kills-1.webp',   // W1293 — the boss-kill ladder
  '/assets/badges/boss-kills-2.webp',
  '/assets/badges/boss-kills-3.webp',
  '/assets/badges/boss-kills-4.webp',
  '/assets/badges/boss-kills-5.webp',
  '/assets/badges/boss-kills-6.webp',
  '/assets/badges/boss-kills-7.webp',
  '/assets/badges/boss-kills-8.webp',
  '/assets/badges/boss-kills-9.webp',
  '/assets/badges/boss-kills-10.webp',
  '/assets/badges/pin-mythics.webp',   // W1312 — the Mythics pin's badge
  '/assets/badges/pin-godslayer.webp',   // W1313 — the four status pins
  '/assets/badges/pin-weekly1.webp',
  '/assets/badges/pin-anomalies.webp',
  '/assets/badges/pin-everest.webp',
  '/assets/busts/avatar-skin-bloodmoon-bust.webp',
  // Tab-bar icons (DALL-E art replacing the emoji set)
  '/assets/tab-icons/tab-status.png',
  '/assets/tab-icons/tab-habits.png',
  '/assets/tab-icons/tab-history.png',
  '/assets/tab-icons/tab-dungeon.png',
  '/assets/tab-icons/tab-items.png',
  '/assets/tab-icons/tab-social.png',
  // Stat icons (DALL-E art)
  '/assets/stat-icons/stat-str.png',
  '/assets/stat-icons/stat-vit.png',
  '/assets/stat-icons/stat-int.png',
  '/assets/stat-icons/stat-focus.png',
  '/assets/stat-icons/stat-def.png',
  '/assets/stat-icons/stat-spd.png',
  '/assets/stat-icons/stat-will.png',
  '/assets/stat-icons/stat-wlt.png',
  // Habit icons (DALL-E art) — full curated coverage
  '/assets/habit-icons/icon-water.webp',
  '/assets/habit-icons/icon-sleep.webp',
  '/assets/habit-icons/icon-wake.webp',
  '/assets/habit-icons/icon-walk.webp',
  '/assets/habit-icons/icon-cardio.webp',
  '/assets/habit-icons/icon-strength.webp',
  '/assets/habit-icons/icon-sunlight.webp',
  '/assets/habit-icons/icon-gratitude.webp',
  '/assets/habit-icons/icon-vitamins.webp',
  '/assets/habit-icons/icon-meditate.webp',
  '/assets/habit-icons/icon-nutrition.webp',
  '/assets/habit-icons/icon-nophone.webp',
  '/assets/habit-icons/icon-business.webp',
  '/assets/habit-icons/icon-cold.webp',
  '/assets/habit-icons/icon-connection.webp',
  '/assets/habit-icons/icon-finance.webp',
  '/assets/habit-icons/icon-grounding.webp',
  '/assets/habit-icons/icon-journal.webp',
  '/assets/habit-icons/icon-learning.webp',
  '/assets/habit-icons/icon-mobility.webp',
  '/assets/habit-icons/icon-noalcohol.webp',
  '/assets/habit-icons/icon-nocaffeine.webp',
  '/assets/habit-icons/icon-nodoomscroll.webp',
  '/assets/habit-icons/icon-noscreen-bed.webp',
  '/assets/habit-icons/icon-nosugar.webp',
  '/assets/habit-icons/icon-protein.webp',
  '/assets/habit-icons/icon-read.webp',
  '/assets/habit-icons/icon-target.webp',
  '/assets/habit-icons/icon-tidy.webp',
  '/assets/habit-icons/icon-sprint.webp',
  '/assets/habit-icons/icon-nosocial.webp',
  '/assets/habit-icons/icon-priority.webp',
  '/assets/habit-icons/icon-plan-tomorrow.webp',
  '/assets/habit-icons/icon-screen-cap.webp',
  '/assets/habit-icons/icon-podcast.webp',
  '/assets/habit-icons/icon-pray.webp',
  '/assets/habit-icons/icon-visualize.webp',
  // Vertical Jump Program movement icons (W578)
  '/assets/habit-icons/icon-maxjump.webp',
  '/assets/habit-icons/icon-depthjump.webp',
  '/assets/habit-icons/icon-broadjump.webp',
  '/assets/habit-icons/icon-bandjump.webp',
  '/assets/habit-icons/icon-weightedjump.webp',
  // Pack/path entry icons (Add Habits library headers)
  '/assets/habit-icons/icon-pack-morning.webp',
  '/assets/habit-icons/icon-pack-lockedin.webp',
  '/assets/habit-icons/icon-pack-custom.webp',
  // Class emblem icons
  '/assets/habit-icons/icon-class-civilian.webp',
  '/assets/habit-icons/icon-class-warrior.webp',
  '/assets/habit-icons/icon-class-ranger.webp',
  '/assets/habit-icons/icon-class-mage.webp',
  '/assets/habit-icons/icon-class-assassin.webp',
  '/assets/habit-icons/icon-class-paladin.webp',
  '/assets/habit-icons/icon-class-merchant.webp',
  '/assets/habit-icons/icon-class-sage.webp',
  // Streak/flame icon — replaces 🔥 emoji system-wide in live UI
  '/assets/habit-icons/icon-streak.webp',
  // XP/lightning icon — replaces ⚡ emoji system-wide in live UI
  '/assets/habit-icons/icon-xp.webp',
  // Souls currency icon (v2.0.1) — replaces 💀 placeholder in the
  // header souls badge. Also shown in #souls-info-modal header.
  // Lives under assets/icons/ (new folder for general-purpose UI
  // iconography, distinct from habit-icons / tab-icons / etc).
  '/assets/icons/souls-icon.png',
  // v3 Phase 1z.282 — The First Awakened coach pictures (W1645: two)
  // (idle: hands folded, speaking: arms open).
  // Loaded by the coachmark engine + Field Manual cover/index views.
  '/assets/coach/first-awakened-idle.png',
  '/assets/coach/first-awakened-speaking.png',
  // W244/W248 — battle + menu music (gapless AAC loops processed by
  // scripts/process-battle-audio.js), stings + battle SFX one-shots
  // (scripts/process-sting-audio.js). mp3 twins = iOS decode fallback.
  // Licenses: assets/audio/LICENSES.md.
  // W1605 — the redesign's metal, stone and gems
  '/assets/forge/big.webp',
  '/assets/forge/mk-rest.webp',
  '/assets/forge/mk-walk.webp',
  '/assets/forge/mk-climb.webp',
  '/assets/forge/mk-goal.webp',
  '/assets/forge/feed-icons.webp',
  '/assets/forge/title-icons.webp',
  '/assets/forge/ult-icons.webp',
  '/assets/forge/title-goat.webp',
  '/assets/forge/crest-a.webp',
  '/assets/forge/crest-b.webp',
  '/assets/forge/crest-c.webp',
  '/assets/forge/crest-d.webp',
  '/assets/forge/crest-e.webp',
  '/assets/forge/crest-s.webp',
  '/assets/forge/crest-sp.webp',
  '/assets/forge/frame-bronze.webp',
  '/assets/forge/frame-gold.webp',
  '/assets/forge/raid-god.webp',
  '/assets/forge/rank-crown.webp','/assets/forge/rank-xtal.webp','/assets/forge/soul-altar.webp','/assets/forge/soul-stall.webp','/assets/forge/set-icons.webp','/assets/forge/tb-seal.webp','/assets/forge/tb-lantern.webp','/assets/forge/tb-quill.webp','/assets/forge/bt-exe.webp', '/assets/forge/skull.webp','/assets/forge/bt-icons.webp',
  '/assets/forge/frame-iron.webp',
  '/assets/forge/frame-silver.webp',
  '/assets/forge/frame-you.webp',
  '/assets/forge/gate.webp',
  '/assets/forge/gem-b.webp',
  '/assets/forge/gem-g.webp',
  '/assets/forge/gem-r.webp',
  '/assets/forge/holiday.webp',
  '/assets/forge/sc-rest.webp',
  '/assets/forge/sc-walk.webp',
  '/assets/forge/sc-near.webp',
  '/assets/forge/sc-won.webp',
  '/assets/forge/sc-last.webp',
  '/assets/forge/sc-away.webp',
  '/assets/forge/land-flights.webp',
  '/assets/forge/land-kcal.webp',
  '/assets/forge/land-sleep.webp',
  '/assets/forge/land-steps.webp',
  '/assets/forge/ledge.webp',
  '/assets/forge/lips.webp',
  '/assets/forge/long.webp',
  '/assets/forge/ob-gate.webp',
  '/assets/splash/hunter.webp',
  '/assets/splash/eyes.webp',
  '/assets/splash/flames.webp',
  '/assets/splash/gold.webp',
  '/assets/splash/name.webp',
  '/assets/forge/ob-hall.webp',
  '/assets/forge/ob-loot.webp',
  '/assets/forge/ob-maw.webp',
  '/assets/forge/ob-rank.webp',
  '/assets/forge/ob-road.webp',
  '/assets/forge/ob-tower.webp',
  '/assets/forge/ob-wolf.webp',
  '/assets/forge/plaque.webp',
  '/assets/forge/plate.webp',
  '/assets/forge/raid.webp','/assets/forge/wg-ashen.webp','/assets/forge/wg-hollow.webp','/assets/forge/wg-pale.webp','/assets/forge/wg-grave.webp','/assets/forge/wg-leviathan.webp','/assets/forge/wg-thornwood.webp','/assets/forge/wg-cinder.webp','/assets/forge/wg-abbot.webp','/assets/forge/flame.webp','/assets/forge/asc-hall.webp','/assets/forge/asc-fire.webp','/assets/forge/mx-vs.webp','/assets/forge/mx-str.webp','/assets/forge/mx-def.webp','/assets/forge/mx-spd.webp',
  '/assets/forge/red.webp',
  '/assets/forge/ring-dull.webp',
  '/assets/forge/ring-gold.webp',
  '/assets/forge/road.webp',
  '/assets/forge/tab.webp',
  '/assets/forge/tower.webp',
  // W249 — battle tier backgrounds (webp ≤252KB each, 1.16MB total)
  '/assets/backgrounds/bg_e.webp',
  '/assets/backgrounds/bg_d.webp',
  '/assets/backgrounds/bg_c.webp',
  '/assets/backgrounds/bg_b.webp',
  '/assets/backgrounds/bg_a.webp',
  '/assets/backgrounds/bg_s.webp',
  // W945 — Add Habits pack cards
  '/assets/backgrounds/pack-morning-road.webp',
  '/assets/backgrounds/pack-lockedin-tower.webp',
  // W705 — leaderboard painted strips (21KB total; offline boards keep their art)
  '/assets/backgrounds/lb-row-basic.webp',
  '/assets/backgrounds/lb-hero.webp',
  // W706 + W714 — the 19 member card backgrounds (offline rows/cards keep their
  // chosen art). Keep in sync with CARD_BG_CATALOG.
  '/assets/backgrounds/lb-bg-100k.webp',
  '/assets/backgrounds/lb-bg-yuletide.webp',   // the Holiday Gate
  '/assets/backgrounds/lb-row-yuletide.webp',  // W1508 — its board-row cut
  '/assets/backgrounds/lb-row-100k.webp',  // W1510 — every background's board-row cut
  '/assets/backgrounds/lb-row-agate.webp',
  '/assets/backgrounds/lb-row-allmega.webp',
  '/assets/backgrounds/lb-row-arena.webp',
  '/assets/backgrounds/lb-row-bgate.webp',
  '/assets/backgrounds/lb-row-boss500.webp',
  '/assets/backgrounds/lb-row-cgate.webp',
  '/assets/backgrounds/lb-row-collog.webp',
  '/assets/backgrounds/lb-row-dgate.webp',
  '/assets/backgrounds/lb-row-egate.webp',
  '/assets/backgrounds/lb-row-floor100.webp',
  '/assets/backgrounds/lb-row-founder.webp',
  '/assets/backgrounds/lb-row-gatewarden.webp',
  '/assets/backgrounds/lb-row-god.webp',
  '/assets/backgrounds/lb-row-mega.webp',
  '/assets/backgrounds/lb-row-sgate.webp',
  '/assets/backgrounds/lb-row-splus.webp',
  '/assets/backgrounds/lb-row-srank.webp',
  '/assets/backgrounds/lb-row-streak30.webp',
  '/assets/backgrounds/lb-row-streak365.webp',
  '/assets/backgrounds/lb-bg-floor100.webp',
  '/assets/backgrounds/lb-bg-srank.webp',
  '/assets/backgrounds/lb-bg-splus.webp',
  '/assets/backgrounds/lb-bg-boss500.webp',
  '/assets/backgrounds/lb-bg-arena.webp',
  '/assets/backgrounds/lb-bg-mega.webp',
  '/assets/backgrounds/lb-bg-streak365.webp',
  '/assets/backgrounds/lb-bg-god.webp',
  '/assets/backgrounds/lb-bg-founder.webp',
  // W714 — six rank-Gate borders + three completion trophies.
  '/assets/backgrounds/lb-bg-egate.webp',
  '/assets/backgrounds/lb-bg-dgate.webp',
  '/assets/backgrounds/lb-bg-cgate.webp',
  '/assets/backgrounds/lb-bg-bgate.webp',
  '/assets/backgrounds/lb-bg-agate.webp',
  '/assets/backgrounds/lb-bg-sgate.webp',
  '/assets/backgrounds/lb-bg-allmega.webp',
  '/assets/backgrounds/lb-bg-collog.webp',
  '/assets/backgrounds/lb-bg-streak30.webp',
  // W1565 — floors 101-105, the drops and the earned ones, each with its row cut
  '/assets/backgrounds/lb-bg-floor101.webp', '/assets/backgrounds/lb-row-floor101.webp',
  '/assets/backgrounds/lb-bg-floor102.webp', '/assets/backgrounds/lb-row-floor102.webp',
  '/assets/backgrounds/lb-bg-floor103.webp', '/assets/backgrounds/lb-row-floor103.webp',
  '/assets/backgrounds/lb-bg-floor104.webp', '/assets/backgrounds/lb-row-floor104.webp',
  '/assets/backgrounds/lb-bg-floor105.webp', '/assets/backgrounds/lb-row-floor105.webp',
  '/assets/backgrounds/lb-bg-cherry.webp', '/assets/backgrounds/lb-row-cherry.webp',
  '/assets/backgrounds/lb-bg-bloodmoon.webp', '/assets/backgrounds/lb-row-bloodmoon.webp',
  '/assets/backgrounds/lb-bg-sunken.webp', '/assets/backgrounds/lb-row-sunken.webp',
  '/assets/backgrounds/lb-bg-army.webp', '/assets/backgrounds/lb-row-army.webp',
  '/assets/backgrounds/lb-bg-palace.webp', '/assets/backgrounds/lb-row-palace.webp',
  '/assets/backgrounds/lb-bg-dragon.webp', '/assets/backgrounds/lb-row-dragon.webp',
  '/assets/backgrounds/lb-bg-frostgate.webp', '/assets/backgrounds/lb-row-frostgate.webp',
  '/assets/audio/battle_loop.m4a',
  '/assets/audio/boss_loop.m4a',
  '/assets/audio/arena_menu.m4a',
  '/assets/audio/victory_sting.m4a',
  '/assets/audio/defeat_sting.m4a',
  '/assets/audio/boss_victory_sting.m4a',   // W1430 — boss-floor stings (the Ascent's lazy themes are not precached, like first_awakened_*)
  '/assets/audio/boss_defeat_sting.m4a',
  '/assets/audio/ascent_promote.mp3',
  '/assets/audio/ascent_apex.mp3',
  '/assets/audio/ascent_demote.mp3',
  '/assets/audio/sfx_lunge.m4a',
  '/assets/audio/sfx_hit_normal.m4a',
  '/assets/audio/sfx_hit_crit.m4a',
  '/assets/audio/sfx_hit_slice.m4a',
  '/assets/audio/sfx_hit_burst.m4a',
  '/assets/audio/sfx_hit_heavy.m4a',
  '/assets/audio/sfx_hit_magic.m4a',
  '/assets/audio/sfx_hit_arrow.m4a',
  '/assets/audio/sfx_miss_dodge.m4a',
  '/assets/audio/sfx_hp_drain.m4a',
  '/assets/audio/sfx_ko.m4a',
  '/assets/audio/sfx_boss_intro.m4a',
  '/assets/audio/sfx_rank_up.m4a',
  '/assets/audio/sfx_achievement.m4a',
  '/assets/audio/sfx_stat_up.m4a',
  '/assets/audio/sfx_rare_drop.m4a',
  '/assets/audio/sfx_perfect_day.m4a',
  '/assets/audio/sfx_hall_greeting.m4a',
  '/assets/audio/sfx_habit_check.m4a',
  '/assets/audio/sfx_heal.m4a',
  // W755 — the battle's Suno one-shots (execute / finisher-freeze / bleed / heartbeat)
  '/assets/audio/sfx_hit_execute.m4a',
  '/assets/audio/sfx_finisher_stop.m4a',
  '/assets/audio/sfx_bleed_apply.m4a',
  '/assets/audio/sfx_heartbeat.m4a',
  '/assets/audio/sfx_status_burn.m4a',
  '/assets/audio/sfx_status_stun.m4a',
  '/assets/audio/sfx_cauterize.m4a',
  '/assets/audio/mythic_score.m4a',
  '/assets/audio/big_srank.m4a',
  '/assets/audio/big_100k.m4a',
  '/assets/audio/big_founder.m4a',
  '/assets/audio/sfx_phase_shift.m4a',   // W1431
  '/assets/audio/sfx_seal_break.m4a',
  '/assets/audio/sfx_surge_full.m4a',
  '/assets/audio/sfx_stamp.m4a',
  // W296 — mythic mega-rare hero art (the Eclipse Coronation reveal)
  '/assets/items/nightfall-blade-of-the-sovereign.webp',
  // W251 — NPC battle sprites (archetypes; boss portraits added as art lands)
  '/assets/arena/foe_aggressor.webp',
  '/assets/arena/foe_sentinel.webp',
  '/assets/arena/foe_trickster.webp',
  '/assets/arena/foe_glasscannon.webp',
  '/assets/arena/foe_juggernaut.webp',
  '/assets/arena/foe_balanced.webp',
  '/assets/arena/boss_10.webp',
  '/assets/arena/boss_20.webp',
  '/assets/arena/boss_30.webp',
  '/assets/arena/boss_40.webp',
  '/assets/arena/boss_50.webp',
  '/assets/arena/boss_60.webp',
  '/assets/arena/boss_70.webp',
  '/assets/arena/boss_80.webp',
  '/assets/arena/boss_90.webp',
  '/assets/arena/boss_101a.webp',   // W1344 — floor 101's two
  '/assets/arena/boss_101b.webp',
  '/assets/arena/boss_102.webp',   // W1348 — floor 102, the King Black Dragon
  '/assets/arena/boss_103.webp',   // W1428 — floor 103, the Eternal Juggernaut
  '/assets/arena/boss_103_2.webp',   // its Awakened, Berserker and Ultimate forms
  '/assets/arena/boss_103_3.webp',
  '/assets/arena/boss_103_4.webp',
  '/assets/arena/boss_104.webp',   // W1525 — floor 104, the Alchemist (Act I) and his two Brutes
  '/assets/arena/boss_104_hitter.webp',
  '/assets/arena/boss_104_shield.webp',
  '/assets/arena/boss_104_2.webp',   // his Venom, Many-Armed and Last Vial forms
  '/assets/arena/boss_104_3.webp',
  '/assets/arena/boss_104_4.webp',
  // PWA app-icons (rendered from app-icon-source.png by scripts/generate-app-icons.ps1)
  '/icon-192.png',
  '/icon-512.png',
  // Dungeon gates (v2.0.2 → v2.0.5). One gate per rank tier (E, D, C,
  // B, A, S). E is unlocked by default; D-S render in locked state and
  // unlock as the user climbs ranks. Future SS-tier gate added when a
  // boss populates that tier.
  '/assets/gates/gate-e-rank.webp',
  '/assets/gates/gate-d-rank.webp',
  '/assets/gates/gate-c-rank.webp',
  '/assets/gates/gate-b-rank.webp',
  '/assets/gates/gate-a-rank.webp',
  '/assets/gates/gate-s-rank.webp',
  // Boss illustrations (CARDS.md spec preview). 1254×1254 manhwa
  // portraits, used inside the new boss-card art window.
  // W1586 — the Shadow Army list's small copies
  '/assets/bosses/sh-erebus-the-shadow-sovereign.webp',
  '/assets/bosses/sh-gatewarden.webp',
  '/assets/bosses/sh-gate-e-rank.webp',
  '/assets/bosses/sh-gate-d-rank.webp',
  '/assets/bosses/sh-gate-c-rank.webp',
  '/assets/bosses/sh-gate-b-rank.webp',
  '/assets/bosses/sh-gate-a-rank.webp',
  '/assets/bosses/sh-gate-s-rank.webp',
  '/assets/bosses/sh-the-ascendant-colossus.webp',
  '/assets/bosses/sh-the-bound-kings.webp',
  '/assets/bosses/sh-the-burn-warden.webp',
  '/assets/bosses/sh-the-calorie-colossus.webp',
  '/assets/bosses/sh-the-carouser.webp',
  '/assets/bosses/sh-the-chained-ascendants.webp',
  '/assets/bosses/sh-the-chimney-warden.webp',
  '/assets/bosses/sh-the-cloven-titan.webp',
  '/assets/bosses/sh-the-coursing-dread.webp',
  '/assets/bosses/sh-the-crossroads-hound.webp',
  '/assets/bosses/sh-the-dream-tyrant.webp',
  '/assets/bosses/sh-the-ember-glutton.webp',
  '/assets/bosses/sh-the-footsore-herald.webp',
  '/assets/bosses/sh-the-forge-of-ten-thousand-days.webp',
  '/assets/bosses/sh-the-furnace-hydra.webp',
  '/assets/bosses/sh-the-furnace-knight.webp',
  '/assets/bosses/sh-the-gaunt-wardens.webp',
  '/assets/bosses/sh-the-glass-strider.webp',
  '/assets/bosses/sh-the-gray-pilgrim.webp',
  '/assets/bosses/sh-the-grinning-god.webp',
  '/assets/bosses/sh-the-halved-seraph.webp',
  '/assets/bosses/sh-the-hollow-monarch.webp',
  '/assets/bosses/sh-the-inferno-devourer.webp',
  '/assets/bosses/sh-the-insomniac.webp',
  '/assets/bosses/sh-the-iron-warden.webp',
  '/assets/bosses/sh-the-lullaby-wraith.webp',
  '/assets/bosses/sh-the-marathon-wraith.webp',
  '/assets/bosses/sh-the-milestone-hound.webp',
  '/assets/bosses/sh-the-moonwell-keeper.webp',
  '/assets/bosses/sh-the-myrmidon-king.webp',
  '/assets/bosses/sh-the-oracle-of-deep-hours.webp',
  '/assets/bosses/sh-the-patient-flame.webp',
  '/assets/bosses/sh-the-seven-league-stalker.webp',
  '/assets/bosses/sh-the-sevenfold-colossus.webp',
  '/assets/bosses/sh-the-seventh-night.webp',
  '/assets/bosses/sh-the-sleepless-ascent.webp',
  '/assets/bosses/sh-the-sleigh-wraith.webp',
  '/assets/bosses/sh-the-starved-sentinel.webp',
  '/assets/bosses/sh-the-steel-wolf.webp',
  '/assets/bosses/sh-the-sundered-choir.webp',
  '/assets/bosses/sh-the-sweat-imp.webp',
  '/assets/bosses/sh-the-threefold-court.webp',
  '/assets/bosses/sh-the-tideless-marcher.webp',
  '/assets/bosses/sh-the-trinity-colossus.webp',
  '/assets/bosses/sh-the-triune-sentinel.webp',
  '/assets/bosses/sh-the-twin-maw.webp',
  '/assets/bosses/sh-the-unbroken-anvil.webp',
  '/assets/bosses/sh-the-unending-road.webp',
  '/assets/bosses/sh-the-unresting-march.webp',
  '/assets/bosses/sh-the-vow-keeper.webp',
  '/assets/bosses/sh-the-ashen-courier.webp',
  '/assets/bosses/sh-the-pale-outrider.webp',
  '/assets/bosses/sh-the-horizon-eater.webp',
  '/assets/bosses/sh-the-wayfarer-knight.webp',
  '/assets/bosses/sh-the-worldspine.webp',
  '/assets/bosses/sh-the-yoked-wanderers.webp',
  '/assets/bosses/the-insomniac.webp',
  '/assets/bosses/the-carouser.webp',
  '/assets/bosses/the-sleigh-wraith.webp',    // the Holiday Gate
  '/assets/bosses/the-chimney-warden.webp',
  '/assets/bosses/the-steel-wolf.webp',
  // v3 Phase 1v — D-rank daily bosses
  '/assets/bosses/the-iron-warden.webp',
  '/assets/bosses/the-glass-strider.webp',
  '/assets/bosses/the-dream-tyrant.webp',
  // v3 Phase 1z.65 — first C-rank boss
  '/assets/bosses/the-ascendant-colossus.webp',
  // v3 Phase 1z.68 — second C-rank boss (dual-condition)
  '/assets/bosses/the-furnace-knight.webp',
  '/assets/bosses/the-sweat-imp.webp',          // W1227 — the calorie bosses
  '/assets/bosses/the-ember-glutton.webp',
  '/assets/bosses/the-burn-warden.webp',
  '/assets/bosses/the-furnace-hydra.webp',
  '/assets/bosses/the-inferno-devourer.webp',
  '/assets/bosses/the-calorie-colossus.webp',
  // v3 Phase 1z.70 — third C-rank boss (10k-steps daily)
  '/assets/bosses/the-marathon-wraith.webp',
  // v3 Phase 1z.271B/C — three B-rank bosses (verified-only,
  // 5-of-7 qualifying-days/nights inside a weekly hunt window).
  // Portraits added in 1z.271C.
  '/assets/bosses/the-forge-of-ten-thousand-days.webp',
  '/assets/bosses/the-vow-keeper.webp',
  '/assets/bosses/the-patient-flame.webp',
  // W877 — full boss-art catalog parity (the W821 relic lesson, same drift):
  // every A/S/co-op portrait + summons plate that had landed on disk since
  // the B-rank block above, plus the four v3 wave-1 portraits arriving in
  // this commit (Starved Sentinel, Worldspine, Cloven Titan, Gray Pilgrim).
  // Verified against assets/bosses/*.png — 38 files, all listed.
  '/assets/bosses/erebus-the-shadow-sovereign.webp',
  '/assets/bosses/the-cloven-titan.webp',
  '/assets/bosses/the-coursing-dread.webp',
  '/assets/bosses/the-coursing-dread-summons.webp',
  '/assets/bosses/the-gaunt-wardens.webp',
  '/assets/bosses/the-gaunt-wardens-summons.webp',
  '/assets/bosses/the-gray-pilgrim.webp',
  '/assets/bosses/the-grinning-god.webp',
  '/assets/bosses/the-grinning-god-summons.webp',
  '/assets/bosses/the-hollow-monarch.webp',
  '/assets/bosses/the-hollow-monarch-summons.webp',
  '/assets/bosses/the-myrmidon-king.webp',
  '/assets/bosses/the-myrmidon-king-summons.webp',
  // W1340 — the four half-each duos
  '/assets/bosses/the-yoked-wanderers.webp',
  '/assets/bosses/the-yoked-wanderers-summons.webp',
  '/assets/bosses/the-chained-ascendants.webp',
  '/assets/bosses/the-chained-ascendants-summons.webp',
  '/assets/bosses/the-bound-kings.webp',
  '/assets/bosses/the-bound-kings-summons.webp',
  '/assets/bosses/the-halved-seraph.webp',
  '/assets/bosses/the-halved-seraph-summons.webp',
  '/assets/bosses/the-sleepless-ascent.webp',
  '/assets/bosses/the-starved-sentinel.webp',
  '/assets/bosses/the-sundered-choir.webp',
  '/assets/bosses/the-sundered-choir-summons.webp',
  '/assets/bosses/the-threefold-court.webp',
  '/assets/bosses/the-threefold-court-summons.webp',
  '/assets/bosses/the-crossroads-hound.webp',          // W1104 — the D, B and A steps trios
  '/assets/bosses/the-crossroads-hound-summons.webp',
  '/assets/bosses/the-triune-sentinel.webp',
  '/assets/bosses/the-triune-sentinel-summons.webp',
  '/assets/bosses/the-trinity-colossus.webp',
  '/assets/bosses/the-trinity-colossus-summons.webp',
  '/assets/bosses/the-tideless-marcher.webp',
  '/assets/bosses/the-twin-maw.webp',
  '/assets/bosses/the-twin-maw-summons.webp',
  '/assets/bosses/the-unbroken-anvil.webp',
  '/assets/bosses/the-unresting-march.webp',
  '/assets/bosses/the-unresting-march-summons.webp',
  '/assets/bosses/the-worldspine.webp',
  '/assets/bosses/the-footsore-herald.webp',
  '/assets/bosses/the-milestone-hound.webp',
  '/assets/bosses/the-ashen-courier.webp',
  '/assets/bosses/the-pale-outrider.webp',
  '/assets/bosses/the-horizon-eater.webp',
  '/assets/bosses/the-wayfarer-knight.webp',
  '/assets/bosses/the-seven-league-stalker.webp',
  '/assets/bosses/the-unending-road.webp',
  '/assets/bosses/the-sevenfold-colossus.webp',
  '/assets/bosses/the-lullaby-wraith.webp',
  '/assets/bosses/the-moonwell-keeper.webp',
  '/assets/bosses/the-oracle-of-deep-hours.webp',
  '/assets/bosses/the-seventh-night.webp',
  // Item-card illustrations. Only paths that EXIST on disk are listed
  // here. (Historical note: this list used to be kept strictly in-sync
  // with disk because the old cache.addAll() rejected the entire install
  // on any 404. As of W199 the install precaches each asset
  // independently with a per-asset catch, so a stray 404 no longer fails
  // the install — but keeping the list accurate is still good hygiene.)
  // The remaining launch cards fall through to the network (404 in dev),
  // which the renderer cleanly handles by removing the <img> and showing
  // the emoji + rarity gradient placeholder. Add each card's path here
  // as its art lands on disk.
  // W821 (Train 1, C6) — 34 relic arts had shipped to disk without their
  // precache entries (the exact follow-up the app.js dropTable comment
  // predicted), so those relics rendered blank offline / on a cold cache.
  // Full catalog now precached; verified against assets/items/*.png.
  '/assets/items/aetherspire-staff.webp',
  '/assets/items/amulet-of-the-endless-stair.webp',
  '/assets/items/anvilrest-cuirass.webp',
  '/assets/items/ascent-worn-cloak.webp',
  '/assets/items/band-of-the-roadkeeper.webp',
  '/assets/items/boots_of_the_sixty_day_march.webp',
  '/assets/items/bothsight_longbow.webp',
  '/assets/items/charm-of-the-emberkeeper.webp',
  '/assets/items/coursing_houndcall.webp',
  '/assets/items/crown-of-eternal-night.webp',
  '/assets/items/crownpiercer.webp',
  '/assets/items/duskforge-the-anvils-verdict.webp',
  '/assets/items/forgewarden-gauntlets.webp',
  '/assets/items/greaves-of-the-umbral-throne.webp',
  '/assets/items/houndsfang_recurve.webp',
  '/assets/items/mantle-of-the-long-vigil.webp',
  '/assets/items/mantle-of-the-shadow-sovereign.webp',
  '/assets/items/nightcrown-of-the-climb.webp',
  '/assets/items/restplate-of-the-wanderer.webp',
  '/assets/items/signet-of-the-second-awakened.webp',
  '/assets/items/skyward-vigil-ring.webp',
  '/assets/items/striders-of-the-tideless-road.webp',
  '/assets/items/the_antiphon_striders.webp',
  '/assets/items/the_choirmasters_vestment.webp',
  '/assets/items/the_discordant_crown.webp',
  '/assets/items/the_famished_circlet.webp',
  '/assets/items/the_gaunt_mantle.webp',
  '/assets/items/the_hollow_crown.webp',
  '/assets/items/the_long_pursuit.webp',
  '/assets/items/the_monarchs_writ.webp',
  '/assets/items/the_stairwalkers_treads.webp',
  '/assets/items/the_sundered_grips.webp',
  '/assets/items/the_wardens_vigil.webp',
  '/assets/items/twin_fang_cleaver.webp',
  '/assets/items/twofold_gaze.webp',
  '/assets/items/wraithwind-bow.webp',
  '/assets/items/dream_woven_hood.webp',
  '/assets/items/sleepwalkers_cloak.webp',
  '/assets/items/pendant_of_the_wakeful.webp',
  '/assets/items/vow_ring.webp',
  '/assets/items/vessel_of_refusal.webp',
  '/assets/items/sober_kings_gloves.webp',
  '/assets/items/pack_leaders_greaves.webp',
  '/assets/items/alphas_mantle.webp',
  '/assets/items/trail_worn_boots.webp',
  // v2.1 content patch — 6 new commons (2 per boss). Art landed
  // on disk this release; PRECACHE entries activate offline + SW
  // delivery for these paths starting v5.149.
  '/assets/items/tossing_bedroll.webp',
  '/assets/items/drowsy_signet.webp',
  '/assets/items/sobriety_token.webp',
  '/assets/items/steady_steps.webp',
  '/assets/items/pups_hood.webp',
  '/assets/items/trackers_wrap.webp',
  // v3 Phase 1v.3 — D-rank drops for the three new daily bosses
  // (Iron Warden, Glass Strider, Dream Tyrant). Filenames use
  // hyphens to match the production art deliveries.
  '/assets/items/iron-grip-wraps.webp',
  '/assets/items/wardens-chain-belt.webp',
  '/assets/items/rusted-training-blade.webp',
  '/assets/items/wardens-plate.webp',
  '/assets/items/titan-oathblade.webp',
  '/assets/items/striders-laces.webp',
  '/assets/items/glassstep-band.webp',
  '/assets/items/shardwalker-wrap.webp',
  '/assets/items/glass-path-boots.webp',
  '/assets/items/horizon-step-ring.webp',
  '/assets/items/quiet-thread.webp',
  '/assets/items/moonlit-lens.webp',
  '/assets/items/hushed-night-cloak.webp',
  '/assets/items/tyrants-sleep-mask.webp',
  '/assets/items/crown-of-deep-rest.webp',
  // v3 Phase 1z.65 — C-rank Ascendant Colossus drops (5 items).
  // Art landed on disk this release; precache activates offline +
  // SW delivery so the BOSS DEFEATED modal renders real art via
  // setModalCardArt instead of the emoji+gradient fallback.
  '/assets/items/summit-treads.webp',
  '/assets/items/stairbound-greaves.webp',
  '/assets/items/upper-gate-band.webp',
  '/assets/items/keystone-pendant.webp',
  '/assets/items/crown-of-the-ascendant.webp',
  // v3 Phase 1z.68 — C-rank Furnace Knight drops (5 items).
  '/assets/items/embergrip-gauntlets.webp',
  '/assets/items/furnacewalk-legplates.webp',
  '/assets/items/cinderplate-harness.webp',
  '/assets/items/kilnforged-warblade.webp',
  '/assets/items/ashen-monarchs-cape.webp',
  // v3 Phase 1z.70 — C-rank Marathon Wraith drops (5 items).
  '/assets/items/roadworn-mantle.webp',
  '/assets/items/phantom-mile-wraps.webp',
  '/assets/items/wayfarers-signet.webp',
  '/assets/items/ten-thousand-step-blade.webp',
  '/assets/items/greaves-of-the-endless-road.webp',
  // v3 Phase 1z.271D-C — B-rank drops (15 items, 5 per boss).
  // The Forge of Ten Thousand Days
  '/assets/items/forge-blackened-handwraps.webp',
  '/assets/items/ember-anvil-circlet.webp',
  '/assets/items/coalstep-band.webp',
  '/assets/items/hammerfall-warmaul.webp',
  '/assets/items/gauntlets-of-ten-thousand-days.webp',
  // The Vow Keeper
  '/assets/items/candlekeepers-charm.webp',
  '/assets/items/nightwatchers-gloves.webp',
  '/assets/items/mantle-of-kept-hours.webp',
  '/assets/items/ring-of-the-unbroken-vow.webp',
  '/assets/items/amulet-of-the-kept-word.webp',
  // The Patient Flame
  '/assets/items/emberstep-boots.webp',
  '/assets/items/waiting-flame-signet.webp',
  '/assets/items/pilgrims-coal-wraps.webp',
  '/assets/items/boots-of-the-long-road.webp',
  '/assets/items/ember-ledger-of-the-patient-flame.webp',
  // W678/W684 — Threefold Court (trio) + Unresting March (48h duo) pools.
  '/assets/items/vestments_of_the_final_verdict.webp',
  '/assets/items/courthunters_grips.webp',
  '/assets/items/seal_of_the_threefold_court.webp',
  '/assets/items/roadwardens_harness.webp',
  '/assets/items/milestone_cowl.webp',
  '/assets/items/longroad_grips.webp',
  // W688 — The Myrmidon King raid pool (2 mythics + 6 S ultras).
  '/assets/items/sunbreaker_mantle.webp',
  '/assets/items/vigil_bow.webp',
  '/assets/items/watchkeepers_carapace.webp',
  '/assets/items/grips_of_the_third_night.webp',
  '/assets/items/striders_of_the_waking_march.webp',
  '/assets/items/circlet_of_lucid_sleep.webp',
  '/assets/items/shroud_of_the_dreaming_court.webp',
  '/assets/items/pendant_of_the_seventh_hour.webp',
  // (v2.1 equipment panel-base.png retired in v3 Phase 1d — the
  //  Hunter Build replaces the body-slot armory art with a tiled
  //  6-slot grid. Asset remains on disk for archival.)
];

// ── INSTALL: pre-cache app shell ──────────────────────────────
// v3 Phase 1x debug: skipWaiting() is now called in install. Earlier
// guidance said don't (in case the client-side update banner wanted
// to control the timing), but on iOS Capacitor WebView every IPA
// update ships a new sw.js that needs to take over immediately —
// otherwise the OLD SW from the previous IPA keeps serving stale
// /index.html from its precache and new static markup never reaches
// the user. The web auto-update path in app.js still posts SKIP_WAITING
// for redundancy; this just shortens the window during which the old
// SW can intercept fetches with stale cached responses.
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      // v3 W199 hardening (audit P1) — precache each asset INDEPENDENTLY.
      // cache.addAll() is atomic-fail: a single missing/404'd entry
      // rejects the whole install → the new SW never activates → on iOS
      // Capacitor the user is stranded on the OLD service worker (serving
      // stale markup) until a full reinstall, blocking ALL future
      // updates. Per-asset add() with a per-asset swallow keeps install
      // resilient: the critical shell (/, index.html, app.js, styles.css)
      // is near-guaranteed present, and any genuinely missing asset is
      // simply re-fetched from network at runtime. The trailing catch +
      // skipWaiting guarantees the SW always activates so updates land.
      .then(c => Promise.all(PRECACHE_ASSETS.map(url => c.add(url).catch(() => {}))))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

// ── ACTIVATE: wipe every cache that isn't the current version ─
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

// ── MESSAGE: app sends SKIP_WAITING when user taps the banner ─
self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

// ── FETCH ─────────────────────────────────────────────────────
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);

  // Only handle same-origin requests
  if (url.origin !== self.location.origin) return;

  // NOTE: /icon-192.png and /icon-512.png are now real static files in
  // the project root (generated from app-icon-source.png). The dynamic
  // OffscreenCanvas-based generator that lived here previously has been
  // removed — those static files fall through the cache-first path below.

  // ── Network-first for HTML ─────────────────────────────────
  // Always fetch the latest index.html so version bumps are picked
  // up immediately. Falls back to cache only when offline.
  // CRITICAL: res.clone() must be called SYNCHRONOUSLY (before res is
  // returned to respondWith and its body is consumed). Calling .clone()
  // inside an async .then() throws "Response body is already used".
  if (url.pathname === '/' || url.pathname.endsWith('.html')) {
    e.respondWith(
      fetch(e.request)
        .then(res => {
          if (res.ok) {
            const cacheCopy = res.clone();
            caches.open(CACHE_NAME).then(c => c.put(e.request, cacheCopy));
          }
          return res;
        })
        .catch(() => caches.match(e.request))
    );
    return;
  }

  // ── Cache-first for all other assets (CSS, JS, icons, etc.) ─
  // W784 — EXACT match first (query string INCLUDED), ignoreSearch only as the
  // OFFLINE fallback. The old order matched ignoreSearch FIRST, which meant a
  // versioned request like app.js?v=1199 was satisfied by the previously cached
  // /app.js no matter what the version said — so bumping ?v= never busted
  // anything. Only a CACHE_VERSION change refreshed assets, and that lands one
  // launch late (the outgoing worker still controls the first page load after an
  // update), which is why a fresh TestFlight build could still paint the previous
  // build's UI. Now:
  //   • new version  -> exact miss -> network -> fresh code, cached under that URL
  //   • same version -> exact hit  -> instant, no network
  //   • offline      -> network throws -> ignoreSearch finds the precached copy
  // so version bumps land immediately AND offline still works.
  e.respondWith(
    caches.match(e.request)
      .then(exact => {
        if (exact) return exact;
        return fetch(e.request)
          .then(res => {
            if (res.ok) {
              const cacheCopy = res.clone();
              caches.open(CACHE_NAME).then(c => c.put(e.request, cacheCopy));
            }
            return res;
          })
          .catch(() => caches.match(e.request, { ignoreSearch: true }));
      })
  );
});

// (Procedural icon generator removed — replaced by static PNGs at
//  /icon-192.png and /icon-512.png rendered from app-icon-source.png.)
