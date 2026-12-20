/**
 * Co-op Gates engine (docs/COOP_TOWER_SPEC.md): determinism, replay = live, Gate 1 (the only gate) and every twist in
 * the toolbox (run on draft gates, coop-drafts.fixture.js: numbered 2-10, not gates), the second phase at half,
 * the Link Strike handshake, Cover, reads, Hold, downed / revive / out, Alone, the bag and its items, validation, the
 * smart AI's legality (and its safe-items rule), the round cap, and a view that never leaks the RNG. combat-core.js is
 * untouched (run combat-core.parity.mjs for the PvP byte-identity proof).
 */
import { describe, expect, it } from 'vitest';
import * as C from './coop-core.js';
import { DRAFTS } from './coop-drafts.fixture.js';
import { sanitizeCombatant } from '../pvp/match-room';

type Raw = { name: string; weaponId: string; weaponName?: string; shadows?: number; shadowPct?: number; stats: Record<string, number> };
// Gate 1 is the only gate; 2-10 are the twist drafts (coop-drafts.fixture.js), started the same way
const D = DRAFTS as Record<number, any>;
const withDraft = (f: number, o?: any) => (f === 1 ? o : Object.assign({}, o, { draft: D[f] }));
const start = (f: number, h: any, seed: number, o?: any): any => C.coopStart(f, h, seed, withDraft(f, o));
const replay = (f: number, h: any, seed: number, hist: any, o?: any): any => C.coopReplay(f, h, seed, hist, withDraft(f, o));
// jab hook guard focus. Maxed stats with every shadow: Gate 1 is a fixed boss (W1446: half its first size; tiny hunters are still one-tapped)
const UNARMED: Raw = { name: 'Uno', weaponId: 'unarmed', shadows: 29, shadowPct: 54.3, stats: { STR: 122, VIT: 168, INT: 75, FOCUS: 143, WILL: 129, WLT: 20 } };
const UNARMED2: Raw = { ...UNARMED, name: 'Duo' };
const ALICE: Raw = { name: 'Alice', weaponId: 'nightfall_blade', weaponName: 'Nightfall', stats: { STR: 14, VIT: 10, INT: 6, FOCUS: 9, WILL: 7, WLT: 4 } };
const BOB: Raw = { name: 'Bob', weaponId: 'wraithwind_bow', weaponName: 'Wraithwind', stats: { STR: 6, VIT: 12, INT: 8, FOCUS: 11, WILL: 9, WLT: 3 } };
const BUILDS: Raw[] = [
  UNARMED, ALICE, BOB,
  { name: 'Gravel-Jaw', weaponId: 'hammerfall_warmaul', stats: { STR: 11, VIT: 11, INT: 6, FOCUS: 5, WILL: 5, WLT: 3 } },
  { name: 'Ashveil', weaponId: 'kilnforged_warblade', stats: { STR: 16, VIT: 13, INT: 8, FOCUS: 10, WILL: 7, WLT: 3 } },
  { name: 'Mirewright', weaponId: 'vessel_of_refusal', stats: { STR: 10, VIT: 21, INT: 16, FOCUS: 10, WILL: 13, WLT: 4 } },
  { name: 'Quickstep', weaponId: 'ten_thousand_step_blade', stats: { STR: 21, VIT: 19, INT: 13, FOCUS: 30, WILL: 21, WLT: 4 } },
  { name: 'Aether', weaponId: 'aetherspire_staff', stats: { STR: 10, VIT: 24, INT: 30, FOCUS: 15, WILL: 18, WLT: 4 } },
];

const pk = (moveId: string, target?: string) => (target ? { moveId, target } : { moveId });
function res(sess: any, picks: any): any[] {
  const r = C.coopResolveRound(sess, picks) as any;
  if (!r.ok) throw new Error('rejected: ' + r.code + ' ' + JSON.stringify(picks));
  return r.events;
}
const smartPicks = (s: any) => [0, 1].map((i) => (s.hunters[i].alive ? C.coopAutoMove(s, i as 0 | 1) : null));
function playSmart(s: any, max = 60) { const all: any[][] = []; let n = 0; while (!s.done && n++ < max) all.push(res(s, smartPicks(s))); return all; }
const refill = (s: any) => s.hunters.forEach((h: any) => { if (h.alive) h.hp = h.max; });
const intent0 = (s: any) => C.coopIntent(s)[0];
const ratio = (a: number[], b: number[]) => (a.reduce((x, y) => x + y, 0) / a.length) / (b.reduce((x, y) => x + y, 0) / b.length);

describe('Co-op Tower — floors and setup', () => {
  it('one gate (owner: "there is no other gates besides gate 1"); every draft starts; every move in a cycle exists', () => {
    expect(C.COOP_FLOORS.length).toBe(1);
    expect(C.COOP_FLOORS[0]).toMatchObject({ floor: 1, name: 'The Gatewarden', boss: true });
    expect(C.COOP_FLOORS[0].art).toMatch(/^assets\/arena\/.+\.webp$/);
    for (let f = 1; f <= 10; f++) { const s = start(f, [ALICE, BOB], 1); expect(C.coopIntent(s).length).toBeGreaterThan(0); }
    expect(() => C.coopStart(2, [ALICE, BOB], 1)).toThrow('COOP_BAD_FLOOR');   // no Gate 2
    expect(() => C.coopStart(0, [ALICE, BOB], 1)).toThrow('COOP_BAD_FLOOR');
    expect(() => start(1, [ALICE] as any, 1)).toThrow('COOP_BAD_HUNTERS');
  });

  it('foe stats scale with the pair: a 2x stronger pair meets a 2x stronger monster (same fight shape)', () => {
    const dbl = (r: Raw): Raw => ({ ...r, stats: Object.fromEntries(Object.entries(r.stats).map(([k, v]) => [k, v * 2])) });
    const a = start(3, [ALICE, BOB], 5), b = start(3, [dbl(ALICE), dbl(BOB)], 5);
    expect(b.foes[0].c.attack / a.foes[0].c.attack).toBeCloseTo(2, 5);
    expect(b.foes[0].c.defense / a.foes[0].c.defense).toBeCloseTo(2, 5);
  });

  it('a pair below the floor\'s recPower is lifted to it (the floor never gets softer than its design)', () => {
    const tiny: Raw = { name: 'T', weaponId: 'unarmed', stats: { STR: 1, VIT: 1, INT: 1, FOCUS: 1, WILL: 1, WLT: 1 } };
    const s = start(10, [tiny, tiny], 1);
    expect(s.line.power).toBe(D[10].recPower);
  });

  it('bond starts the Link meter at 0 / 10 / 20 / 30 (bond 0-2 / 3-5 / 6-9 / 10), clamped', () => {
    const link = (bond: number) => start(1, [ALICE, BOB], 1, { bond }).link;
    expect([0, 2, 3, 5, 6, 9, 10, 99, -4].map(link)).toEqual([0, 0, 10, 10, 20, 20, 30, 30, 0]);
  });

  it('combatants are cleaned like PvP (weapon allowlist, junk stats to 0) but keep a maxed hunter whole (300 a stat, 1500 in all)', () => {
    const raws = [
      { stats: { STR: 500, VIT: 200, INT: 90, FOCUS: 90, WILL: 90, WLT: 90 }, weaponId: 'constructor' },
      { stats: { STR: -5, VIT: 'x', INT: 1e9 }, weaponId: 'nightfall_blade' },
      { stats: { STR: 120, VIT: 120, INT: 120, FOCUS: 120, WILL: 120, WLT: 120 }, weaponId: '__proto__' },
      { stats: { STR: 300, VIT: 300, INT: 300, FOCUS: 300, WILL: 300, WLT: 300 }, weaponId: 'vigil_bow' },
    ];
    for (const raw of raws) {
      const st = start(1, [raw as any, ALICE], 1).hunters[0].c;
      expect(st.weaponId).toBe(sanitizeCombatant(raw).weaponId);
      const v = Object.values(st.stats as Record<string, number>);
      expect(Math.max(...v)).toBeLessThanOrEqual(300);
      expect(v.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(1500);
      v.forEach((x) => expect(Number.isInteger(x) && x >= 0).toBe(true));
    }
    expect(start(1, [raws[0] as any, ALICE], 1).hunters[0].c.stats).toMatchObject({ STR: 300, VIT: 200 });
    // a maxed hunter today (v4-next's max build: about 658 in all) keeps every point; PvP's 120 / 480 would cut it
    const maxed = { weaponId: 'nightfall_blade', stats: { STR: 122, VIT: 168, INT: 75, FOCUS: 143, WILL: 129, WLT: 20 } };
    expect(start(1, [maxed, ALICE], 1).hunters[0].c.stats).toEqual(maxed.stats);
  });

  it('Gate 1 is a fixed boss: the same Gatewarden for a weak pair and a maxed pair', () => {
    const maxed = { weaponId: 'nightfall_blade', stats: { STR: 122, VIT: 168, INT: 75, FOCUS: 143, WILL: 129, WLT: 20 } };
    const weak = start(1, [ALICE, BOB], 1).foes[0], strong = start(1, [maxed, maxed], 1).foes[0];
    const line = C.COOP_FLOORS[0].line!;
    expect(line).toBeTruthy();
    for (const f of [weak, strong]) {
      expect(f.c.attack).toBeCloseTo(line.attack, 6);   // Sentinel (form 1, fero 1)
      expect(f.c.defense).toBe(line.defense);
      expect(f.c.edge).toBe(line.edge);
      expect(f.max).toBe(strong.max);
    }
    // ...and a weak hunter can be one-tapped (combat-core lifts its per-hit cap at 3x power): the boss is past 3x Alice
    expect(weak.c.power).toBeGreaterThan(3 * start(1, [ALICE, BOB], 1).hunters[0].c.power);
    // a draft without a fixed line still scales to the pair
    expect(start(2, [ALICE, BOB], 1).foes[0].c.defense).toBeLessThan(start(2, [maxed, maxed], 1).foes[0].c.defense);
  });
});

describe('Co-op Tower — determinism and replay', () => {
  it('same seed + same picks => the same events, round for round', () => {
    for (const f of [1, 4, 8, 10]) {
      const a = start(f, [ALICE, BOB], 4242), b = start(f, [ALICE, BOB], 4242);
      expect(JSON.stringify(playSmart(a))).toBe(JSON.stringify(playSmart(b)));
      expect(C.coopResult(a)).toEqual(C.coopResult(b));
    }
    const c = start(1, [ALICE, BOB], 4243), d = start(1, [ALICE, BOB], 4242);
    expect(JSON.stringify(playSmart(c))).not.toBe(JSON.stringify(playSmart(d)));
  });

  it('coopReplay(start + history) equals live play, mid-fight and at the end, on every floor', () => {
    for (let f = 1; f <= 10; f++) {
      const hunters: [Raw, Raw] = [BUILDS[f % BUILDS.length], BUILDS[(f * 3) % BUILDS.length]];
      const live = start(f, hunters, 900 + f, { bond: f });
      for (let k = 0; k < 4 && !live.done; k++) res(live, smartPicks(live));
      const mid = replay(f, hunters, 900 + f, live.history, { bond: f });
      expect(C.coopView(mid)).toEqual(C.coopView(live));
      while (!live.done) {
        const picks = smartPicks(live);
        expect(res(mid, picks)).toEqual(res(live, picks));
      }
      const full = replay(f, hunters, 900 + f, live.history, { bond: f });
      expect(C.coopView(full)).toEqual(C.coopView(live));
      expect(C.coopResult(full)).toEqual(C.coopResult(live));
    }
  });

  it('a replay with an illegal recorded round throws', () => {
    expect(() => replay(1, [UNARMED, UNARMED2], 1, [[pk('hook'), pk('jab')], [pk('hook'), pk('jab')]] as any)).toThrow(/COOP_REPLAY_BAD_ROUND 2/);
  });
});

describe('Co-op Tower — target calls, Link, Cover, reads', () => {
  it('every single-target intent names a hunter; the storm names both; summons name nobody', () => {
    const seen = new Set<string>();
    for (let f = 1; f <= 10; f++) {
      for (let seed = 1; seed <= 6; seed++) {
        const s = start(f, [ALICE, BOB], seed);
        let n = 0;
        while (!s.done && n++ < 40) {
          for (const it of C.coopIntent(s)) {
            seen.add(it.badge);
            if (['HEAVY', 'STRIKE', 'CURSE', 'DOOM'].includes(it.badge)) expect([0, 1]).toContain(it.target);
            else if (it.badge === 'AOE') expect(it.target).toBe('both');
            else expect(it.target).toBeNull();
          }
          res(s, smartPicks(s));
        }
      }
    }
    for (const b of ['HEAVY', 'STRIKE', 'CURSE', 'DOOM', 'AOE', 'SUMMON', 'CHARGE']) expect(seen.has(b)).toBe(true);
  });

  it('Link Strike fires only when BOTH pick it: one combined hit, the monster staggers, the meter empties', () => {
    const s = start(1, [UNARMED, UNARMED2], 77);
    s.link = 100;
    expect(C.coopLegalMoves(s, 0).some((m) => m.id === 'link')).toBe(true);
    const hp0 = s.foes[0].hp;
    const ev = res(s, [pk('link'), pk('link')]);
    const ls = ev.find((e) => e.t === 'linkStrike');
    expect(ls).toBeTruthy();
    expect(ls.amt).toBeGreaterThan(0);
    expect(ev.findIndex((e) => e.t === 'linkStrike')).toBeLessThan(ev.findIndex((e) => e.t === 'stagger'));
    expect(ev.some((e) => e.t === 'skip' && e.who === 'f0' && e.why === 'staggered')).toBe(true);
    expect(ev.some((e) => (e.t === 'hit' || e.t === 'miss') && e.who === 'f0')).toBe(false);
    expect(s.link).toBe(0);
    expect(hp0 - s.foes[0].hp).toBeGreaterThan(0);
  });

  it('a lone Link holds: no action for that hunter, the meter is kept', () => {
    const s = start(1, [UNARMED, UNARMED2], 78);
    s.link = 100;
    const ev = res(s, [pk('link'), pk('jab')]);
    expect(ev.some((e) => e.t === 'hold' && e.who === 'h0')).toBe(true);
    expect(ev.some((e) => e.t === 'linkStrike')).toBe(false);
    expect(ev.some((e) => (e.t === 'hit' || e.t === 'miss') && e.who === 'h0')).toBe(false);
    expect(s.link).toBe(100);
    const t = start(1, [UNARMED, UNARMED2], 78);
    expect(C.coopResolveRound(t, [pk('jab'), pk('link')] as any)).toEqual({ ok: false, code: 'BAD_MOVE_1' });   // not full yet
  });

  it('both hunters damaging the monster in one round adds 15 Link', () => {
    let found = false;
    for (let seed = 1; seed <= 20 && !found; seed++) {
      const s = start(1, [UNARMED, UNARMED2], seed);
      const ev = res(s, [pk('jab'), pk('jab')]);
      if (ev.filter((e) => e.t === 'hit' && e.who[0] === 'h').length === 2) {
        expect(ev.some((e) => e.t === 'link' && e.why === 'both' && e.amt === 15)).toBe(true);
        found = true;
      }
    }
    expect(found).toBe(true);
  });

  it('Cover takes the blow meant for the partner at 50% and adds 25 Link', () => {
    const covered: number[] = [], plain: number[] = [];
    for (let seed = 1; seed <= 400; seed++) {
      const a = start(1, [UNARMED, UNARMED2], seed), b = start(1, [UNARMED, UNARMED2], seed);
      const it = intent0(a);   // round 1: a STRIKE (slash) at hunter t
      expect(it.badge).toBe('STRIKE');
      const t = it.target as number, o = 1 - t;
      const pa: any[] = [null, null]; pa[t] = pk('jab'); pa[o] = pk('cover');
      const ea = res(a, pa);
      expect(ea.some((e) => e.t === 'cover' && e.phase === 'absorb' && e.who === 'h' + o && e.target === 'h' + t)).toBe(true);
      expect(ea.some((e) => e.t === 'link' && e.why === 'cover' && e.amt === 25)).toBe(true);
      expect(ea.some((e) => e.who === 'f0' && (e.t === 'hit' || e.t === 'miss') && e.target === 'h' + t)).toBe(false);
      const ha = ea.find((e) => e.t === 'hit' && e.who === 'f0');
      if (ha) { expect(ha.covered).toBe(true); expect(ha.target).toBe('h' + o); if (!ha.crit) covered.push(ha.amt); }
      const hb = res(b, [pk('jab'), pk('jab')]).find((e) => e.t === 'hit' && e.who === 'f0');
      if (hb && !hb.crit) plain.push(hb.amt);   // non-crit blows: an uncovered crit on Gate 1's fixed boss can meet the per-hit cap
    }
    const r = ratio(covered, plain);
    expect(r).toBeGreaterThan(0.42);
    expect(r).toBeLessThan(0.58);
  });

  it('a HEAVY read by the targeted hunter (guard) is cut by 80%+ and adds 20 Link', () => {
    const read: number[] = [], plain: number[] = [];
    for (let seed = 1; seed <= 300; seed++) {
      const a = start(1, [UNARMED, UNARMED2], seed), b = start(1, [UNARMED, UNARMED2], seed);
      res(a, [pk('jab'), pk('jab')]); res(b, [pk('jab'), pk('jab')]); refill(a); refill(b);
      const it = intent0(a);   // round 2: cleave (HEAVY)
      expect(it.badge).toBe('HEAVY');
      const t = it.target as number;
      const pa: any[] = [pk('jab'), pk('jab')]; pa[t] = pk('guard');
      const ea = res(a, pa);
      expect(ea.some((e) => e.t === 'read' && e.kind === 'guard' && e.who === 'h' + t)).toBe(true);
      expect(ea.some((e) => e.t === 'link' && e.why === 'read' && e.amt === 20)).toBe(true);
      const ha = ea.find((e) => e.t === 'hit' && e.who === 'f0');
      if (ha) { expect(ha.read).toBe(true); read.push(ha.amt); }
      const hb = res(b, [pk('jab'), pk('jab')]).find((e) => e.t === 'hit' && e.who === 'f0');
      if (hb) plain.push(hb.amt);
    }
    expect(ratio(read, plain)).toBeLessThan(0.25);
  });

  it('a CURSE warded by the targeted hunter finds nothing (no damage, no debuff)', () => {
    let tested = 0;
    for (let seed = 1; seed <= 40 && tested < 5; seed++) {
      const s = start(3, [UNARMED, UNARMED2], seed);   // the doom draft: cleave, slash, oathstrike, willbreak
      let n = 0;
      while (!s.done && n++ < 8 && intent0(s).badge !== 'CURSE') { res(s, [pk('jab'), pk('jab')]); refill(s); }
      if (s.done || intent0(s).badge !== 'CURSE') continue;
      const t = intent0(s).target as number;
      s.hunters[t].cd = {};
      const picks: any[] = [pk('jab'), pk('jab')]; picks[t] = pk('guard');
      const ev = res(s, picks);
      expect(ev.some((e) => e.t === 'read' && e.kind === 'ward' && e.badge === 'CURSE' && e.who === 'h' + t)).toBe(true);
      expect(ev.some((e) => e.who === 'f0' && (e.t === 'hit' || e.t === 'fx'))).toBe(false);
      expect(s.hunters[t].S.mods.some((x: any) => x.k === 'atk' && x.mag < 0)).toBe(false);
      tested++;
    }
    expect(tested).toBeGreaterThan(0);
  });

  it('a CHARGE is interrupted by a landed hit (the buff is cancelled), and stands if nobody hits', () => {
    let tested = 0;
    for (let seed = 1; seed <= 40 && tested < 4; seed++) {
      const mk = () => {   // the three-forms draft's first form: oathstrike, slash, temper (CHARGE), cleave
        const s = start(10, [UNARMED, UNARMED2], seed);
        for (let k = 0; k < 2 && !s.done; k++) { res(s, [pk('jab'), pk('jab')]); refill(s); }
        return s;
      };
      const a = mk(), b = mk();
      if (a.done || intent0(a).badge !== 'CHARGE') continue;
      const ea = res(a, [pk('jab'), pk('jab')]);
      if (!ea.some((e) => e.t === 'hit' && e.who[0] === 'h' && e.target === 'f0')) continue;
      expect(ea.some((e) => e.t === 'read' && e.kind === 'interrupt' && e.badge === 'CHARGE')).toBe(true);
      expect(a.foes[0].S.mods.some((x: any) => x.k === 'atk' && x.mag > 0)).toBe(false);
      b.hunters.forEach((h: any) => { h.cd = {}; });
      const eb = res(b, [pk('guard'), pk('guard')]);
      expect(eb.some((e) => e.t === 'read' && e.kind === 'interrupt')).toBe(false);
      expect(b.foes[0].S.mods.some((x: any) => x.k === 'atk' && x.mag > 0)).toBe(true);
      tested++;
    }
    expect(tested).toBeGreaterThan(0);
  });
});

describe('Co-op Gates — each twist in the toolbox does what §3 says (draft gates)', () => {
  it('armor draft: 30% damage unless both hit in one round; that breaks it for 3 rounds; a lone survivor cannot break it', () => {
    const armored: number[] = [], open: number[] = [];
    for (let seed = 1; seed <= 300; seed++) {
      const a = start(2, [UNARMED, UNARMED2], seed), b = start(2, [UNARMED, UNARMED2], seed);
      const ea = res(a, [pk('jab'), pk('guard')]);
      expect(ea.some((e) => e.t === 'armor')).toBe(false);
      const ha = ea.find((e) => e.t === 'hit' && e.who === 'h0');
      if (ha) { expect(ha.armored).toBe(true); armored.push(ha.amt); }
      const eb = res(b, [pk('jab'), pk('jab')]);
      expect(eb.find((e) => e.t === 'armor')).toMatchObject({ state: 'break', who: 'f0', rounds: 4 });
      const hb = eb.find((e) => e.t === 'hit' && e.who === 'h0');
      if (hb) { expect(hb.armored).toBeUndefined(); open.push(hb.amt); }
    }
    const r = ratio(armored, open);
    expect(r).toBeGreaterThan(0.2);
    expect(r).toBeLessThan(0.4);
    // broken rounds 1..4, back up at the end of round 4 (lone hits in between are unarmored)
    const s = start(2, [UNARMED, UNARMED2], 9);
    res(s, [pk('jab'), pk('jab')]); refill(s);
    for (let k = 0; k < 3; k++) {
      const ev = res(s, [pk('jab'), pk(['guard', 'focus', 'guard'][k])]); refill(s);
      const h = ev.find((e) => e.t === 'hit' && e.who === 'h0');
      if (h) expect(h.armored).toBeUndefined();
      if (k === 2) expect(ev.some((e) => e.t === 'armor' && e.state === 'up')).toBe(true);
    }
    const lone = start(2, [UNARMED, UNARMED2], 11);
    lone.hunters[1].hp = 0; lone.hunters[1].alive = false;
    let hit: any = null;
    for (let k = 0; k < 6 && !hit; k++) { hit = res(lone, [pk('jab'), null]).find((e) => e.t === 'hit' && e.who === 'h0'); refill(lone); }
    expect(hit && hit.armored).toBe(true);
  });

  it('doom draft: every 4th round marks a hunter; 2 rounds later it lands unless the partner Covers or they guard', () => {
    const setup = () => {
      const s = start(3, [UNARMED, UNARMED2], 31);
      const marks: any[] = [];
      for (let k = 0; k < 5; k++) { marks.push(...res(s, [pk('jab'), pk('jab')]).filter((e) => e.t === 'doom')); refill(s); s.hunters.forEach((h: any) => { h.cd = {}; }); }
      return { s, marks };
    };
    const { s: a, marks } = setup();
    expect(marks[0]).toMatchObject({ phase: 'mark', who: 'f0', lands: 6 });
    expect(a.round).toBe(6);
    const it = intent0(a);
    expect(it.badge).toBe('DOOM');
    const t = it.target as number, o = 1 - t;
    expect(marks[0].target).toBe('h' + t);
    // (a) nobody answers: the doom lands for 55% of max HP
    const ea = res(a, [pk('jab'), pk('jab')]);
    const land = ea.find((e) => e.t === 'doom' && e.phase === 'land');
    expect(land.target).toBe('h' + t);
    expect(land.amt).toBe(Math.round(a.hunters[t].max * 0.55));
    // (b) the partner Covers: blocked, +25 Link
    const { s: b } = setup();
    const pb: any[] = [null, null]; pb[t] = pk('jab'); pb[o] = pk('cover');
    const eb = res(b, pb);
    expect(eb.some((e) => e.t === 'doom' && e.phase === 'blocked' && e.by === 'h' + o)).toBe(true);
    expect(eb.some((e) => e.t === 'doom' && e.phase === 'land')).toBe(false);
    // (c) the marked hunter guards: blocked, a read
    const { s: c } = setup();
    const pc: any[] = [null, null]; pc[t] = pk('guard'); pc[o] = pk('jab');
    const ec = res(c, pc);
    expect(ec.some((e) => e.t === 'read' && e.kind === 'doom' && e.who === 'h' + t)).toBe(true);
    expect(ec.some((e) => e.t === 'doom' && e.phase === 'land')).toBe(false);
  });

  it('summons draft: summons a Spawn every 3 rounds that heals her 6%/round until it is killed; moves can target it', () => {
    const s = start(4, [UNARMED, UNARMED2], 41);
    res(s, [pk('jab'), pk('jab')]); refill(s);
    res(s, [pk('jab'), pk('jab')]); refill(s);
    expect(intent0(s).badge).toBe('SUMMON');
    s.foes[0].hp = s.foes[0].max * 0.5;
    const ev = res(s, [pk('jab'), pk('jab')]); refill(s);
    const sum = ev.find((e) => e.t === 'summon');
    expect(sum).toMatchObject({ who: 'f0', target: 's1' });
    const heal = ev.find((e) => e.t === 'heal' && e.who === 's1');
    expect(heal).toMatchObject({ target: 'f0', amt: Math.round(s.foes[0].max * 0.06) });
    expect(C.coopLegalMoves(s, 0).find((m) => m.id === 'jab')!.targets).toContain('s1');
    expect(C.coopView(s).foes.map((f) => f.id)).toContain('s1');
    let n = 0;
    while (s.foes.find((f: any) => f.id === 's1').alive && n++ < 6) { res(s, [pk('jab', 's1'), pk('jab', 's1')]); refill(s); }
    expect(s.foes.find((f: any) => f.id === 's1').alive).toBe(false);
    s.foes[0].hp = s.foes[0].max * 0.5;
    const after = res(s, [pk('jab'), pk('jab')]);
    expect(after.some((e) => e.t === 'heal' && e.who === 's1')).toBe(false);
  });

  it('adapt draft: repeating last round\'s move sends 40% of the damage back', () => {
    let tested = 0;
    for (let seed = 1; seed <= 30 && tested < 5; seed++) {
      const s = start(5, [UNARMED, UNARMED2], seed);
      const e1 = res(s, [pk('jab'), pk('jab')]); refill(s);
      expect(e1.some((e) => e.t === 'adapt')).toBe(false);
      const e2 = res(s, [pk('jab'), pk('hook')]);
      const hit = e2.find((e) => e.t === 'hit' && e.who === 'h0');
      if (!hit) continue;
      const ad = e2.find((e) => e.t === 'adapt' && e.target === 'h0');
      expect(ad).toBeTruthy();
      expect(Math.abs(ad.amt - 0.4 * hit.amt)).toBeLessThanOrEqual(1);
      expect(e2.some((e) => e.t === 'adapt' && e.target === 'h1')).toBe(false);   // hook was not a repeat
      tested++;
    }
    expect(tested).toBeGreaterThan(0);
  });

  it('tether draft: damage taken by one hunter is split 50/50 with the partner', () => {
    let tested = 0;
    for (let seed = 1; seed <= 30 && tested < 5; seed++) {
      const s = start(6, [UNARMED, UNARMED2], seed);
      const before = s.hunters.map((h: any) => h.hp);
      const ev = res(s, [pk('guard'), pk('guard')]);   // no damage on the monster, only its blow
      const hit = ev.find((e) => e.t === 'hit' && e.who === 'f0');
      if (!hit || ev.some((e) => e.t === 'dot')) continue;
      const t = +hit.target[1], o = 1 - t;
      const teth = ev.find((e) => e.t === 'tether');
      expect(teth).toMatchObject({ who: 'h' + t, target: 'h' + o });
      expect(Math.abs(teth.amt - hit.amt / 2)).toBeLessThanOrEqual(1);
      expect(Math.abs((before[t] - s.hunters[t].hp) - hit.amt / 2)).toBeLessThanOrEqual(1);
      expect(Math.abs((before[o] - s.hunters[o].hp) - hit.amt / 2)).toBeLessThanOrEqual(1);
      tested++;
    }
    expect(tested).toBeGreaterThan(0);
  });

  it('enrage draft: +1 stack (+8% attack) a round; a Link Strike\'s stagger turns stacks back', () => {
    const s = start(7, [UNARMED, UNARMED2], 71);
    for (let k = 1; k <= 4; k++) { const ev = res(s, [pk('jab'), pk('jab')]); refill(s); expect(ev.find((e) => e.t === 'enrage')).toMatchObject({ stacks: k }); }
    expect(C.coopView(s).foes[0].enrage).toBe(4);
    const cut = D[7].forms[0].mech.enrage.cut;
    s.link = 100;
    const ev = res(s, [pk('link'), pk('link')]);
    expect(ev.find((e) => e.t === 'enrage' && e.cut)).toMatchObject({ stacks: Math.max(0, 4 - cut) });
    expect(s.foes[0].enrage).toBe(Math.max(0, 4 - cut) + 1);
    // the stacks really hit harder: same seed, a monster at 10 stacks out-damages one at 0 on average
    const lo: number[] = [], hi: number[] = [];
    for (let seed = 1; seed <= 200; seed++) {
      for (const [stacks, out] of [[0, lo], [10, hi]] as const) {
        const t = start(7, [UNARMED, UNARMED2], seed); t.foes[0].enrage = stacks;
        const h = res(t, [pk('jab'), pk('jab')]).find((e) => e.t === 'hit' && e.who === 'f0');
        if (h) (out as number[]).push(h.amt);
      }
    }
    expect(ratio(hi, lo)).toBeGreaterThan(1.5);   // 1.8x attack; the per-hit cap trims the top end (measured ~1.75)
  });

  it('twins draft: two foes, each with its own HP and intent; target choice; when one falls the other enrages', () => {
    let tested = 0;
    for (let seed = 1; seed <= 30 && tested < 3; seed++) {
      const s = start(8, [UNARMED, UNARMED2], seed);
      expect(C.coopIntent(s).map((i) => i.foeId)).toEqual(['f0', 'f1']);
      expect(C.coopLegalMoves(s, 0).find((m) => m.id === 'jab')!.targets).toEqual(['f0', 'f1']);
      s.foes[1].hp = 1;
      const ev = res(s, [pk('jab', 'f1'), pk('jab', 'f1')]);
      if (s.foes[1].alive) continue;
      expect(ev.some((e) => e.t === 'ko' && e.target === 'f1')).toBe(true);
      expect(ev.some((e) => e.t === 'enrage' && e.who === 'f0' && e.twin)).toBe(true);
      expect(s.done).toBe(false);
      expect(C.coopView(s).foes[0].enraged).toBe(true);
      expect(C.coopIntent(s).map((i) => i.foeId)).toEqual(['f0']);
      tested++;
    }
    expect(tested).toBeGreaterThan(0);
  });

  it('storm draft: every 3rd round an AOE hits both hunters; guarding halves it', () => {
    const g: number[] = [], u: number[] = [];
    for (let seed = 1; seed <= 300; seed++) {
      const s = start(9, [UNARMED, UNARMED2], seed);
      res(s, [pk('jab'), pk('jab')]); refill(s);
      res(s, [pk('jab'), pk('jab')]); refill(s);
      s.hunters.forEach((h: any) => { h.cd = {}; });
      expect(intent0(s)).toMatchObject({ badge: 'AOE', target: 'both' });
      const ev = res(s, [pk('guard'), pk('jab')]);
      expect(ev.some((e) => e.t === 'storm' && e.who === 'f0')).toBe(true);
      const h0 = ev.find((e) => e.t === 'hit' && e.who === 'f0' && e.target === 'h0');
      const h1 = ev.find((e) => e.t === 'hit' && e.who === 'f0' && e.target === 'h1');
      if (h0) { expect(h0).toMatchObject({ aoe: true, guarded: true }); g.push(h0.amt); }
      if (h1) { expect(h1.aoe).toBe(true); expect(h1.guarded).toBeUndefined(); u.push(h1.amt); }
    }
    const r = ratio(g, u);
    expect(r).toBeGreaterThan(0.4);
    expect(r).toBeLessThan(0.6);
  });

  it('three-forms draft: forms change at 66% and 33% (never skipped), each change sheds its debuffs; it dies only in form 3', () => {
    const s = start(10, [UNARMED, UNARMED2], 101);
    const f = s.foes[0];
    expect(C.coopView(s).foes[0]).toMatchObject({ form: 1, forms: 3 });
    f.hp = f.max * 0.0001 + f.max * 0.66;   // a hair above the gate: any blow crosses it
    f.S.mods.push({ k: 'shred', kind: 'test', mag: 0.2, dur: 5 }, { k: 'dot', kind: 'burn', mag: 0.01, dur: 5, src: 'p' });
    f.armorUntil = 99;   // keep the armor out of this test
    let ev: any[] = [];
    for (let k = 0; k < 5 && f.form === 1; k++) { ev = res(s, [pk('jab'), pk('jab')]); refill(s); expect(f.hp).toBeGreaterThanOrEqual(f.max * 0.66 - 1e-6); }
    expect(ev.find((e) => e.t === 'form')).toMatchObject({ who: 'f0', form: 2 });
    expect(f.S.mods.some((x: any) => x.kind === 'test' || x.k === 'dot')).toBe(false);
    f.hp = 1;   // below the 33% gate already: the next end of round moves it to form 3, and it cannot die in form 2
    ev = res(s, [pk('jab'), pk('jab')]); refill(s);
    expect(f.alive).toBe(true);
    expect(f.hp).toBeGreaterThanOrEqual(f.max * 0.33 - 1e-6);
    expect(ev.find((e) => e.t === 'form')).toMatchObject({ form: 3 });
    expect(C.coopView(s).foes[0].form).toBe(3);
    f.hp = 1;
    let n = 0;
    while (!s.done && n++ < 10) { res(s, [pk('jab'), pk('jab')]); refill(s); }
    expect(s.won).toBe(true);
  });
});

describe('Co-op Tower — validation, AI, cap, view', () => {
  it('rejects illegal input without touching the fight', () => {
    const s = start(1, [UNARMED, UNARMED2], 5);
    const snap = JSON.stringify(C.coopView(s));
    const bad = (picks: any, code: string) => expect(C.coopResolveRound(s, picks)).toEqual({ ok: false, code });
    bad(null, 'BAD_PICKS');
    bad([pk('jab')], 'BAD_PICKS');
    bad([pk('nope'), pk('jab')], 'BAD_MOVE_0');
    bad([pk('constructor'), pk('jab')], 'BAD_MOVE_0');
    bad([pk('jab'), null], 'BAD_MOVE_1');
    bad([{ moveId: 7 }, pk('jab')], 'BAD_MOVE_0');
    bad([pk('ultimate'), pk('jab')], 'BAD_MOVE_0');
    bad([pk('jab'), pk('link')], 'BAD_MOVE_1');
    bad([pk('jab', 'f9'), pk('jab')], 'BAD_TARGET_0');
    expect(JSON.stringify(C.coopView(s))).toBe(snap);
    expect(s.history.length).toBe(0);
    res(s, [pk('hook'), pk('cover')]);
    bad([pk('hook'), pk('jab')], 'BAD_MOVE_0');    // on cooldown
    bad([pk('jab'), pk('cover')], 'BAD_MOVE_1');   // Cover cooldown 2
    const t = start(4, [UNARMED, UNARMED2], 5);
    t.link = 100;
    t.foes.push({ ...t.foes[0], id: 's9', kind: 'spawn', alive: true });
    expect(C.coopResolveRound(t, [pk('link', 's9'), pk('link')] as any)).toEqual({ ok: false, code: 'BAD_TARGET_0' });
    s.hunters[1].hp = 0; s.hunters[1].alive = false;
    expect(C.coopLegalMoves(s, 1)).toEqual([]);
    expect(C.coopLegalMoves(s, 0).some((m) => m.id === 'cover' || m.id === 'link')).toBe(false);
    expect(C.coopResolveRound(s, [pk('jab'), pk('whatever')] as any).ok).toBe(true);   // a KO'd hunter's pick is ignored
  });

  it('coopAutoMove is always legal (every floor, many builds, with and without a visible partner pick)', () => {
    for (let f = 1; f <= 10; f++) {
      for (let seed = 1; seed <= 12; seed++) {
        const s = start(f, [BUILDS[seed % BUILDS.length], BUILDS[(seed * 5 + f) % BUILDS.length]], seed * 31 + f);
        let n = 0;
        while (!s.done && n++ < 45) {
          const picks: any[] = [null, null];
          for (const i of [0, 1] as const) {
            if (!s.hunters[i].alive) continue;
            const partner = seed % 2 && s.hunters[1 - i].alive ? { moveId: C.coopLegalMoves(s, (1 - i) as 0 | 1)[0].id } : null;
            const p = C.coopAutoMove(s, i, partner ? { partner } : undefined);
            const legal = C.coopLegalMoves(s, i);
            const entry = legal.find((m) => m.id === p.moveId);
            expect(entry, `F${f} seed ${seed} h${i} ${p.moveId}`).toBeTruthy();
            if (p.target) expect(entry!.targets).toContain(p.target);
            picks[i] = C.coopAutoMove(s, i);
          }
          expect(C.coopResolveRound(s, picks as any).ok).toBe(true);
        }
      }
    }
  });

  it('the round cap (40) is a loss', () => {
    const s = start(1, [UNARMED, UNARMED2], 3);
    s.round = 40;
    const ev = res(s, [pk('guard'), pk('guard')]);
    expect(s.done).toBe(true);
    expect(s.won).toBe(false);
    expect(ev[ev.length - 1]).toMatchObject({ t: 'end', won: false, capped: true });
    expect(C.coopResult(s)).toMatchObject({ done: true, won: false, capped: true, floor: 1 });
    expect(C.coopResolveRound(s, [pk('jab'), pk('jab')] as any)).toEqual({ ok: false, code: 'DONE' });
    expect(C.coopIntent(s)).toEqual([]);
    expect(C.coopLegalMoves(s, 0)).toEqual([]);
  });

  it('a fight ends in a win when the monster falls, a loss when both hunters fall', () => {
    const w = start(1, [UNARMED, UNARMED2], 8);
    w.foes[0].hp = 1; w.foes[0].form = w.foes[0].forms; w.foes[0].gate = null;   // already in its last phase (no HP gate)
    let n = 0; while (!w.done && n++ < 10) res(w, smartPicks(w));
    expect(C.coopResult(w)).toMatchObject({ done: true, won: true, capped: false });
    const l = start(1, [UNARMED, UNARMED2], 8);
    l.hunters.forEach((h: any) => { h.hp = 1; });
    n = 0; while (!l.done && n++ < 10) res(l, [pk('evade'), pk('tumble')].map((p, i) => (l.hunters[i].alive ? C.coopAutoMove(l, i as 0 | 1) : null)));
    expect(C.coopResult(l)).toMatchObject({ done: true, won: false });
  });

  it('the view never leaks the RNG (or the seed, the cycle cursor, the history)', () => {
    const s = start(4, [ALICE, BOB], 123456);
    for (let k = 0; k < 4; k++) res(s, smartPicks(s));
    expect(Object.keys(s)).not.toContain('rng');
    expect(Object.keys(s)).not.toContain('seed');
    expect(JSON.stringify(s)).not.toContain('123456');
    const v = C.coopView(s);
    const walk = (o: any, path: string): void => {
      if (typeof o === 'function') throw new Error('function in view at ' + path);
      if (o && typeof o === 'object') for (const [k, x] of Object.entries(o)) {
        expect(['rng', 'seed', 'history', 'cycle', 'cur', 'timers', 'line', 'c', 'kit']).not.toContain(k);
        walk(x, path + '.' + k);
      }
    };
    walk(v, 'view');
    expect(structuredClone(v)).toEqual(v);
    expect(JSON.stringify(v)).not.toContain('123456');
    const intent = C.coopIntent(s)[0] as any;
    expect(intent.move).toBeUndefined();
  });
});

describe('Co-op Gates — bosses, Hold, downed, Alone, the bag', () => {
  const bagged = (r: Raw, bag: unknown): any => ({ ...r, bag });
  const SAFE = ['item:food', 'item:potion', 'item:revive'];
  // Knock hunter `who` down: every single-target blow aims at it while it sits at 1 HP; the partner is refilled.
  function downOne(s: any, who: 0 | 1): any[] {
    for (let k = 0; k < 25; k++) {
      s.hunters[who].hp = 1; s.hunters[1 - who].hp = s.hunters[1 - who].max;
      s.intent.forEach((x: any) => { if (typeof x.target === 'number') x.target = who; });
      const ev = res(s, [pk('jab'), pk('jab')]);
      if (!s.hunters[who].alive) return ev;
    }
    throw new Error('never went down');
  }
  const firstFoeBlow = (ev: any[]) => ev.findIndex((e) => (e.t === 'hit' || e.t === 'miss') && /^f/.test(e.who));

  it('Gate 1 is a boss: toll 100, kill souls 1,500, a second phase at half; the drafts keep their shapes (twins, three forms)', () => {
    const g = C.COOP_FLOORS[0];
    expect(g).toMatchObject({ boss: true, toll: 100, souls: 1500, formAt: [0.5] });
    expect(g.forms!.length).toBe(2);
    expect(D[8].forms).toBeUndefined(); expect(D[8].foes.length).toBe(2);
    expect(D[10].forms.length).toBe(3); expect(D[10].formAt).toEqual([0.66, 0.33]);
    expect(C.coopView(start(1, [ALICE, BOB], 1))).toMatchObject({ floor: 1, toll: 100, souls: 1500, boss: true, name: 'The Gatewarden' });
    expect(C.coopView(start(3, [ALICE, BOB], 1))).toMatchObject({ floor: 3, name: 'Doom' });   // a draft runs as numbered
  });

  it('a boss cannot be pushed past half in its first phase; at half it changes form (every gate but the twins)', () => {
    for (const g of [1, 2, 3, 4, 5, 6, 7, 9]) {
      const s = start(g, [UNARMED, UNARMED2], 40 + g);
      const f = s.foes[0];
      f.armorUntil = 99;
      for (let k = 0; k < 12 && f.form === 1; k++) {
        f.hp = Math.min(f.hp, f.max * 0.5 + f.max * 0.0001);   // a hair above half (spawns may have healed her)
        res(s, [pk('jab'), pk('jab')]); refill(s);
        expect(f.hp, 'gate ' + g).toBeGreaterThanOrEqual(f.max * 0.5 - 1e-6);
      }
      expect(f.form, 'gate ' + g).toBe(2);
      expect(C.coopView(s).foes[0]).toMatchObject({ form: 2, forms: 2 });
    }
  });

  it('HOLD (cooldown 3): the boss\'s single-target blows go to the holder at ~70%, this round and the next', () => {
    const s = start(1, [UNARMED, UNARMED2], 12);
    s.intent.forEach((x: any) => { if (typeof x.target === 'number') x.target = 1; });
    const ev = res(s, [pk('hold'), pk('jab')]);
    expect(ev.find((e) => e.t === 'taunt')).toMatchObject({ who: 'h0', rounds: 2 });
    expect(ev.some((e) => /^f/.test(e.who) && e.target === 'h1' && (e.t === 'hit' || e.t === 'miss'))).toBe(false);
    expect(ev.filter((e) => /^f/.test(e.who) && e.target === 'h0' && (e.t === 'hit' || e.t === 'miss')).every((e) => e.held)).toBe(true);
    expect(C.coopView(s).hunters[0].hold).toBe(1);
    expect(C.coopLegalMoves(s, 0).some((m) => m.id === 'hold')).toBe(false);
    expect(C.coopIntent(s).filter((x: any) => typeof x.target === 'number').every((x: any) => x.target === 0)).toBe(true);
    res(s, [pk('jab'), pk('jab')]); refill(s);
    expect(C.coopView(s).hunters[0].hold).toBe(0);
    // the cut, on average (the per-hit cap trims the extremes; measured ~0.77)
    const base: number[] = [], held: number[] = [];
    for (let seed = 1; seed <= 200; seed++) {
      const a = start(1, [UNARMED, UNARMED2], seed);
      a.intent.forEach((x: any) => { if (typeof x.target === 'number') x.target = 0; });
      res(a, [pk('jab'), pk('jab')]).filter((e) => e.t === 'hit' && e.who === 'f0' && e.target === 'h0').forEach((e) => base.push(e.amt));
      const b = start(1, [UNARMED, UNARMED2], seed);
      b.intent.forEach((x: any) => { if (typeof x.target === 'number') x.target = 1; });
      res(b, [pk('hold'), pk('jab')]).filter((e) => e.t === 'hit' && e.who === 'f0' && e.held).forEach((e) => held.push(e.amt));
    }
    const r = ratio(held, base);
    expect(r).toBeGreaterThan(0.6);
    expect(r).toBeLessThan(0.9);
  });

  it('W1457 one guard at a time: while the partner holds, Cover and Hold are not offered and are refused', () => {
    const s = start(1, [UNARMED, UNARMED2], 12);
    res(s, [pk('hold'), pk('jab')]); refill(s);
    expect(C.coopView(s).hunters[0].hold).toBe(1);
    expect(C.coopLegalMoves(s, 1).some((m) => m.id === 'cover' || m.id === 'hold')).toBe(false);
    const r = C.coopResolveRound(s, [pk('jab'), pk('cover')]) as any;
    expect(r.ok).toBe(false);
    const r2 = C.coopResolveRound(s, [pk('jab'), pk('hold')]) as any;
    expect(r2.ok).toBe(false);
    res(s, [pk('jab'), pk('jab')]); refill(s);   // the Hold runs out
    expect(C.coopView(s).hunters[0].hold).toBe(0);
    expect(C.coopLegalMoves(s, 1).some((m) => m.id === 'cover')).toBe(true);
    expect(C.coopLegalMoves(s, 1).some((m) => m.id === 'hold')).toBe(true);
  });

  it('W1457 both pick a guard the same round: the healthier one\'s guard stands, the other swings instead; replay = live', () => {
    for (const [a, b] of [['cover', 'cover'], ['cover', 'hold'], ['hold', 'cover'], ['hold', 'hold']]) {
      const s = start(1, [UNARMED, UNARMED2], 21);
      s.hunters[0].hp = Math.round(s.hunters[0].max * 0.4);   // h1 is healthier: h1 keeps the guard
      const ev = res(s, [pk(a), pk(b)]);
      const g = ev.find((e) => e.t === 'guard');
      expect(g, a + '/' + b).toMatchObject({ phase: 'clash', who: 'h0', by: 'h1', was: a });
      expect(C.coopIsGuard(g.moveId)).toBe(false);
      expect(s.history[0][0].moveId).toBe(g.moveId);
      expect(s.history[0][1].moveId).toBe(b);
      const r = start(1, [UNARMED, UNARMED2], 21);   // the written picks replay to the same state, with no clash
      r.hunters[0].hp = Math.round(r.hunters[0].max * 0.4);
      expect(res(r, s.history[0]).some((e) => e.t === 'guard')).toBe(false);
      expect(C.coopView(r)).toEqual(C.coopView(s));
    }
    const t = start(1, [UNARMED, UNARMED2], 21);   // a tie keeps h0's guard
    const ev = res(t, [pk('cover'), pk('hold')]);
    expect(ev.find((e) => e.t === 'guard')).toMatchObject({ who: 'h1', by: 'h0', was: 'hold' });
  });

  it('W1457 the AI never answers a partner\'s guard with one of its own', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const s = start(1, [UNARMED, UNARMED2], seed);
      for (const moveId of ['cover', 'hold']) {
        for (const i of [0, 1] as const) expect(C.coopIsGuard(C.coopAutoMove(s, i, { partner: { moveId } }).moveId)).toBe(false);
      }
    }
  });

  it('a hunter at 0 is DOWN for 2 rounds: no moves, never a target, the partner is ALONE; not lifted in time = out', () => {
    const s = start(1, [UNARMED, UNARMED2], 7);
    const ev = downOne(s, 1);
    expect(ev.find((e) => e.t === 'ko' && e.target === 'h1')).toMatchObject({ downed: true, rounds: 2 });
    expect(s.done).toBe(false);
    expect(C.coopView(s).hunters[1]).toMatchObject({ alive: false, down: 2, hp: 0 });
    expect(C.coopView(s).hunters[0].alone).toBe(true);
    expect(C.coopLegalMoves(s, 1)).toEqual([]);
    expect(C.coopLegalMoves(s, 0).some((m) => ['cover', 'hold', 'link'].includes(m.id))).toBe(false);
    expect(C.coopIntent(s).every((x: any) => x.target !== 1)).toBe(true);
    const e1 = res(s, [pk('jab'), null]); refill(s);
    expect(e1.filter((e) => e.t === 'hit' && /^f/.test(e.who)).every((e) => e.target === 'h0' && e.alone)).toBe(true);
    expect(C.coopView(s).hunters[1].down).toBe(1);
    const e2 = res(s, [pk('jab'), null]); refill(s);
    expect(e2.find((e) => e.t === 'out')).toMatchObject({ target: 'h1' });
    expect(C.coopView(s).hunters[1]).toMatchObject({ down: 0, out: true });
    expect(C.coopResult(s).stats.downs).toBe(1);
  });

  it('both hunters down at once is a wipe', () => {
    const s = start(1, [UNARMED, UNARMED2], 7);
    downOne(s, 1);
    let n = 0;
    while (!s.done && n++ < 25) { s.hunters[0].hp = 1; res(s, [pk('jab'), null]); }
    expect(C.coopResult(s)).toMatchObject({ done: true, won: false, capped: false });
  });

  it('ALONE: with the partner down, the boss hits the last hunter harder (1.6x before the per-hit cap; ~1.4x measured)', () => {
    const base: number[] = [], alone: number[] = [];
    for (let seed = 1; seed <= 200; seed++) {
      const a = start(1, [UNARMED, UNARMED2], seed);
      a.intent.forEach((x: any) => { if (typeof x.target === 'number') x.target = 0; });
      res(a, [pk('jab'), pk('jab')]).filter((e) => e.t === 'hit' && e.who === 'f0' && e.target === 'h0').forEach((e) => base.push(e.amt));
      const b = start(1, [UNARMED, UNARMED2], seed);
      const d = b.hunters[1]; d.hp = 0; d.alive = false; d.downUntil = b.round + 2;
      b.intent.forEach((x: any) => { if (typeof x.target === 'number') x.target = 0; });
      res(b, [pk('jab'), null]).filter((e) => e.t === 'hit' && e.who === 'f0' && e.alone).forEach((e) => alone.push(e.amt));
    }
    const r = ratio(alone, base);
    expect(r).toBeGreaterThan(1.25);
    expect(r).toBeLessThan(1.65);
  });

  it('the partner lifts a downed hunter: Revive to 30%, Full Revival to 100%; the item is spent and goes up before the boss', () => {
    for (const [id, frac] of [['revive', 0.3], ['full_revival', 1]] as const) {
      const s = start(1, [bagged(UNARMED, [id, 'potion']), UNARMED2], 7);
      expect(C.coopLegalMoves(s, 0).some((m) => m.id === 'item:' + id)).toBe(false);   // nobody to lift yet
      expect(C.coopResolveRound(s, [pk('item:' + id), pk('jab')] as any)).toEqual({ ok: false, code: 'BAD_MOVE_0' });
      downOne(s, 1);
      expect(C.coopLegalMoves(s, 0).find((m) => m.id === 'item:' + id)).toMatchObject({ kind: 'item', item: id, count: 1, partner: true });
      const ev = res(s, [pk('item:' + id), null]);
      const k = ev.findIndex((e) => e.t === 'revive');
      expect(ev[k]).toMatchObject({ who: 'h0', target: 'h1', item: id });
      const fb = firstFoeBlow(ev);
      if (fb !== -1) expect(k).toBeLessThan(fb);
      const h1 = s.hunters[1];
      expect(h1.alive).toBe(true);
      expect(h1.hp).toBe(Math.max(1, Math.round(h1.max * frac)));
      expect(C.coopView(s).hunters[1]).toMatchObject({ down: 0, alive: true });
      expect(C.coopView(s).hunters[0].bag).toEqual(['potion']);
      expect(C.coopResult(s).used[0]).toEqual([id]);
      expect(C.coopResult(s).stats).toMatchObject({ revives: 1, items: 1 });
    }
  });

  it('a hunter who is out cannot be lifted (the revive item stays in the bag)', () => {
    const s = start(1, [bagged(UNARMED, ['revive']), UNARMED2], 7);
    downOne(s, 1);
    res(s, [pk('jab'), null]); refill(s);
    res(s, [pk('jab'), null]); refill(s);
    expect(s.hunters[1].out).toBe(true);
    expect(C.coopLegalMoves(s, 0).some((m) => m.id === 'item:revive')).toBe(false);
    expect(C.coopResolveRound(s, [pk('item:revive'), null] as any)).toEqual({ ok: false, code: 'BAD_MOVE_0' });
    expect(C.coopView(s).hunters[0].bag).toEqual(['revive']);
  });

  it('Food heals 15%, a Healing Potion 35%, a Full Restore 100% (never past max); each is spent and goes up before the boss', () => {
    for (const [id, heal] of [['food', 0.15], ['potion', 0.35], ['full_restore', 1]] as const) {
      const s = start(1, [bagged(UNARMED, [id]), UNARMED2], 3);
      const h = s.hunters[0];
      h.hp = h.max * 0.1;
      const ev = res(s, [pk('item:' + id), pk('jab')]);
      const k = ev.findIndex((e) => e.t === 'item');
      expect(ev[k]).toMatchObject({ who: 'h0', target: 'h0', item: id, amt: Math.round(Math.min(h.max * 0.9, h.max * heal)) });
      const fb = firstFoeBlow(ev);
      if (fb !== -1) expect(k).toBeLessThan(fb);
      expect(h.bag).toEqual([]);
      expect(C.coopResult(s).used[0]).toEqual([id]);
      expect(C.coopLegalMoves(s, 0).some((m) => m.kind === 'item')).toBe(false);
    }
  });

  it('a heal on your standing ally: Food / Healing Potion / Full Restore by their max HP; it leaves your bag and goes up before the boss', () => {
    for (const [id, heal] of [['food', 0.15], ['potion', 0.35], ['full_restore', 1]] as const) {
      const s = start(1, [bagged(UNARMED, [id]), UNARMED2], 3);
      const a = s.hunters[1];
      a.hp = a.max * 0.1;
      expect(C.coopLegalMoves(s, 0).find((m) => m.id === 'item:' + id)).toMatchObject({ kind: 'item', targets: ['h0', 'h1'] });
      const ev = res(s, [pk('item:' + id, 'h1'), pk('jab')]);
      const k = ev.findIndex((e) => e.t === 'item');
      expect(ev[k]).toMatchObject({ who: 'h0', target: 'h1', item: id, amt: Math.round(Math.min(a.max * 0.9, a.max * heal)) });
      const fb = firstFoeBlow(ev);
      if (fb !== -1) expect(k).toBeLessThan(fb);
      expect(s.hunters[0].bag).toEqual([]);
      expect(C.coopResult(s).used[0]).toEqual([id]);
      expect(C.coopResult(s).used[1]).toEqual([]);
    }
  });

  it('a heal with no target or your own id is yours; a foe, a stranger or a downed ally is BAD_TARGET; a tonic ignores a target', () => {
    const s = start(1, [bagged(UNARMED, ['potion', 'atk_tonic']), UNARMED2], 3);
    s.hunters[0].hp = s.hunters[0].max * 0.5;
    for (const bad of ['f0', 'h2', 'x']) expect(C.coopResolveRound(s, [pk('item:potion', bad), pk('jab')] as any)).toEqual({ ok: false, code: 'BAD_TARGET_0' });
    expect(res(s, [pk('item:potion', 'h0'), pk('jab')]).find((e) => e.t === 'item')).toMatchObject({ who: 'h0', target: 'h0' });
    expect(res(s, [pk('item:atk_tonic', 'h1'), pk('jab')]).find((e) => e.t === 'item')).toMatchObject({ who: 'h0', target: 'h0', fx: 'atkUp' });
    const t = start(1, [bagged(UNARMED, ['potion', 'revive']), UNARMED2], 7);
    downOne(t, 1);
    expect(C.coopLegalMoves(t, 0).find((m) => m.id === 'item:potion')!.targets).toEqual(['h0']);   // the downed ally needs a revive
    expect(C.coopResolveRound(t, [pk('item:potion', 'h1'), null] as any)).toEqual({ ok: false, code: 'BAD_TARGET_0' });
    expect(t.hunters[0].bag).toEqual(['potion', 'revive']);
  });

  it('the AI mends a low ally only when that ally has no heal of their own left, and only while it is not low itself', () => {
    const mk = (allyBag: string[], meHp: number) => {
      const s = start(1, [bagged(UNARMED, ['potion', 'food']), bagged(UNARMED2, allyBag)], 3);
      s.intent = [];   // nothing aimed: no read, Cover or Hold to choose first
      s.hunters[0].hp = s.hunters[0].max * meHp;
      s.hunters[1].hp = s.hunters[1].max * 0.2;
      return s;
    };
    const s = mk([], 1);
    const pick = C.coopAutoMove(s, 0);
    expect(pick).toEqual({ moveId: 'item:potion', target: 'h1' });
    const ev = res(s, [pick, pk('jab')]);
    expect(ev.find((e) => e.t === 'item')).toMatchObject({ who: 'h0', target: 'h1', item: 'potion' });
    expect(C.coopAutoMove(mk(['food'], 1), 0).target).not.toBe('h1');   // the ally can mend themself
    expect(C.coopAutoMove(mk([], 0.45), 0).target).not.toBe('h1');      // I am low too
  });

  it('tonics: Attack +30% / Guard -30% damage taken, for 5 rounds; a stunned hunter loses the turn and keeps the item', () => {
    for (const [id, k, mag] of [['atk_tonic', 'atk', 0.3], ['guard_tonic', 'def', -0.3]] as const) {
      const s = start(1, [bagged(UNARMED, [id]), UNARMED2], 3);
      const ev = res(s, [pk('item:' + id), pk('jab')]);
      expect(ev.find((e) => e.t === 'item')).toMatchObject({ who: 'h0', item: id, fx: k === 'atk' ? 'atkUp' : 'defUp' });
      const m = s.hunters[0].S.mods.find((x: any) => x.kind === 'tonic');
      expect(m).toMatchObject({ k, mag });
      expect(m.dur).toBeGreaterThanOrEqual(4);
      expect(m.dur).toBeLessThanOrEqual(5);
      const t = start(1, [bagged(UNARMED, [id]), UNARMED2], 3);
      t.hunters[0].S.stun = 1;
      const e2 = res(t, [pk('item:' + id), pk('jab')]);
      expect(e2.find((e) => e.t === 'skip' && e.who === 'h0')).toMatchObject({ why: 'stunned' });
      expect(e2.some((e) => e.t === 'item')).toBe(false);
      expect(t.hunters[0].bag).toEqual([id]);
    }
  });

  it('the bag is clamped server-side: known items only, 5 slots, one Full Restore, one revive item, first 40 entries read', () => {
    const bagOf = (bag: unknown) => start(1, [bagged(UNARMED, bag), UNARMED2], 1).hunters[0].bag;
    expect(bagOf(['potion', 'potion', 'potion', 'potion', 'potion', 'potion', 'food'])).toEqual(Array(5).fill('potion'));
    expect(bagOf(['full_restore', 'full_restore', 'potion'])).toEqual(['full_restore', 'potion']);
    expect(bagOf(['revive', 'full_revival', 'revive', 'food'])).toEqual(['revive', 'food']);
    expect(bagOf(['full_revival', 'revive'])).toEqual(['full_revival']);
    expect(bagOf(['__proto__', 'constructor', 'toString', 'nope', 7, null, {}, 'food'])).toEqual(['food']);
    expect(bagOf('potion')).toEqual([]);
    expect(bagOf(undefined)).toEqual([]);
    expect(bagOf(Array(1000).fill('food'))).toEqual(Array(5).fill('food'));
    expect(bagOf([...Array(40).fill('nope'), 'food'])).toEqual([]);
    const s = start(1, [bagged(UNARMED, ['potion', 'food', 'potion', 'revive']), UNARMED2], 1);
    const items = C.coopLegalMoves(s, 0).filter((m) => m.kind === 'item');
    expect(items.map((m) => [m.id, m.count])).toEqual([['item:potion', 2], ['item:food', 1]]);   // no revive while the partner stands
    expect(C.coopResolveRound(s, [pk('item:full_restore'), pk('jab')] as any)).toEqual({ ok: false, code: 'BAD_MOVE_0' });
    expect(C.coopResolveRound(s, [pk('item:'), pk('jab')] as any)).toEqual({ ok: false, code: 'BAD_MOVE_0' });
    expect(C.coopResolveRound(s, [pk('item:__proto__'), pk('jab')] as any)).toEqual({ ok: false, code: 'BAD_MOVE_0' });
  });

  it('an away hunter\'s AI (safeItems) spends only Food, Healing Potion and Revive, never a tonic or a premium item', () => {
    let spent = 0, premiumWithout = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const g = 1 + (seed % 10);
      const hs: [any, any] = [bagged(BUILDS[seed % BUILDS.length], ['full_restore', 'atk_tonic', 'guard_tonic', 'potion', 'food']),
                  bagged(BUILDS[(seed + 3) % BUILDS.length], ['full_revival', 'potion', 'food', 'atk_tonic', 'full_restore'])];
      const s = start(g, hs, seed);
      let n = 0;
      while (!s.done && n++ < 40) {
        const picks = [0, 1].map((i) => (s.hunters[i].alive ? C.coopAutoMove(s, i as 0 | 1, { safeItems: true }) : null));
        for (const p of picks) if (p && p.moveId.startsWith('item:')) { expect(SAFE).toContain(p.moveId); spent++; }
        res(s, picks);
      }
      const t = start(g, hs, seed);
      n = 0;
      while (!t.done && n++ < 40) {
        const picks = smartPicks(t);
        for (const p of picks) if (p && p.moveId.startsWith('item:') && !SAFE.includes(p.moveId)) premiumWithout++;
        res(t, picks);
      }
    }
    expect(spent).toBeGreaterThan(0);
    expect(premiumWithout).toBeGreaterThan(0);   // the same AI for a present player does reach for them
  });

  it('replay = live with bags, Hold, items and revives in the history, on every gate', () => {
    let items = 0, holds = 0, allyHeals = 0;
    for (const base of [900, 1900]) for (let g = 1; g <= 10; g++) {   // W1457: two seeds a gate (an ally heal is rare in any one fight)
      const hs: [any, any] = [bagged(ALICE, ['revive', 'potion', 'potion', 'food', 'atk_tonic']), bagged(BOB, ['full_revival', 'full_restore', 'guard_tonic', 'potion'])];
      const s = start(g, hs, base + g);
      playSmart(s, 60);
      const r = replay(g, hs, base + g, s.history);
      expect(C.coopView(r)).toEqual(C.coopView(s));
      expect(C.coopResult(r)).toEqual(C.coopResult(s));
      items += s.stats.items; holds += s.stats.taunts;
      allyHeals += s.history.flat().filter((p: any) => p && /^item:/.test(p.moveId) && p.target).length;
    }
    expect(items).toBeGreaterThan(0);
    expect(allyHeals).toBeGreaterThan(0);
    expect(holds).toBeGreaterThan(0);
  });
});

describe('W1563 — Eternal Form at the gate', () => {
  const E: Raw = { ...UNARMED, name: 'Form', weaponId: 'duskforge_greatblade', ultId: 'eternal' } as Raw;
  const ult = (s: any) => { s.hunters[0].surge = 1; s.hunters[0].hp = 100; refill({ hunters: [s.hunters[1]] }); return res(s, [pk('ultimate'), C.coopAutoMove(s, 1)]); };
  it('closes every wound once, holds to the end of the fight, then the ultimate is the weapon Signature', () => {
    const s = start(1, [E, UNARMED2], 5), h = s.hunters[0], crit0 = h.crit;
    expect(C.coopView(s).hunters[0].ultId).toBe('eternal');
    const ev = ult(s);
    expect(h.eternal).toBe(true);
    expect(h.crit).toBeGreaterThan(crit0);
    expect(ev.find((e: any) => e.t === 'heal' && e.who === 'h0').amt).toBe(h.max - 100);
    expect(C.coopView(s).hunters[0].ultId).toBe('verdict');
    const crit1 = h.crit, ev2 = ult(s);
    expect(ev2.some((e: any) => e.t === 'heal' && e.who === 'h0')).toBe(false);
    expect([h.eternal, h.crit]).toEqual([true, crit1]);
  });
  it('a replay rebuilds the form, and the AI holds it until a hunter is nearly beaten', () => {
    const W = { ...E, shadows: 14, shadowPct: 18 } as Raw, pair = [W, { ...W, name: 'Form 2' }];   // a pair the Gatewarden brings low
    const s = start(1, pair, 1);
    let held = true, n = 0;
    while (!s.done && n++ < 60) {
      const picks = smartPicks(s);
      picks.forEach((x: any, i: number) => { const h = s.hunters[i]; if (x && x.moveId === 'ultimate' && !h.eternal && h.hp / h.max > 0.35) held = false; });
      res(s, picks);
    }
    expect(held).toBe(true);
    expect(s.hunters.some((h: any) => h.eternal)).toBe(true);
    const r = replay(1, pair, 1, s.history);
    expect(r.hunters.map((h: any) => [h.hp, h.eternal, h.crit])).toEqual(s.hunters.map((h: any) => [h.hp, h.eternal, h.crit]));
  });
});
