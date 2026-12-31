#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────
# scripts/verify-ios-public-assets.sh
#
# Fails loudly if the web assets bundled inside the generated iOS
# project (ios/App/App/public/) don't match the root release knobs.
#
# WHY THIS EXISTS
# Awakened 2.2.3 build 92 uploaded successfully to App Store Connect
# but ran 2.2.2-w15 web code on-device. Root cause: the MacBook
# archive flow ran `npx cap copy ios` against a stale `www/` snapshot,
# so the IPA shipped with the OLD JavaScript bundle wrapped in a NEW
# native shell. Xcode's Info.plist (CFBundleShortVersionString) was
# bumped to 2.2.3 / 92, but the bundled app.js was still 2.2.2-w15 —
# undetectable in TestFlight, only visible via in-app Copy Debug Info.
#
# This gate compares the four canonical release knobs between the
# root sources and the iOS public/ copy. Any mismatch → exit 1, abort
# the archive.
#
# Knobs checked:
#   - APP_VERSION         (app.js)
#   - APP_BUILD_TAG       (app.js)
#   - app.js?v=...        (index.html)
#   - styles.css?v=...    (index.html)  [added 1z.245]
#   - CACHE_VERSION       (sw.js)
#
# USAGE (MacBook, after `npx cap copy ios` / `cap sync ios`, BEFORE
# opening Xcode):
#
#   bash scripts/verify-ios-public-assets.sh
#
# Exit 0 → safe to archive. Exit 1 → STOP. Rebuild www/ and re-copy.
# Idempotent / read-only — never writes to either source tree.
# ─────────────────────────────────────────────────────────────────────

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$PROJECT_ROOT"

# ── Required files ──────────────────────────────────────────────────
# v3 Phase 1z.119 — simulated-leaderboard.js is now release-critical.
# The workout_streak leaderboard (1z.118) is client-only — if the iOS
# bundle ships a stale simulated-leaderboard.js, the modal renders
# either the empty error state or the wrong bot values. We compare its
# SHA256 to the root copy via the same per-file hash check that protects
# app.js / index.html / sw.js.
REQUIRED=(
  "app.js"
  "index.html"
  "sw.js"
  "simulated-leaderboard.js"
  "ios/App/App/public/app.js"
  "ios/App/App/public/index.html"
  "ios/App/App/public/sw.js"
  "ios/App/App/public/simulated-leaderboard.js"
)
missing=0
for f in "${REQUIRED[@]}"; do
  if [ ! -f "$f" ]; then
    echo "ERROR: required file missing: $f" >&2
    missing=1
  fi
done
if [ "$missing" -ne 0 ]; then
  echo "" >&2
  echo "  This script must run AFTER 'npx cap copy ios' (or 'cap sync ios')," >&2
  echo "  with the iOS project already generated under ios/." >&2
  echo "  Typical MacBook order:" >&2
  echo "    rm -rf www && mkdir -p www && cp <root sources> www/" >&2
  echo "    npx cap copy ios" >&2
  echo "    bash scripts/patch-ios-health-plist.sh" >&2
  echo "    bash scripts/verify-ios-public-assets.sh   # this script" >&2
  echo "    npx cap open ios" >&2
  exit 1
fi

# ── Extractors ──────────────────────────────────────────────────────
# All grep -m1 patterns are written to tolerate quoting variants.
extract_app_version() {
  grep -m1 -oE "APP_VERSION[[:space:]]*=[[:space:]]*'[^']+'" "$1" \
    | sed -E "s/.*=[[:space:]]*'([^']+)'/\1/" \
    | head -n1
}

extract_build_tag() {
  grep -m1 -oE "APP_BUILD_TAG[[:space:]]*=[[:space:]]*'[^']+'" "$1" \
    | sed -E "s/.*=[[:space:]]*'([^']+)'/\1/" \
    | head -n1
}

extract_appjs_v() {
  grep -m1 -oE 'app\.js\?v=[0-9]+' "$1" \
    | sed -E "s/.*=//" \
    | head -n1
}

extract_stylescss_v() {
  grep -m1 -oE 'styles\.css\?v=[0-9]+' "$1" \
    | sed -E "s/.*=//" \
    | head -n1
}

extract_cache_version() {
  grep -m1 -oE "CACHE_VERSION[[:space:]]*=[[:space:]]*'[^']+'" "$1" \
    | sed -E "s/.*=[[:space:]]*'([^']+)'/\1/" \
    | head -n1
}

# ── Read root values ────────────────────────────────────────────────
ROOT_VERSION="$(extract_app_version app.js)"
ROOT_BUILD_TAG="$(extract_build_tag app.js)"
ROOT_APPJS_V="$(extract_appjs_v index.html)"
ROOT_STYLES_V="$(extract_stylescss_v index.html)"
ROOT_CACHE_VERSION="$(extract_cache_version sw.js)"

# ── Read iOS public/ values ─────────────────────────────────────────
IOS_VERSION="$(extract_app_version ios/App/App/public/app.js)"
IOS_BUILD_TAG="$(extract_build_tag ios/App/App/public/app.js)"
IOS_APPJS_V="$(extract_appjs_v ios/App/App/public/index.html)"
IOS_STYLES_V="$(extract_stylescss_v ios/App/App/public/index.html)"
IOS_CACHE_VERSION="$(extract_cache_version ios/App/App/public/sw.js)"

# ── Print summary ───────────────────────────────────────────────────
echo "════════════════════════════════════════════════════════════"
echo "VERIFY iOS PUBLIC ASSETS — root vs ios/App/App/public/"
echo "════════════════════════════════════════════════════════════"
printf "%-18s  %-20s  %-20s  %s\n" "knob"            "root"                  "ios public"            "status"
printf "%-18s  %-20s  %-20s  %s\n" "------------------" "--------------------" "--------------------" "------"

fail=0
report() {
  local label="$1" rootval="$2" iosval="$3"
  local status
  if [ -z "$rootval" ] || [ -z "$iosval" ]; then
    status="MISSING"
    fail=1
  elif [ "$rootval" = "$iosval" ]; then
    status="OK"
  else
    status="MISMATCH"
    fail=1
  fi
  printf "%-18s  %-20s  %-20s  %s\n" "$label" "${rootval:-<missing>}" "${iosval:-<missing>}" "$status"
}

report "APP_VERSION"     "$ROOT_VERSION"        "$IOS_VERSION"
report "APP_BUILD_TAG"   "$ROOT_BUILD_TAG"      "$IOS_BUILD_TAG"
report "app.js?v="       "$ROOT_APPJS_V"        "$IOS_APPJS_V"
report "styles.css?v="   "$ROOT_STYLES_V"       "$IOS_STYLES_V"
report "sw.js CACHE_VER" "$ROOT_CACHE_VERSION"  "$IOS_CACHE_VERSION"

# v3 Phase 1z.119 — hash-compare simulated-leaderboard.js root vs iOS
# copy. There's no release knob inside this file to extract, so we
# fall back to SHA256. Any drift (e.g. stale lite-flow cap copy left
# the iOS bundle's sim module behind a newer root) → exit 1, blocking
# the workout_streak leaderboard regression we just fixed.
SHA_CMD=""
if command -v shasum >/dev/null 2>&1; then SHA_CMD="shasum -a 256"
elif command -v sha256sum >/dev/null 2>&1; then SHA_CMD="sha256sum"
fi
if [ -n "$SHA_CMD" ]; then
  SIM_ROOT_HASH="$($SHA_CMD simulated-leaderboard.js 2>/dev/null | awk '{print $1}')"
  SIM_IOS_HASH="$($SHA_CMD ios/App/App/public/simulated-leaderboard.js 2>/dev/null | awk '{print $1}')"
  if [ -z "$SIM_ROOT_HASH" ] || [ -z "$SIM_IOS_HASH" ]; then
    printf "%-18s  %-20s  %-20s  %s\n" "sim-leaderboard"   "<missing>" "<missing>" "MISSING"
    fail=1
  elif [ "$SIM_ROOT_HASH" = "$SIM_IOS_HASH" ]; then
    printf "%-18s  %-20s  %-20s  %s\n" "sim-leaderboard"   "${SIM_ROOT_HASH:0:12}…" "${SIM_IOS_HASH:0:12}…" "OK"
  else
    printf "%-18s  %-20s  %-20s  %s\n" "sim-leaderboard"   "${SIM_ROOT_HASH:0:12}…" "${SIM_IOS_HASH:0:12}…" "MISMATCH"
    fail=1
  fi
else
  echo "  WARN: no shasum/sha256sum — skipping simulated-leaderboard.js hash compare"
fi

echo ""

# ── Required root-bundled image assets ──────────────────────────────
# v3 Phase 1z.111 — guard against the build-93 avatar-missing class
# of bug. These assets live at the repo root (NOT under assets/),
# are referenced from app.js as bare filenames (e.g.
# `'avatar-paladin.png'`), and must land in `ios/App/App/public/`
# at the same bare-filename location after `cap copy`. The lite
# MacBook flow used to omit `cp avatar-*.png www/` and ship a
# blank Status/Profile avatar on the user's iPhone. Verify every
# required bare-filename image is present.
echo "── Required root-bundled image assets in iOS public/ ──"
REQUIRED_IMAGES=(
  "avatar-base.png"
  "avatar-warrior.png"
  "avatar-ranger.png"
  "avatar-mage.png"
  "avatar-assassin.png"
  "avatar-paladin.png"
  "avatar-merchant.png"
  "avatar-sage.png"
  "icon-192.png"
  "icon-512.png"
)
images_missing=()
for img in "${REQUIRED_IMAGES[@]}"; do
  if [ ! -f "ios/App/App/public/$img" ]; then
    images_missing+=("$img")
    fail=1
  fi
done
if [ "${#images_missing[@]}" -gt 0 ]; then
  echo "  ❌ Missing required images in ios/App/App/public/:"
  for img in "${images_missing[@]}"; do echo "      - $img"; done
else
  echo "  ✓ All ${#REQUIRED_IMAGES[@]} required root-bundled images present"
fi

# W245 — guard against the W244 music-missing class of bug. The battle
# loops ship under assets/audio/ and are fetched by the AudioDirector at
# battle entry; if prep skips them the music layer silently ships absent
# ("the music never came on"). Same per-file presence gate as the images.
echo "── Required arena NPC art in iOS public/ ──"
REQUIRED_ARENA_ART=(
  "assets/forge/big.webp"
  "assets/forge/crest-a.webp"
  "assets/forge/crest-b.webp"
  "assets/forge/crest-c.webp"
  "assets/forge/crest-d.webp"
  "assets/forge/crest-e.webp"
  "assets/forge/crest-s.webp"
  "assets/forge/crest-sp.webp"
  "assets/forge/frame-bronze.webp"
  "assets/forge/frame-gold.webp"
  "assets/forge/raid-god.webp"
  "assets/forge/rank-crown.webp"
  "assets/forge/rank-xtal.webp"
  "assets/forge/soul-altar.webp"
  "assets/forge/soul-stall.webp"
  "assets/forge/set-icons.webp"
  "assets/forge/tb-seal.webp"
  "assets/forge/tb-lantern.webp"
  "assets/forge/tb-quill.webp"
  "assets/forge/bt-exe.webp"
  "assets/forge/skull.webp"
  "assets/forge/bt-icons.webp"
  "assets/forge/frame-iron.webp"
  "assets/forge/frame-silver.webp"
  "assets/forge/frame-you.webp"
  "assets/forge/gate.webp"
  "assets/forge/gem-b.webp"
  "assets/forge/gem-g.webp"
  "assets/forge/gem-r.webp"
  "assets/forge/holiday.webp"
  "assets/forge/sc-rest.webp"
  "assets/forge/sc-walk.webp"
  "assets/forge/sc-near.webp"
  "assets/forge/sc-won.webp"
  "assets/forge/sc-last.webp"
  "assets/forge/sc-away.webp"
  "assets/forge/land-flights.webp"
  "assets/forge/land-kcal.webp"
  "assets/forge/land-sleep.webp"
  "assets/forge/land-steps.webp"
  "assets/forge/ledge.webp"
  "assets/forge/lips.webp"
  "assets/forge/long.webp"
  "assets/forge/ob-gate.webp"
  "assets/splash/hunter.webp"
  "assets/splash/eyes.webp"
  "assets/splash/flames.webp"
  "assets/splash/gold.webp"
  "assets/splash/name.webp"
  "assets/forge/ob-hall.webp"
  "assets/forge/ob-loot.webp"
  "assets/forge/ob-maw.webp"
  "assets/forge/ob-rank.webp"
  "assets/forge/ob-road.webp"
  "assets/forge/ob-tower.webp"
  "assets/forge/ob-wolf.webp"
  "assets/forge/plaque.webp"
  "assets/forge/plate.webp"
  "assets/forge/raid.webp"
  "assets/forge/wg-ashen.webp"
  "assets/forge/wg-hollow.webp"
  "assets/forge/wg-pale.webp"
  "assets/forge/wg-grave.webp"
  "assets/forge/wg-leviathan.webp"
  "assets/forge/wg-thornwood.webp"
  "assets/forge/wg-cinder.webp"
  "assets/forge/wg-abbot.webp"
  "assets/forge/asc-hall.webp"
  "assets/forge/asc-fire.webp"
  "assets/forge/mx-vs.webp"
  "assets/forge/mx-str.webp"
  "assets/forge/mx-def.webp"
  "assets/forge/mx-spd.webp"
  "assets/forge/flame.webp"
  "assets/forge/red.webp"
  "assets/forge/ring-dull.webp"
  "assets/forge/ring-gold.webp"
  "assets/forge/road.webp"
  "assets/forge/tab.webp"
  "assets/forge/tower.webp"
  "assets/forge/feed-icons.webp"
  "assets/forge/title-icons.webp"
  "assets/forge/ult-icons.webp"
  "assets/forge/title-goat.webp"
  "assets/forge/mk-rest.webp"
  "assets/forge/mk-walk.webp"
  "assets/forge/mk-climb.webp"
  "assets/forge/mk-goal.webp"
  "assets/arena/foe_aggressor.webp"
  "assets/arena/foe_sentinel.webp"
  "assets/arena/foe_trickster.webp"
  "assets/arena/foe_glasscannon.webp"
  "assets/arena/foe_juggernaut.webp"
  "assets/arena/foe_balanced.webp"
  "assets/arena/boss_10.webp"
  "assets/arena/boss_20.webp"
  "assets/arena/boss_30.webp"
  "assets/arena/boss_40.webp"
  "assets/arena/boss_50.webp"
  "assets/arena/boss_60.webp"
  "assets/arena/boss_70.webp"
  "assets/arena/boss_80.webp"
  "assets/arena/boss_90.webp"
)
art_missing=()
for art in "${REQUIRED_ARENA_ART[@]}"; do
  if [ ! -f "ios/App/App/public/$art" ]; then
    art_missing+=("$art")
  fi
done
if [ ${#art_missing[@]} -gt 0 ]; then
  for a in "${art_missing[@]}"; do echo "ERROR: required arena art missing from iOS public/: $a" >&2; done
  exit 1
fi
echo "  ✓ All ${#REQUIRED_ARENA_ART[@]} required arena art files present"

echo "── Required battle-audio assets in iOS public/ ──"
echo "── Required battle-background assets in iOS public/ ──"
REQUIRED_BG=(
  "assets/backgrounds/bg_e.webp"
  "assets/backgrounds/bg_d.webp"
  "assets/backgrounds/bg_c.webp"
  "assets/backgrounds/bg_b.webp"
  "assets/backgrounds/bg_a.webp"
  "assets/backgrounds/bg_s.webp"
)
bg_missing=()
for bg in "${REQUIRED_BG[@]}"; do
  if [ ! -f "ios/App/App/public/$bg" ]; then
    bg_missing+=("$bg")
    fail=1
  fi
done
if [ "${#bg_missing[@]}" -gt 0 ]; then
  echo "  ❌ Missing required backgrounds in ios/App/App/public/:"
  for bg in "${bg_missing[@]}"; do echo "      - $bg"; done
else
  echo "  ✓ All ${#REQUIRED_BG[@]} required background files present"
fi

REQUIRED_AUDIO=(
  "assets/audio/battle_loop.m4a"
  "assets/audio/boss_loop.m4a"
  "assets/audio/arena_menu.m4a"
  "assets/audio/big_srank.m4a"   # W1703 — the big wins
  "assets/audio/big_100k.m4a"
  "assets/audio/big_founder.m4a"
  "assets/rive/bigwin.riv"
  "assets/audio/onb_gate.m4a"   # W1662 — the onboarding's three songs
  "assets/audio/onb_wolf.m4a"
  "assets/audio/onb_tower.m4a"
  "assets/audio/victory_sting.m4a"
  "assets/audio/note_hunt.wav"   # W1679 - the notification sounds
  "assets/audio/note_drop.wav"
  "assets/audio/defeat_sting.m4a"
  "assets/audio/sfx_lunge.m4a"
  "assets/audio/sfx_hit_normal.m4a"
  "assets/audio/sfx_hit_crit.m4a"
  "assets/audio/sfx_miss_dodge.m4a"
  "assets/audio/sfx_hp_drain.m4a"
  "assets/audio/sfx_ko.m4a"
  "assets/audio/sfx_boss_intro.m4a"
  "assets/audio/sfx_rank_up.m4a"
  "assets/audio/sfx_achievement.m4a"
  "assets/audio/sfx_stat_up.m4a"
  "assets/audio/sfx_rare_drop.m4a"
  "assets/audio/sfx_perfect_day.m4a"
  "assets/audio/sfx_hall_greeting.m4a"
  "assets/audio/ascent_promote.mp3"
  "assets/audio/ascent_apex.mp3"
  "assets/audio/ascent_demote.mp3"
  "assets/audio/first_awakened_loop.mp3"
  "assets/audio/first_awakened_win.mp3"
)
audio_missing=()
for snd in "${REQUIRED_AUDIO[@]}"; do
  if [ ! -f "ios/App/App/public/$snd" ]; then
    audio_missing+=("$snd")
    fail=1
  fi
done
if [ "${#audio_missing[@]}" -gt 0 ]; then
  echo "  ❌ Missing required battle audio in ios/App/App/public/:"
  for snd in "${audio_missing[@]}"; do echo "      - $snd"; done
else
  echo "  ✓ All ${#REQUIRED_AUDIO[@]} required battle-audio files present"
fi

echo ""
if [ "$fail" -ne 0 ]; then
  echo "❌ FAIL — iOS public/ assets do NOT match root sources."
  echo ""
  echo "  Most likely cause: www/ was not rebuilt from root sources"
  echo "  before 'npx cap copy ios'. cap copy just copies www/ into"
  echo "  ios/App/App/public/ — it does NOT pull from the repo root."
  echo ""
  echo "  Fix:"
  echo "    rm -rf www && mkdir -p www"
  echo "    cp index.html app.js styles.css sw.js auth.js \\"
  echo "       simulated-leaderboard.js manifest.json www/"
  echo "    cp avatar-*.png www/                          # 8 class silhouettes"
  echo "    cp icon-192.png icon-512.png app-icon-source.png www/ 2>/dev/null || true"
  echo "    cp -R assets www/assets 2>/dev/null || true"
  echo "    npx cap copy ios"
  echo "    bash scripts/patch-ios-health-plist.sh"
  echo "    bash scripts/patch-ios-app-icon.sh"
  echo "    bash scripts/verify-ios-public-assets.sh    # re-run me"
  echo "    bash scripts/verify-ios-app-icon.sh"
  echo ""
  echo "  Or run the full prep: bash scripts/prep-local-build.sh"
  echo ""
  echo "  DO NOT ARCHIVE until this passes."
  exit 1
fi

echo "✅ PASS — iOS public/ assets match root sources."

# ── W266 — remote-freshness gate ─────────────────────────────────────
# The knob comparison above can't catch a STALE CHECKOUT (root and
# ios/public agree — both old) or a SECOND CLONE (consistent within
# itself, never updated). Both have shipped old builds before. So:
# show exactly which tree this is, and fail if origin/main is ahead.
# Deliberately building an older ref? SKIP_FRESHNESS=1 bash scripts/...
echo ""
echo "── Tree identity ──"
echo "  repo:  $(pwd)"
echo "  HEAD:  $(git log --oneline -1 2>/dev/null || echo 'not a git repo?')"
echo "  tag:   $(grep -m1 -oE "APP_BUILD_TAG[[:space:]]*=[[:space:]]*'[^']+'" app.js)"
if [ "${SKIP_FRESHNESS:-0}" != "1" ]; then
  if git fetch origin main --quiet 2>/dev/null; then
    BEHIND="$(git rev-list --count HEAD..origin/main 2>/dev/null || echo '?')"
    if [ "$BEHIND" != "0" ] && [ "$BEHIND" != "?" ]; then
      echo ""
      echo "❌ STALE CHECKOUT — this tree is $BEHIND commit(s) behind origin/main."
      echo "   You are about to archive OLD code (knobs match, but they match"
      echo "   each other, not the latest push)."
      echo "   Fix:   git checkout main && git pull origin main"
      echo "          bash scripts/prep-local-build.sh && npx cap copy ios"
      echo "          bash scripts/verify-ios-public-assets.sh"
      echo "   (Intentionally building an old ref? SKIP_FRESHNESS=1 re-run.)"
      echo ""
      echo "  DO NOT ARCHIVE."
      exit 1
    fi
    echo "  fresh: up to date with origin/main ✓"
  else
    echo "  fresh: (offline — could not check origin/main; verify HEAD above manually)"
  fi
fi
echo ""
echo "✅ Safe to archive."
