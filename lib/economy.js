// lib/economy.js — Awakened pure economy math (extracted from app.js, W471).
//
// Path-to-A (Craft/tech): the XP curve, stat-level, compound partial-credit, and
// daily soft-cap math lived inline in the 52k-line app.js with NO unit tests — the
// most-touched, least-tested code path. These are the PURE, side-effect-free pieces
// (they compute only from their arguments — no reads/writes of app state), pulled
// out here so they can be locked down with regression tests (lib/economy.test.js)
// before any future economy tuning.
//
// Dual-mode: attaches to the global as `AwakenedEconomy` for the browser (loaded via
// <script> BEFORE app.js, which delegates to it) AND exports via module.exports for
// the Node test runner. The bodies are byte-identical copies of the app.js originals
// — ZERO behavior change. Stateful wrappers (the day-ledger persistence in
// creditDailyXP) stay in app.js and call pacedDailyXp() for the pure math.
(function (global) {
  'use strict';

  var MAX_STAT_LEVEL = 20;

  // XP required to advance FROM level `l` TO level `l+1` (max level 20).
  function xpToNextLevel(l) {
    var TABLE = [5, 15, 30, 50, 75, 105, 140, 180, 225, 275, 330, 390, 455, 525, 600, 680, 765, 855, 950];
    return (l >= 1 && l <= 19) ? TABLE[l - 1] : 0; // 0 at cap — Level 20 has nowhere to go
  }

  // Total cumulative XP needed to REACH level `l` (level 1 = 0 XP).
  function xpForLevel(l) {
    var total = 0;
    for (var i = 1; i < l; i++) total += xpToNextLevel(i);
    return total;
  }

  // Level (1..20) for a given lifetime stat-points total.
  function statLevel(pts) {
    if (!pts || pts <= 0) return 1;
    var lv = 1, cumXP = 0;
    while (lv < 20) {
      var needed = xpToNextLevel(lv);
      if (pts < cumXP + needed) break;
      cumXP += needed;
      lv++;
    }
    return lv;
  }

  // W459 graded compound partial-credit factor by ABSOLUTE missing-habit count.
  // missing 0 = full (1.0) · 1–3 = 50% · 4–8 = 25% · 9+ = 0. Monotonic: fewer
  // missing habits never yields less credit. Proof: tools/sim-compound.js.
  var COMPOUND_PARTIAL_TIERS = [
    { maxMissing: 3, factor: 0.50 },
    { maxMissing: 8, factor: 0.25 },
  ];
  function compoundPartialFactor(missing) {
    if (missing <= 0) return 1;
    for (var i = 0; i < COMPOUND_PARTIAL_TIERS.length; i++) {
      if (missing <= COMPOUND_PARTIAL_TIERS[i].maxMissing) return COMPOUND_PARTIAL_TIERS[i].factor;
    }
    return 0;
  }

  // W479 — CUSTOM-PATH COMPOUND. A user who builds their OWN routine matches no
  // preset pack (morning/locked-in) and so earned ZERO compound — the two-tier
  // economy gap. These two pure helpers let app.js pay a daily compound for a
  // SELF-BUILT routine, on the SAME Morning streak curve, scaled by routine size.
  //
  // (1) Size factor — a custom routine earns the full Morning rate at CUSTOM_COMPOUND_FULL_SIZE
  // (10) habits and proportionally less below, CAPPED at 1.0 so a custom routine
  // never beats Morning (the curated Locked-In cycle stays the premium tier). The
  // app multiplies getCompoundXP('morning', streak) by this.
  var CUSTOM_COMPOUND_FULL_SIZE = 10;
  function customCompoundSizeFactor(size) {
    if (!(size > 0)) return 0;
    return Math.min(size, CUSTOM_COMPOUND_FULL_SIZE) / CUSTOM_COMPOUND_FULL_SIZE;
  }

  // (2) Graded partial factor — mirrors compoundPartialFactor (W459) but keyed on
  // the FRACTION of the routine done (done/size), not an absolute missing count,
  // because a custom routine has no fixed size: 2/3+ done = 50%, 1/3+ = 25%, else 0,
  // full = 100%. Fraction-based so a 3-habit and a 12-habit routine grade alike, and
  // so a near-complete custom day never pays zero (no re-introduced compound cliff).
  // Monotonic in `done` for fixed `size` (factor is non-decreasing as done rises), so
  // — over a constant daily base — completing one more habit can never lower the day's
  // credit, exactly as W459 guarantees for packs.
  var CUSTOM_COMPOUND_PARTIAL_TIERS = [
    { minFrac: 2 / 3, factor: 0.50 },
    { minFrac: 1 / 3, factor: 0.25 },
  ];
  function customCompoundPartialFactor(done, size) {
    if (!(size > 0) || done <= 0) return 0;
    if (done >= size) return 1;
    var frac = done / size;
    for (var i = 0; i < CUSTOM_COMPOUND_PARTIAL_TIERS.length; i++) {
      if (frac >= CUSTOM_COMPOUND_PARTIAL_TIERS[i].minFrac) return CUSTOM_COMPOUND_PARTIAL_TIERS[i].factor;
    }
    return 0;
  }

  // (3) W485 — DIFFICULTY tilt. The compound is ~90% of rank XP and was difficulty-BLIND, so a
  // routine of trivial habits reached S+ as fast as a brutal one ("rank rewards attendance, not
  // effort"). This scales the custom compound by the routine's AVERAGE habit difficulty (pts:
  // easy 1 / medium 3 / hard 5 / legendary 10), REBALANCED around medium (3 -> 1.0x, unchanged)
  // so the tuned rank pace stays put (no inflation): an all-easy routine earns ~0.7x, all-hard
  // ~1.3x, all-legendary ~1.5x (clamped). HEADROOM NOTE: no shipping LIBRARY habit is 'legendary'
  // yet and custom-CREATED habits are pinned to medium, so the OPERATIVE band TODAY is ~0.7x
  // (easy-heavy library routine) to ~1.3x (all-hard library); an all-custom-created routine sits
  // at 1.0x. The 1.5x ceiling is forward-looking (if legendary habits or per-habit difficulty
  // selection ship). Linear in avgPts away from the baseline, clamped to [MIN, MAX]; monotonic
  // non-decreasing in avgPts over its domain.
  // CUSTOM-ONLY (where the user CHOOSES difficulty) — preset packs are curated-fixed and per-habit
  // XP already rewards difficulty for everyone. Invalid/zero avgPts -> 1.0 (neutral, no tilt).
  var CUSTOM_COMPOUND_DIFF_BASELINE = 3;    // medium pts -> 1.0x pivot
  var CUSTOM_COMPOUND_DIFF_SLOPE    = 0.15; // factor change per difficulty-pt away from baseline
  var CUSTOM_COMPOUND_DIFF_MIN      = 0.7;  // floor (all-easy)
  var CUSTOM_COMPOUND_DIFF_MAX      = 1.5;  // ceiling (hard / legendary)
  function customCompoundDifficultyFactor(avgPts) {
    if (!(avgPts > 0)) return 1;
    var f = 1 + CUSTOM_COMPOUND_DIFF_SLOPE * (avgPts - CUSTOM_COMPOUND_DIFF_BASELINE);
    return Math.max(CUSTOM_COMPOUND_DIFF_MIN, Math.min(CUSTOM_COMPOUND_DIFF_MAX, f));
  }

  // W461 daily rank-XP soft-cap — the PURE math core of app.js creditDailyXP.
  // Given `rawToday` new raw XP and `priorCredited` raw XP already counted today,
  // returns the paced rank XP to award: full up to `knee`, then `overRate` beyond.
  // The day ledger + persistence stay in app.js's creditDailyXP wrapper; this is pure.
  var DAILY_XP_SOFT_CAP_KNEE = 750;
  var DAILY_XP_OVER_CAP_RATE = 0.5;
  function pacedDailyXp(rawToday, priorCredited, knee, overRate) {
    if (!(rawToday > 0)) return rawToday || 0;
    if (typeof knee !== 'number') knee = DAILY_XP_SOFT_CAP_KNEE;
    if (typeof overRate !== 'number') overRate = DAILY_XP_OVER_CAP_RATE;
    var before = priorCredited || 0;
    var after  = before + rawToday;
    var fullPortion = Math.max(0, Math.min(after, knee) - Math.min(before, knee));
    var overPortion = Math.max(0, after - Math.max(before, knee));
    return Math.round(fullPortion + overPortion * overRate);
  }

  // Cumulative XP to reach the level-20 cap (= sum of the per-level table = 6650).
  var MAX_STAT_XP = xpForLevel(MAX_STAT_LEVEL);

  // W1320 — XP past level 20 (owner 2026-11-25: "Even though I hit max level on this...it would be cool to allow pass
  // this XP. Kind of like how ... players at level 99 can exceed the xp and get to 200,000 xp for a skill"). `pts` stays
  // capped at MAX_STAT_XP (every level, combat and power read it: unchanged); what lands past the cap goes to `over`,
  // up to a STAT_XP_CEILING total per stat. An undo takes from `over` first, then from `pts`.
  var STAT_XP_CEILING = 200000;
  function creditStatXp(entry, delta) {
    var pts = Math.max(0, Number(entry && entry.pts) || 0);
    var over = Math.max(0, Number(entry && entry.over) || 0);
    var d = Number(delta) || 0;
    if (d > 0) {
      if (pts > MAX_STAT_XP) pts = MAX_STAT_XP;            // the old clamp, kept
      var inCap = Math.min(MAX_STAT_XP - pts, d);
      pts += inCap;
      over = Math.min(STAT_XP_CEILING - MAX_STAT_XP, over + (d - inCap));
    } else if (d < 0) {
      var take = -d, fromOver = Math.min(over, take);
      over -= fromOver;
      pts = Math.max(0, pts - (take - fromOver));
    }
    return { pts: pts, over: over };
  }

  // 4.0 — XP for boss wins (habits are off). A win pays by the boss's rank, less the further the hunter has outgrown it:
  // one long walk beats every step boss from E to S at once, and at S that walk would pay three times over. A boss above
  // the hunter (a friend's hunt, a gate earned long ago) pays its own rank. Weekly bosses pay three times; the raid and
  // the Worldgate a flat amount. Owner 2026-12-01: "every XP is earned and you can't speedrun excellence you must be patient and
  // consistent". Tuned on 28 real days: hunters at C or higher taking every win reach D in 2 days, C 7, B 32, A 68, S 122 (habits,
  // by the real rank-ups: 1.5, 9, 34, 60, 128); the one who wins 25 to 41 a day, S in 81. Winning everything there is, every
  // single day, is S in 70 days.
  var WIN_XP = { E: 20, D: 25, C: 30, B: 45, A: 60, S: 75 };
  // W1513 — owner 2026-12-10: "The max xp any boss should give is 100 even the weekly and multiday bosses..Look through all the
  // weekly bosses and make sure that it scales correctly". No boss pays more than WIN_XP_BOSS_MAX. A week's boss has its own
  // table, up to 100 at S, a third more than a boss of two or three days of its rank (was three times the rank table: 60 at E to
  // 225 at S, so B, A and S paid 135, 180 and 225).
  // W1515 — owner 2026-12-10: "raid's should always pay 100 xp instead of once per month". Every won raid pays 100 to each hunter
  // who did something (was 1,800 split by what each did, once a month: an equal sixth 300, the top hunter over 1,000).
  var WIN_XP_WEEK = { E: 25, D: 35, C: 45, B: 60, A: 80, S: 100 };
  var WIN_XP_BOSS_MAX = 100;
  var WIN_XP_FALLOFF = [1, 0.5, 0.25, 0.1];
  var WIN_XP_RAID = 100,   // W1515 — every won raid, to each hunter who did something (app.js passes a share of 1 or 0)
       WIN_XP_WORLDGATE = 50;
  var WIN_XP_DAY_CAP = 100;   // what a day's solo and co-op wins can pay
  // W1487 — the Holiday Gate's two bosses (rank 'H') pay a flat 2 XP each, at every rank, inside the day's 100 (owner
  // 2026-12-06: "Way too much xp for the holiday bosses... reduce to 2xp for the 2 holiday bosses"). They were a day's win
  // of the hunter's own rank (25).
  var WIN_XP_HOLIDAY = 2;
  // A day streak pays for its consistency (owner 2026-12-01: "every 7th day streak deserves a bonus xp. Throw in 30 day streaks
  // as well"): every 7th day of it 25 XP, every 30th 100, on top of the day's 100. One bonus a day: a day that is both (210) pays the
  // 100 alone (owner: "not multiple streak bonuses are going off at once").
  var STREAK_XP_WEEK = 25, STREAK_XP_MONTH = 100;
  function streakXp(day) {
    var n = Math.floor(Number(day) || 0);
    if (n < 1) return 0;
    return n % 30 === 0 ? STREAK_XP_MONTH : n % 7 === 0 ? STREAK_XP_WEEK : 0;
  }
  var RAID_BOSS = 'the_grinning_god';
  var RANK_ORDER = 'EDCBAS';
  // 4.0.1 — a day's boss pays by how hard it is FOR YOU (owner 2026-12-02: "If the cap is 100 xp, how does it make sense these
  // S-Tiers get 75 xp? ... Maybe then the scaling should be on the boss XP?"). A boss of your own rank pays 25 at every rank, so
  // four of them fill the day's 100 wherever you stand; each rank above you pays 10 more, each below about half (13, 7, 3). The
  // day's 100 is unchanged, so is the pace to S. Bosses outside the day's limit (a week's, one of two or three days) keep the
  // rank table above: they are the big pushes, and days of work do not shrink to 25.
  var WIN_XP_DAY_OWN = 25, WIN_XP_DAY_STEP_UP = 10;
  function winXp(bossRank, hunterRank, kind) {
    if (kind === 'raid') return WIN_XP_RAID;
    if (kind === 'worldgate') return WIN_XP_WORLDGATE;
    if (bossRank === 'H') return WIN_XP_HOLIDAY;
    var base = WIN_XP[bossRank] || 0;
    if (!base) return 0;
    var h = RANK_ORDER.indexOf(hunterRank === 'S+' ? 'S' : hunterRank), b = RANK_ORDER.indexOf(bossRank);
    if (h < 0) h = 0;
    if (winXpCapped(kind)) {   // a day's boss: by its rank against yours
      if (b >= h) return WIN_XP_DAY_OWN + WIN_XP_DAY_STEP_UP * (b - h);
      return Math.max(1, Math.ceil(WIN_XP_DAY_OWN * WIN_XP_FALLOFF[Math.min(h - b, WIN_XP_FALLOFF.length - 1)] - 1e-9));
    }
    var gap = Math.max(0, h - b);
    if (kind === 'weekly') base = WIN_XP_WEEK[bossRank] || base;   // W1513 — a week's boss: its own table (was three times)
    var xp = Math.max(1, Math.ceil(base * WIN_XP_FALLOFF[Math.min(gap, WIN_XP_FALLOFF.length - 1)] - 1e-9));
    return Math.min(WIN_XP_BOSS_MAX, xp);
  }
  // 4.0.2 — Walk on (owner 2026-12-04: "I want to make sure E-Rank Hunters with no friends and no sleep device have an opportunity
  // to level up quickly"). A phone counts steps and stairs, nothing else, so a day's 100 was out of its reach, and walking past the
  // goal paid nothing: 10,000 steps climbed no faster than 6,000. Once the step boss of the hunter's own rank is beaten, the road
  // goes on to 1.5 and 2 times its goal, and each pays a day's win of that rank (25), inside the day's 100: the fastest climb is
  // unchanged. A 10,000-step phone: B in 27 days, S in 84 (was 42 and 119; an Apple Watch hunter's 26 and 77).
  // Then (owner 2026-12-04: "Also do the same mechanic for flights and sleep for 8+ hours ... they should get rewarded for going
  // above and beyond their rank"): Flights the same as Steps; Sleep one mark, 8 hours (1.5 times a 7-hour boss is no night to ask for).
  var WALK_ON_MARKS = [1.5, 2], WALK_ON_SLEEP_HOURS = 8;
  var WALK_ON_XP = 10;   // W1507 (owner 2026-12-10: a full day's win, 25, "is too much"; picked 10 each): flat, any rank, inside the day's 100
  var STEP_GOAL_XP = 10;   // W1600 (owner 2026-12-24): the hunter's own daily goal, flat, once a day, on top of the day's 100
  function walkOnMarks(goal, road) {
    var g = Number(goal) || 0;
    if (!(g > 0)) return [];
    if (road === 'sleep') return WALK_ON_SLEEP_HOURS > g ? [WALK_ON_SLEEP_HOURS] : [];
    return WALK_ON_MARKS.map(function (m) { return Math.round(g * m); });
  }
  // Only what can be won again tomorrow counts toward the day's soft cap.
  function winXpCapped(kind) { return kind === 'daily' || kind === 'coop'; }
  // A co-op win (and the raid) pays the hunter's share of it: 67% of the steps, 67% of the XP (owner 2026-12-01: "how much %
  // contributed should be the % of XP gained"). Nothing done, nothing paid; anything done, at least 1.
  function shareXp(raw, share) {
    if (share === null || share === undefined) return Math.min(WIN_XP_BOSS_MAX, raw);   // W1513 — no boss pays past 100
    var s = Math.max(0, Math.min(1, Number(share) || 0));
    return s > 0 && raw > 0 ? Math.min(WIN_XP_BOSS_MAX, Math.max(1, Math.round(raw * s))) : 0;
  }
  // What is left of a day's solo and co-op XP, after the `prior` XP they already paid.
  function cappedWinXp(raw, prior) {
    return Math.max(0, Math.min(Number(raw) || 0, WIN_XP_DAY_CAP - (Number(prior) || 0)));
  }
  // What a win adds to the stats: all of its XP (W1575, owner 2026-12-21: no stat had gained a level in three weeks of
  // wins, "make this pace go faster alongside the tier rankings"; it was half). A Balanced hunter is about 7 at C, 12 at
  // B, 15 at A, 18 at S. Defense and Speed give their share to both of their parts, so the three take the same work;
  // Balanced is split three ways. Nothing to Wealth: 4.0 has none (owner 2026-12-01: "Let's remove wealth because this
  // doesn't make any sense").
  // Stats that matter (2026-12-02): every win trains all three and the pick gets the most: half of a win's XP goes to the
  // style picked and the other half is split over all three (Balanced splits all of it), so a hunter who picks Strength
  // still grows Defense and Speed. `full` ({ strength, defense, speed } true when every part of that style is at level
  // 20): a full style takes nothing and its share goes to the styles still growing (when all three are full it goes on
  // past 20, as W1320 keeps it). The balance sim: the four picks climb within a few points of each other.
  // W1538 — `capped` ({ STR, VIT, INT, FOCUS, WILL } true for a part at level 20): Defense and Speed are the average of two
  // parts, and a part at 20 keeps what it is given past its cap, where the style's level never sees it. While the other part
  // is still growing, the capped part's share goes to it, so the style climbs as fast as one with no part capped (owner
  // 2026-12-12: Speed at 19 was climbing at half speed, WILL at 20 holding half of every Speed gain).
  var TRAIN_STYLES = ['strength', 'defense', 'speed'];
  var TRAIN_PAIRS = [['INT', 'VIT'], ['FOCUS', 'WILL']];
  function trainSplit(xp, style, full, capped) {
    var t = Number(xp) || 0, out = { STR: 0, VIT: 0, INT: 0, FOCUS: 0, WILL: 0 };
    if (style !== 'balanced' && TRAIN_STYLES.indexOf(style) === -1) return out;
    var each = { strength: 0, defense: 0, speed: 0 };
    TRAIN_STYLES.forEach(function (s) { each[s] = style === 'balanced' ? t / 3 : t / 6; });
    if (style !== 'balanced') each[style] += t / 2;
    var f = full || {}, open = TRAIN_STYLES.filter(function (s) { return !f[s]; });
    if (open.length && open.length < 3) {
      var spill = 0;
      TRAIN_STYLES.forEach(function (s) { if (f[s]) { spill += each[s]; each[s] = 0; } });
      open.forEach(function (s) { each[s] += spill / open.length; });
    }
    out.STR = each.strength; out.INT = each.defense; out.VIT = each.defense; out.FOCUS = each.speed; out.WILL = each.speed;
    var c = capped || {};
    TRAIN_PAIRS.forEach(function (p) {
      var a = p[0], b = p[1];
      if (c[a] && !c[b]) { out[b] += out[a]; out[a] = 0; }
      else if (c[b] && !c[a]) { out[a] += out[b]; out[b] = 0; }
    });
    return out;
  }

  // W1676 — the free climb (owner 2026-12-28): "complete everything until the end of D1 ... cap out the XP and stats for all
  // free users right before CIII". C III starts at 1,200. What a free hunter wins past it is LOST (owner 2026-12-29).
  var FREE_XP_CAP = 1199;
  /** How much of `xp` counts for a hunter standing at `total`: all of it for a member, up to 1,199 for a free one. */
  function capXp(total, xp, free) {
    var x = Math.max(0, Number(xp) || 0);
    return free ? Math.min(x, Math.max(0, FREE_XP_CAP - (Number(total) || 0))) : x;
  }

  var API = {
    FREE_XP_CAP: FREE_XP_CAP, capXp: capXp,   // W1676
    xpToNextLevel: xpToNextLevel,
    xpForLevel: xpForLevel,
    statLevel: statLevel,
    compoundPartialFactor: compoundPartialFactor,
    customCompoundSizeFactor: customCompoundSizeFactor,
    customCompoundPartialFactor: customCompoundPartialFactor,
    customCompoundDifficultyFactor: customCompoundDifficultyFactor,
    pacedDailyXp: pacedDailyXp,
    COMPOUND_PARTIAL_TIERS: COMPOUND_PARTIAL_TIERS,
    CUSTOM_COMPOUND_FULL_SIZE: CUSTOM_COMPOUND_FULL_SIZE,
    CUSTOM_COMPOUND_PARTIAL_TIERS: CUSTOM_COMPOUND_PARTIAL_TIERS,
    DAILY_XP_SOFT_CAP_KNEE: DAILY_XP_SOFT_CAP_KNEE,
    DAILY_XP_OVER_CAP_RATE: DAILY_XP_OVER_CAP_RATE,
    MAX_STAT_LEVEL: MAX_STAT_LEVEL,
    MAX_STAT_XP: MAX_STAT_XP,
    creditStatXp: creditStatXp,         // W1320
    STAT_XP_CEILING: STAT_XP_CEILING,   // W1320
    WIN_XP: WIN_XP, WIN_XP_FALLOFF: WIN_XP_FALLOFF, WIN_XP_DAY_CAP: WIN_XP_DAY_CAP, WIN_XP_HOLIDAY: WIN_XP_HOLIDAY, RAID_BOSS: RAID_BOSS,   // 4.0
    WIN_XP_DAY_OWN: WIN_XP_DAY_OWN, WIN_XP_DAY_STEP_UP: WIN_XP_DAY_STEP_UP,   // 4.0.1
    WIN_XP_WEEK: WIN_XP_WEEK, WIN_XP_BOSS_MAX: WIN_XP_BOSS_MAX, WIN_XP_RAID: WIN_XP_RAID,   // W1513
    winXp: winXp, winXpCapped: winXpCapped, cappedWinXp: cappedWinXp, shareXp: shareXp, trainSplit: trainSplit,
    STREAK_XP_WEEK: STREAK_XP_WEEK, STREAK_XP_MONTH: STREAK_XP_MONTH, streakXp: streakXp,
    WALK_ON_MARKS: WALK_ON_MARKS, WALK_ON_SLEEP_HOURS: WALK_ON_SLEEP_HOURS, WALK_ON_XP: WALK_ON_XP, STEP_GOAL_XP: STEP_GOAL_XP, walkOnMarks: walkOnMarks,   // 4.0.2
  };

  if (typeof module !== 'undefined' && module.exports) { module.exports = API; }
  if (global) { global.AwakenedEconomy = API; }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this));
