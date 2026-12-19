/**
 * W1554 — the duel matchup's numbers come from the fight itself (owner 2026-12-19: show shadows and total power).
 */
import { describe, it, expect } from 'vitest';
import { buildCombatant, duelSheet, pvpStartBattle } from './pvp/combat-core.js';

const RICHIE = { name: 'Richie', weaponId: 'duskforge_greatblade', stats: { STR: 115, VIT: 172, INT: 99, FOCUS: 134, WILL: 119, WLT: 14 }, exeMax: true, ultId: 'eternal', shadows: 17, shadowPct: 21.75 };
const GALILEA = { name: 'Galilea', weaponId: 'vigil_bow', stats: { STR: 97, VIT: 155, INT: 54, FOCUS: 150, WILL: 130, WLT: 4 }, exeMax: true, shadows: 23, shadowPct: 31.25 };

describe('W1554 the duel sheet', () => {
  it('is the fighter the battle uses, shadows counted, and the parts sum to the power', () => {
    const s: any = pvpStartBattle(buildCombatant(RICHIE), buildCombatant(GALILEA), 7);
    const y = duelSheet(s.m.player, s.pMoves), f = duelSheet(s.m.bot, s.bMoves);
    expect([Math.round(y.power * 10), Math.round(y.base * 10)]).toEqual([10557, 8671]);
    expect([Math.round(f.power * 10), Math.round(f.base * 10)]).toEqual([10309, 7855]);
    for (const c of [y, f]) expect(c.str + c.def + c.spd).toBeCloseTo(c.power, 1);
    expect([y.special, f.special]).toEqual(['Reckoning', 'Piercing Shot']);
    expect([y.shadowPct, f.shadowPct]).toEqual([21.75, 31.25]);
  });
  it('no army and no earned special: the base is the power, and the special is empty', () => {
    const c: any = buildCombatant({ ...RICHIE, shadows: 0, shadowPct: 0, exeMax: false });
    const y = duelSheet(c, c.kit);
    expect(y.base).toBe(y.power);
    expect([y.shadowPct, y.special]).toEqual([0, '']);
  });
});
