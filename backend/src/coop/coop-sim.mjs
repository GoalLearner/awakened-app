// Co-op Gates balance sim (docs/COOP_TOWER_SPEC.md, "brutal" targets, owner 2026-12-03).
//   node backend/src/coop/coop-sim.mjs [seeds=1200] [--save]
// For every gate (only Gate 1 exists: owner 2026-12-03, "there is no other gates besides gate 1") and every seed, a
// scaled gate's two hunters are drawn from realistic stat lines (the PvP bot roster in bots.ts and
// the PvP fixtures in combat-core.*.mjs / match-room.itest.mjs / w1233-duel-ults.test.ts), each scaled 0.7x..1.3x in
// power, and the SAME pair + seed is played five ways:
//   none  = coopAutoMove for both hunters, empty bags
//   std   = coopAutoMove, each hunter carries the standard bag (1 Revive, 2 Healing Potions, 1 Food, 1 Attack Tonic)
//   prem  = coopAutoMove, the premium bag (Full Revival, Full Restore, 2 Healing Potions, Attack Tonic)
//   mash  = each hunter fires its strongest available attack at the main monster; never Cover / Hold / Link / a read / an item
//   lone  = coopAutoMove with the standard bag, but the partner is out from round 1 (one hunter alone is obliterated)
//   half  = the standard bag, but each hunter reads only half its turns and mashes the rest (W1563: how people play; the
//           pair that lost to the 975 gate on 2026-12-13 won ~80% of it in 'std'). The target pair's row only.
// A FIXED gate (a `line` in COOP_FLOORS) is the same boss for everyone, so its main-table row is played by the pair it
// is tuned for (W1446: two mid hunters, MAXED.MID; W1496: a strong pair, MAXED.TOP + MAXED.UP), and a second table walks
// maxed pairs by shadow count (floor 103 solo beside them for reference) and repeats the target and the mid pair.
// --save writes the printed table to SIM_RESULTS.txt beside this file.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { _arMulberry32, ARENA_MOVE_LIB } from '../pvp/combat-core.js';
import * as CORE from './coop-core.js';

const BUILDS = [
  // bots.ts ROSTER (Bronze .. Awakened)
  { name: 'Cinderpaw', weaponId: 'unarmed', stats: { STR: 8, VIT: 7, INT: 5, FOCUS: 5, WILL: 4, WLT: 2 } },
  { name: 'Gravel-Jaw', weaponId: 'hammerfall_warmaul', stats: { STR: 11, VIT: 11, INT: 6, FOCUS: 5, WILL: 5, WLT: 3 } },
  { name: 'Ashveil', weaponId: 'kilnforged_warblade', stats: { STR: 16, VIT: 13, INT: 8, FOCUS: 10, WILL: 7, WLT: 3 } },
  { name: 'Mirewright', weaponId: 'vessel_of_refusal', stats: { STR: 10, VIT: 21, INT: 16, FOCUS: 10, WILL: 13, WLT: 4 } },
  { name: 'Stormcaller', weaponId: 'aetherspire_staff', stats: { STR: 10, VIT: 24, INT: 30, FOCUS: 15, WILL: 18, WLT: 4 } },
  { name: 'Quickstep', weaponId: 'ten_thousand_step_blade', stats: { STR: 21, VIT: 19, INT: 13, FOCUS: 30, WILL: 21, WLT: 4 } },
  { name: 'Dusk Warden', weaponId: 'duskforge_greatblade', stats: { STR: 39, VIT: 33, INT: 23, FOCUS: 23, WILL: 20, WLT: 7 } },
  { name: 'Wraithshot', weaponId: 'wraithwind_bow', stats: { STR: 18, VIT: 30, INT: 23, FOCUS: 41, WILL: 33, WLT: 7 } },
  { name: 'The Oathbreaker', weaponId: 'titan_oathblade', stats: { STR: 48, VIT: 42, INT: 29, FOCUS: 29, WILL: 26, WLT: 9 } },
  { name: 'Lady Nightfall', weaponId: 'nightfall_blade', stats: { STR: 45, VIT: 42, INT: 36, FOCUS: 36, WILL: 33, WLT: 9 } },
  { name: 'Ironclad Revenant', weaponId: 'duskforge_greatblade', stats: { STR: 56, VIT: 54, INT: 34, FOCUS: 34, WILL: 34, WLT: 9 } },
  { name: 'Tempest Sovereign', weaponId: 'aetherspire_staff', stats: { STR: 22, VIT: 54, INT: 64, FOCUS: 40, WILL: 44, WLT: 9 } },
  { name: 'The First Flame', weaponId: 'titan_oathblade', stats: { STR: 72, VIT: 62, INT: 42, FOCUS: 42, WILL: 40, WLT: 10 } },
  { name: 'Eclipse Sovereign', weaponId: 'nightfall_blade', stats: { STR: 76, VIT: 68, INT: 50, FOCUS: 50, WILL: 48, WLT: 10 } },
  // PvP fixtures
  { name: 'Alice', weaponId: 'nightfall_blade', stats: { STR: 14, VIT: 10, INT: 6, FOCUS: 9, WILL: 7, WLT: 4 } },        // match-room.itest / smoke
  { name: 'Bob', weaponId: 'wraithwind_bow', stats: { STR: 6, VIT: 12, INT: 8, FOCUS: 11, WILL: 9, WLT: 3 } },             // match-room.itest / smoke
  { name: 'Friend', weaponId: 'nightfall_blade', stats: { STR: 12, VIT: 14, INT: 8, FOCUS: 9, WILL: 7, WLT: 3 } },         // match-room.itest friend
  { name: 'Attune A', weaponId: 'nightfall_blade', stats: { STR: 8, VIT: 30, INT: 20, FOCUS: 8, WILL: 8, WLT: 4 } },        // combat-core.pvp-attune
  { name: 'Attune B', weaponId: 'wraithwind_bow', stats: { STR: 6, VIT: 8, INT: 6, FOCUS: 13, WILL: 11, WLT: 3 } },         // combat-core.pvp-attune
  { name: 'Parity 30s', weaponId: 'titan_oathblade', stats: { STR: 30, VIT: 30, INT: 30, FOCUS: 30, WILL: 30, WLT: 5 } },   // combat-core.parity ults
  { name: 'W1233 top', weaponId: 'duskforge_greatblade', stats: { STR: 81, VIT: 114, INT: 58, FOCUS: 90, WILL: 87, WLT: 13 } }, // w1233-duel-ults.test
  { name: 'Reverie mage', weaponId: 'reverie_staff', stats: { STR: 20, VIT: 30, INT: 40, FOCUS: 22, WILL: 26, WLT: 6 } },
  { name: 'Vigil archer', weaponId: 'vigil_bow', stats: { STR: 26, VIT: 22, INT: 18, FOCUS: 34, WILL: 24, WLT: 6 } },
];

// Maxed hunters, read from v4-next's _arenaSimAscent (invest 'max': BiS relics, sets, maxed upgrades, the execute) on
// 2026-12-03, and the army % as the shadows march strongest first (0 / 10 / 19 / every solo boss).
export const MAXED = Object.freeze({
  NF: { name: 'Maxed Nightfall', weaponId: 'nightfall_blade', exeMax: true, stats: { STR: 122, VIT: 168, INT: 75, FOCUS: 143, WILL: 129, WLT: 20 } },
  DF: { name: 'Maxed Duskforge', weaponId: 'duskforge_greatblade', exeMax: true, stats: { STR: 117, VIT: 167, INT: 72, FOCUS: 140, WILL: 126, WLT: 20 } },
  // W1446 — a mid hunter (a live S III Duskforge build on 2026-12-04, about 600 power): Gate 1's design target since it was halved
  MID: { name: 'Mid Duskforge', weaponId: 'duskforge_greatblade', ultId: 'storm', stats: { STR: 68, VIT: 107, INT: 34, FOCUS: 94, WILL: 83, WLT: 4 } },
  // W1496 — a strong pair (two live S Duskforge builds of the top on 2026-12-08, ~14 shadows each): Gate 1's target since x1.5
  TOP: { name: 'Top Duskforge', weaponId: 'duskforge_greatblade', exeMax: true, ultId: 'dawnbreaker', stats: { STR: 115, VIT: 172, INT: 97, FOCUS: 134, WILL: 119, WLT: 14 } },
  UP: { name: 'Upper Duskforge', weaponId: 'duskforge_greatblade', exeMax: true, ultId: 'storm', stats: { STR: 89, VIT: 128, INT: 41, FOCUS: 106, WILL: 101, WLT: 4 } },
});
export const MID_ARMY = Object.freeze({ label: '13', shadows: 13, pct: 16.5 });
export const TOP_ARMY = Object.freeze({ label: '14', shadows: 14, pct: 18 });
export const ARMY = Object.freeze([{ label: '0', shadows: 0, pct: 0 }, { label: '10', shadows: 10, pct: 19.3 }, { label: '19', shadows: 19, pct: 33.8 }, { label: 'all', shadows: 29, pct: 54.3 }]);
// Floor 103 (the Eternal Juggernaut) for ONE maxed hunter, win% at the same four army steps (tools/sim-ascent.js's
// Arena.simAscent(103, weapon, { invest: 'max', shadows, seed0: 3 }), n 400, v4-next afbb797).
export const F103_SOLO = Object.freeze({ NF: [0, 0.3, 6.5, 41.7], DF: [0, 2.0, 16.0, 57.8] });
export function maxedPair(a, b, step) {
  return [a, b].map((k, i) => Object.assign({}, MAXED[k], { name: MAXED[k].name + ' ' + (i + 1), weaponName: MAXED[k].name, shadows: step.shadows, shadowPct: step.pct }));
}

export const BAGS = Object.freeze({
  none: [],
  std: ['revive', 'potion', 'potion', 'food', 'atk_tonic'],
  prem: ['full_revival', 'full_restore', 'potion', 'potion', 'atk_tonic'],
});
export const MODES = ['none', 'std', 'prem', 'mash', 'lone'];

function scaled(b, k) {
  const stats = {};
  for (const key of Object.keys(b.stats)) stats[key] = Math.max(0, Math.round(b.stats[key] * k));
  return { name: b.name, weaponId: b.weaponId, weaponName: b.name, stats };
}
export function pairFor(seed, floor) {
  const r = _arMulberry32((seed * 2654435761) ^ (floor * 40503) ^ 0x9e3779b9);
  const a = BUILDS[Math.floor(r() * BUILDS.length)], b = BUILDS[Math.floor(r() * BUILDS.length)];
  return [scaled(a, 0.7 + 0.6 * r()), scaled(b, 0.7 + 0.6 * r())];
}

// mash: the strongest available attack (power x hits x acc; the ultimate counts), aimed at the default (main) monster.
export function mashPick(M, sess, i) {
  const legal = M.coopLegalMoves(sess, i);
  const h = sess.hunters[i];
  let best = null, bs = -1;
  for (const m of legal) {
    if (m.kind === 'cover' || m.kind === 'link' || m.kind === 'hold' || m.kind === 'item') continue;
    const mv = m.id === 'ultimate' ? { power: 2.6, acc: 0.99 } : m.id === 'struggle' ? { power: 0.5, acc: 0.95 } : (h.kit.find((x) => x.id === m.id) || ARENA_MOVE_LIB[m.id]);
    const s = (mv.power || 0) * (mv.hits || 1) * (mv.acc != null ? mv.acc : 1);
    if (s > 0 && s > bs) { bs = s; best = m; }
  }
  if (!best) return { moveId: 'struggle' };
  return { moveId: best.id };
}

// One fight. M = the engine module (coop-core.js, or a patched copy from the tuner).
export function play(M, floor, pair, seed, mode) {
  const bag = BAGS[mode === 'mash' ? 'none' : (mode === 'lone' || mode === 'half') ? 'std' : mode];
  const coin = mode === 'half' ? _arMulberry32(seed ^ 0x5bd1e995) : null;
  const sess = M.coopStart(floor, pair.map((h) => Object.assign({}, h, { bag })), seed);
  if (mode === 'lone') { const o = sess.hunters[1]; o.alive = false; o.out = true; o.hp = 0; }
  let guard = 0;
  while (!sess.done && guard++ < 60) {
    const picks = [0, 1].map((i) => (sess.hunters[i].alive ? (mode === 'mash' || (coin && coin() < 0.5) ? mashPick(M, sess, i) : M.coopAutoMove(sess, i)) : null));
    const r = M.coopResolveRound(sess, picks);
    if (!r.ok) throw new Error('illegal pick on gate ' + floor + ' seed ' + seed + ' (' + mode + '): ' + r.code + ' ' + JSON.stringify(picks));
  }
  return M.coopResult(sess);
}

const median = (xs) => { const s = xs.slice().sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };
const pct = (n, d) => (d ? (100 * n / d) : 0);
const pad = (s, n) => String(s).padStart(n);

export function runGate(M, floor, seeds, modes) {
  const W = {}, rounds = [], acc = { cap: 0, downs: 0, revives: 0, items: 0, taunts: 0, ls: 0, cov: 0, rd: 0 };
  (modes || MODES).forEach((m) => { W[m] = 0; });
  const fixed = !!M.COOP_FLOORS[floor - 1].line;
  for (let s = 1; s <= seeds; s++) {
    const pair = fixed ? maxedPair('TOP', 'UP', TOP_ARMY) : pairFor(s, floor);   // W1446 — a fixed gate is played by its target pair (W1496: the strong pair)
    const seed = (s * 7919 + floor * 104729) >>> 0;
    for (const m of (modes || MODES)) {
      const r = play(M, floor, pair, seed, m);
      if (r.won) W[m]++;
      if (m === 'std') {
        rounds.push(r.rounds); if (r.capped) acc.cap++;
        acc.downs += r.stats.downs; acc.revives += r.stats.revives; acc.items += r.stats.items; acc.taunts += r.stats.taunts;
        acc.ls += r.stats.linkStrikes; acc.cov += r.stats.covers; acc.rd += r.stats.reads;
      }
    }
  }
  const row = { floor, name: M.COOP_FLOORS[floor - 1].name, fixed, med: median(rounds), cap: pct(acc.cap, seeds) };
  Object.keys(W).forEach((m) => { row[m] = pct(W[m], seeds); });
  ['downs', 'revives', 'items', 'taunts', 'ls', 'cov', 'rd'].forEach((k) => { row[k] = acc[k] / seeds; });
  return row;
}
export function runSim(seeds, M) {
  const rows = [];
  for (let floor = 1; floor <= (M || CORE).COOP_FLOORS.length; floor++) rows.push(runGate(M || CORE, floor, seeds));
  return rows;
}
// A fixed gate across the army steps: two maxed hunters (Nightfall + Nightfall, Nightfall + Duskforge), three bags.
export function runFixed(M, floor, seeds) {
  const out = [];
  for (const [a, b] of [['NF', 'NF'], ['NF', 'DF']]) {
    for (const [k, step] of ARMY.entries()) {
      const row = { floor, pair: a + '+' + b, army: step.label, solo: F103_SOLO[b][k] };
      for (const bag of ['none', 'std', 'prem']) {
        let w = 0;
        for (let s = 1; s <= seeds; s++) if (play(M, floor, maxedPair(a, b, step), (s * 7919 + floor * 104729) >>> 0, bag).won) w++;
        row[bag] = pct(w, seeds);
      }
      out.push(row);
    }
  }
  for (const [label, a, b, army] of [['TOP+UP', 'TOP', 'UP', TOP_ARMY], ['MID+MID', 'MID', 'MID', MID_ARMY]]) {   // W1496 — the target pair, then the mid pair
    const row = { floor, pair: label, army: army.label, solo: null };
    for (const bag of ['none', 'std', 'prem', 'half']) {
      let w = 0;
      for (let s = 1; s <= seeds; s++) if (play(M, floor, maxedPair(a, b, army), (s * 7919 + floor * 104729) >>> 0, bag).won) w++;
      row[bag] = pct(w, seeds);
    }
    out.push(row);
  }
  return out;
}

export function formatTable(rows, seeds) {
  const out = [];
  out.push('Co-op Gates sim: ' + seeds + ' seeds per gate, ' + BUILDS.length + ' realistic builds, each hunter 0.7x-1.3x power');
  out.push('win% for a coordinating AI pair with no bag / the standard bag / the premium bag, an attack-only pair, and one hunter alone');
  out.push('(rounds, round-cap losses and the per-fight averages are for the standard bag)');
  out.push('');
  out.push(' G  Boss              none    std   prem   mash   lone   med rds  cap%  downs revives items  holds  LinkStrk Covers Reads');
  for (const r of rows) {
    out.push(pad(r.floor, 2) + (r.fixed ? '* ' : '  ') + r.name.padEnd(16) + pad(r.none.toFixed(1), 6) + pad(r.std.toFixed(1), 7) + pad(r.prem.toFixed(1), 7) +
      pad(r.mash.toFixed(1), 7) + pad(r.lone.toFixed(1), 7) + pad(r.med, 9) + pad(r.cap.toFixed(1), 6) +
      pad(r.downs.toFixed(2), 7) + pad(r.revives.toFixed(2), 8) + pad(r.items.toFixed(2), 6) + pad(r.taunts.toFixed(2), 7) +
      pad(r.ls.toFixed(2), 10) + pad(r.cov.toFixed(2), 7) + pad(r.rd.toFixed(2), 6));
  }
  if (rows.some((r) => r.fixed)) out.push('* a fixed gate: played by a strong pair (two S Duskforge hunters, ~14 shadows), its target since W1496 (see the fixed-gate table)');
  out.push('');
  const chk = (label, ok) => out.push((ok ? '  PASS  ' : '  FAIL  ') + label);
  // (the scaled-gate checks of the ten-gate draft, Gate 10 at ~10% and the slide down the gates, come back with a second gate)
  const scaled = rows.filter((r) => !r.fixed);
  if (rows[0] && !rows[0].fixed) chk('standard bag ~40% at Gate 1 (35-45): ' + rows[0].std.toFixed(1), rows[0].std >= 35 && rows[0].std <= 45);
  chk('no bag is at least 8 points harder than the standard bag on every gate: min gap ' + Math.min(...rows.map((r) => r.std - r.none)).toFixed(1), rows.every((r) => r.std - r.none >= 8));
  if (scaled.length) chk('the premium bag adds about 15 points (8-22) on every scaled gate: ' + scaled.map((r) => (r.prem - r.std).toFixed(0)).join(' '), scaled.every((r) => r.prem - r.std >= 8 && r.prem - r.std <= 22));
  chk('an attack-only pair wins <= 5% on every gate: max ' + Math.max(...rows.map((r) => r.mash)).toFixed(1), rows.every((r) => r.mash <= 5));
  chk('one hunter alone is obliterated (<= 2% on every gate): max ' + Math.max(...rows.map((r) => r.lone)).toFixed(1), rows.every((r) => r.lone <= 2));
  chk('median fight 12-25 rounds on every gate', rows.every((r) => r.med >= 12 && r.med <= 25));
  chk('round-cap losses rare (<= 5% on every gate)', rows.every((r) => r.cap <= 5));
  return out.join('\n');
}
export function formatFixed(rows, seeds) {
  if (!rows.length) return '';
  const out = ['', 'Fixed gates: two MAXED hunters by shadows marching, its target pair and the mid pair (' + seeds + ' seeds a cell),',
    'win% with no bag / standard / premium; "F103 solo" = ONE maxed hunter alone on floor 103 with the same shadows (for reference).', '',
    ' G  pair    shadows   none    std   prem   F103 solo'];
  for (const r of rows) out.push(pad(r.floor, 2) + '  ' + r.pair.padEnd(8) + pad(r.army, 7) + pad(r.none.toFixed(1), 7) + pad(r.std.toFixed(1), 7) + pad(r.prem.toFixed(1), 7) + pad(r.solo == null ? '-' : r.solo.toFixed(1), 11));
  out.push('');
  const chk = (label, ok) => out.push((ok ? '  PASS  ' : '  FAIL  ') + label);
  // W1446 (owner 2026-12-04: "let's do the boss size at 50%"): the old targets (two maxed hunters no better than one on
  // floor 103; 25-45% with every shadow) are retired. Maxed pairs now win nearly every time, by his choice.
  // W1496 (owner 2026-12-08: "1.5x"): the target is the strong pair; the mid pair is shown, no longer a target.
  // W1563 (owner 2026-12-19, "needs to be weaker"): 15% weaker. Judged on the pair reading half its turns, not the AI.
  const top = rows.find((r) => r.pair === 'TOP+UP');
  if (top) {
    chk('the strong pair wins 70-90% with the standard bag: ' + top.std.toFixed(1), top.std >= 70 && top.std <= 90);
    chk('and 20-50% when it reads only half its turns: ' + top.half.toFixed(1), top.half >= 20 && top.half <= 50);
  }
  return out.join('\n');
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const seeds = Math.max(1, parseInt(process.argv.find((a) => /^\d+$/.test(a)) || '1200', 10));
  const t0 = performance.now();
  const rows = runSim(seeds);
  const fixedSeeds = Math.max(1, Math.round(seeds / 3));
  const fixedRows = CORE.COOP_FLOORS.filter((f) => f.line).flatMap((f) => runFixed(CORE, f.floor, fixedSeeds));
  const text = formatTable(rows, seeds) + formatFixed(fixedRows, fixedSeeds);
  console.log(text);
  console.log('\n(' + Math.round(performance.now() - t0) + ' ms)');
  if (process.argv.includes('--save')) {
    writeFileSync(join(dirname(fileURLToPath(import.meta.url)), 'SIM_RESULTS.txt'), text + '\n');
    console.log('saved SIM_RESULTS.txt');
  }
}
