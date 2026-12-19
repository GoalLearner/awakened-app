/**
 * Awakened — an Echo fights by the app's own rules (W1553).
 *
 * Owner 2026-12-18: "double check everything to make sure the echo battles are consistent and strong and valid as well as the
 * ultimates are correct". A duel runs on the server's copy of the battle engine (backend/src/pvp/combat-core.js). This plays
 * the same fights, with the same dice, on both engines and compares every turn: health, Surge and who won.
 */
import { test, expect } from '@playwright/test';
import path from 'path';
import { pathToFileURL } from 'url';

const ULTS = ['verdict', 'starfall', 'rain', 'feast', 'quicksilver', 'hellfire', 'storm', 'worldbreaker', 'reaper', 'arise', 'dawnbreaker', 'eternal'];
const ME = { STR: 99, VIT: 176, INT: 89, FOCUS: 149, WILL: 119, WLT: 14 };
const FOE = { STR: 97, VIT: 155, INT: 54, FOCUS: 150, WILL: 130, WLT: 4 };
const FIRST = { melee: 'cleave', magic: 'arcanebolt', ranged: 'quickshot' } as Record<string, string>;
// attacks only: a guard is a read in the Ascent (W1139), which a duel does not have
const cases = ULTS.flatMap((ult, u) => [0, 1, 2, 3, 4].map((k) => ({
  ult, seed: 1000 + u * 97 + k * 13, shadows: 3 + k * 4,
  p: [FIRST[ult === 'starfall' ? 'magic' : ult === 'rain' ? 'ranged' : 'melee'], 'oathstrike', 'slash', 'rend'],
  b: k % 2 ? ['arrowvolley', 'snapshot', 'flamearrow', 'quickshot'] : ['cleave', 'sunder', 'slash', 'searing'],
})));

test('every ultimate plays out the same on the app and on the duel server, turn by turn', async ({ page }) => {
  const url = pathToFileURL(path.join(process.cwd(), 'backend/src/pvp/combat-core.js')).href;
  const CC: any = await (new Function('u', 'return import(u)'))(url);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!(window as any).Arena._battle);
  const prof = (s: Record<string, number>) => { const c = CC._arenaCombatProfile(s); return { attack: c.attack, defense: c.defense, edge: c.edge, stats: s }; };
  const me = prof(ME), foe = prof(FOE);
  const app = await page.evaluate(({ cases, me, foe, lib }) => {
    const B = (window as any).Arena._battle;
    return cases.map((c: any) => {
      const s = B.start({ player: Object.assign({ name: 'P' }, me, { shadows: c.shadows }), bot: Object.assign({ name: 'B', floor: 5 }, foe), ultId: c.ult }, c.seed);
      s.pMoves = c.p.map((id: string) => Object.assign({ id }, lib[id])); s.bMoves = c.b.map((id: string) => Object.assign({ id }, lib[id]));
      s.pAttuned = 1; s._bNext = null;
      const rows: any[] = [];
      while (!s.done && rows.length < 45) {
        const id = (s._surge || 0) >= 1 ? 'ultimate' : (s.pMoves.find((m: any) => !(s.cd[m.id] > 0)) || { id: 'struggle' }).id;
        if (!B.turn(s, id)) break;
        rows.push([id, s.pHP, s.bHP, s._surge || 0]);
      }
      return { rows, won: s.won };
    });
  }, { cases, me, foe, lib: CC.ARENA_MOVE_LIB });
  let fired = 0;
  cases.forEach((c, i) => {
    const kit = (ids: string[]) => ids.map((id) => Object.assign({ id }, CC.ARENA_MOVE_LIB[id]));
    const s = CC.pvpStartBattle({ ...me, name: 'P', attuned: 1, kit: kit(c.p), ultId: c.ult, shadows: c.shadows }, { ...foe, name: 'B', attuned: 1, kit: kit(c.b) }, c.seed);
    const who = c.ult + ' seed ' + c.seed;
    app[i].rows.forEach(([id, pHP, bHP, surge]: any[], t: number) => {
      if (id === 'ultimate') fired++;
      expect(CC.arenaTakeTurn(s, id), who + ' turn ' + (t + 1) + ' ' + id).toBeTruthy();
      expect(s.pHP, who + ' turn ' + (t + 1) + ' my health').toBeCloseTo(pHP, 4);
      expect(s.bHP, who + ' turn ' + (t + 1) + ' its health').toBeCloseTo(bHP, 4);
      expect(s.pSurge, who + ' turn ' + (t + 1) + ' Surge').toBeCloseTo(surge, 4);
    });
    expect([s.done, s.won], who).toEqual([true, app[i].won]);
  });
  expect(fired).toBeGreaterThan(30);
});
