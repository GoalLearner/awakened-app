/**
 * W1553 — owner 2026-12-18, after Echo spars with Galilea: "our current ultimates weren't being used as well as galilea was
 * just 2 shotting me so easily even though I had a lot more power. Just double check everything ... as well as the ultimates
 * are correct as well as upgraded armor/weapons ... and shadows".
 *
 * What was wrong: the duel squashed every build to 120 a stat and 480 in all (Richie's real 646 lost 26%, Galilea's 590 lost
 * 19%), its ultimates still had W1233's numbers after the app retuned them (W1543), and Eternal Form was never allowed in.
 * The first block reads app.js itself, so the next retune that forgets the duel engine fails here.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as CC from './pvp/combat-core.js';
import { MatchRoom, sanitizeCombatant } from './pvp/match-room';

const C = CC as any;
const APP = readFileSync(new URL('../../app.js', import.meta.url), 'utf8');

/** The object literal assigned to `const <name> =` in app.js, evaluated. */
function appTable(name: string): any {
  const at = APP.search(new RegExp('const ' + name + '\\s*=\\s*\\{'));
  if (at < 0) throw new Error(name + ' not found in app.js');
  const from = APP.indexOf('{', at);
  let depth = 0, quote = '', i = from;
  for (; i < APP.length; i++) {
    const c = APP[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
    if (c === '/' && APP[i + 1] === '/') { i = APP.indexOf('\n', i); continue; }
    if (c === '/' && APP[i + 1] === '*') { i = APP.indexOf('*/', i) + 1; continue; }
    if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
    if (c === '{') depth++;
    if (c === '}' && --depth === 0) break;
  }
  return new Function('ASCENT_JUGG_FLOOR', 'return (' + APP.slice(from, i + 1) + ')')(103);
}
const rules = (m: any) => {
  const o: any = {};
  for (const k of ['power', 'acc', 'hits', 'cd', 'prio', 'fx', 'fxs', 'exe', 'pierce', 'scale', 'gl', 'style', 'eternal']) if (m[k] !== undefined) o[k] = m[k];
  return o;
};

describe('W1553 — the duel engine carries the app\'s current numbers', () => {
  it('every ultimate', () => {
    const app = appTable('ASCENT_ULTIMATES');
    expect(Object.keys(C.ULTS).sort()).toEqual(Object.keys(app).sort());
    for (const id of Object.keys(app)) {
      expect(rules(C.ULTS[id]), id).toEqual(rules(app[id]));
      expect(C.ULTS[id].patience || 0, id + ' patience').toBe(app[id].patience || 0);
    }
    expect(C.ETERNAL).toEqual(appTable('ETERNAL'));
  });
  it('every weapon kit, its moves, and what it is attuned to', () => {
    const lib = appTable('ARENA_MOVE_LIB'), kits = appTable('WEAPON_MOVES');
    expect(C.WEAPON_MOVES).toEqual(kits);
    for (const id of Object.keys(C.ARENA_MOVE_LIB)) expect(rules(C.ARENA_MOVE_LIB[id]), id).toEqual(rules(lib[id]));
    expect(C._WEAPON_ATTUNE).toEqual(appTable('_WEAPON_ATTUNE'));
  });
});

const RICHIE = { STR: 99, VIT: 176, INT: 89, FOCUS: 149, WILL: 119, WLT: 14 };   // published 2026-12-18
const GALILEA = { STR: 97, VIT: 155, INT: 54, FOCUS: 150, WILL: 130, WLT: 4 };
const mk = (o: Record<string, unknown> = {}) => C.buildCombatant(sanitizeCombatant({ stats: RICHIE, weaponId: 'duskforge_greatblade', ...o }));

describe('W1553 — a duel fights with your real build', () => {
  it('the strongest hunters on record arrive whole: stats, relic upgrades and all', () => {
    expect(sanitizeCombatant({ stats: RICHIE }).stats).toEqual(RICHIE);
    expect(sanitizeCombatant({ stats: GALILEA }).stats).toEqual(GALILEA);
    expect(mk().power).toBeGreaterThan(mk({ stats: GALILEA }).power);   // 841 against 785; the old ceilings made it 631 against 647
  });
  it('there is room for the best build the game can make, and a forged one is still cut down', () => {
    const best = { STR: 150, VIT: 225, INT: 130, FOCUS: 160, WILL: 140, WLT: 20 };
    expect(sanitizeCombatant({ stats: best }).stats).toEqual(best);
    const forged = Object.values(sanitizeCombatant({ stats: { STR: 1e6, VIT: 1e6, INT: 1e6, FOCUS: 1e6, WILL: 1e6, WLT: 1e6 } }).stats);
    expect(Math.max(...forged)).toBeLessThanOrEqual(C.MAX_STAT);
    expect(forged.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(C.MAX_STAT_TOTAL);
  });
  it('the army lifts the real build', () => {
    expect(mk({ shadows: 17, shadowPct: 21.75 }).power / mk().power).toBeCloseTo(1.2175);
  });
});

describe('W1553 — Eternal Form in a duel, for either side', () => {
  const fight = (side: 'p' | 'b') => {
    const s = C.pvpStartBattle(mk({ ultId: 'eternal' }), mk({ ultId: 'eternal' }), 7);
    s[side + 'HP'] = Math.round(s[side + 'Max'] * 0.2);
    s[side + 'Surge'] = 1;
    return s;
  };
  for (const side of ['p', 'b'] as const) {
    it((side === 'p' ? 'yours' : 'the opponent\'s') + ': first, whole again, stronger for the rest of the fight, once', () => {
      const s = fight(side), crit = s[side + 'Crit'];
      expect(C.ultIdFor(s, side)).toBe('eternal');
      const r = C.pvpResolveTurn(s, side === 'p' ? 'ultimate' : 'cleave', side === 'b' ? 'ultimate' : 'cleave');
      const first = r.events[0];
      expect(first).toMatchObject({ side, t: 'eternal', ultId: 'eternal', hp: s[side + 'Max'] });
      expect(first.healed).toBeGreaterThan(0);
      expect(s[side + 'Eternal']).toBe(true);
      expect(s[(side === 'p' ? 'b' : 'p') + 'Eternal']).toBeFalsy();
      expect(s[side + 'Surge']).toBe(0);
      expect(s[side + 'Crit']).toBeCloseTo(Math.min(C.ETERNAL.critCap, crit * C.ETERNAL.crit));
      expect(C.ultIdFor(s, side)).toBe('verdict');   // then the weapon's Signature
    });
    it((side === 'p' ? 'your' : 'the opponent\'s') + ' blows land 10% harder in it', () => {
      const hit = (on: boolean) => {
        const s = C.pvpStartBattle(mk(), mk(), 12), ev: any[] = [];
        s.rng = () => 0.5;
        if (on) s[side + 'Eternal'] = true;
        C._arExecMove(s, side, C.ARENA_MOVE_LIB.slash, ev);
        const foe = side === 'p' ? 'b' : 'p';
        return s[foe + 'Max'] - s[foe + 'HP'];
      };
      expect(hit(true) / hit(false)).toBeCloseTo(Math.pow(1 + C.ETERNAL.atk, 1.5), 5);
    });
  }
  it('an Echo holds it until it is nearly beaten', () => {
    const s = C.pvpStartBattle(mk(), mk({ ultId: 'eternal' }), 7);
    s.bSurge = 1;
    expect(C.pvpBotMove(s)).not.toBe('ultimate');
    s.bHP = Math.floor(s.bMax * 0.3);
    expect(C.pvpBotMove(s)).toBe('ultimate');
  });

  const room = new MatchRoom({ storage: {} } as any, {} as any);
  const match = (p1: object, p2: object, bot = true): any => ({
    code: 'ABCD', matchId: 'x', ranked: false, phase: 'active', seed: 3,
    p1: { userId: 'u1', alias: 'Richie', combatant: sanitizeCombatant({ stats: RICHIE, weaponId: 'duskforge_greatblade', ultId: 'eternal', duelUlt: true, ...p1 }) },
    p2: { userId: bot ? 'bot:echo:u2' : 'u2', alias: 'Galilea', combatant: sanitizeCombatant({ stats: GALILEA, weaponId: 'vigil_bow', ultId: 'eternal', ...p2 }) },
    turn: 1, moveHistory: [], pending: {}, deadlineMs: null, connected: { p: true, b: true }, lastSeen: { p: 0, b: 0 }, result: null,
  });
  it('both sides of an Echo spar carry it, and the view says when the form is on', () => {
    const v = room.viewBySlot(match({ duelEternal: true }, {}), 'p');
    expect([v.me.ultId, v.opp.ultId]).toEqual(['eternal', 'eternal']);
    expect([v.me.eternal, v.opp.eternal]).toEqual([false, false]);
  });
  it('an app that cannot draw it meets the Signature instead, on either side', () => {
    const v = room.viewBySlot(match({}, {}), 'p');
    expect([v.me.ultId, v.opp.ultId]).toEqual(['verdict', 'rain']);
    const live = room.viewBySlot(match({ duelEternal: true }, { duelUlt: true }, false), 'p');
    expect([live.me.ultId, live.opp.ultId]).toEqual(['verdict', 'rain']);
    const both = room.viewBySlot(match({ duelEternal: true }, { duelUlt: true, duelEternal: true }, false), 'p');
    expect([both.me.ultId, both.opp.ultId]).toEqual(['eternal', 'eternal']);
  });
});
