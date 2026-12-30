// lib/economy.test.js — regression tests for the pure economy math (W471).
// Zero dependencies — run with `node lib/economy.test.js` (or `npm run test:unit`).
// Locks in the CURRENT behavior of the XP/rank/compound/soft-cap math so future
// economy tuning can't silently regress it.
'use strict';
const assert = require('node:assert');
const E = require('./economy.js');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; }
  catch (e) { failed++; console.error('  ✗ ' + name + '\n      ' + (e && e.message)); }
}

// ── W1676 — the free climb ends at D I ─────────────────────────
test('capSplit: a free hunter stops at 1,199 and the rest is held', () => {
  assert.deepStrictEqual(E.capSplit(1000, 50, true), { now: 50, held: 0 });
  assert.deepStrictEqual(E.capSplit(1180, 50, true), { now: 19, held: 31 });
  assert.deepStrictEqual(E.capSplit(1199, 50, true), { now: 0, held: 50 });
  assert.deepStrictEqual(E.capSplit(9000, 50, true), { now: 0, held: 50 });
});
test('capSplit: a member is never held back', () => {
  assert.deepStrictEqual(E.capSplit(1199, 50, false), { now: 50, held: 0 });
});

// ── xpToNextLevel ──────────────────────────────────────────────
test('xpToNextLevel table values L1..L19', () => {
  const t = [5,15,30,50,75,105,140,180,225,275,330,390,455,525,600,680,765,855,950];
  for (let l = 1; l <= 19; l++) assert.strictEqual(E.xpToNextLevel(l), t[l-1]);
});
test('xpToNextLevel is 0 at the cap and for invalid levels', () => {
  assert.strictEqual(E.xpToNextLevel(20), 0);
  assert.strictEqual(E.xpToNextLevel(0), 0);
  assert.strictEqual(E.xpToNextLevel(-1), 0);
  assert.strictEqual(E.xpToNextLevel(99), 0);
});
test('xpToNextLevel strictly increases L1..L19', () => {
  for (let l = 1; l < 19; l++) assert.ok(E.xpToNextLevel(l+1) > E.xpToNextLevel(l));
});

// ── xpForLevel ─────────────────────────────────────────────────
test('xpForLevel cumulative values', () => {
  assert.strictEqual(E.xpForLevel(1), 0);
  assert.strictEqual(E.xpForLevel(2), 5);
  assert.strictEqual(E.xpForLevel(3), 20);
  assert.strictEqual(E.xpForLevel(20), 6650);
  assert.strictEqual(E.xpForLevel(20), E.MAX_STAT_XP);
});
test('xpForLevel clamps beyond the cap (L99 == L20)', () => {
  assert.strictEqual(E.xpForLevel(99), E.xpForLevel(20));
});

// ── statLevel ──────────────────────────────────────────────────
test('statLevel floors at 1', () => {
  assert.strictEqual(E.statLevel(0), 1);
  assert.strictEqual(E.statLevel(-5), 1);
  assert.strictEqual(E.statLevel(null), 1);
  assert.strictEqual(E.statLevel(undefined), 1);
  assert.strictEqual(E.statLevel(4), 1);
});
test('statLevel boundaries', () => {
  assert.strictEqual(E.statLevel(5), 2);
  assert.strictEqual(E.statLevel(19), 2);
  assert.strictEqual(E.statLevel(20), 3);
  assert.strictEqual(E.statLevel(6650), 20);
  assert.strictEqual(E.statLevel(999999), 20);
});
test('statLevel is the inverse of xpForLevel at thresholds', () => {
  for (let lv = 1; lv <= 20; lv++) assert.strictEqual(E.statLevel(E.xpForLevel(lv)), lv);
});
test('statLevel is monotonically non-decreasing', () => {
  let prev = 0;
  for (let xp = 0; xp <= 7000; xp += 50) { const lv = E.statLevel(xp); assert.ok(lv >= prev); prev = lv; }
});

// ── compoundPartialFactor (W459) ───────────────────────────────
test('compoundPartialFactor tiers', () => {
  assert.strictEqual(E.compoundPartialFactor(0), 1);
  assert.strictEqual(E.compoundPartialFactor(-2), 1);
  assert.strictEqual(E.compoundPartialFactor(1), 0.5);
  assert.strictEqual(E.compoundPartialFactor(3), 0.5);
  assert.strictEqual(E.compoundPartialFactor(4), 0.25);
  assert.strictEqual(E.compoundPartialFactor(8), 0.25);
  assert.strictEqual(E.compoundPartialFactor(9), 0);
  assert.strictEqual(E.compoundPartialFactor(99), 0);
});
test('compoundPartialFactor is non-increasing in missing count', () => {
  let prev = 1;
  for (let m = 0; m <= 20; m++) { const f = E.compoundPartialFactor(m); assert.ok(f <= prev); prev = f; }
});

// ── pacedDailyXp (W461 soft-cap core) ──────────────────────────
test('pacedDailyXp gives full credit below the knee', () => {
  assert.strictEqual(E.pacedDailyXp(100, 0), 100);
  assert.strictEqual(E.pacedDailyXp(200, 500), 200);
  assert.strictEqual(E.pacedDailyXp(50, 700), 50); // lands exactly on 750
});
test('pacedDailyXp gives half credit fully above the knee', () => {
  assert.strictEqual(E.pacedDailyXp(100, 750), 50);
  assert.strictEqual(E.pacedDailyXp(200, 800), 100);
});
test('pacedDailyXp straddling the knee blends full + overage', () => {
  assert.strictEqual(E.pacedDailyXp(100, 700), 75); // 50 full + 50*0.5
});
test('pacedDailyXp honors custom knee/overRate', () => {
  assert.strictEqual(E.pacedDailyXp(100, 900, 1000, 0.5), 100);
  assert.strictEqual(E.pacedDailyXp(100, 1000, 1000, 0.5), 50);
  assert.strictEqual(E.pacedDailyXp(100, 750, 750, 0.25), 25);
});
test('pacedDailyXp passes non-positive raw through (matches creditDailyXP)', () => {
  assert.strictEqual(E.pacedDailyXp(0, 0), 0);
  assert.strictEqual(E.pacedDailyXp(-3, 100), -3);
});
test('pacedDailyXp matches the original creditDailyXP math across a day', () => {
  function ref(raw, before) {
    if (!(raw > 0)) return raw || 0;
    const after = before + raw, KNEE = 750;
    const full = Math.max(0, Math.min(after, KNEE) - Math.min(before, KNEE));
    const over = Math.max(0, after - Math.max(before, KNEE));
    return Math.round(full + over * 0.5);
  }
  let before = 0;
  for (const raw of [120, 300, 250, 400, 90, 600]) {
    assert.strictEqual(E.pacedDailyXp(raw, before), ref(raw, before));
    before += raw;
  }
});

// ── customCompoundSizeFactor (W479) ────────────────────────────
test('customCompoundSizeFactor scales linearly to the full-size cap', () => {
  assert.strictEqual(E.customCompoundSizeFactor(10), 1);    // full Morning rate at 10 habits
  assert.strictEqual(E.customCompoundSizeFactor(5), 0.5);
  assert.strictEqual(E.customCompoundSizeFactor(3), 0.3);
  assert.strictEqual(E.customCompoundSizeFactor(1), 0.1);
});
test('customCompoundSizeFactor caps at 1.0 (custom never beats Morning)', () => {
  assert.strictEqual(E.customCompoundSizeFactor(11), 1);
  assert.strictEqual(E.customCompoundSizeFactor(16), 1);    // a 16-habit custom routine ≤ Morning rate, < Locked-In
  assert.strictEqual(E.customCompoundSizeFactor(999), 1);
});
test('customCompoundSizeFactor is 0 for non-positive / invalid size', () => {
  assert.strictEqual(E.customCompoundSizeFactor(0), 0);
  assert.strictEqual(E.customCompoundSizeFactor(-4), 0);
  assert.strictEqual(E.customCompoundSizeFactor(null), 0);
  assert.strictEqual(E.customCompoundSizeFactor(undefined), 0);
});
test('customCompoundSizeFactor is non-decreasing in size', () => {
  let prev = -1;
  for (let s = 0; s <= 20; s++) { const f = E.customCompoundSizeFactor(s); assert.ok(f >= prev); prev = f; }
});

// ── customCompoundPartialFactor (W479) ─────────────────────────
test('customCompoundPartialFactor full credit when routine complete', () => {
  assert.strictEqual(E.customCompoundPartialFactor(5, 5), 1);
  assert.strictEqual(E.customCompoundPartialFactor(10, 10), 1);
  assert.strictEqual(E.customCompoundPartialFactor(6, 5), 1); // done > size clamps to full
});
test('customCompoundPartialFactor fraction tiers (2/3 → .5, 1/3 → .25)', () => {
  // 3-habit routine
  assert.strictEqual(E.customCompoundPartialFactor(1, 3), 0.25); // 1/3
  assert.strictEqual(E.customCompoundPartialFactor(2, 3), 0.5);  // 2/3
  // 10-habit routine
  assert.strictEqual(E.customCompoundPartialFactor(7, 10), 0.5); // 0.7 ≥ 2/3
  assert.strictEqual(E.customCompoundPartialFactor(4, 10), 0.25);// 0.4 ≥ 1/3
  assert.strictEqual(E.customCompoundPartialFactor(3, 10), 0);   // 0.3 < 1/3 → no credit yet
});
test('customCompoundPartialFactor pays zero below 1/3 done and for invalid input', () => {
  assert.strictEqual(E.customCompoundPartialFactor(1, 10), 0);
  assert.strictEqual(E.customCompoundPartialFactor(0, 5), 0);
  assert.strictEqual(E.customCompoundPartialFactor(3, 0), 0);
  assert.strictEqual(E.customCompoundPartialFactor(2, -1), 0);
});
test('customCompoundPartialFactor is non-decreasing in done (no cliff; W459 parity)', () => {
  for (const size of [3, 4, 5, 8, 10, 12, 16]) {
    let prev = -1;
    for (let done = 0; done <= size; done++) {
      const f = E.customCompoundPartialFactor(done, size);
      assert.ok(f >= prev, `size=${size} done=${done} f=${f} < prev=${prev}`);
      prev = f;
    }
  }
});

// ── customCompoundDifficultyFactor (W485) ──────────────────────
test('customCompoundDifficultyFactor pivots at medium (3 pts -> 1.0x, unchanged)', () => {
  assert.strictEqual(E.customCompoundDifficultyFactor(3), 1);
});
test('customCompoundDifficultyFactor: easy ~0.7x, hard ~1.3x (rebalance both ways)', () => {
  assert.ok(Math.abs(E.customCompoundDifficultyFactor(1) - 0.7) < 1e-9, 'easy(1)=0.7');   // 1 + .15*(1-3) = 0.70
  assert.ok(Math.abs(E.customCompoundDifficultyFactor(2) - 0.85) < 1e-9, 'avg2=0.85');    // 1 + .15*(-1)
  assert.ok(Math.abs(E.customCompoundDifficultyFactor(5) - 1.3) < 1e-9, 'hard(5)=1.3');   // 1 + .15*2
});
test('customCompoundDifficultyFactor clamps to [0.7, 1.5]', () => {
  assert.strictEqual(E.customCompoundDifficultyFactor(10), 1.5);  // 1 + .15*7 = 2.05 -> clamp 1.5
  assert.strictEqual(E.customCompoundDifficultyFactor(99), 1.5);
  assert.strictEqual(E.customCompoundDifficultyFactor(0.5), 0.7); // 1 + .15*(-2.5) = 0.625 -> clamp 0.7
});
test('customCompoundDifficultyFactor is neutral (1.0) for zero/invalid avgPts', () => {
  assert.strictEqual(E.customCompoundDifficultyFactor(0), 1);
  assert.strictEqual(E.customCompoundDifficultyFactor(-4), 1);
  assert.strictEqual(E.customCompoundDifficultyFactor(null), 1);
  assert.strictEqual(E.customCompoundDifficultyFactor(undefined), 1);
});
test('customCompoundDifficultyFactor is non-decreasing in avgPts over its domain (>=1)', () => {
  let prev = -1;
  for (let p = 1; p <= 15; p += 0.25) { const f = E.customCompoundDifficultyFactor(p); assert.ok(f >= prev, `p=${p} f=${f} < ${prev}`); prev = f; }
});

// W1320 — XP past level 20: pts stays capped, the rest goes to `over`, up to 200,000 total; an undo takes `over` first
test('creditStatXp: below the cap it is plain addition, over stays 0', () => {
  assert.deepStrictEqual(E.creditStatXp({ pts: 100 }, 50), { pts: 150, over: 0 });
  assert.deepStrictEqual(E.creditStatXp(undefined, 20), { pts: 20, over: 0 });
});
test('creditStatXp: a credit that crosses the cap splits; at the cap it all goes to over', () => {
  assert.deepStrictEqual(E.creditStatXp({ pts: 6640 }, 25), { pts: 6650, over: 15 });
  assert.deepStrictEqual(E.creditStatXp({ pts: 6650, over: 15 }, 40), { pts: 6650, over: 55 });
});
test('creditStatXp: the total stops at 200,000', () => {
  assert.strictEqual(E.STAT_XP_CEILING, 200000);
  const r = E.creditStatXp({ pts: 6650, over: 200000 - 6650 - 10 }, 500);
  assert.deepStrictEqual(r, { pts: 6650, over: 200000 - 6650 });
  assert.strictEqual(r.pts + r.over, 200000);
});
test('creditStatXp: an undo takes from over first, then from pts, never below 0', () => {
  assert.deepStrictEqual(E.creditStatXp({ pts: 6650, over: 30 }, -20), { pts: 6650, over: 10 });
  assert.deepStrictEqual(E.creditStatXp({ pts: 6650, over: 10 }, -25), { pts: 6635, over: 0 });
  assert.deepStrictEqual(E.creditStatXp({ pts: 5 }, -25), { pts: 0, over: 0 });
});
test('creditStatXp: a credit then its undo is a round trip at the cap', () => {
  const a = E.creditStatXp({ pts: 6650, over: 100 }, 35);
  assert.deepStrictEqual(E.creditStatXp(a, -35), { pts: 6650, over: 100 });
});
test('creditStatXp: legacy pts above the cap is clamped on the next credit, as before', () => {
  assert.deepStrictEqual(E.creditStatXp({ pts: 7000 }, 10), { pts: 6650, over: 10 });
});

// ── 4.0 boss-win XP (4.0.1: a day's boss pays by how hard it is for you) ──
test('a day boss of your own rank pays 25 at every rank: four fill the day', () => {
  assert.deepStrictEqual(['E', 'D', 'C', 'B', 'A', 'S'].map((r) => E.winXp(r, r, 'daily')), [25, 25, 25, 25, 25, 25]);
  assert.strictEqual(E.winXp('S', 'S+', 'daily'), 25);
  assert.strictEqual(4 * E.winXp('S', 'S', 'daily'), E.WIN_XP_DAY_CAP);
});
test('and less the further you have outgrown it, never nothing', () => {
  assert.deepStrictEqual(['E', 'D', 'C', 'B', 'A', 'S', 'S+'].map((r) => E.winXp('E', r, 'daily')), [25, 13, 7, 3, 3, 3, 3]);
  assert.deepStrictEqual(['C', 'B', 'A', 'S'].map((r) => E.winXp('C', r, 'daily')), [25, 13, 7, 3]);
  // an S hunter's whole steps road (E to S) in one walk: about half the day
  assert.strictEqual(['E', 'D', 'C', 'B', 'A', 'S'].reduce((t, b) => t + E.winXp(b, 'S', 'daily'), 0), 54);
  for (const b of 'EDCBAS') for (const h of ['E', 'D', 'C', 'B', 'A', 'S', 'S+']) assert.ok(E.winXp(b, h, 'daily') >= 1);
});
test('a boss above you pays 10 more a rank, an unknown rank nothing', () => {
  assert.deepStrictEqual(['E', 'D', 'C', 'B', 'A', 'S'].map((b) => E.winXp(b, 'E', 'daily')), [25, 35, 45, 55, 65, 75]);
  assert.strictEqual(E.winXp('S', 'E', 'coop'), 75);
  assert.strictEqual(E.winXp('S', 'A', 'coop'), 35);
  assert.strictEqual(E.winXp('Z', 'E', 'daily'), 0);
  // W1487 — the Holiday Gate's two (rank 'H') pay a flat 2 at every rank (owner 2026-12-06)
  assert.deepStrictEqual(['E', 'D', 'C', 'B', 'A', 'S', 'S+'].map((r) => E.winXp('H', r, 'daily')), [2, 2, 2, 2, 2, 2, 2]);
  assert.strictEqual(E.WIN_XP_HOLIDAY, 2);
});
test('weekly, raid and Worldgate', () => {
  // W1513 — owner 2026-12-10: no boss pays more than 100; a week's boss has its own table, 100 at S (was three times: 60 to 225)
  assert.deepStrictEqual(['E', 'D', 'C', 'B', 'A', 'S'].map((r) => E.winXp(r, r, 'weekly')), [25, 35, 45, 60, 80, 100]);
  assert.deepStrictEqual(['S', 'A', 'B', 'C'].map((h) => E.winXp('S', h, 'weekly')), [100, 100, 100, 100]);   // a boss above you pays its own
  assert.deepStrictEqual(['B', 'A', 'S', 'S+'].map((h) => E.winXp('B', h, 'weekly')), [60, 30, 15, 15]);   // S+ counts as S
  assert.strictEqual(E.winXp('E', 'S', 'weekly'), 3);
  assert.strictEqual(E.winXp('S', 'E', 'raid'), 100);   // W1515 — every won raid pays 100
  assert.strictEqual(E.winXp('', 'E', 'worldgate'), 50);
  assert.deepStrictEqual(['daily', 'coop', 'weekly', 'raid', 'worldgate'].map(E.winXpCapped), [true, true, false, false, false]);
});
test('a co-op win pays the share that was done', () => {
  assert.strictEqual(E.shareXp(30, 9091 / 13545), 20);
  assert.strictEqual(E.shareXp(30, 4238 / 13545), 9);
  assert.strictEqual(E.shareXp(30, 216 / 13545), 1);
  assert.strictEqual(E.shareXp(30, 0), 0);
  assert.strictEqual(E.shareXp(30, null), 30);
  assert.strictEqual(E.shareXp(30, 4), 30);
  assert.strictEqual(E.shareXp(0, 0.5), 0);
  // the raid's 1,800, by the shares of a real clear
  // W1515 — the app passes a raid share of 1 (did something) or 0 (nothing done): 100 or nothing (W1513 split 600 by share)
  assert.deepStrictEqual([1, 0].map((s) => E.shareXp(E.winXp('S', 'C', 'raid'), s)), [100, 0]);
  assert.strictEqual(E.shareXp(E.winXp('S', 'C', 'raid'), null), 100);
  // W1513 — every boss, every hunter, every kind: never past 100
  for (const b of ['E', 'D', 'C', 'B', 'A', 'S', 'H']) for (const h of ['E', 'D', 'C', 'B', 'A', 'S', 'S+'])
    for (const k of ['daily', 'coop', 'multi', 'weekly', 'raid', 'worldgate']) for (const s of [null, 1, 0.5, 1 / 6])
      assert.ok(E.shareXp(E.winXp(b, h, k), s) <= E.WIN_XP_BOSS_MAX, b + ' ' + h + ' ' + k + ' ' + s);
});
test('a boss of two or three days pays its rank, outside the day', () => {
  assert.strictEqual(E.winXp('B', 'B', 'multi'), 45);   // days of work keep their rank's pay
  assert.strictEqual(E.winXp('S', 'A', 'multi'), 75);
  assert.strictEqual(E.winXp('E', 'S', 'multi'), 2);
  assert.strictEqual(E.winXpCapped('multi'), false);
});
test('a day of solo and co-op wins pays 100 and no more', () => {
  assert.strictEqual(E.cappedWinXp(75, 0), 75);
  assert.strictEqual(E.cappedWinXp(75, 75), 25);
  assert.strictEqual(E.cappedWinXp(75, 100), 0);
  assert.strictEqual(E.cappedWinXp(2, 900), 0);
  let paid = 0;
  for (let i = 0; i < 28; i++) paid += E.cappedWinXp(20, paid);
  assert.strictEqual(paid, 100);
});
test('training: every win trains all three, the pick gets the most, a full style passes its share on', () => {
  const sum = (o) => Object.keys(o).reduce((a, k) => a + o[k], 0);
  // 60 XP, all of it training (W1575, was half): 30 to the pick, 10 to each style (the pick too).
  assert.deepStrictEqual(E.trainSplit(60, 'strength'), { STR: 40, VIT: 10, INT: 10, FOCUS: 10, WILL: 10 });
  assert.deepStrictEqual(E.trainSplit(60, 'defense'), { STR: 10, VIT: 40, INT: 40, FOCUS: 10, WILL: 10 });
  assert.deepStrictEqual(E.trainSplit(60, 'speed'), { STR: 10, VIT: 10, INT: 10, FOCUS: 40, WILL: 40 });
  assert.deepStrictEqual(E.trainSplit(60, 'balanced'), { STR: 20, VIT: 20, INT: 20, FOCUS: 20, WILL: 20 });
  assert.deepStrictEqual(E.trainSplit(60, 'strength', { strength: true }), { STR: 0, VIT: 30, INT: 30, FOCUS: 30, WILL: 30 });
  assert.deepStrictEqual(E.trainSplit(60, 'balanced', { strength: true, defense: true }), { STR: 0, VIT: 0, INT: 0, FOCUS: 60, WILL: 60 });
  assert.deepStrictEqual(E.trainSplit(60, 'speed', { strength: true, defense: true, speed: true }), { STR: 10, VIT: 10, INT: 10, FOCUS: 40, WILL: 40 });
  assert.strictEqual(sum(E.trainSplit(60, 'nonsense')), 0);
});
test('training (W1538): a part at 20 passes its share to the other part of its style', () => {
  const sum = (o) => Object.keys(o).reduce((a, k) => a + o[k], 0);
  // WILL at 20, FOCUS still growing: Speed's 20 + 20 all go to FOCUS, so Speed's average climbs the same 20.
  assert.deepStrictEqual(E.trainSplit(60, 'balanced', {}, { WILL: true }), { STR: 20, VIT: 20, INT: 20, FOCUS: 40, WILL: 0 });
  assert.deepStrictEqual(E.trainSplit(60, 'speed', {}, { FOCUS: true }), { STR: 10, VIT: 10, INT: 10, FOCUS: 0, WILL: 80 });
  assert.deepStrictEqual(E.trainSplit(60, 'defense', {}, { VIT: true }), { STR: 10, VIT: 0, INT: 80, FOCUS: 10, WILL: 10 });
  // Both parts at 20 is a full style: `full` passes it on, and the pair rule leaves it alone.
  assert.deepStrictEqual(E.trainSplit(60, 'balanced', { speed: true }, { FOCUS: true, WILL: true }), { STR: 30, VIT: 30, INT: 30, FOCUS: 0, WILL: 0 });
  // All three full: past 20 for everyone, as before.
  const all = { STR: true, VIT: true, INT: true, FOCUS: true, WILL: true };
  assert.deepStrictEqual(E.trainSplit(60, 'balanced', { strength: true, defense: true, speed: true }, all), E.trainSplit(60, 'balanced'));
  // Strength is one part: STR at 20 alone changes nothing here.
  assert.deepStrictEqual(E.trainSplit(60, 'balanced', {}, { STR: true }), E.trainSplit(60, 'balanced'));
  // Nothing is lost or made: the same total as with no part capped.
  assert.strictEqual(sum(E.trainSplit(60, 'balanced', {}, { WILL: true, INT: true })), sum(E.trainSplit(60, 'balanced')));
});

test('training (W1575): stats climb with the tiers', () => {
  // A Balanced hunter who has earned a tier's XP from wins alone: level 7 at C, 12 at B, 15 at A, 18 at S, 20 before S+.
  const at = (rankXp) => E.statLevel(E.trainSplit(rankXp, 'balanced').STR + 1e-6);
  assert.deepStrictEqual([1200, 4500, 9000, 16000, 48000].map(at), [7, 12, 15, 18, 20]);
});

test('W1600: the daily goal pays a flat 10, outside the 100 a day', () => {
  assert.strictEqual(E.STEP_GOAL_XP, 10);
  assert.strictEqual(E.winXpCapped('goal'), false);
});

console.log('economy.js: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
