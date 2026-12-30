#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────
# scripts/prep-local-build.sh
#
# Local mirror of codemagic.yaml's prep steps so a MacBook can produce
# a TestFlight-ready Xcode archive without Codemagic. Idempotent.
#
# Replicates (in order):
#   1. Copy PWA files into www/                       (codemagic.yaml line 79)
#   2. Wipe ios/App/App/public/ before cap sync       (codemagic.yaml line 418)
#   3. cap sync ios                                   (codemagic.yaml line 433)
#   4. Bump iOS deployment target to 15.0             (codemagic.yaml line 165)
#   5. pod install                                    (inside cap sync, but
#                                                      we run again after bump)
#   6. ITSAppUsesNonExemptEncryption=false in Info.plist (line 614)
#   7. HealthKit usage descriptions + entitlement     (line 625)
#   8. Sign in with Apple entitlement                 (line 667)
#   9. Wire CODE_SIGN_ENTITLEMENTS into Xcode project (line 686)
#
# Does NOT do (you handle these in Xcode):
#   • Signing (Xcode auto-signing or manual profile)
#   • agvtool build-number bump (pass build number via $1 if you want it set;
#     otherwise just bump in Xcode → General → Identity → Build before archiving)
#   • Archive itself (Product → Archive in Xcode)
#   • Upload (Organizer → Distribute App → App Store Connect)
#
# Usage:
#   bash scripts/prep-local-build.sh                       # prep only
#   bash scripts/prep-local-build.sh 81                    # prep + set build number to 81
#   READY_HUNT_BG=0 bash scripts/prep-local-build.sh 81    # same, WITHOUT the Ready Hunt background
#                                                          # watcher (step 8d) — the escape hatch if an
#                                                          # archive ever fails on that file or its entitlement
#
# Exit nonzero on any failure. Verbose by default so a stuck step is obvious.
# ─────────────────────────────────────────────────────────────────────

set -euo pipefail

# Project root assumed = parent of this script's directory.
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$PROJECT_ROOT"

BUILD_NUMBER_ARG="${1:-}"

echo "════════════════════════════════════════════════════════════"
echo "LOCAL BUILD PREP — Awakened iOS"
echo "════════════════════════════════════════════════════════════"
echo "Project root: $PROJECT_ROOT"
echo "Build number arg: ${BUILD_NUMBER_ARG:-(not set — bump manually in Xcode)}"
echo "Git HEAD: $(git rev-parse --short HEAD 2>/dev/null || echo unknown)"
echo "Disk free: $(df -h . | tail -1 | awk '{print $4}')"
echo ""

# ── Pre-flight: unit-test gate (W487) — fail the local build on red BEFORE assembling www/ ──
echo "── Pre-flight: unit-test gate (economy math) ──"
npm run test:unit || { echo "FAIL: unit tests are red — aborting build."; exit 1; }
echo ""

# ── 1. Copy PWA files into www/ ─────────────────────────────────────
echo "── [1/9] Copy PWA files into www/ ──"
rm -rf www
mkdir -p www
# Path-less shell files — copy explicitly.
cp index.html styles.css sw.js manifest.json www/
# W487 — JS bundle DERIVED from index.html's <script src> graph (not a hand-kept list), so any
# local script (incl. path-bearing like lib/economy.js) is auto-copied with its sub-path. This
# generalizes the W480 lib/economy.js one-off — the next new JS file can never be silently omitted.
SCRIPTS=$(grep -oE '<script[^>]+src="[^"]+"' index.html | sed -E 's/.*src="([^"]+)".*/\1/' | sed -E 's/\?v=[0-9]+$//' | grep -vE '^https?:')
for js in $SCRIPTS; do
  if [ ! -f "$js" ]; then echo "FAIL: index.html references <script src=\"$js\"> but $js is missing"; exit 1; fi
  mkdir -p "www/$(dirname "$js")"
  cp "$js" "www/$js"
done
cp lang/es.js lang/fr.js lang/de.js lang/ja.js lang/ko.js lang/pt.js lang/tl.js lang/it.js www/lang/   # W1588 — lang.js loads only the hunter's own
cp avatar-*.png www/
cp icon-192.png icon-512.png www/
# W565 — splash-screen logo. index.html's .splash-logo-img references
# assets/awknd-logo.png, but the selective copy list below omitted it, so the
# splash showed a broken-image placeholder on device (TestFlight build 374).
mkdir -p www/assets
if [ -f assets/awknd-logo.png ]; then cp assets/awknd-logo.png www/assets/; fi
mkdir -p www/assets/tab-icons
for icon in tab-status tab-habits tab-stats tab-history tab-dungeon tab-items tab-social; do
  cp "assets/tab-icons/$icon.png" "www/assets/tab-icons/$icon.png"
done
mkdir -p www/assets/stat-icons
for icon in stat-str stat-vit stat-int stat-focus stat-will stat-wlt stat-def stat-spd; do
  cp "assets/stat-icons/$icon.png" "www/assets/stat-icons/$icon.png"
done
mkdir -p www/assets/habit-icons
# Mirrors codemagic.yaml line 104 — full curated coverage.
for icon in \
  icon-water icon-sleep icon-wake icon-walk icon-cardio icon-strength \
  icon-sunlight icon-gratitude icon-vitamins icon-meditate icon-nutrition \
  icon-nophone icon-business icon-cold icon-connection icon-finance \
  icon-grounding icon-journal icon-learning icon-mobility icon-noalcohol \
  icon-nocaffeine icon-nodoomscroll icon-noscreen-bed icon-nosugar \
  icon-protein icon-read icon-target icon-tidy icon-sprint icon-nosocial \
  icon-priority icon-plan-tomorrow icon-screen-cap icon-podcast icon-pray \
  icon-visualize icon-pack-morning icon-pack-lockedin icon-pack-custom \
  icon-streak icon-xp icon-class-civilian icon-class-warrior \
  icon-class-ranger icon-class-mage icon-class-assassin icon-class-paladin \
  icon-class-merchant icon-class-sage \
  icon-maxjump icon-depthjump icon-broadjump icon-bandjump icon-weightedjump; do
  src="assets/habit-icons/$icon.webp"   # W1587 — WebP; the PNG masters stay out of the app
  if [ -f "$src" ]; then
    cp "$src" "www/assets/habit-icons/$icon.webp"
  else
    echo "  WARN: $src missing (skipping)"
  fi
done
mkdir -p www/assets/gates
for gate in gate-e-rank gate-d-rank gate-c-rank gate-b-rank gate-a-rank gate-s-rank; do
  src="assets/gates/$gate.webp"
  if [ -f "$src" ]; then cp "$src" "www/assets/gates/$gate.webp"; fi
done
mkdir -p www/assets/bosses
if compgen -G "assets/bosses/*.webp" > /dev/null; then   # W1192 — WebP since 3.0.24
  cp assets/bosses/*.webp www/assets/bosses/
fi
mkdir -p www/assets/icons
for icon in souls-icon; do
  src="assets/icons/$icon.png"
  if [ -f "$src" ]; then cp "$src" "www/assets/icons/$icon.png"; fi
done
mkdir -p www/assets/forge   # W1605
cp assets/forge/*.webp www/assets/forge/
mkdir -p www/assets/splash   # W1688, the loading screen
cp assets/splash/*.webp www/assets/splash/
mkdir -p www/assets/items
if compgen -G "assets/items/*.webp" > /dev/null; then   # W1192
  cp assets/items/*.webp www/assets/items/
fi
# v3 Phase 1z.282 — The First Awakened coach character pose set.
# Five PNGs (~50-60 KB each, ~300 KB total) loaded by the coachmark
# engine and Field Manual cover/index views.
mkdir -p www/assets/coach
if compgen -G "assets/coach/*.png" > /dev/null; then
  cp assets/coach/*.png www/assets/coach/
fi
# W245 — battle music loops (W244). The AudioDirector fetches
# assets/audio/*.m4a at battle entry; if these are missing from the
# bundle the music layer silently ships absent (exactly the W244
# on-device symptom: "music never came on"). LICENSES.md stays
# repo-side only — the bundle needs just the audio files.
mkdir -p www/assets/audio
if compgen -G "assets/audio/*.m4a" > /dev/null; then
  cp assets/audio/*.m4a www/assets/audio/
fi
# W1590 — an .mp3 ships only when it has no .m4a of the same name. The W246 twins are left out (24 MB): the owner's iPhone
# read all 44 sounds it loaded as "m4a ok" (build 807, 2026-12-23), and every .m4a here is plain AAC-LC. They stay in the repo.
for f in assets/audio/*.mp3; do
  [ -f "$f" ] || continue
  if [ ! -f "${f%.mp3}.m4a" ]; then cp "$f" www/assets/audio/; fi
done
cp assets/audio/note_*.wav www/assets/audio/   # W1679 - the notification sounds (iOS plays .wav, not .m4a, there)
# W249 — battle tier backgrounds (webp, processed from Midjourney plates by
# the resolver ladder in app.js; missing tier falls back gracefully but the
# bundle should always carry all six).
# W251 — generated NPC battle sprites (foe_<archKey> covers the 90 procedural
# floors; boss_<floor> portraits drop in as they land). Missing files fall
# back to silhouettes in-app, but anything PRESENT here must ship.
# W1188 — the battle FX: Kenney particles + LottieFiles effects, and the Lottie player (loaded on demand, so it is not
# in index.html's <script> graph above and must be copied by name)
mkdir -p www/assets/fx/lottie www/lib
cp assets/fx/*.png www/assets/fx/
cp assets/fx/*.webp www/assets/fx/   # W1560 — the burning tower (Final Boss's title)
cp assets/fx/lottie/*.json www/assets/fx/lottie/
mkdir -p www/assets/fx/ss   # W1237 — the sword pack's sheets + Kenney smoke
cp assets/fx/ss/*.webp www/assets/fx/ss/
cp lib/lottie_light.min.js www/lib/
# Battle feel (Phase 2): the Rive runtime + its wasm (loaded on demand, like Lottie) and the rigs with their manifest.
# The manifest must ship even when empty: the game reads it to know which rigs exist (no 404s for missing ones).
mkdir -p www/lib/rive www/assets/rive
cp lib/rive/rive.js lib/rive/rive.wasm www/lib/rive/
cp assets/rive/manifest.json www/assets/rive/
if compgen -G "assets/rive/*.riv" > /dev/null; then
  cp assets/rive/*.riv www/assets/rive/
fi
# W1471/W1475 — the mythics' 3D turns (Items tab tiles + the preview). Built by URL in app.js (_relic3dHtml), so nothing
# in index.html names them: they must be copied here or the tiles draw an empty picture (builds 751-752 shipped without).
mkdir -p www/assets/relics3d
cp assets/relics3d/*.webp www/assets/relics3d/
# Battle feel (Phase 4): the DEBUG_3D_BATTLE prototype (three.js + two stand-in models, about 870 KB) stays out of the
# bundle unless asked for: BF_SHIP_3D=1 bash scripts/prep-local-build.sh
if [ "${BF_SHIP_3D:-0}" = "1" ]; then
  mkdir -p www/lib/three www/assets/3d
  cp lib/three/three-battle.min.js www/lib/three/
  cp assets/3d/*.glb www/assets/3d/
fi
mkdir -p www/assets/arena
if compgen -G "assets/arena/*.webp" > /dev/null; then
  cp assets/arena/*.webp www/assets/arena/
fi
mkdir -p www/assets/backgrounds
if compgen -G "assets/backgrounds/*.webp" > /dev/null; then
  cp assets/backgrounds/*.webp www/assets/backgrounds/
fi
# W717 — bust-portrait avatars (webp, W711). The leaderboard crest + profile
# medallion resolve assets/busts/<name>-bust.webp via JS string concat, so the
# missing-asset gate below (HTML/CSS scanner) can't see the reference — build 428
# shipped with this dir omitted and every crest/medallion rendered blank. Ship all
# 18 or the boards go faceless.
mkdir -p www/assets/busts
if compgen -G "assets/busts/*.webp" > /dev/null; then
  cp assets/busts/*.webp www/assets/busts/
fi
# W1297 — the boss-kill ladder's ten emblems (W1293). Like the busts, app.js builds the path by string concat
# ('assets/badges/boss-kills-' + n + '.webp'), so the HTML/CSS/JS scan below never saw it: build 678 shipped
# without this dir and every boss-kill badge showed a broken-image "?" on the board.
mkdir -p www/assets/badges
if compgen -G "assets/badges/*.webp" > /dev/null; then
  cp assets/badges/*.webp www/assets/badges/
fi
echo "  www/ assembled."
echo ""

# W565 — missing-asset gate. The selective copy list above is easy to forget
# when a new image lands (exactly how the splash logo shipped broken in build
# 374). Fail the build if any assets/* path referenced by the bundled HTML/CSS/
# JS is absent from www/ — so it's caught here, not on a device.
echo "── Asset-reference check ──"
ASSET_FAIL=0
# W1297 — sw.js too: its precache list names every asset by full path, including the ones app.js builds by concat
# (the busts, the boss-kill emblems), so a forgotten copy line now fails here instead of on a phone.
for ref in $(grep -ohrE "assets/[A-Za-z0-9_./-]+\.(png|jpe?g|webp|svg|m4a|mp3|gif)" www/index.html www/styles.css www/app.js www/sw.js 2>/dev/null | sort -u); do
  if [ ! -f "www/$ref" ]; then echo "  ERROR: referenced asset missing from www/: $ref"; ASSET_FAIL=1; fi
done
if [ "$ASSET_FAIL" = "1" ]; then echo "  Add the missing file(s) to the copy list in this script, then rebuild."; exit 1; fi
echo "  OK — every referenced asset is bundled."
echo ""

# Verify version knobs are in www/ (sanity check)
echo "── Version knob sanity ──"
WWW_BUILD_TAG=$(grep -oE "APP_BUILD_TAG\s*=\s*'[^']+'" www/app.js | head -1 || true)
WWW_APPJS_V=$(grep -oE "app\.js\?v=[0-9]+" www/index.html | head -1 || true)
WWW_SW_CV=$(grep -oE "CACHE_VERSION\s*=\s*'[^']+'" www/sw.js | head -1 || true)
echo "  www/app.js  $WWW_BUILD_TAG"
echo "  www/index.html  $WWW_APPJS_V"
echo "  www/sw.js  $WWW_SW_CV"
if [ -z "$WWW_BUILD_TAG" ]; then
  echo "  FAIL: APP_BUILD_TAG missing from www/app.js"
  exit 1
fi
# W480 — hard gate: index.html references lib/economy.js, and app.js delegates ALL
# stat-level / XP math to AwakenedEconomy (defined ONLY in that file). If it's missing
# from www/, the device build bricks combat (POWER 0 + dead FIGHT). Fail the build LOUD
# rather than ship it again.
if [ ! -f www/lib/economy.js ]; then
  echo "  FAIL: www/lib/economy.js is MISSING — index.html references it; build would brick the Ascent. Aborting."
  exit 1
fi
if ! grep -q "AwakenedEconomy" www/lib/economy.js; then
  echo "  FAIL: www/lib/economy.js present but missing the AwakenedEconomy export. Aborting."
  exit 1
fi
# W992 — same gate for lib/drops.js (AwakenedDrops): every boss kill rolls through it.
if [ ! -f www/lib/drops.js ] || ! grep -q "AwakenedDrops" www/lib/drops.js; then
  echo "  FAIL: www/lib/drops.js is MISSING or lacks the AwakenedDrops export — index.html references it; no relic could drop. Aborting."
  exit 1
fi
echo "  www/lib/economy.js  OK"
echo ""

# ── 2. Wipe ios/App/App/public/ before sync ─────────────────────────
echo "── [2/9] Force-clean ios/App/App/public/ ──"
if [ -d ios/App/App/public ]; then
  rm -rf ios/App/App/public/*
  echo "  ios/App/App/public/* wiped."
else
  echo "  ios/App/App/public/ does not exist yet — cap sync will create it"
fi
echo ""

# ── 3. cap sync ios ──────────────────────────────────────────────────
echo "── [3/9] npx cap sync ios ──"
if [ ! -d node_modules ]; then
  echo "  node_modules missing — running npm install first (may take 2–4 min)"
  npm install
fi
npx cap sync ios
echo ""

# ── 4. Bump iOS deployment target to 15.0 ───────────────────────────
# W814 — Apple ITMS-90068 on build 474: "Starting in Spring 2027, all iOS
# apps must have a MinimumOSVersion of 15.0 or later." The app's
# MinimumOSVersion derives from the App target's IPHONEOS_DEPLOYMENT_TARGET,
# which this step previously pinned to 14.0 (and the pbxproj sed only
# rewrote 13.0 → it could never LIFT an existing 14.0). Now: match ANY
# current value and force 15.0. iOS 15 runs on every device iOS 14 did
# except iPhone 6/6+ (which topped out at 12) — no real user is lost.
echo "── [4/9] Bump iOS deployment target to 15.0 ──"
if [ -f ios/App/Podfile ]; then
  sed -i.bak "s/platform :ios, '[0-9.]*'/platform :ios, '15.0'/" ios/App/Podfile
  rm -f ios/App/Podfile.bak
  echo "  Podfile: $(grep "platform :ios" ios/App/Podfile)"
  # W1079 — the POD targets too. `platform :ios` only sets the Pods project's default; every
  # pod keeps the deployment target its podspec declares (13.0 for Capacitor and RevenueCat,
  # 14.0 for Apple Sign In), and Capacitor's own post_install hook lifts them only to 13.0.
  # Xcode with the iOS 27 SDK refuses anything below 15.0 ("the range of supported
  # deployment target versions is 15.0 to 27.1.x", build 592, 2026-10-22: 15 errors, one per
  # pod). Inserted once (marker W1079) inside the Podfile's existing post_install block, so
  # `pod install` in step 5 writes 15.0 into every pod target.
  if ! grep -q "W1079" ios/App/Podfile; then
    PODS_15_SNIPPET="ios/App/.w1079-pods-15.rb"
    cat > "$PODS_15_SNIPPET" <<'RUBY'
  # W1079 — every pod target at the app's floor (the iOS 27 SDK refuses lower).
  installer.pods_project.targets.each do |t|
    t.build_configurations.each do |c|
      c.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '15.0' if c.build_settings['IPHONEOS_DEPLOYMENT_TARGET'].to_f < 15.0
    end
  end
RUBY
    if grep -q "post_install do |installer|" ios/App/Podfile; then
      sed -i '' "/post_install do |installer|/r $PODS_15_SNIPPET" ios/App/Podfile
    else
      { echo ""; echo "post_install do |installer|"; cat "$PODS_15_SNIPPET"; echo "end"; } >> ios/App/Podfile
    fi
    rm -f "$PODS_15_SNIPPET"
  fi
  echo "  Podfile: pod targets lifted to 15.0 ($(grep -c "W1079" ios/App/Podfile) marker)"
fi
if [ -f ios/App/App.xcodeproj/project.pbxproj ]; then
  # sed in-place differs between BSD (macOS) and GNU. BSD requires ''
  # after -i. We're macOS-only, so:
  sed -E -i '' "s/IPHONEOS_DEPLOYMENT_TARGET = [0-9.]+/IPHONEOS_DEPLOYMENT_TARGET = 15.0/g" ios/App/App.xcodeproj/project.pbxproj
  echo "  project.pbxproj: $(grep -c "IPHONEOS_DEPLOYMENT_TARGET = 15.0" ios/App/App.xcodeproj/project.pbxproj) occurrences at 15.0"
fi
echo ""

# ── 5. pod install ──────────────────────────────────────────────────
echo "── [5/9] pod install ──"
if ! command -v pod >/dev/null 2>&1; then
  echo "  FAIL: CocoaPods (pod) not installed. Run: brew install cocoapods"
  exit 1
fi
(cd ios/App && pod install)
# W1079b — belt over the Podfile hook above: whatever route a pod's deployment target took
# (a podspec xcconfig, a resource-bundle target, the project default), rewrite every value
# below 15.0 in the generated Pods project and its xcconfigs. Build 592's second attempt
# still named Capacitor and RevenueCat at 13.0 after the hook had lifted the other pods.
if [ -d ios/App/Pods ]; then
  find ios/App/Pods -name project.pbxproj -print0 | xargs -0 sed -E -i '' 's/IPHONEOS_DEPLOYMENT_TARGET = (1[0-4]|[0-9])(\.[0-9]+)?;/IPHONEOS_DEPLOYMENT_TARGET = 15.0;/g'
  find ios/App/Pods -name '*.xcconfig' -print0 | xargs -0 sed -E -i '' 's/^IPHONEOS_DEPLOYMENT_TARGET = (1[0-4]|[0-9])(\.[0-9]+)?[[:space:]]*$/IPHONEOS_DEPLOYMENT_TARGET = 15.0/'
  LOW_LEFT=$(grep -rEc 'IPHONEOS_DEPLOYMENT_TARGET = (1[0-4]|[0-9])(\.[0-9]+)?;' ios/App/Pods/Pods.xcodeproj/project.pbxproj 2>/dev/null || echo 0)
  echo "  Pods project: $(grep -c 'IPHONEOS_DEPLOYMENT_TARGET = 15.0;' ios/App/Pods/Pods.xcodeproj/project.pbxproj 2>/dev/null || echo 0) settings at 15.0, $LOW_LEFT below it"
fi
# W1079c — RevenueCat 4.43.2 (the SDK every RevenueCat plugin that still supports Capacitor 6
# pins) does not compile under Xcode 27's Swift: the compiler now synthesizes a memberwise
# init(stringRepresentation:) for PaywallColor that collides with the one the SDK declares
# in an extension ("Invalid redeclaration of synthesized memberwise init", build 592).
# Upstream fixed it in 5.78 (purchases-ios PR 6949) by moving the private designated
# initializer into the struct body; the same move is made here after pod install. Marker
# W1079c keeps it idempotent; it is a no-op once the SDK is upgraded past the fix.
PWC="ios/App/Pods/RevenueCat/Sources/Paywalls/PaywallColor.swift"
if [ -f "$PWC" ] && ! grep -q "W1079c" "$PWC"; then
  perl -0pi -e '
    my $init = qq{    /// "Designated" initializer\n    private init(stringRepresentation: String, underlyingColor: (any Sendable)?) {\n        self.stringRepresentation = stringRepresentation\n        self._underlyingColor = underlyingColor\n    }\n};
    if (index($_, $init) >= 0) {
      s/\Q$init\E\n//;
      s/(    fileprivate var _underlyingColor: \(any Sendable\)\?\n\n)\}/$1    \/\/ W1079c — moved out of the private extension (upstream PR 6949): Swift 6.4 then synthesizes no memberwise init\n$init\n}/;
    }
  ' "$PWC"
  echo "  RevenueCat PaywallColor.swift: $(grep -c W1079c "$PWC") (1 = patched for Xcode 27)"
fi
# W1152 — PurchasesHybridCommon 11.1.1 (pinned with RevenueCat 4.43.2) names `SubscriptionPeriod`
# unqualified in StoreProduct+HybridAdditions.swift while importing both RevenueCat and StoreKit;
# the iOS 26/27 SDKs make that name ambiguous ("'SubscriptionPeriod' is ambiguous for type lookup",
# the first two GitHub builds of 626, Xcode 26.6 and 27.1 alike). Qualified as RevenueCat's.
# Idempotent; a no-op once the pod is upgraded past the fix.
SPH="ios/App/Pods/PurchasesHybridCommon/ios/PurchasesHybridCommon/PurchasesHybridCommon/StoreProduct+HybridAdditions.swift"
if [ -f "$SPH" ] && ! grep -q "RevenueCat.SubscriptionPeriod" "$SPH"; then
  sed -i '' -e 's/subscriptionPeriod: SubscriptionPeriod)/subscriptionPeriod: RevenueCat.SubscriptionPeriod)/' \
             -e 's/subscriptionPeriodUnit: SubscriptionPeriod.Unit)/subscriptionPeriodUnit: RevenueCat.SubscriptionPeriod.Unit)/' "$SPH"
  echo "  PurchasesHybridCommon StoreProduct+HybridAdditions.swift: $(grep -c 'RevenueCat.SubscriptionPeriod' "$SPH") (2 = patched, W1152)"
fi
echo ""

# ── 6. ITSAppUsesNonExemptEncryption = false ────────────────────────
echo "── [6/9] Export compliance flag ──"
PLIST="ios/App/App/Info.plist"
if [ ! -f "$PLIST" ]; then
  echo "  FAIL: $PLIST missing"
  exit 1
fi
/usr/libexec/PlistBuddy -c "Add :ITSAppUsesNonExemptEncryption bool false" "$PLIST" 2>/dev/null || \
/usr/libexec/PlistBuddy -c "Set :ITSAppUsesNonExemptEncryption false" "$PLIST"
echo "  ITSAppUsesNonExemptEncryption: $(/usr/libexec/PlistBuddy -c "Print :ITSAppUsesNonExemptEncryption" "$PLIST")"
echo ""

# ── 7. HealthKit usage descriptions + entitlement ───────────────────
# Apple-accepted purpose strings (Awakened 2.2.3 build 92, May 20, 2026
# upload). Apple rejected build 91 with ITMS-90683 for missing these
# keys; build 92 uploaded successfully after adding them with the exact
# wording below. KEEP IN SYNC with scripts/patch-ios-health-plist.sh
# and the translations in ios/App/App/<language>.lproj/InfoPlist.strings (W1617).
echo "── [7/9] HealthKit Info.plist + entitlement ──"
ENTITLEMENTS="ios/App/App/App.entitlements"
SHARE_DESC="Awakened reads your steps, flights climbed, active calories, workouts and sleep to see which bosses you have beaten and to grow your hunter."
UPDATE_DESC="Awakened may request Health access through its HealthKit integration. Health data is used only to judge your hunts and show your progress."

/usr/libexec/PlistBuddy -c "Add :NSHealthShareUsageDescription string '$SHARE_DESC'" "$PLIST" 2>/dev/null || \
/usr/libexec/PlistBuddy -c "Set :NSHealthShareUsageDescription '$SHARE_DESC'" "$PLIST"

/usr/libexec/PlistBuddy -c "Add :NSHealthUpdateUsageDescription string '$UPDATE_DESC'" "$PLIST" 2>/dev/null || \
/usr/libexec/PlistBuddy -c "Set :NSHealthUpdateUsageDescription '$UPDATE_DESC'" "$PLIST"

# ── W987 — custom URL scheme: awakened:// opens the app (App Store In-App
# Events require a deep link; the universal-link entitlement stays off by
# default, see §8 below). Plain Info.plist entry — no signing change. Idempotent:
# the whole CFBundleURLTypes array is rewritten each run.
/usr/libexec/PlistBuddy -c "Delete :CFBundleURLTypes" "$PLIST" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes array" "$PLIST"
/usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes:0 dict" "$PLIST"
/usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes:0:CFBundleURLName string 'com.goallearner.awakened'" "$PLIST"
/usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes:0:CFBundleURLSchemes array" "$PLIST"
/usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes:0:CFBundleURLSchemes:0 string 'awakened'" "$PLIST"
echo "  URL scheme: awakened:// ($(/usr/libexec/PlistBuddy -c "Print :CFBundleURLTypes:0:CFBundleURLSchemes:0" "$PLIST"))"

if [ ! -f "$ENTITLEMENTS" ]; then
  echo '<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
</dict>
</plist>' > "$ENTITLEMENTS"
fi

/usr/libexec/PlistBuddy -c "Add :com.apple.developer.healthkit bool true" "$ENTITLEMENTS" 2>/dev/null || \
/usr/libexec/PlistBuddy -c "Set :com.apple.developer.healthkit true" "$ENTITLEMENTS"
echo "  HealthKit entitlement set."
echo ""

# ── 8. Sign in with Apple entitlement ───────────────────────────────
echo "── [8/9] Sign in with Apple entitlement ──"
/usr/libexec/PlistBuddy -c "Add :com.apple.developer.applesignin array" "$ENTITLEMENTS" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Add :com.apple.developer.applesignin:0 string 'Default'" "$ENTITLEMENTS" 2>/dev/null || \
/usr/libexec/PlistBuddy -c "Set :com.apple.developer.applesignin:0 'Default'" "$ENTITLEMENTS"
echo "  applesignin entitlement: $(/usr/libexec/PlistBuddy -c "Print :com.apple.developer.applesignin" "$ENTITLEMENTS" | tr -d '\n')"
# ── Push Notifications (APNs) entitlement ───────────────────────────
# W604 added this; W607 reverted it to ship 387 (adding the capability had
# forced an Apple-side profile regen that broke signing). W610 RESTORES it:
# the "Awakened App Store Manual" profile is now push-enabled (tied to the
# Jun-10-2027 / LK8FVGBQPL distribution cert) and installed on the Mac, so a
# MANUAL-signed Archive resolves cleanly. 'production' is the correct
# aps-environment for App Store + TestFlight. See memory: awakened-push-notifications.
/usr/libexec/PlistBuddy -c "Add :aps-environment string production" "$ENTITLEMENTS" 2>/dev/null || \
/usr/libexec/PlistBuddy -c "Set :aps-environment production" "$ENTITLEMENTS"
echo "  aps-environment entitlement: $(/usr/libexec/PlistBuddy -c "Print :aps-environment" "$ENTITLEMENTS" | tr -d '\n')"
# ── Associated Domains entitlement (W843, Train 4 G1 — universal links) ─────
# OFF BY DEFAULT (the W604/W607 lesson: adding a capability under MANUAL
# signing without regenerating the profile breaks the archive). Enable with:
#   AWAKENED_APPLINKS=1 bash scripts/prep-local-build.sh <build>
# ONLY after, in developer.apple.com → Identifiers → com.goallearner.awakened:
#   1. tick Associated Domains, save
#   2. regenerate + download the "Awakened App Store Manual" profile
#   3. double-click it on the Mac so Xcode picks it up
# The domain serves the AASA at /.well-known/apple-app-site-association
# (verified live, W842) — iOS then opens /i/* invite links in-app.
if [ "${AWAKENED_APPLINKS:-0}" = "1" ]; then
  /usr/libexec/PlistBuddy -c "Add :com.apple.developer.associated-domains array" "$ENTITLEMENTS" 2>/dev/null || true
  /usr/libexec/PlistBuddy -c "Add :com.apple.developer.associated-domains:0 string 'applinks:awakened-backend.richmondcampano93.workers.dev'" "$ENTITLEMENTS" 2>/dev/null || \
  /usr/libexec/PlistBuddy -c "Set :com.apple.developer.associated-domains:0 'applinks:awakened-backend.richmondcampano93.workers.dev'" "$ENTITLEMENTS"
  echo "  associated-domains entitlement: $(/usr/libexec/PlistBuddy -c "Print :com.apple.developer.associated-domains" "$ENTITLEMENTS" | tr -d '\n')"
else
  echo "  associated-domains: SKIPPED (set AWAKENED_APPLINKS=1 after the portal + profile regen — see comment)"
fi
echo ""

# ── 8b. iOS AppIcon patch (Phase 1z.109) ────────────────────────────
# Build 93 shipped to a tester's iPhone with the blue default
# Capacitor icon because cap copy/sync seeds AppIcon.appiconset
# with Capacitor's defaults. The tracked Awakened AppIcon set
# lives at resources/ios/AppIcon.appiconset/ and is byte-identical
# to Codemagic's icon step.
echo "── [8b] iOS AppIcon patch ──"
bash "$SCRIPT_DIR/patch-ios-app-icon.sh"
echo ""

# ── 8c. Push Notifications AppDelegate forwarding (W613) ─────────────
# THE build-388 push bug: @capacitor/push-notifications does NOT auto-wire the
# APNs device-token callback. register() gets a token from APNs, but iOS hands
# it to AppDelegate.didRegisterForRemoteNotificationsWithDeviceToken — and the
# stock Capacitor AppDelegate.swift doesn't forward it to the plugin, so the JS
# 'registration' event never fires and no token is ever uploaded (device_tokens
# stayed empty). `cap sync` never adds these, so inject them idempotently as an
# AppDelegate extension. See memory: awakened-push-notifications.
echo "── [8c] Push AppDelegate forwarding ──"
APPDELEGATE="ios/App/App/AppDelegate.swift"
if [ -f "$APPDELEGATE" ]; then
  if grep -q "didRegisterForRemoteNotificationsWithDeviceToken" "$APPDELEGATE"; then
    echo "  AppDelegate push-forwarding: already present ✓"
  else
    cat >> "$APPDELEGATE" <<'SWIFT'

// W613 — forward the APNs device token to @capacitor/push-notifications.
// Required manual step (cap sync does not add it); without it register()
// never delivers the token to the JS 'registration' listener → no push.
extension AppDelegate {
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    }
    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    }
}
SWIFT
    echo "  AppDelegate push-forwarding: injected ✓"
  fi
else
  echo "  ⚠ AppDelegate.swift not found at $APPDELEGATE — push forwarding NOT applied"
fi
echo ""

# ── 8d. Ready Hunt background watcher (W1046) ───────────────────────
# native/readyhunt/ReadyHuntWatcher.swift is woken by Apple Health in the background and
# posts the "A hunt is ready" notification. `cap sync` never adds hand-written Swift, so each
# run: copy the file into the App target, call it once from AppDelegate at launch, and add the
# HealthKit background-delivery entitlement. Idempotent, and written not to stop the build:
# if a piece cannot be installed, all of it is taken out again and the app is what it was.
# The one thing that can still fail an Archive is signing: under manual signing an entitlement
# the provisioning profile lacks is refused (the W604/W607 push lesson). So the key is written
# only when a profile for this app carries it; otherwise the watcher is installed but asleep,
# and the script says how to wake it. READY_HUNT_BG=0 takes all of it out on purpose (see Usage).
echo "── [8d] Ready Hunt watcher (W1046) ──"
RH_SRC="native/readyhunt/ReadyHuntWatcher.swift"
RH_DST="ios/App/App/ReadyHuntWatcher.swift"
RH_KEY="com.apple.developer.healthkit.background-delivery"
rh_target() {   # $1 = add | remove — the file's membership of the App target
  (cd ios/App && RH_MODE="$1" ruby -e "
    require 'xcodeproj'
    project = Xcodeproj::Project.open('App.xcodeproj')
    target = project.targets.find { |t| t.name == 'App' }
    raise 'App target not found' unless target
    group = project.main_group['App']
    raise 'App group not found' unless group
    ref = group.files.find { |f| f.path == 'ReadyHuntWatcher.swift' }
    if ENV['RH_MODE'] == 'add'
      ref ||= group.new_file('ReadyHuntWatcher.swift')
      target.add_file_references([ref]) unless target.source_build_phase.files_references.include?(ref)
      puts '  ReadyHuntWatcher.swift: in the App target'
    elsif ref
      target.source_build_phase.remove_file_reference(ref)
      ref.remove_from_project
      puts '  ReadyHuntWatcher.swift: out of the App target'
    end
    project.save
  ")
}
rh_remove() {
  # The call goes first: with it gone, a file left behind in the target still compiles on its own.
  if [ -f "$APPDELEGATE" ]; then sed -i '' '/ReadyHuntWatcher\.shared\.start()/d' "$APPDELEGATE"; fi
  if rh_target remove; then rm -f "$RH_DST"; fi   # never delete a file the project still lists
  /usr/libexec/PlistBuddy -c "Delete :$RH_KEY" "$ENTITLEMENTS" 2>/dev/null || true
}
# Does a provisioning profile for THIS app carry the background-delivery entitlement?
# Echoes yes | no | unknown (unknown = no profile for the app was found to ask, e.g. automatic signing).
rh_profile() {
  local dir f xml state="unknown"
  for dir in "$HOME/Library/MobileDevice/Provisioning Profiles" "$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles"; do
    [ -d "$dir" ] || continue
    for f in "$dir"/*.mobileprovision; do
      [ -f "$f" ] || continue
      xml="$(security cms -D -i "$f" 2>/dev/null || true)"
      case "$xml" in *".com.goallearner.awakened</string>"*) ;; *) continue ;; esac   # the app's own, not the widget's
      case "$xml" in *"$RH_KEY"*) echo "yes"; return 0 ;; *) state="no" ;; esac
    done
  done
  echo "$state"
}
rh_call() {   # one line at the top of application(_:didFinishLaunchingWithOptions:)
  if grep -q 'ReadyHuntWatcher.shared.start()' "$APPDELEGATE"; then return 0; fi
  RH_APPDELEGATE="$APPDELEGATE" ruby -e "
    path = ENV['RH_APPDELEGATE']
    src = File.read(path)
    hit = src.sub!(/(didFinishLaunchingWithOptions[^\n]*\{[ \t]*\n)/) { \$1 + \"        ReadyHuntWatcher.shared.start()   // W1046: the Ready Hunt watcher\n\" }
    raise 'didFinishLaunchingWithOptions not found in AppDelegate.swift' unless hit
    File.write(path, src)
  "
}
if [ "${READY_HUNT_BG:-1}" = "0" ]; then
  rh_remove
  echo "  Ready Hunt watcher: OFF (READY_HUNT_BG=0). This build sends no phone notification for a ready hunt."
elif [ ! -f "$RH_SRC" ] || [ ! -f "$APPDELEGATE" ]; then
  echo "  ⚠ $RH_SRC or $APPDELEGATE not found — Ready Hunt watcher NOT installed"
else
  cp -f "$RH_SRC" "$RH_DST"
  if rh_target add && rh_call; then
    echo "  AppDelegate launch call: $(grep -c 'ReadyHuntWatcher.shared.start()' "$APPDELEGATE") ✓"
    RH_PROFILE="$(rh_profile)"
    if [ "$RH_PROFILE" = "no" ]; then
      /usr/libexec/PlistBuddy -c "Delete :$RH_KEY" "$ENTITLEMENTS" 2>/dev/null || true
      echo "  ⚠ No provisioning profile for com.goallearner.awakened carries"
      echo "    $RH_KEY, so the entitlement was NOT written (it would fail the Archive)."
      echo "    The watcher is installed but iOS will not wake it: this build sends no phone"
      echo "    notification for a ready hunt. To turn it on: developer.apple.com → Profiles →"
      echo "    edit and re-save 'Awakened App Store Manual', download it, double-click it, and"
      echo "    run this script again."
    else
      /usr/libexec/PlistBuddy -c "Add :$RH_KEY bool true" "$ENTITLEMENTS" 2>/dev/null || \
      /usr/libexec/PlistBuddy -c "Set :$RH_KEY true" "$ENTITLEMENTS" || \
      echo "  ⚠ $RH_KEY could not be written to $ENTITLEMENTS"
      echo "  $RH_KEY: $(/usr/libexec/PlistBuddy -c "Print :$RH_KEY" "$ENTITLEMENTS" 2>/dev/null || echo 'not set') (profile check: $RH_PROFILE)"
      echo "  Ready Hunt watcher: installed ✓"
    fi
  else
    rh_remove
    echo "  ⚠ Ready Hunt watcher could NOT be installed — taken out again; the build goes on without it"
  fi
fi
echo ""

# ── 8e. UIScene life cycle (W1095) ─────────────────────────────────
# Apple: from iOS 27, an app built with the iOS 27 SDK (Xcode 27) must use the scene-based
# life cycle or it FAILS TO LAUNCH. Capacitor 6's shell has no scene, so build 595 (3.0.15,
# the first App Store build made with Xcode 27) closed at launch on every iOS 27 phone (Kat,
# Galilea, 2026-10-24/25). Each run, idempotently:
#   1. native/scene/SceneDelegate.swift into the App target (the 8d xcodeproj pattern),
#   2. Info.plist UIApplicationSceneManifest: one scene, Main.storyboard, SceneDelegate,
#   3. AppDelegate.configurationForConnecting (an extension, the 8c pattern) naming both,
# then CHECKS all three and stops the build if any is missing: a build without them must
# never reach the App Store again. Scene support exists since iOS 13, so iOS 15–26 run the
# same path; test on an iOS 27 simulator before uploading (the closing notes say how).
echo "── [8e] UIScene life cycle (W1095) ──"
SD_SRC="native/scene/SceneDelegate.swift"
SD_DST="ios/App/App/SceneDelegate.swift"
SCENE_ROOT=":UIApplicationSceneManifest:UISceneConfigurations:UIWindowSceneSessionRoleApplication:0"
if [ ! -f "$SD_SRC" ] || [ ! -f "$APPDELEGATE" ]; then
  echo "  ✖ $SD_SRC or $APPDELEGATE not found — cannot set up scenes. STOPPING: an Xcode 27 build"
  echo "    without them closes at launch on iOS 27."
  exit 1
fi
cp -f "$SD_SRC" "$SD_DST"
(cd ios/App && ruby -e "
  require 'xcodeproj'
  project = Xcodeproj::Project.open('App.xcodeproj')
  target = project.targets.find { |t| t.name == 'App' }
  raise 'App target not found' unless target
  group = project.main_group['App']
  raise 'App group not found' unless group
  ref = group.files.find { |f| f.path == 'SceneDelegate.swift' }
  ref ||= group.new_file('SceneDelegate.swift')
  target.add_file_references([ref]) unless target.source_build_phase.files_references.include?(ref)
  project.save
  puts '  SceneDelegate.swift: in the App target'
")
/usr/libexec/PlistBuddy -c "Delete :UIApplicationSceneManifest" "$PLIST" 2>/dev/null || true
/usr/libexec/PlistBuddy \
  -c "Add :UIApplicationSceneManifest dict" \
  -c "Add :UIApplicationSceneManifest:UIApplicationSupportsMultipleScenes bool false" \
  -c "Add :UIApplicationSceneManifest:UISceneConfigurations dict" \
  -c "Add :UIApplicationSceneManifest:UISceneConfigurations:UIWindowSceneSessionRoleApplication array" \
  -c "Add $SCENE_ROOT dict" \
  -c "Add $SCENE_ROOT:UISceneConfigurationName string 'Default Configuration'" \
  -c "Add $SCENE_ROOT:UISceneDelegateClassName string '\$(PRODUCT_MODULE_NAME).SceneDelegate'" \
  -c "Add $SCENE_ROOT:UISceneStoryboardFile string 'Main'" \
  "$PLIST"
if ! grep -q "configurationForConnecting" "$APPDELEGATE"; then
  cat >> "$APPDELEGATE" <<'SWIFT'

// W1095 — the UIScene life cycle (see native/scene/SceneDelegate.swift). From iOS 27 an app
// built with Xcode 27 must use scenes or it fails to launch. The configuration names the
// scene delegate and Capacitor's Main.storyboard explicitly, as well as through Info.plist.
extension AppDelegate {
    func application(_ application: UIApplication, configurationForConnecting connectingSceneSession: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config: UISceneConfiguration = UISceneConfiguration(name: "Default Configuration", sessionRole: connectingSceneSession.role)
        config.delegateClass = SceneDelegate.self
        config.storyboard = UIStoryboard(name: "Main", bundle: nil)
        return config
    }
}
SWIFT
  echo "  AppDelegate configurationForConnecting: injected"
fi
SCENE_OK=1
[ "$(/usr/libexec/PlistBuddy -c "Print $SCENE_ROOT:UISceneStoryboardFile" "$PLIST" 2>/dev/null)" = "Main" ] || SCENE_OK=0
[ "$(/usr/libexec/PlistBuddy -c "Print $SCENE_ROOT:UISceneConfigurationName" "$PLIST" 2>/dev/null)" = "Default Configuration" ] || SCENE_OK=0
grep -q "configurationForConnecting" "$APPDELEGATE" || SCENE_OK=0
grep -q "SceneDelegate.swift" ios/App/App.xcodeproj/project.pbxproj || SCENE_OK=0
[ -f "$SD_DST" ] || SCENE_OK=0
if [ "$SCENE_OK" != "1" ]; then
  echo "  ✖ Scene setup is incomplete (manifest / app delegate / SceneDelegate.swift). STOPPING:"
  echo "    this build would close at launch on every iOS 27 phone."
  exit 1
fi
echo "  UIScene life cycle: manifest + SceneDelegate + configurationForConnecting ✓"
echo "  Xcode: $(xcodebuild -version 2>/dev/null | head -1)"
echo ""

# ── 8f. Translate on the Community board (W1598) ───────────────────
# native/translate/TranslateBridgePlugin.swift lets the board use Apple's on-device translation.
# Each run, idempotently: the file into the App target (the 8d xcodeproj pattern), its class into
# packageClassList of the bundled capacitor.config.json (the list Capacitor registers plugins
# from; `cap sync` writes only npm plugins there), and Translation linked WEAKLY: the framework
# does not exist on iOS 15 and 16, where a normal link would close the app at launch.
# scripts/ship-ci.sh checks the finished archive for that.
echo "── [8f] Translate bridge (W1598) ──"
TB_SRC="native/translate/TranslateBridgePlugin.swift"
TB_DST="ios/App/App/TranslateBridgePlugin.swift"
TB_CFG="ios/App/App/capacitor.config.json"
[ -f "$TB_SRC" ] && [ -f "$TB_CFG" ] || { echo "  ✖ $TB_SRC or $TB_CFG not found. STOPPING."; exit 1; }
cp -f "$TB_SRC" "$TB_DST"
TB_WEAK="Translation"
# translationTask lives in this companion framework; name it only where the SDK has it
if [ -d "$(xcrun --sdk iphoneos --show-sdk-path)/System/Library/Frameworks/_Translation_SwiftUI.framework" ]; then TB_WEAK="$TB_WEAK _Translation_SwiftUI"; fi
(cd ios/App && TB_WEAK="$TB_WEAK" ruby -e "
  require 'xcodeproj'
  project = Xcodeproj::Project.open('App.xcodeproj')
  target = project.targets.find { |t| t.name == 'App' }
  raise 'App target not found' unless target
  group = project.main_group['App']
  raise 'App group not found' unless group
  ref = group.files.find { |f| f.path == 'TranslateBridgePlugin.swift' }
  ref ||= group.new_file('TranslateBridgePlugin.swift')
  target.add_file_references([ref]) unless target.source_build_phase.files_references.include?(ref)
  target.build_configurations.each do |c|
    flags = c.build_settings['OTHER_LDFLAGS'] || ['\$(inherited)']
    flags = flags.split(' ') if flags.is_a?(String)
    ENV['TB_WEAK'].split(' ').each { |f| flags += ['-weak_framework', f] unless flags.include?(f) }
    c.build_settings['OTHER_LDFLAGS'] = flags
  end
  project.save
  puts '  TranslateBridgePlugin.swift: in the App target, weak: ' + ENV['TB_WEAK']
")
TB_CFG="$TB_CFG" node -e "
  const fs = require('fs'), p = process.env.TB_CFG, c = JSON.parse(fs.readFileSync(p, 'utf8'));
  c.packageClassList = [...new Set([...(c.packageClassList || []), 'TranslateBridgePlugin'])];
  fs.writeFileSync(p, JSON.stringify(c, null, '\t'));
  console.log('  packageClassList: ' + c.packageClassList.length + ' plugins, TranslateBridgePlugin in');
"
echo ""

# ── 9. Wire CODE_SIGN_ENTITLEMENTS into Xcode project ───────────────
echo "── [9/9] Wire CODE_SIGN_ENTITLEMENTS into project.pbxproj ──"
(cd ios/App && ruby -e "
  require 'xcodeproj'
  project_path = 'App.xcodeproj'
  project = Xcodeproj::Project.open(project_path)
  target = project.targets.find { |t| t.name == 'App' }
  raise 'App target not found' unless target
  target.build_configurations.each do |config|
    config.build_settings['CODE_SIGN_ENTITLEMENTS'] = 'App/App.entitlements'
    puts \"  Set CODE_SIGN_ENTITLEMENTS for #{config.name}\"
  end
  project.save
  puts '  project.pbxproj saved'
")
echo ""

# ── Optional: build-number bump ─────────────────────────────────────
# v3 Phase 1z.108 — marketing version is no longer hardcoded here.
# The previous "agvtool new-marketing-version '2.2.2'" call would
# silently back-date any post-2.2.2 train when this script was passed
# a build-number arg. We now derive it from the root app.js's
# APP_VERSION, which is the single source of truth (see comment at
# the constant). If parsing fails for any reason, we skip the
# marketing-version set and require it to be configured in Xcode.
if [ -n "$BUILD_NUMBER_ARG" ]; then
  echo "── [optional] Set build number to $BUILD_NUMBER_ARG ──"
  ROOT_MARKETING_VERSION="$(grep -m1 -oE "APP_VERSION[[:space:]]*=[[:space:]]*'[^']+'" app.js | sed -E "s/.*=[[:space:]]*'([^']+)'/\1/")"
  if [ -n "$ROOT_MARKETING_VERSION" ]; then
    echo "  Marketing Version (from root app.js APP_VERSION): $ROOT_MARKETING_VERSION"
    (cd ios/App && agvtool new-marketing-version "$ROOT_MARKETING_VERSION")
  else
    echo "  WARN: could not parse APP_VERSION from app.js — set Marketing Version in Xcode."
  fi
  (cd ios/App && agvtool new-version -all "$BUILD_NUMBER_ARG")
  # W562 — agvtool new-marketing-version can leave the MARKETING_VERSION build
  # setting (what Xcode's General tab + the archive actually read) stuck at an
  # old value (e.g. 2.3.1) while only updating Info.plist. Force MARKETING_VERSION
  # + CURRENT_PROJECT_VERSION straight into project.pbxproj via xcodeproj (same
  # gem used for entitlements above) so the shown + built version always equal
  # root APP_VERSION + the passed build number.
  if [ -n "$ROOT_MARKETING_VERSION" ]; then
    (cd ios/App && ruby -e "
      require 'xcodeproj'
      project = Xcodeproj::Project.open('App.xcodeproj')
      target = project.targets.find { |t| t.name == 'App' }
      raise 'App target not found' unless target
      target.build_configurations.each do |config|
        config.build_settings['MARKETING_VERSION'] = '$ROOT_MARKETING_VERSION'
        config.build_settings['CURRENT_PROJECT_VERSION'] = '$BUILD_NUMBER_ARG'
      end
      project.save
      puts '  forced MARKETING_VERSION=$ROOT_MARKETING_VERSION CURRENT_PROJECT_VERSION=$BUILD_NUMBER_ARG in project.pbxproj'
    ")
  fi
  echo ""
else
  echo "── [optional] Build number NOT set — bump it in Xcode before archiving"
  echo "    Xcode → App target → General → Identity → Build"
  echo "    Set to one higher than the latest TestFlight build for this version."
  echo ""
fi

# ── 10. Verify iOS public/ matches root sources ─────────────────────
# v3 Phase 1z.108 — guard against the build-92 stale-asset bug:
# the IPA shipped with a 2.2.3 native shell and 2.2.2-w15 web
# assets inside because www/ wasn't rebuilt before cap copy. This
# gate compares all four release knobs (APP_VERSION,
# APP_BUILD_TAG, app.js?v=, sw.js CACHE_VERSION) between the root
# sources and ios/App/App/public/. Mismatch → exit 1 → archive
# blocked.
echo "── [10/11] Verify iOS public/ matches root sources ──"
bash "$SCRIPT_DIR/verify-ios-public-assets.sh"
echo ""

# ── 11. Verify iOS AppIcon is the canonical Awakened set (1z.109) ───
# Guards against the build-93 default-Capacitor-icon failure mode.
# Hash-compares the ship-side 1024 marketing icon to the canonical
# resources/ios/AppIcon.appiconset/AppIcon-1024.png. Mismatch =
# default Capacitor icon (or other wrong art) in place → exit 1.
echo "── [11/12] Verify iOS AppIcon is the canonical Awakened icon ──"
bash "$SCRIPT_DIR/verify-ios-app-icon.sh"
echo ""

# ── 12. Verify HealthKit + Sign in with Apple entitlements (1z.113) ─
# Guards against the build-93/94/95 'HealthKit queries return zero
# rows despite permission prompts working' failure mode. Without
# the com.apple.developer.healthkit entitlement wired into
# CODE_SIGN_ENTITLEMENTS, iOS shows the perm sheet, the user grants,
# the JS call resolves 'granted', and every HKSampleQuery silently
# returns 0. Steps 7-9 above set + wire these — this gate confirms.
echo "── [12/12] Verify iOS entitlements are wired ──"
bash "$SCRIPT_DIR/verify-ios-entitlements.sh"
echo ""

echo "════════════════════════════════════════════════════════════"
echo "PREP COMPLETE — open Xcode to archive"
echo "════════════════════════════════════════════════════════════"
echo "Next: npx cap open ios"
echo "Then in Xcode:"
echo "  1. Top device dropdown → 'Any iOS Device (arm64)'"
echo "  2. App target → Signing & Capabilities — verify Team + Bundle ID"
echo "  3. App target → General → Identity → Build = next available number"
echo "  4. Product → Archive  (takes 5–15 min)"
echo "  5. Organizer opens → Distribute App → App Store Connect → Upload"
echo ""
echo "W1095 — before step 1, prove it opens on iOS 27:"
echo "  device dropdown → any iPhone simulator on iOS 27 → Run (Cmd+R)."
echo "  It must reach the Awakened splash. If it closes at once, do NOT upload."
echo ""
