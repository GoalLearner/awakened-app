// ─────────────────────────────────────────────────────────────────────────
// coop-core.js — the Co-op Tower battle engine (docs/COOP_TOWER_SPEC.md §1–4).
//
// Two live friends vs a boss gate (the code says "floor"). Only Gate 1 exists (owner 2026-12-03: "there is no other gates
// besides gate 1"); later gates are designed one at a time. The SERVER runs
// every round (the CoopRoom Durable Object); phones only render the view + events.
// Pure and deterministic: everything random comes from the seeded mulberry32 in
// combat-core.js, there is no I/O, no Date, no Math.random. The DO rebuilds a fight
// with coopReplay(floor, hunters, seed, history) exactly as MatchRoom replays PvP.
//
// NO FORK OF THE COMBAT MATH. Every blow (a hunter's kit move or ultimate, a monster's
// move, the storm) runs through combat-core's _arExecMove on a SCRATCH duel session:
// the acting hunter is loaded into the 'p' slot and the foe into 'b' (the client's
// floor-101 duo swap, reversed: there it is one hunter vs many foes, here many vs one).
// Damage-over-time and cooldown ticks run through combat-core's _arEndTurn, once per
// combatant per round, with an empty dummy on the other side. combat-core.js is NOT
// modified (PvP must stay byte-identical; see combat-core.parity.mjs).
//
// THE CO-OP LAYER (all of it lives here):
//   • a damage multiplier m (Cover 50%, a HEAVY read 20%, armor 30%, a guarded storm 50%)
//     is applied by scaling the ATTACKER's attack by m^(1/γ) for that one blow. Every hit in
//     the engine is ∝ attack^γ (γ = _DMG_GAMMA = 1.5, crits included), so this scales the
//     blow by exactly m before the engine's per-hit cap, and the HP clamp stays truthful.
//     For m < 1 the lost attack is moved into edge so the attacker's total power (used by
//     the outclass check and the burn/bleed magnitude) does not move.
//   • Enrage (+8% attack per stack) and the twin's enrage scale the foe's attack stat itself.
//   • Target calls, Cover, the Link meter + Link Strike, reads, stagger, and the twist toolbox for later gates
//     (armor, doom, summons, adapt, tether, enrage, twins, storm, boss forms). No live gate uses a twist yet; the tests
//     run each one on a draft gate (coopStart opts.draft, coop-drafts.fixture.js).
//
// FOE SCALING (so every floor is a fight for THIS pair):
//   line   = the pair's average stat line: Ā = mean(attack × weapon attune), D̄ = mean(defense),
//            Ē = mean(edge) (Ā + D̄ + Ē ≈ the pair's average power). If the average power is
//            below the floor's recPower the line is lifted proportionally up to recPower.
//   foe.defense = Ā × tough_f     (tough: how many hits it takes; hit share ∝ (1/tough)^1.5)
//   foe.attack  = D̄ × fero_f      (fero: how hard it hits;        hit share ∝ fero^1.5)
//   foe.edge    = Ē × 1.0 (capped below its attack/defense, so it never reads as a trickster)
//   foe max HP  = combat-core's 40 + 2.2 × defense
// tough_f / fero_f are the per-floor curve in COOP_FLOORS (× a per-foe and per-form factor),
// tuned with coop-sim.mjs against the §3 fun targets (results in SIM_RESULTS.txt).
// FIXED GATES (owner 2026-12-03: "fixed strength", then "at least ... floor 103", meaning its DIFFICULTY): a gate with a
// `line` ignores the pair. foe.attack / defense / edge = the line (× the per-foe factors; a form's fero still multiplies
// attack), the same boss for everyone: a gear check, and a weak hunter can be one-tapped (combat-core lifts its per-hit
// cap at 3× power). W1446 (owner 2026-12-04: "let's do the boss size at 50%", "no one is getting gear like me and
// rendiesel anytime soon"): Gate 1's line is HALF its first tuning (that one matched two maxed hunters with the standard
// bag to one maxed hunter on floor 103). W1496 (owner 2026-12-08: "1.5x", a mythic's boss): 75% of that first tuning.
// Its target is now a strong pair (two S Duskforge hunters of the live top, ~14 shadows); two mid hunters (power ~600)
// no longer win. W1563: 15% weaker, that pair now ~80% played perfectly and ~30% reading half its turns (coop-sim.mjs).
// ─────────────────────────────────────────────────────────────────────────
import {
  ETERNAL, ARENA_MOVE_LIB, WEAPON_MOVES, SHADOW_PCT_MAX, SHADOWS_MAX, SURGE_DEALT_K, SURGE_TAKEN_K,
  _arMulberry32, _arExecMove, _arEndTurn, _arenaArchOf, _arenaSideOdds,
  buildCombatant, ultMoveFor, ultIdFor, ultIdValid,
} from '../pvp/combat-core.js';

// ── Copied from combat-core.js (not exported there; copied rather than touching that file) ──
const _HP_BASE = 40, _HP_PER_DEF = 2.2;                       // combat-core.js line 30
const _DMG_SHARE = 0.09, _DMG_GAMMA = 1.5;                    // combat-core.js line 34
const _ATK_CLAMP = [0.25, 2.0], _ARMOR_SHRED_MIN = 0.40;      // combat-core.js line 39
const _ACC_EDGE_COEF = 0.20, _ACC_EDGE_MAXBONUS = 0.08;       // combat-core.js line 41
function _arenaMaxHP(c) { return Math.max(20, Math.round(_HP_BASE + (c.defense || 0) * _HP_PER_DEF)); }   // combat-core _arenaMaxHP
function _arBlankStatus() { return { mods: [], stun: 0, guard: 0 }; }                                        // combat-core _arBlankStatus
function _arClamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }                                       // combat-core _arClamp
function _arGapDmg(atk, defEff) { return Math.pow(Math.max(0, atk) / Math.max(0.05, defEff), _DMG_GAMMA); }  // combat-core _arGapDmg
function _arStatAtkMult(s) { let m = 1; s.mods.forEach((x) => { if (x.k === 'atk') m *= (1 + x.mag); }); return _arClamp(m, _ATK_CLAMP[0], _ATK_CLAMP[1]); }   // combat-core _arStatAtkMult
function _arStatArmorShred(s) { let m = 1; s.mods.forEach((x) => { if (x.k === 'shred') m *= (1 - x.mag); }); return Math.max(_ARMOR_SHRED_MIN, m); }           // combat-core _arStatArmorShred
function _arStruggleMove() { return { id: 'struggle', name: 'Struggle', gl: 'sword', power: 0.5, acc: 0.95, cd: 0, desc: 'A desperate blow.' }; }        // combat-core _arStruggleMove
function _arAccBonusOf(c) {                                                                                  // combat-core _arAccBonusOf
  const tot = (c.attack || 0) + (c.defense || 0) + (c.edge || 0) || 1e-6;
  return Math.min(_ACC_EDGE_MAXBONUS, ((c.edge || 0) / tot) * _ACC_EDGE_COEF);
}

// ── Copied from app.js (the Ascent's badge words + move families, W1139/W1348; client-only there) ──
const _CURSE_FX = /^(atkDown|defDown|stun|burn|bleed|blind)$/;
function _arMoveWord(mv, pFrac) {                                                                            // app.js _arMoveWord
  if (!mv) return null;
  const pw = (mv.power || 0) * (mv.hits || 1), fx = mv.fx;
  if (pw <= 0) return fx && fx.t === 'atkUp' ? 'CHARGE' : 'GUARD';
  if ((mv.exe && pFrac <= mv.exe.thr) || pw > 1.5) return 'HEAVY';
  if (fx && _CURSE_FX.test(fx.t)) return 'CURSE';
  return 'STRIKE';
}
function _arMoveFamily(mv) {                                                                                 // app.js _arMoveFamily
  if (!mv) return null;
  const t = mv.fx && mv.fx.t;
  if ((mv.power || 0) > 0) return (t && _CURSE_FX.test(t)) ? 'curse' : 'attack';
  if (t === 'defUp' || t === 'guard') return 'guard';
  if (t === 'guardCleanse' || t === 'bulwark') return 'cleanse';
  if (t === 'dodge') return 'dodge';
  if (t === 'atkUp') return 'setup';
  if (t === 'heal') return 'heal';
  return 'other';
}

// ── Modeled on match-room.ts sanitizeCombatant + sanitizeArmyAndUlt (own-key weapon allowlist, bounded ultimate /
//    army), with co-op's own stat bounds: PvP's 120 a stat / 480 in all would cut a maxed hunter (about STR 122,
//    VIT 168, 658 in all) to about 73%, and the fixed gates are tuned against maxed hunters. coop-core.test.ts checks
//    the rest still agrees with PvP. ──
const MAX_STAT = 300, MAX_STAT_TOTAL = 1500;
const STAT_KEYS = ['STR', 'VIT', 'INT', 'FOCUS', 'WILL', 'WLT'];
function _sanitize(raw) {
  const stats = {};
  const src = (raw && raw.stats) || {};
  for (const k of STAT_KEYS) {
    let v = Number(src[k]);
    if (!Number.isFinite(v) || v < 0) v = 0;
    stats[k] = Math.min(MAX_STAT, Math.round(v));
  }
  const total = STAT_KEYS.reduce((a, k) => a + stats[k], 0);
  if (total > MAX_STAT_TOTAL) { const f = MAX_STAT_TOTAL / total; for (const k of STAT_KEYS) stats[k] = Math.floor(stats[k] * f); }
  let weaponId = String((raw && raw.weaponId) || 'unarmed');
  if (!Object.prototype.hasOwnProperty.call(WEAPON_MOVES, weaponId)) weaponId = 'unarmed';
  let avatar = String((raw && raw.avatar) || '');
  if (!/^avatar[a-z0-9_-]{0,40}\.png$/i.test(avatar)) avatar = '';
  const out = {
    name: String((raw && raw.name) || 'Hunter').slice(0, 40),
    weaponId, weaponName: String((raw && raw.weaponName) || '').slice(0, 60), stats, avatar,
  };
  if (raw && raw.exeMax === true) out.exeMax = true;
  if (raw && ultIdValid(raw.ultId)) out.ultId = String(raw.ultId);
  const n = Math.floor(Number(raw && raw.shadows));
  if (Number.isFinite(n) && n > 0) out.shadows = Math.min(SHADOWS_MAX, n);
  const pct = Number(raw && raw.shadowPct);
  if (Number.isFinite(pct) && pct > 0) out.shadowPct = Math.round(Math.min(SHADOW_PCT_MAX, pct) * 100) / 100;
  if (raw && Array.isArray(raw.bag)) out.bag = _sanitizeBag(raw.bag);
  return out;
}
// The bag (Co-op Gates §2): known supplies only, 5 slots, at most one Full Restore, and ONE revive item (a Revive or a
// Full Revival), so a pair can lift each other at most twice a fight (four lifts made a wipe rare: measured in the sim).
// The build a co-op fight takes (the room and the invite handler clean every build with this, not PvP's clamps).
export function coopSanitize(raw) { return _sanitize(raw); }
/** The fighting power of a build (raw; the app shows x10), weapon, army and all, as the gate itself would seat it. */
export function coopPower(raw) { const p = Number(buildCombatant(_sanitize(raw)).power); return Number.isFinite(p) && p > 0 ? p : 0; }
function _sanitizeBag(list) {
  const bag = [], per = {};
  let lifts = 0;
  for (const x of list.slice(0, 40)) {
    const id = String(x || '');
    const it = Object.prototype.hasOwnProperty.call(COOP_ITEMS, id) ? COOP_ITEMS[id] : null;
    if (!it || bag.length >= COOP_RULES.bagSlots) continue;
    if (it.max && (per[id] || 0) >= it.max) continue;
    if (it.revive && lifts >= COOP_RULES.bagLifts) continue;
    if (it.revive) lifts++;
    per[id] = (per[id] || 0) + 1;
    bag.push(id);
  }
  return bag;
}

// ── The co-op rules (sim-tuned; see SIM_RESULTS.txt) ──
export const COOP_RULES = Object.freeze({
  roundCap: 40,
  linkMax: 100, linkBoth: 15, linkRead: 20, linkCover: 25,   // §2 Link gains
  linkPower: 2.2,                                            // Link Strike: each hunter's basic blow × 2.2, no armor
  coverCd: 2, coverMult: 0.5,                                // Cover: the coverer takes the blow at 50%
  heavyReadMult: 0.2,                                        // HEAVY read: −80%
  stancePrio: 2,                                             // a hunter's power-0 move (guard, focus, heal...) goes up first
  threatW: 1.5, lowW: 0.8,                                   // target calls: weight = 1 + threatW·(share of last round's damage) + lowW·(missing HP)
  bondLink: [[10, 30], [6, 20], [3, 10]],                    // bond ≥ 10 / 6 / 3 → Link starts at 30 / 20 / 10
  formAt: [0.66, 0.33],                                      // a boss without its own formAt turns at 66% and 33%
  spawnHpFrac: 0.15,                                         // a Spawn's HP bar (display) = 15% of its mother's
  holdCd: 3, holdRounds: 2, holdMult: 0.7,                   // Hold: the boss's single-target blows go to the holder at 70%, this round and the next
  downRounds: 2,                                             // a hunter at 0 is down for 2 rounds; a revive item lifts them, else they are out
  aloneMult: 1.6,                                            // the last hunter standing takes the boss's blows 1.6x (owner: one hunter alone "will get obliterated")
  bagSlots: 5, bagLifts: 1,                                  // supplies a hunter may carry into a gate; revive items among them
});
const R_ = COOP_RULES;

// Supplies (owner 2026-12-03: "health revival...and healing, potion boosts, food", "Full Restore and Full Revival which
// are the most expensive items", 5 bag slots). Using one is the hunter's turn and goes up first in the round. Prices live
// in the app's shop; the server only clamps what a hunter carries. heal / revive = a share of max HP (of the target's).
// A heal goes on yourself or your standing ally (owner: "Let healing items work on my ally too"; the pick's target);
// a revive lifts the downed ally; a tonic is yours.
export const COOP_ITEMS = Object.freeze({
  food:         Object.freeze({ id: 'food',         name: 'Food',           heal: 0.15 }),
  potion:       Object.freeze({ id: 'potion',       name: 'Healing Potion', heal: 0.35 }),
  atk_tonic:    Object.freeze({ id: 'atk_tonic',    name: 'Attack Tonic',   mod: Object.freeze({ k: 'atk', kind: 'tonic', mag: 0.3, dur: 5 }) }),
  guard_tonic:  Object.freeze({ id: 'guard_tonic',  name: 'Guard Tonic',    mod: Object.freeze({ k: 'def', kind: 'tonic', mag: -0.3, dur: 5 }) }),
  revive:       Object.freeze({ id: 'revive',       name: 'Revive',         revive: 0.3 }),
  full_restore: Object.freeze({ id: 'full_restore', name: 'Full Restore',   heal: 1.0, max: 1 }),
  full_revival: Object.freeze({ id: 'full_revival', name: 'Full Revival',   revive: 1.0, max: 1 }),
});
const AI_SAFE_ITEMS = new Set(['food', 'potion', 'revive']);   // what the AI may spend for an away hunter

// Move families that answer a badge (spec §2 "Reads").
const READ_HEAVY = new Set(['guard', 'cleanse', 'dodge']);   // guard / dodge vs HEAVY (and the DOOM blow)
const READ_CURSE = new Set(['cleanse', 'guard']);            // cleanse / ward vs CURSE
const GUARDING = new Set(['guard', 'cleanse']);              // "guarding halves" the storm
const FX_SELF = new Set(['atkUp', 'defUp', 'dodge', 'guard', 'guardCleanse', 'bulwark', 'heal']);

// ── Gates (owner 2026-12-03: "I want these floors to be difficult...boss floors...Every floor is a different boss",
//    then "gates instead of floors"; then "there is no other gates besides gate 1": Gate 1 is the only gate, the next
//    ones are designed one at a time). Every gate is a boss with a harder second form at half health (formAt). The code
//    keeps the word "floor" (the API, the D1 tables); players only see "Gate". No rank letters (owner: "No rank letters...these gates are like bosses that give good drops"): toll = the
//    souls each hunter pays to enter, souls = the kill's souls; both rise with the gate (starting numbers, to tune).
//    tough / fero = the gate curve (see FOE SCALING above); a form's fero multiplies the gate's. badgeNames = the
//    boss's name for each move. Every number here was tuned with coop-sim.mjs (SIM_RESULTS.txt). Cycles lean on
//    telegraphed HEAVYs: a read or a Cover answers those, which is what separates a coordinating pair from two hunters
//    who just attack. ──
const ART = (n) => 'assets/arena/' + n + '.webp';
const HALF = [0.5];                       // a two-form boss turns at half health
const FLOOR_DEFS = [
  { floor: 1, toll: 100, souls: 1500, name: 'The Gatewarden', art: ART('boss_g1b'), twist: 'Target calls', tagline: 'It calls its target. Past half, the heavy blows come faster.',
    // FIXED (see FIXED GATES above). recPower = the power a hunter needs for a real chance (raw; the app shows x10):
    // W1446 — half size (was recPower 1300, line 843 / 1389 / 449). A mid hunter is about 600, a maxed one with every
    // shadow about 1,350. W1496 (owner 2026-12-08, "since this boss drops a mythic ... he needs to be buffed", then
    // "1.5x"): the strong pairs were killing it in 5 to 7 rounds; x1.5 (was recPower 650, line 421.5 / 694.5 / 224.5).
    // W1563 (owner 2026-12-19, "needs to be weaker because me and galilea got destroyed by it"): 15% weaker. Their two
    // losses were on 12/13, at recPower 975, line 632.25 / 1041.75 / 336.75. The AI pair read every heavy and won most
    // of those fights, so this was picked on a pair that reads only half its turns (68% -> 91%, standard bag).
    recPower: 830, line: { attack: 537.5, defense: 885.5, edge: 286.25 }, boss: true, formAt: HALF,
    badgeNames: { slash: "Warden's Thrust", cleave: 'Gate Slam', oathstrike: 'The Gate Falls' },
    foes: [{ name: 'The Gatewarden' }],
    forms: [
      { form: 1, name: 'Sentinel', fero: 1.0, mech: {}, cycle: ['slash', 'cleave', 'slash', 'oathstrike'] },
      { form: 2, name: 'Unbarred', fero: 1.15, mech: {}, cycle: ['cleave', 'oathstrike', 'slash'] },
    ] },
];
function _deepFreeze(o) { Object.values(o).forEach((v) => { if (v && typeof v === 'object') _deepFreeze(v); }); return Object.freeze(o); }
function _gateDef(d) {
  const mech = d.forms ? d.forms[0].mech : d.mech;
  return Object.assign({}, d, { mech, recPower: d.recPower });
}
export const COOP_FLOORS = _deepFreeze(FLOOR_DEFS.map(_gateDef));

// Special monster actions (not in ARENA_MOVE_LIB; never run through a kit).
const SUMMON_MOVE = Object.freeze({ id: 'summon', name: 'Summon', gl: 'magic', power: 0, acc: 1, cd: 0 });
const DOOM_MOVE = Object.freeze({ id: 'doom', name: 'Doom', gl: 'magic', power: 0, acc: 1, cd: 0 });
function _stormMove(st) { return { id: 'storm', name: 'Storm', gl: 'magic', power: st.power, acc: 1, cd: 0, pierce: true }; }

// ── small helpers ──
const _hid = (i) => 'h' + i;
function _foe(sess, id) { for (const f of sess.foes) if (f.id === id) return f; return null; }
function _mains(sess) { return sess.foes.filter((f) => f.kind === 'main'); }
function _aliveMains(sess) { return sess.foes.filter((f) => f.kind === 'main' && f.alive); }
function _aliveSpawns(sess) { return sess.foes.filter((f) => f.kind === 'spawn' && f.alive); }
function _bothUp(sess) { return sess.hunters[0].alive && sess.hunters[1].alive; }
function _linkReady(sess) { return sess.link >= R_.linkMax && _bothUp(sess); }
function _sessMech(sess) {   // union of the live monsters' twists (adapt / tether act on the hunters)
  const m = {};
  _aliveMains(sess).forEach((f) => Object.assign(m, f.mech));
  return m;
}
// Armor is up unless two hunters cracked it (a lone survivor cannot: "unless BOTH hunters hit it in the same round").
function _armored(sess, f) { return !!(f.alive && f.kind === 'main' && f.mech.armor && sess.round > f.armorUntil); }
function _gate(f) { if (f.gate != null && f.hp < f.max * f.gate) f.hp = f.max * f.gate; }
function _foeAtkScale(f) { return (1 + ((f.mech.enrage && f.mech.enrage.step) || 0) * (f.enrage || 0)) * (f.enraged ? f.enragedMult : 1); }
function _kitMove(f, id) { return f.kit.find((m) => m.id === id) || null; }
function _moveName(f, mv) { return (f.names && f.names[mv.id]) || mv.name; }
function _addLink(sess, n, why, ev) {
  const before = sess.link;
  sess.link = Math.min(R_.linkMax, sess.link + n);
  if (sess.link !== before) ev.push({ t: 'link', amt: sess.link - before, total: sess.link, why, ready: sess.link >= R_.linkMax || undefined });
}

// ── building the fight ──
function _mkHunter(raw, i) {
  const clean = _sanitize(raw);
  const c = buildCombatant(clean);
  const max = _arenaMaxHP(c);
  return {
    id: _hid(i), i, c, name: c.name, avatar: clean.avatar, weaponName: c.weaponName,
    hp: max, max, S: _arBlankStatus(), cd: {}, alive: true,
    crit: _arenaSideOdds(c).crit, accB: _arAccBonusOf(c), attuned: c.attuned != null ? c.attuned : 1,
    kit: c.kit, ultId: c.ultId, shadows: c.shadows | 0, surge: 0, lastMove: null, threat: 0,
    bag: (clean.bag || []).slice(), used: [], downUntil: 0, out: false, holdUntil: 0,
    eternal: false,   // W1563 — in Eternal Form (once a fight, to its end)
  };
}
function _pairLine(H, recPower) {
  let atk = (H[0].c.attack * H[0].attuned + H[1].c.attack * H[1].attuned) / 2;
  let def = (H[0].c.defense + H[1].c.defense) / 2;
  let edge = (H[0].c.edge + H[1].c.edge) / 2;
  const power = (H[0].c.power + H[1].c.power) / 2;
  if (!(power > 0)) { atk = recPower * 0.4; def = recPower * 0.33; edge = recPower * 0.27; }
  else if (power < recPower) { const k = recPower / power; atk *= k; def *= k; edge *= k; }
  return { atk, def, edge, power: Math.max(power, recPower) };
}
function _kitOf(ids) { return ids.map((id) => Object.assign({ id }, ARENA_MOVE_LIB[id])); }
function _mkFoe(sess, fd, spec, k) {
  const line = sess.line;
  const fx = fd.line;   // a fixed gate: the same boss for every pair
  const tough = fx ? (spec.tough || 1) : fd.tough * (spec.tough || 1), fero = fx ? (spec.fero || 1) : fd.fero * (spec.fero || 1);
  const attack = fx ? fx.attack * fero : Math.max(0.5, line.def * fero), defense = fx ? fx.defense * tough : Math.max(0.5, line.atk * tough);
  const edge = fx ? fx.edge : Math.min(line.edge, 0.9 * Math.max(attack, defense));
  const cycles = fd.forms ? fd.forms.map((x) => x.cycle) : [spec.cycle];
  const ids = []; cycles.forEach((cy) => cy.forEach((id) => { if (ids.indexOf(id) === -1) ids.push(id); }));
  const kit = _kitOf(ids);
  const c = { name: spec.name, attack, defense, edge, power: attack + defense + edge, stats: {}, arch: _arenaArchOf({ attack, defense, edge }),
    weaponId: 'unarmed', weaponName: '', kit, attuned: 1, isBot: true };
  const max = _arenaMaxHP(c);
  const f = {
    id: 'f' + k, kind: 'main', idx: k, name: spec.name, art: spec.art || fd.art, c, baseAttack: attack,
    hp: max, max, S: _arBlankStatus(), cd: {}, alive: true, crit: _arenaSideOdds(c).crit, accB: _arAccBonusOf(c),
    kit, names: fd.badgeNames || {}, cycle: spec.cycle || null, cur: 0, mech: fd.mech || {},
    form: 0, forms: fd.forms ? fd.forms.length : 0, gate: null, armorUntil: 0, enrage: 0, enraged: false, enragedMult: 1, timers: {},
  };
  if (fd.mech && fd.mech.twin) f.enragedMult = fd.mech.twin.enrage;
  return f;
}
function _setTimers(f, R) {
  const m = f.mech, t = {};
  if (m.doom) t.doom = R + m.doom.every - 1;
  if (m.summon) t.summon = R + m.summon.every - 1;
  if (m.storm) t.storm = R + m.storm.every - 1;
  f.timers = t;
}
function _enterForm(sess, f, n, R) {
  const fd = sess.gate, form = fd.forms[n - 1];
  f.form = n; f.mech = form.mech; f.cycle = form.cycle; f.cur = 0;
  const at = fd.formAt || R_.formAt;
  f.gate = n <= at.length ? at[n - 1] : null;
  f.c.attack = f.baseAttack * (form.fero || 1);
  f.c.power = f.c.attack + f.c.defense + f.c.edge;
  _setTimers(f, R);
}
function _mkSpawn(sess, mother) {
  const sm = mother.mech.summon || { tough: 0.38 };
  const defense = Math.max(0.5, sess.line.atk * sm.tough);
  const n = ++sess.spawnSeq;
  const c = { name: 'Spawn', attack: 0, defense, edge: 0, power: defense, stats: {}, arch: 'juggernaut',
    weaponId: 'unarmed', weaponName: '', kit: [], attuned: 1, isBot: true };
  const max = Math.max(8, Math.round(mother.max * R_.spawnHpFrac));
  return { id: 's' + n, kind: 'spawn', mother: mother.id, name: 'Spawn', art: mother.art, c, hp: max, max, S: _arBlankStatus(), cd: {},
    alive: true, crit: 0, accB: 0, kit: [], names: {}, mech: {}, enrage: 0, enraged: false, enragedMult: 1, gate: null, armorUntil: 0 };
}

// ── the scratch duel: hunter h in 'p', foe f in 'b' (the floor-101 duo trick, reversed) ──
function _duel(sess, h, f, side, atkScale) {
  let pc = h.c, bc = f.c;
  if (atkScale !== 1) {
    const src = side === 'p' ? pc : bc, a = src.attack * atkScale;
    const clone = Object.assign({}, src, { attack: a, edge: atkScale < 1 ? src.edge + src.attack - a : src.edge });
    if (side === 'p') pc = clone; else bc = clone;
  }
  return {
    m: { player: pc, bot: bc },
    pS: h.S, bS: f.S, pHP: h.hp, pMax: h.max, bHP: f.hp, bMax: f.max,
    pAttuned: h.attuned, bAttuned: 1, pEff: 1, bEff: 1, pCrit: h.crit, bCrit: f.crit, pAccB: h.accB, bAccB: f.accB,
    pMoves: h.kit, bMoves: f.kit, cd: h.cd, bcd: f.cd,
    pUltId: h.ultId, pEternal: h.eternal, bUltId: 'signature', pShadows: h.shadows, bShadows: 0, pSurge: h.surge, bSurge: 0,
    rng: sess.rng, dmgDealt: { p: 0, b: 0 }, done: false, won: false, untouched: true, turn: sess.round, log: [],
  };
}
// Run one blow; returns the engine events. HP is written back to the co-op combatants.
function _exec(sess, side, h, f, mv, atkScale) {
  const E = _duel(sess, h, f, side, atkScale);
  const ev = [];
  _arExecMove(E, side, mv, ev);
  h.hp = E.pHP; f.hp = E.bHP;
  // W1563 — the duel is rebuilt for every blow, so the form has to be carried back: until now it was forgotten, and Eternal
  // Form closed every wound each time the bar filled and gave none of its speed, attack, crit or dodge
  if (E.pEternal && !h.eternal) { h.eternal = true; h.crit = E.pCrit; }
  return ev;
}
// Engine events -> co-op events. amt = the HP the defender actually lost (truthful under the boss gate).
function _xlate(engEv, mv, name, who, tgt, lost, healed, extra, out) {
  const fxs = mv.fxs || (mv.fx ? [mv.fx] : []);
  const landed = engEv.some((e) => e.t === 'hit');
  const applied = fxs.filter((fx) => !fx.onHit || landed);
  let k = 0;
  for (const e of engEv) {
    if (e.t === 'stun') out.push({ t: 'skip', who, why: 'stunned' });
    else if (e.t === 'hit') out.push(Object.assign({ t: 'hit', who, target: tgt, amt: Math.max(0, Math.round(lost)), moveId: mv.id, move: name, crit: !!e.crit, exe: !!e.exe || undefined, ult: !!mv.ult || undefined }, extra));
    else if (e.t === 'dodge' || e.t === 'miss') out.push(Object.assign({ t: 'miss', who, target: tgt, moveId: mv.id, move: name, dodged: e.t === 'dodge' || undefined }, extra));
    else if (e.t === 'eternal') { k++; out.push({ t: 'heal', who, target: who, amt: Math.max(0, Math.round(e.healed || 0)) }); }   // W1563 — drawn as the heal it is
    else if (e.t === 'heal') { k++; out.push({ t: 'heal', who, target: who, amt: Math.max(0, Math.round(healed)) }); }
    else if (e.t === 'fx') {
      const fx = applied[k++] || {};
      const self = FX_SELF.has(fx.t);
      out.push({ t: 'fx', who, target: self ? who : tgt, fx: fx.t, kind: fx.kind || undefined, resisted: /does not take/.test(e.text || '') || undefined });
    }
  }
}

// ── KO / win / loss ──
// A hunter at 0 is DOWN: no action, never a target, for downRounds rounds; the partner's revive item lifts them, else
// they are out. Both hunters down or out at once is a wipe.
function _koHunter(sess, h, ev) {
  if (h.alive && h.hp <= 0) {
    h.hp = 0; h.alive = false; h.holdUntil = 0;
    if (sess.doom && sess.doom.target === h.i) sess.doom = null;
    const o = sess.hunters[1 - h.i];
    if (o.alive) { h.downUntil = sess.round + R_.downRounds; sess.stats.downs++; ev.push({ t: 'ko', target: h.id, downed: true, rounds: R_.downRounds }); }
    else { h.out = true; ev.push({ t: 'ko', target: h.id }); }
    if (!sess.hunters[0].alive && !sess.hunters[1].alive && !sess.done) { sess.done = true; sess.won = false; }
  }
}
function _revivable(h, R) { return !h.alive && !h.out && h.downUntil >= R; }
function _holder(sess) {
  for (const h of sess.hunters) if (h.alive && h.holdUntil >= sess.round) return h.i;
  return null;
}
// W1457 — one guard at a time (owner 2026-12-04: "if your friend covers or holds for you...you can also cover / hold for
// him as well so it's two people just covering / holding for each other"). While your partner's Hold is up, you are the
// one being guarded: no Cover, no Hold. Two guards picked in the same round: the healthier hunter's stands (coopResolveRound).
function _partnerHolds(sess, i) { const p = sess.hunters[1 - i]; return !!(p && p.alive && p.holdUntil >= sess.round); }
export function coopIsGuard(id) { return id === 'cover' || id === 'hold'; }
function _koFoe(sess, f, ev) {
  if (!f.alive || f.hp > 0) return;
  f.hp = 0; f.alive = false; ev.push({ t: 'ko', target: f.id });
  if (f.kind !== 'main') return;
  if (sess.doom && sess.doom.by === f.id) sess.doom = null;
  const rest = _aliveMains(sess);
  if (!rest.length) {
    _aliveSpawns(sess).forEach((s) => { s.alive = false; s.hp = 0; ev.push({ t: 'ko', target: s.id, why: 'unbound' }); });
    if (!sess.done) { sess.done = true; sess.won = true; }
    return;
  }
  // spawns of a fallen mother go with her; a fallen twin enrages the other
  _aliveSpawns(sess).forEach((s) => { if (s.mother === f.id) { s.alive = false; s.hp = 0; ev.push({ t: 'ko', target: s.id, why: 'unbound' }); } });
  if (f.mech.twin) rest.forEach((o) => { if (!o.enraged) { o.enraged = true; ev.push({ t: 'enrage', who: o.id, twin: true, mult: o.enragedMult }); } });
}

// ── target calls ──
function _pickHunter(sess) {
  const H = sess.hunters;
  const hd = _holder(sess);
  if (hd != null) return hd;
  const alive = [0, 1].filter((i) => H[i].alive);
  if (alive.length <= 1) return alive.length ? alive[0] : null;
  const tsum = H[0].threat + H[1].threat;
  const w = [0, 1].map((i) => 1 + R_.threatW * (tsum > 0 ? H[i].threat / tsum : 0.5) + R_.lowW * (1 - H[i].hp / H[i].max));
  return sess.rng() * (w[0] + w[1]) < w[0] ? 0 : 1;
}
// The next beat of a monster's cycle: the first move from the cursor that is off cooldown (app.js _arBossPatternPick).
function _cyclePick(f) {
  const cyc = f.cycle || [];
  for (let k = 0; k < cyc.length; k++) {
    const i = (f.cur + k) % cyc.length, mv = _kitMove(f, cyc[i]);
    if (mv && !(f.cd[mv.id] > 0)) { f.cur = (i + 1) % cyc.length; return mv; }
  }
  return _arStruggleMove();
}
function _primeIntents(sess, ev) {
  const R = sess.round, H = sess.hunters;
  sess.intent = [];
  _mains(sess).forEach((f) => {
    if (!f.alive) return;
    const m = f.mech;
    // Doom: the mark is free (not the monster's action); the blow lands `delay` rounds later as its action.
    if (m.doom && !sess.doom && f.timers.doom != null && R >= f.timers.doom) {
      const t = _pickHunter(sess);
      f.timers.doom = R + m.doom.every;
      if (t != null) {
        sess.doom = { by: f.id, target: t, land: R + m.doom.delay, frac: m.doom.frac };
        ev.push({ t: 'doom', phase: 'mark', who: f.id, target: _hid(t), lands: sess.doom.land });
      }
    }
    let it;
    if (sess.doom && sess.doom.by === f.id && sess.doom.land === R && H[sess.doom.target].alive) {
      it = { kind: 'doom', move: DOOM_MOVE, badge: 'DOOM', target: sess.doom.target, frac: sess.doom.frac };
    } else if (m.storm && f.timers.storm != null && R >= f.timers.storm) {
      f.timers.storm = R + m.storm.every;
      it = { kind: 'storm', move: _stormMove(m.storm), badge: 'AOE', target: 'both' };
    } else if (m.summon && f.timers.summon != null && R >= f.timers.summon && _aliveSpawns(sess).length < m.summon.cap) {
      f.timers.summon = R + m.summon.every;
      it = { kind: 'summon', move: SUMMON_MOVE, badge: 'SUMMON', target: null };
    } else {
      const mv = _cyclePick(f);
      const t = (mv.power || 0) > 0 ? _pickHunter(sess) : null;
      it = { kind: 'move', move: mv, badge: _arMoveWord(mv, t != null ? H[t].hp / H[t].max : 1), target: t };
    }
    it.foeId = f.id; it.foe = f.idx; it.name = _moveName(f, it.move); it.moveId = it.move.id;
    sess.intent.push(it);
    ev.push({ t: 'intent', who: f.id, moveId: it.moveId, name: it.name, badge: it.badge,
      target: typeof it.target === 'number' ? _hid(it.target) : it.target, stunned: f.S.stun > 0 || undefined });
  });
}

// ── public API ──
// opts.draft = a gate still being designed (FLOOR_DEFS shape; the tests and coop-sim.mjs only, the server never passes
// one): it runs exactly as a live gate would, numbered `floor`.
export function coopStart(floor, hunters, seed, opts) {
  const draft = opts && opts.draft && typeof opts.draft === 'object' ? opts.draft : null;
  const fd = draft ? _deepFreeze(_gateDef(JSON.parse(JSON.stringify(draft)))) : COOP_FLOORS[(floor | 0) - 1];
  if (!fd || (floor | 0) !== floor || floor < 1) throw new Error('COOP_BAD_FLOOR');
  if (!Array.isArray(hunters) || hunters.length !== 2) throw new Error('COOP_BAD_HUNTERS');
  const s = (seed != null) ? (Number(seed) >>> 0) : 1;
  const bond = _arClamp(Math.floor(Number(opts && opts.bond) || 0), 0, 10);
  const startLink = (R_.bondLink.find(([b]) => bond >= b) || [0, 0])[1];
  const sess = {
    v: 1, floor, round: 1, done: false, won: false, capped: false, bond, link: startLink,
    hunters: [_mkHunter(hunters[0], 0), _mkHunter(hunters[1], 1)], foes: [], intent: [], doom: null, spawnSeq: 0,
    history: [], stats: { linkStrikes: 0, covers: 0, reads: 0, holds: 0, taunts: 0, items: 0, downs: 0, revives: 0 }, line: null,
  };
  // the RNG and the seed stay off the enumerable state (structuredClone / JSON / the view never see them)
  Object.defineProperty(sess, 'rng', { value: _arMulberry32(s), enumerable: false, writable: false });
  Object.defineProperty(sess, 'seed', { value: s, enumerable: false, writable: false });
  Object.defineProperty(sess, 'gate', { value: fd, enumerable: false, writable: false });   // its definition (a live gate or a draft)
  sess.line = _pairLine(sess.hunters, fd.recPower);
  fd.foes.forEach((spec, k) => sess.foes.push(_mkFoe(sess, fd, spec, k)));
  sess.foes.forEach((f) => { if (fd.forms) _enterForm(sess, f, 1, 1); else _setTimers(f, 1); });
  _primeIntents(sess, []);
  return sess;
}

export function coopIntent(sess) {
  if (!sess || sess.done) return [];
  return sess.intent.map((it) => ({
    foe: it.foe, foeId: it.foeId, moveId: it.moveId, name: it.name, badge: it.badge, target: it.target,
    stunned: (_foe(sess, it.foeId) || { S: { stun: 0 } }).S.stun > 0 || undefined,
  }));
}

function _ultMove(h) { return ultMoveFor({ pUltId: h.ultId, pEternal: h.eternal, pMoves: h.kit, pShadows: h.shadows }, 'p'); }
function _legalEntry(mv, kind, targets) {
  const e = { id: mv.id, name: mv.name, kind, cd: mv.cd || 0 };
  if (targets) e.targets = targets;
  return e;
}
export function coopLegalMoves(sess, i) {
  const h = sess && sess.hunters && sess.hunters[i];
  if (!h || sess.done || !h.alive) return [];
  const p = sess.hunters[1 - i];
  const foes = sess.foes.filter((f) => f.alive).map((f) => f.id);
  const mains = _aliveMains(sess).map((f) => f.id);
  const out = [];
  h.kit.forEach((mv) => {
    if (h.cd[mv.id] > 0) return;
    const fam = _arMoveFamily(mv);
    out.push(_legalEntry(mv, fam, (mv.power || 0) > 0 ? foes : null));
  });
  if (!out.length) out.push(_legalEntry(_arStruggleMove(), 'struggle', foes));
  const guarded = _partnerHolds(sess, i);   // W1457
  if (p.alive && !guarded && !(h.cd.cover > 0)) out.push({ id: 'cover', name: 'Cover', kind: 'cover', cd: R_.coverCd });
  if (p.alive && !guarded && !(h.cd.hold > 0)) out.push({ id: 'hold', name: 'Hold', kind: 'hold', cd: R_.holdCd });
  const seen = {};
  h.bag.forEach((id) => { seen[id] = (seen[id] || 0) + 1; });
  Object.keys(seen).forEach((id) => {
    const it = COOP_ITEMS[id];
    if (it.revive && !_revivable(p, sess.round)) return;
    const e = { id: 'item:' + id, name: it.name, kind: 'item', cd: 0, item: id, count: seen[id], partner: it.revive ? true : undefined };
    if (it.heal) e.targets = p.alive ? [h.id, p.id] : [h.id];   // a heal: you, or your ally while they stand
    out.push(e);
  });
  if (h.surge >= 1) { const u = _ultMove(h); out.push({ id: 'ultimate', name: u.name, kind: 'ultimate', cd: 0, targets: foes }); }
  if (_linkReady(sess)) out.push({ id: 'link', name: 'Link Strike', kind: 'link', cd: 0, targets: mains });
  return out;
}

// Validate + normalize one pick: { moveId, target? }.
function _checkPick(sess, i, pk) {
  const bad = (c) => ({ ok: false, code: c + '_' + i });
  if (!pk || typeof pk !== 'object' || typeof pk.moveId !== 'string') return bad('BAD_MOVE');
  const h = sess.hunters[i], id = pk.moveId;
  let move = null, fam;
  if (id === 'link') { if (!_linkReady(sess)) return bad('BAD_MOVE'); fam = 'link'; }
  else if (id === 'cover') { if (!sess.hunters[1 - i].alive || h.cd.cover > 0 || _partnerHolds(sess, i)) return bad('BAD_MOVE'); fam = 'cover'; }
  else if (id === 'hold') { if (!sess.hunters[1 - i].alive || h.cd.hold > 0 || _partnerHolds(sess, i)) return bad('BAD_MOVE'); fam = 'hold'; }
  else if (id.indexOf('item:') === 0) {
    const iid = id.slice(5), it = Object.prototype.hasOwnProperty.call(COOP_ITEMS, iid) ? COOP_ITEMS[iid] : null;
    if (!it || h.bag.indexOf(iid) === -1) return bad('BAD_MOVE');
    if (it.revive && !_revivable(sess.hunters[1 - i], sess.round)) return bad('BAD_MOVE');
    let to = null;   // a heal's target: null = yourself, else your ally's id
    if (it.heal && pk.target != null && pk.target !== '' && pk.target !== _hid(i)) {
      if (pk.target !== _hid(1 - i) || !sess.hunters[1 - i].alive) return bad('BAD_TARGET');
      to = _hid(1 - i);
    }
    return { ok: true, pick: { moveId: id, target: to, move: null, fam: 'item', item: iid } };
  }
  else if (id === 'ultimate') { if (!(h.surge >= 1)) return bad('BAD_MOVE'); move = _ultMove(h); fam = _arMoveFamily(move); }
  else if (id === 'struggle') { move = _arStruggleMove(); fam = 'attack'; }
  else {
    move = h.kit.find((m) => m.id === id) || null;
    if (!move || h.cd[id] > 0) return bad('BAD_MOVE');
    fam = _arMoveFamily(move);
  }
  const aims = id === 'link' || (move && (move.power || 0) > 0);
  let target = null;
  if (pk.target != null && aims) {
    const f = typeof pk.target === 'string' ? _foe(sess, pk.target) : null;
    if (!f || !f.alive || (id === 'link' && f.kind !== 'main')) return bad('BAD_TARGET');
    target = f.id;
  }
  return { ok: true, pick: { moveId: id, target, move, fam } };
}

// The foe a blow lands on: the picked target if still standing, else the first live monster, else a live spawn.
function _liveTarget(sess, id) {
  const f = id ? _foe(sess, id) : null;
  if (f && f.alive) return f;
  return _aliveMains(sess)[0] || _aliveSpawns(sess)[0] || null;
}

export function coopResolveRound(sess, picks) {
  if (!sess || !Array.isArray(sess.hunters)) return { ok: false, code: 'NO_SESSION' };
  if (sess.done) return { ok: false, code: 'DONE' };
  if (!Array.isArray(picks) || picks.length !== 2) return { ok: false, code: 'BAD_PICKS' };
  const norm = [null, null];
  for (let i = 0; i < 2; i++) {
    if (!sess.hunters[i].alive) continue;
    const v = _checkPick(sess, i, picks[i]);
    if (!v.ok) return { ok: false, code: v.code };
    norm[i] = v.pick;
  }
  // W1457 — two guards in one round (a race, or the AI at the deadline): the healthier hunter's guard stands; the other
  // swings their first ready attack instead. The swap is written to the history, so a replay never meets the clash.
  const pre = [];
  const H = sess.hunters, up = (i) => norm[i] && H[i].alive && !(H[i].S.stun > 0);
  if (up(0) && up(1) && coopIsGuard(norm[0].moveId) && coopIsGuard(norm[1].moveId)) {
    const fr = (i) => H[i].hp / Math.max(1, H[i].max);
    const drop = fr(0) >= fr(1) ? 1 : 0;
    const alt = coopLegalMoves(sess, drop).filter((m) => !coopIsGuard(m.id) && m.kind !== 'item' && m.kind !== 'link' && m.kind !== 'ultimate');
    const pickId = (alt.find((m) => m.kind === 'attack' || m.kind === 'struggle') || alt[0] || { id: 'struggle' }).id;
    const v = _checkPick(sess, drop, { moveId: pickId });
    if (v.ok) {
      pre.push({ t: 'guard', phase: 'clash', who: H[drop].id, by: H[1 - drop].id, was: norm[drop].moveId, moveId: pickId });
      norm[drop] = v.pick;
    }
  }
  sess.history.push(norm.map((p) => (p ? (p.target ? { moveId: p.moveId, target: p.target } : { moveId: p.moveId }) : null)));
  return { ok: true, events: pre.concat(_resolve(sess, norm)) };
}

function _hEdge(h) { return (h.c.edge || 0) * (h.eternal ? ETERNAL.speed : 1); }   // W1563 — Eternal Form is faster
function _resolve(sess, P) {
  const ev = [], R = sess.round, H = sess.hunters, mechAll = _sessMech(sess);
  const st = { dealt: [0, 0], share: [0, 0], taken: [0, 0], landed: [new Set(), new Set()], acted: new Set(), staggered: new Set() };
  const stun0 = H.map((h) => h.alive && h.S.stun > 0);
  const isLink = (i) => !!(P[i] && P[i].moveId === 'link');
  const linkStrike = isLink(0) && isLink(1) && !stun0[0] && !stun0[1];
  const cover = [0, 1].map((i) => !!(P[i] && P[i].moveId === 'cover' && !stun0[i]));

  // 1. The non-blows: Cover goes up, a lone Link holds, a stunned hunter on either loses the round.
  for (let i = 0; i < 2; i++) {
    const p = P[i]; if (!p) continue;
    if (p.moveId === 'cover') H[i].cd.cover = R_.coverCd + 1;
    if (p.moveId === 'hold') H[i].cd.hold = R_.holdCd + 1;
    if (p.moveId !== 'cover' && p.moveId !== 'hold' && !(p.moveId === 'link' && !linkStrike)) continue;
    if (stun0[i]) { H[i].S.stun -= 1; ev.push({ t: 'skip', who: H[i].id, why: 'stunned' }); }
    else if (p.moveId === 'cover') ev.push({ t: 'cover', phase: 'raise', who: H[i].id, target: H[1 - i].id });
    else if (p.moveId === 'hold') {   // Hold: the boss turns on this hunter, this round and the next (ev 'taunt'; 'hold' is a lone Link)
      H[i].holdUntil = R + R_.holdRounds - 1;
      sess.stats.taunts++;
      ev.push({ t: 'taunt', who: H[i].id, rounds: R_.holdRounds });
    }
    else { ev.push({ t: 'hold', who: H[i].id }); sess.stats.holds++; }
  }

  // 2. Armor cracks when both hunters commit a blow on the same armored monster this round.
  _aliveMains(sess).forEach((f) => {
    if (!_armored(sess, f)) return;
    const on = (i) => P[i] && !stun0[i] && P[i].move && (P[i].move.power || 0) > 0 && _liveTarget(sess, P[i].target) === f;
    if (on(0) && on(1)) {
      f.armorUntil = R + f.mech.armor.rounds;
      ev.push({ t: 'armor', who: f.id, state: 'break', rounds: f.mech.armor.rounds + 1 });
    }
  });

  // 3. Each monster's committed intent becomes a plan: Cover redirects, reads soften / negate (decided up front,
  //    so turn order never decides a read).
  const plans = [];
  for (const it of sess.intent) {
    const f = _foe(sess, it.foeId); if (!f || !f.alive) continue;
    const pl = { f, it, mult: [1, 1], covered: false, coverer: null, read: null, snap: null, tgt: it.target, held: false };
    if (typeof it.target === 'number' && it.kind === 'move') {
      const hd = _holder(sess);
      if (hd != null) { pl.held = true; pl.tgt = hd; }
    }
    if (typeof pl.tgt === 'number') {
      const t = pl.tgt, o = 1 - t;
      if (H[t].alive && cover[o] && H[o].alive) { pl.covered = true; pl.coverer = o; }
      else if (H[t].alive && P[t] && !stun0[t]) {
        if ((it.badge === 'HEAVY' || it.badge === 'DOOM') && READ_HEAVY.has(P[t].fam)) pl.read = it.badge === 'DOOM' ? 'doom' : 'guard';
        else if (it.badge === 'CURSE' && READ_CURSE.has(P[t].fam)) pl.read = 'ward';
      }
    } else if (it.target === 'both') {
      for (let i = 0; i < 2; i++) if (P[i] && !stun0[i] && GUARDING.has(P[i].fam)) pl.mult[i] = f.mech.storm ? f.mech.storm.guard : 0.5;
    }
    if (it.badge === 'CHARGE') {
      const kind = it.move.fx && (it.move.fx.kind || it.move.fx.t);
      const ex = f.S.mods.find((x) => x.k === 'atk' && x.kind === kind);
      pl.snap = { kind, mod: ex ? Object.assign({}, ex) : null };
    }
    plans.push(pl);
  }

  // 4. Link Strike — first in the round: both hunters' basic blow × linkPower, no armor, no miss; the monster staggers.
  if (linkStrike) {
    const tf = _liveTarget(sess, (P[0].target && _foe(sess, P[0].target)) ? P[0].target : P[1].target);
    const f = tf && tf.kind === 'main' ? tf : _aliveMains(sess)[0];
    const parts = [0, 1].map((i) => f.max * _DMG_SHARE * R_.linkPower *
      _arGapDmg(H[i].c.attack * H[i].attuned * _arStatAtkMult(H[i].S), f.c.defense * _arStatArmorShred(f.S)));
    const hp0 = f.hp;
    f.hp = Math.max(0, f.hp - parts[0] - parts[1]);
    _gate(f);
    const lost = hp0 - f.hp;
    for (let i = 0; i < 2; i++) { st.share[i] += (lost * parts[i] / Math.max(1e-9, parts[0] + parts[1])) / f.max; }
    ev.push({ t: 'linkStrike', who: 'both', target: f.id, amt: Math.round(lost), parts: parts.map((x) => Math.round(x)) });
    sess.link = 0; ev.push({ t: 'link', amt: -R_.linkMax, total: 0, why: 'spent' });
    sess.stats.linkStrikes++;
    st.staggered.add(f.id); ev.push({ t: 'stagger', who: 'both', target: f.id });
    if (f.mech.enrage && f.enrage > 0) { f.enrage = Math.max(0, f.enrage - f.mech.enrage.cut); ev.push({ t: 'enrage', who: f.id, stacks: f.enrage, cut: true }); }
    _koFoe(sess, f, ev);
  }

  // 5. Everyone else acts: move priority, then edge (Speed), then a seeded coin.
  const actors = [];
  for (let i = 0; i < 2; i++) {
    const p = P[i];
    if (!p || !H[i].alive || p.moveId === 'link' || p.moveId === 'cover' || p.moveId === 'hold') continue;
    if (p.fam === 'item') { actors.push({ k: 'i', i, prio: R_.stancePrio, edge: _hEdge(H[i]) }); continue; }
    actors.push({ k: 'h', i, prio: (p.move.power || 0) > 0 ? (p.move.prio || 0) : R_.stancePrio, edge: _hEdge(H[i]) });
  }
  plans.forEach((pl) => actors.push({ k: 'f', pl, prio: pl.it.move.prio || 0, edge: pl.f.c.edge || 0 }));
  actors.forEach((a) => { a.roll = sess.rng(); });
  actors.sort((a, b) => (b.prio - a.prio) || (b.edge - a.edge) || (b.roll - a.roll));
  for (const a of actors) {
    if (sess.done) break;
    if (a.k === 'h') _hunterAct(sess, a.i, P[a.i], mechAll, st, ev);
    else if (a.k === 'i') _hunterItem(sess, a.i, P[a.i], stun0[a.i], ev);
    else _foeAct(sess, a.pl, mechAll, st, ev);
  }

  // 6. After the blows: interrupts, the both-hit Link, cooldowns.
  if (!sess.done) {
    for (const pl of plans) {
      if (pl.it.badge !== 'CHARGE' || !st.acted.has(pl.f.id) || !pl.f.alive) continue;
      const by = [0, 1].find((i) => st.landed[i].has(pl.f.id));
      if (by == null) continue;
      pl.f.S.mods = pl.f.S.mods.filter((x) => !(x.k === 'atk' && x.kind === pl.snap.kind));
      if (pl.snap.mod) pl.f.S.mods.push(pl.snap.mod);
      sess.stats.reads++;
      ev.push({ t: 'read', who: H[by].id, kind: 'interrupt', badge: 'CHARGE', by: pl.f.id });
      _addLink(sess, R_.linkRead, 'read', ev);
    }
    if (!linkStrike && st.dealt[0] > 0 && st.dealt[1] > 0) _addLink(sess, R_.linkBoth, 'both', ev);
  }
  for (let i = 0; i < 2; i++) { const p = P[i]; if (p && p.move && p.move.cd && H[i].kit.indexOf(p.move) !== -1) H[i].cd[p.move.id] = p.move.cd + 1; }

  // 7. End of round: spawn feeding, damage over time + ticks, enrage, form checks, armor, Surge.
  if (!sess.done) _endOfRound(sess, P, stun0, st, ev);
  for (let i = 0; i < 2; i++) {
    const h = H[i];
    if (P[i]) h.lastMove = P[i].moveId;
    h.threat = st.share[i];
    if (h.alive) {
      const gain = SURGE_DEALT_K * st.share[i] + SURGE_TAKEN_K * st.taken[i] / Math.max(1, h.max);
      h.surge = (P[i] && P[i].moveId === 'ultimate' && !stun0[i]) ? 0 : Math.max(0, Math.min(1, h.surge + gain));
    }
  }
  sess.round += 1;
  if (!sess.done && sess.round > R_.roundCap) { sess.done = true; sess.won = false; sess.capped = true; }
  if (sess.done) { sess.intent = []; ev.push({ t: 'end', won: sess.won, capped: sess.capped || undefined, rounds: sess.history.length }); }
  else _primeIntents(sess, ev);
  return ev;
}

// A supply from the bag: heal / a tonic / lift the downed partner. A stunned hunter loses the turn and keeps the item.
function _hunterItem(sess, i, p, stunned, ev) {
  const h = sess.hunters[i], it = COOP_ITEMS[p.item];
  if (!h.alive || !it) return;
  if (stunned) { h.S.stun -= 1; ev.push({ t: 'skip', who: h.id, why: 'stunned' }); return; }
  const k = h.bag.indexOf(p.item); if (k === -1) return;
  if (it.revive) {
    const o = sess.hunters[1 - i];
    if (!_revivable(o, sess.round)) return;   // nobody to lift: the item stays in the bag
    h.bag.splice(k, 1); h.used.push(p.item); sess.stats.items++; sess.stats.revives++;
    o.alive = true; o.downUntil = 0; o.S = _arBlankStatus();
    o.hp = Math.max(1, Math.round(o.max * it.revive));
    ev.push({ t: 'revive', who: h.id, target: o.id, item: p.item, name: it.name, amt: Math.round(o.hp), hp: Math.round(o.hp) });
    return;
  }
  if (it.heal) {
    const o = p.target === _hid(1 - i) ? sess.hunters[1 - i] : h;
    if (!o.alive) return;   // the ally went down first: the item stays in the bag
    h.bag.splice(k, 1); h.used.push(p.item); sess.stats.items++;
    const h0 = o.hp; o.hp = Math.min(o.max, o.hp + o.max * it.heal);
    ev.push({ t: 'item', who: h.id, target: o.id, item: p.item, name: it.name, amt: Math.round(o.hp - h0) });
    return;
  }
  h.bag.splice(k, 1); h.used.push(p.item); sess.stats.items++;
  if (it.mod) {
    const m = it.mod, ex = h.S.mods.find((x) => x.k === m.k && x.kind === m.kind);   // combat-core _arPushMod
    if (ex) { ex.dur = Math.max(ex.dur, m.dur); if (Math.abs(m.mag) > Math.abs(ex.mag)) ex.mag = m.mag; }
    else h.S.mods.push({ k: m.k, kind: m.kind, mag: m.mag, dur: m.dur });
    ev.push({ t: 'item', who: h.id, target: h.id, item: p.item, name: it.name, fx: m.k === 'atk' ? 'atkUp' : 'defUp' });
  }
}

function _hunterAct(sess, i, p, mechAll, st, ev) {
  const h = sess.hunters[i];
  if (!h.alive) return;
  const mv = p.move, pw = mv.power || 0;
  const f = pw > 0 ? _liveTarget(sess, p.target) : (_aliveMains(sess)[0] || _liveTarget(sess, null));
  if (!f) return;
  const armored = pw > 0 && _armored(sess, f);
  const scale = armored ? Math.pow(f.mech.armor.mult, 1 / _DMG_GAMMA) : 1;
  const fhp0 = f.hp, hhp0 = h.hp;
  const engEv = _exec(sess, 'p', h, f, mv, scale);
  _gate(f);
  const lost = Math.max(0, fhp0 - f.hp);
  _xlate(engEv, mv, mv.name, h.id, f.id, lost, h.hp - hhp0, armored ? { armored: true } : {}, ev);
  if (lost > 0) {
    st.dealt[i] += lost;
    st.share[i] += lost / (f.kind === 'spawn' ? (_foe(sess, f.mother) || f).max : f.max);
    st.landed[i].add(f.id);
    if (mechAll.adapt && h.lastMove === p.moveId) {   // adapt: a repeated move comes back (40% in the draft)
      const back = Math.max(1, Math.round(lost * mechAll.adapt.back));
      const b0 = h.hp; h.hp = Math.max(0, h.hp - back);
      st.taken[i] += b0 - h.hp;
      ev.push({ t: 'adapt', who: (_aliveMains(sess)[0] || f).id, target: h.id, amt: Math.round(b0 - h.hp), moveId: p.moveId });
      _koHunter(sess, h, ev);
    }
  } else if (engEv.some((e) => e.t === 'hit')) st.landed[i].add(f.id);
  _koFoe(sess, f, ev);
}

// A monster blow on hunter t (mult: Cover / read / storm guard), then the tether.
function _foeHit(sess, f, t, mv, mult, mechAll, st, ev, extra) {
  const H = sess.hunters, h = H[t];
  if (!H[1 - t].alive) { mult *= R_.aloneMult; extra = Object.assign({}, extra, { alone: true }); }   // the last hunter standing
  const hp0 = h.hp, fhp0 = f.hp;
  const engEv = _exec(sess, 'b', h, f, mv, _foeAtkScale(f) * Math.pow(mult, 1 / _DMG_GAMMA));
  const lost = Math.max(0, hp0 - h.hp);
  _xlate(engEv, mv, _moveName(f, mv), f.id, h.id, lost, f.hp - fhp0, extra, ev);
  _afterHunterLoss(sess, t, lost, mechAll, st, ev);
}
function _afterHunterLoss(sess, t, lost, mechAll, st, ev) {
  const H = sess.hunters, h = H[t], o = H[1 - t];
  if (lost > 0 && mechAll.tether && o.alive) {   // tether: the partner carries a share
    const half = lost * mechAll.tether.share;
    h.hp = Math.min(h.max, h.hp + half);
    const o0 = o.hp; o.hp = Math.max(0, o.hp - half);
    st.taken[t] += lost - half; st.taken[1 - t] += o0 - o.hp;
    ev.push({ t: 'tether', who: h.id, target: o.id, amt: Math.round(o0 - o.hp) });
    _koHunter(sess, o, ev);
  } else st.taken[t] += lost;
  _koHunter(sess, h, ev);
}

function _foeAct(sess, pl, mechAll, st, ev) {
  const f = pl.f, it = pl.it, mv = it.move, H = sess.hunters;
  if (!f.alive) return;
  if (it.kind === 'move' && mv.cd && f.kit.indexOf(mv) !== -1) f.cd[mv.id] = mv.cd + 1;
  if (st.staggered.has(f.id) || f.S.stun > 0) {
    if (!st.staggered.has(f.id)) f.S.stun -= 1;
    ev.push({ t: 'skip', who: f.id, why: st.staggered.has(f.id) ? 'staggered' : 'stunned', moveId: it.moveId });
    if (it.kind === 'doom') { sess.doom = null; ev.push({ t: 'doom', phase: 'fizzle', who: f.id, target: _hid(it.target) }); }
    return;
  }
  st.acted.add(f.id);
  if (it.kind === 'summon') {
    if (_aliveSpawns(sess).length >= f.mech.summon.cap) return;
    const sp = _mkSpawn(sess, f);
    sess.foes.push(sp);
    ev.push({ t: 'summon', who: f.id, target: sp.id, hp: sp.max });
    return;
  }
  if (it.kind === 'storm') {
    ev.push({ t: 'storm', who: f.id, name: it.name });
    for (let i = 0; i < 2 && !sess.done; i++) if (H[i].alive) _foeHit(sess, f, i, mv, pl.mult[i], mechAll, st, ev, { aoe: true, guarded: pl.mult[i] < 1 || undefined });
    return;
  }
  // single-target blows (a move or the doom): Cover > read > the planned target (a holder draws it, at holdMult)
  let t = pl.tgt, mult = 1, read = pl.read;
  const extra = {};
  if (pl.held && typeof t === 'number' && H[t].alive && !pl.covered) { mult = R_.holdMult; extra.held = true; }
  if (typeof t === 'number') {
    if (pl.covered && H[pl.coverer].alive) {
      ev.push({ t: 'cover', phase: 'absorb', who: H[pl.coverer].id, target: H[t].id, by: f.id });
      sess.stats.covers++;
      _addLink(sess, R_.linkCover, 'cover', ev);
      if (it.kind === 'doom') { sess.doom = null; ev.push({ t: 'doom', phase: 'blocked', who: f.id, target: H[t].id, by: H[pl.coverer].id }); return; }
      t = pl.coverer; mult = R_.coverMult; read = null; extra.covered = true;
    } else if (!H[t].alive) {
      if (it.kind === 'doom') { sess.doom = null; return; }
      t = H[1 - t].alive ? 1 - t : null; read = null;
    }
  }
  if (it.kind === 'doom') {
    sess.doom = null;
    if (read) {
      sess.stats.reads++;
      ev.push({ t: 'read', who: H[t].id, kind: 'doom', badge: 'DOOM', by: f.id });   // (a doom is never redirected by Hold)
      ev.push({ t: 'doom', phase: 'blocked', who: f.id, target: H[t].id, by: H[t].id });
      _addLink(sess, R_.linkRead, 'read', ev);
      return;
    }
    const h = H[t], hp0 = h.hp;
    h.hp = Math.max(0, h.hp - Math.round(h.max * (it.frac || _doomFrac(f))));
    const lost = hp0 - h.hp;
    ev.push({ t: 'doom', phase: 'land', who: f.id, target: h.id, amt: Math.round(lost), name: it.name });
    _afterHunterLoss(sess, t, lost, mechAll, st, ev);
    return;
  }
  if ((mv.power || 0) <= 0 || t == null) {   // a self move (CHARGE / GUARD): run it against any live hunter
    const any = H[0].alive ? 0 : 1;
    const fhp0 = f.hp;
    const engEv = _exec(sess, 'b', H[any], f, mv, 1);
    _xlate(engEv, mv, _moveName(f, mv), f.id, H[any].id, 0, f.hp - fhp0, {}, ev);
    return;
  }
  if (read === 'ward') {   // a warded CURSE finds nothing
    sess.stats.reads++;
    ev.push({ t: 'read', who: H[t].id, kind: 'ward', badge: 'CURSE', by: f.id, moveId: mv.id, move: _moveName(f, mv) });
    _addLink(sess, R_.linkRead, 'read', ev);
    return;
  }
  if (read === 'guard') {
    mult *= R_.heavyReadMult; extra.read = true;
    sess.stats.reads++;
    ev.push({ t: 'read', who: H[t].id, kind: 'guard', badge: 'HEAVY', by: f.id, moveId: mv.id, move: _moveName(f, mv) });
    _addLink(sess, R_.linkRead, 'read', ev);
  }
  extra.badge = it.badge;
  _foeHit(sess, f, t, mv, mult, mechAll, st, ev, extra);
}
function _doomFrac(f) { return (f.mech.doom && f.mech.doom.frac) || 0.5; }

// One combatant's damage-over-time + status / cooldown tick, through combat-core's _arEndTurn with an empty dummy.
function _tick(sess, who, isHunter, ev) {
  const dummy = _arBlankStatus();
  const E = isHunter
    ? { pS: who.S, bS: dummy, pHP: who.hp, pMax: who.max, bHP: 1, bMax: 1, cd: who.cd, bcd: {}, m: { player: who.c, bot: { name: '' } }, dmgDealt: { p: 0, b: 0 }, done: false, won: false }
    : { pS: dummy, bS: who.S, pHP: 1, pMax: 1, bHP: who.hp, bMax: who.max, cd: {}, bcd: who.cd, m: { player: { name: '' }, bot: who.c }, dmgDealt: { p: 0, b: 0 }, done: false, won: false };
  const engEv = [];
  const hp0 = who.hp;
  _arEndTurn(E, engEv);
  who.hp = isHunter ? E.pHP : E.bHP;
  // A monster's hide: burns / bleeds tick as a share of max HP, which would ignore its toughness, so on a monster they
  // are scaled by the same (attack / defense)^γ the pair's average blow gets against it (≤ 1; a Spawn takes them whole).
  const hide = isHunter ? 1 : Math.min(1, _arGapDmg(sess.line.atk, who.c.defense));
  if (hide < 1) who.hp = hp0 - (hp0 - who.hp) * hide;
  if (!isHunter) _gate(who);
  engEv.forEach((e) => { if (e.t === 'dot') ev.push({ t: 'dot', target: who.id, amt: Math.max(1, Math.round(e.dmg * hide)), kind: e.kind }); });
  return Math.max(0, hp0 - who.hp);
}

function _endOfRound(sess, P, stun0, st, ev) {
  const R = sess.round, H = sess.hunters;
  // spawn feeding
  _aliveSpawns(sess).forEach((s) => {
    const m = _foe(sess, s.mother);
    if (!m || !m.alive) return;
    const amt = Math.round(m.max * ((m.mech.summon && m.mech.summon.heal) || 0.05));
    const h0 = m.hp; m.hp = Math.min(m.max, m.hp + amt);
    if (m.hp > h0) ev.push({ t: 'heal', who: s.id, target: m.id, amt: Math.round(m.hp - h0) });
  });
  // damage over time + ticks: monsters first (a mutual end favors the hunters, as combat-core's _arEndTurn does)
  sess.foes.forEach((f) => { if (f.alive) { _tick(sess, f, false, ev); } });
  sess.foes.forEach((f) => _koFoe(sess, f, ev));
  if (sess.done) return;
  for (let i = 0; i < 2; i++) {
    if (!H[i].alive) continue;
    const lost = _tick(sess, H[i], true, ev);
    st.taken[i] += lost;
    _koHunter(sess, H[i], ev);
  }
  if (sess.done) return;
  H.forEach((h) => { if (!h.alive && !h.out && h.downUntil && R >= h.downUntil) { h.out = true; ev.push({ t: 'out', target: h.id }); } });
  _aliveMains(sess).forEach((f) => {
    if (f.mech.enrage) { f.enrage += 1; ev.push({ t: 'enrage', who: f.id, stacks: f.enrage }); }
    if (f.mech.armor && f.armorUntil === R && f.armorUntil > 0) ev.push({ t: 'armor', who: f.id, state: 'up' });
    const at = sess.gate.formAt || R_.formAt;
    if (f.forms && f.form < f.forms && f.hp <= f.max * at[f.form - 1] + 1e-9) {
      // a form change sheds the monster's debuffs (dots, shred, softening, stun)
      f.S.mods = f.S.mods.filter((x) => !(x.k === 'dot' || x.k === 'shred' || x.mag < 0));
      f.S.stun = 0;
      _enterForm(sess, f, f.form + 1, R + 1);
      const fd = sess.gate.forms[f.form - 1];
      ev.push({ t: 'form', who: f.id, form: f.form, name: fd.name });
    }
  });
}

// ── the AI ──
function _readPick(sess, i, legal, badge) {
  const set = badge === 'CURSE' ? READ_CURSE : badge === 'AOE' ? GUARDING : READ_HEAVY;
  const order = badge === 'CURSE' ? ['cleanse', 'guard'] : badge === 'AOE' ? ['guard', 'cleanse'] : ['guard', 'cleanse', 'dodge'];
  for (const fam of order) { const m = legal.find((x) => x.kind === fam && set.has(fam)); if (m) return m.id; }
  return null;
}
function _canRead(sess, j, badge) {
  const p = sess.hunters[j];
  if (!p.alive || p.S.stun > 0) return false;
  return _readPick(sess, j, coopLegalMoves(sess, j), badge) != null;
}
// Both hunters' AIs pick the same focus: a live spawn first, else the monster that falls soonest (its HP over the share
// of it the pair's average blow takes: hp / (max · (Ā / (defense · shred))^γ)), ties to the first.
function _ttk(sess, f) { return f.hp / Math.max(1e-9, f.max * _arGapDmg(sess.line.atk, f.c.defense * _arStatArmorShred(f.S))); }
function _focus(sess, mainsOnly) {
  const sp = mainsOnly ? [] : _aliveSpawns(sess);
  const pool = sp.length ? sp : _aliveMains(sess);
  let best = null, bt = Infinity;
  for (const f of pool) { const t = _ttk(sess, f); if (t < bt - 1e-9) { best = f; bt = t; } }
  return best ? best.id : null;
}
function _attackScore(sess, h, m, f) {
  const mv = m.id === 'ultimate' ? _ultMove(h) : m.id === 'struggle' ? _arStruggleMove() : h.kit.find((x) => x.id === m.id);
  if (!mv || !((mv.power || 0) > 0)) return -1;
  let s = mv.power * (mv.hits || 1) * Math.min(0.99, (mv.acc != null ? mv.acc : 1) + h.accB);
  if (f && mv.exe && f.hp / f.max <= mv.exe.thr) s *= mv.exe.mult;
  if (f && mv.fx && (mv.fx.t === 'burn' || mv.fx.t === 'bleed') && !f.S.mods.some((x) => x.k === 'dot' && x.kind === mv.fx.t)) s *= 1.25;
  if (f && mv.fx && mv.fx.t === 'defDown' && !f.S.mods.some((x) => x.k === 'shred')) s *= 1.2;
  if (mv.fx && mv.fx.t === 'heal' && h.hp / h.max < 0.7) s *= 1.2;
  return s;
}
function _bestAttack(sess, i, legal, fid, avoidRepeat) {
  const h = sess.hunters[i], f = fid ? _foe(sess, fid) : null;
  let best = null, bs = -1;
  for (const m of legal) {
    if (m.kind === 'link' || m.kind === 'cover') continue;
    let s = _attackScore(sess, h, m, f);
    if (s <= 0) continue;
    if (avoidRepeat && h.lastMove === m.id) s *= 0.3;
    if (s > bs) { bs = s; best = m; }
  }
  return best;
}
function _aim(m, fid) { return m.targets && fid ? { moveId: m.id, target: fid } : { moveId: m.id }; }

// The 'smart' policy (spec §4): reads its own heavy / curse, covers a partner who cannot, links when full, guards the
// storm, focuses spawns, hits armor together, avoids repeats against adapt. Deterministic, never touches the RNG.
// opts.partner = the partner's visible pick ({moveId}), if the DO has one (a human partner who already locked).
export function coopAutoMove(sess, i, opts) {
  return _smart(sess, i, opts || null, 0);
}
function _smart(sess, i, opts, depth) {
  const H = sess.hunters, h = H[i], j = 1 - i, p = H[j];
  const safe = !!(opts && opts.safeItems);
  const pGuard = !!(opts && opts.partner && coopIsGuard(opts.partner.moveId));   // W1457 — the partner guards: no guard back
  const legal = coopLegalMoves(sess, i).filter((m) => (m.kind !== 'item' || !safe || AI_SAFE_ITEMS.has(m.item)) && !(pGuard && coopIsGuard(m.id)));
  if (!legal.length) return { moveId: 'struggle' };
  const item = (...ids) => { for (const id of ids) { const m = legal.find((x) => x.item === id); if (m) return { moveId: m.id }; } return null; };
  const plain = (m) => m.kind !== 'link' && m.kind !== 'cover' && m.kind !== 'hold' && m.kind !== 'item';
  const has = (id) => legal.find((m) => m.id === id);
  const focus = _focus(sess, false), mainFocus = _focus(sess, true);
  const mechAll = _sessMech(sess);
  const pPick = opts && opts.partner && typeof opts.partner.moveId === 'string' ? opts.partner.moveId : null;
  // Stunned: the action is lost anyway, so spend nothing with a cooldown.
  if (h.S.stun > 0) {
    const free = legal.find((m) => m.cd === 0 && plain(m) && m.kind !== 'ultimate') || legal.find(plain) || legal[0];
    return _aim(free, focus);
  }
  // 0. Lift a downed partner (the cheap Revive first): alone, the boss hits 1.5x.
  if (_revivable(p, sess.round)) { const r = item('revive', 'full_revival'); if (r) return r; }
  const its = sess.intent.filter((x) => { const f = _foe(sess, x.foeId); return f && f.alive && !(f.S.stun > 0); });
  const heavy = (x) => x.badge === 'HEAVY' || x.badge === 'DOOM';
  // 1. Link Strike the moment it is ready (both AIs see the same meter, so both pick it the same round; holding it
  //    for a telegraphed heavy measured slightly worse in the sim).
  if (has('link') && !(p.S.stun > 0) && (!pPick || pPick === 'link')) return { moveId: 'link', target: mainFocus };
  const onMe = its.filter((x) => x.target === i), onP = p.alive ? its.filter((x) => x.target === j) : [];
  const partnerReads = (badge) => {
    if (pPick) { const pl = coopLegalMoves(sess, j).find((m) => m.id === pPick); return !!pl && (badge === 'CURSE' ? READ_CURSE : READ_HEAVY).has(pl.kind); }
    return _canRead(sess, j, badge);
  };
  // 2. Read a heavy / the doom aimed at me.
  if (onMe.some(heavy)) { const r = _readPick(sess, i, legal, 'HEAVY'); if (r) return { moveId: r }; }
  // 3. Cover a partner who cannot read the heavy / doom aimed at them.
  if (has('cover') && onP.some(heavy) && !onMe.some(heavy) && !partnerReads('HEAVY')) return { moveId: 'cover' };
  // 4. Guard the storm when hurt (a guard spent on a light storm is missing for the next heavy; measured in the sim).
  if (h.hp / h.max < 0.5 && its.some((x) => x.badge === 'AOE')) { const r = _readPick(sess, i, legal, 'AOE'); if (r) return { moveId: r }; }
  // 5. Ward a curse aimed at me.
  if (onMe.some((x) => x.badge === 'CURSE')) { const r = _readPick(sess, i, legal, 'CURSE'); if (r) return { moveId: r }; }
  // 6. Cover a partner on the brink (any single blow they will not read) while I am the healthier one.
  const pWillRead = onP.some((x) => (heavy(x) ? partnerReads('HEAVY') : x.badge === 'CURSE' ? partnerReads('CURSE') : false));
  if (has('cover') && onP.length && !onMe.length && p.hp / p.max < 0.35 && h.hp / h.max > p.hp / p.max + 0.25 && !pWillRead) return { moveId: 'cover' };
  // 6b. Hold: the healthier hunter draws the blows aimed at a hurt partner who will not read them.
  if (has('hold') && onP.length && !onMe.length && !pWillRead && h.hp / h.max >= 0.6 && p.hp / p.max < h.hp / h.max - 0.2) return { moveId: 'hold' };
  // 7. Mend when low: a kit heal, else the bag (a Full Restore only near the end).
  const fr = h.hp / h.max;
  const ult = has('ultimate'), form = !!ult && !!_ultMove(h).eternal;   // W1563 — Eternal Form is held for a dire moment (its use() in the Ascent), and comes before the bag
  if (form && fr <= 0.35) return { moveId: 'ultimate' };
  if (fr < 0.4) { const hm = legal.find((m) => m.kind === 'heal'); if (hm) return { moveId: hm.id }; }
  if (fr < 0.25) { const b = item('potion', 'full_restore', 'food'); if (b) return b; }
  if (fr < 0.4) { const b = item('potion', 'food'); if (b) return b; }
  if (fr < 0.55 && onMe.length) { const b = item('food'); if (b) return b; }
  // 7a. Mend the ally who has nothing left to mend with (low, no heal in their bag) while I am not low myself.
  if (p.alive && p.hp / p.max < 0.3 && fr >= 0.5 && !p.bag.some((id) => COOP_ITEMS[id] && COOP_ITEMS[id].heal)) {
    const b = item('potion', 'food'); if (b) return Object.assign(b, { target: p.id });
  }
  // 7b. Tonics: a Guard Tonic while holding, an Attack Tonic when nothing is aimed at me.
  if (h.holdUntil >= sess.round && !h.S.mods.some((x) => x.kind === 'tonic' && x.k === 'def')) { const b = item('guard_tonic'); if (b) return b; }
  if (!onMe.length && !h.S.mods.some((x) => x.kind === 'tonic' && x.k === 'atk')) { const b = item('atk_tonic'); if (b) return b; }
  // 8. Unleash.
  if (ult && !form) return _aim(ult, focus);
  // 9. Armor up and the partner busy this round: a stance or a setup beats a 30% blow.
  const ff = focus ? _foe(sess, focus) : null;
  if (ff && depth === 0 && p.alive && _armored(sess, ff)) {
    const pp = pPick ? { moveId: pPick } : _smart(sess, j, null, 1);
    const pm = coopLegalMoves(sess, j).find((m) => m.id === pp.moveId);
    const pHits = pm && (pm.kind === 'attack' || pm.kind === 'curse' || pm.kind === 'ultimate' || pm.kind === 'struggle');
    if (!pHits) {
      const alt = legal.find((m) => m.kind === 'setup' && !h.S.mods.some((x) => x.k === 'atk' && x.mag > 0)) ||
                  legal.find((m) => m.kind === 'guard' || m.kind === 'cleanse');
      if (alt) return { moveId: alt.id };
    }
  }
  // 10. The best blow on the focus (never the same move twice in a row against adapt).
  const atk = _bestAttack(sess, i, legal, focus, !!mechAll.adapt);
  if (atk) return _aim(atk, focus);
  const any = legal.find(plain) || legal[0];
  return _aim(any, focus);
}

// ── views ──
function _statusView(S) { return { stun: S.stun | 0, guard: S.guard | 0, mods: S.mods.map((x) => ({ k: x.k, kind: x.kind, mag: x.mag, dur: x.dur })) }; }
export function coopView(sess) {
  const fd = sess.gate;
  return {
    floor: sess.floor, toll: fd.toll, souls: fd.souls, boss: !!fd.boss, name: fd.name, art: fd.art, twist: fd.twist, tagline: fd.tagline,
    round: sess.round, roundCap: R_.roundCap, done: sess.done, won: sess.won, capped: sess.capped,
    link: sess.link, linkMax: R_.linkMax, linkReady: _linkReady(sess), bond: sess.bond,
    hunters: sess.hunters.map((h) => ({
      id: h.id, name: h.name, avatar: h.avatar, weaponName: h.weaponName,
      hp: h.alive ? Math.max(1, Math.ceil(h.hp)) : 0, max: h.max, alive: h.alive,
      surge: Math.round(h.surge * 1000) / 1000, ult: _ultMove(h).name, ultId: ultIdFor({ pUltId: h.ultId, pEternal: h.eternal, pMoves: h.kit }, 'p'),
      cd: Object.assign({}, h.cd), status: _statusView(h.S), lastMove: h.lastMove,
      bag: h.bag.slice(), down: _revivable(h, sess.round) ? Math.max(1, h.downUntil - sess.round + 1) : 0, out: h.out || undefined,
      hold: h.alive && h.holdUntil >= sess.round ? h.holdUntil - sess.round + 1 : 0,
      alone: h.alive && !sess.hunters[1 - h.i].alive ? true : undefined,
      doom: sess.doom && sess.doom.target === h.i ? { lands: sess.doom.land, inRounds: sess.doom.land - sess.round } : null,
    })),
    foes: sess.foes.filter((f) => f.kind === 'main' || f.alive).map((f) => ({
      id: f.id, kind: f.kind, name: f.name, art: f.art, mother: f.mother || undefined,
      hp: f.alive ? Math.max(1, Math.ceil(f.hp)) : 0, max: f.max, alive: f.alive,
      form: f.form || undefined, forms: f.forms || undefined,
      armor: f.mech.armor ? { up: _armored(sess, f), brokenFor: Math.max(0, f.armorUntil - sess.round + 1) } : undefined,
      enrage: f.mech.enrage ? f.enrage : undefined, enraged: f.enraged || undefined,
      status: _statusView(f.S),
    })),
    intent: coopIntent(sess),
  };
}
export function coopResult(sess) {
  return { done: !!sess.done, won: !!sess.won, rounds: sess.history.length, floor: sess.floor, capped: !!sess.capped,
    stats: Object.assign({}, sess.stats), bags: sess.hunters.map((h) => h.bag.slice()), used: sess.hunters.map((h) => h.used.slice()) };
}
// Rebuild = start + resolve each recorded round (how the CoopRoom DO restores a fight after hibernation).
export function coopReplay(floor, hunters, seed, history, opts) {
  const sess = coopStart(floor, hunters, seed, opts);
  (history || []).forEach((picks, n) => {
    const r = coopResolveRound(sess, picks);
    if (!r.ok) throw new Error('COOP_REPLAY_BAD_ROUND ' + (n + 1) + ' ' + r.code);
  });
  return sess;
}
