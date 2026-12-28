/**
 * Awakened — the steps road past the Marathon Wraith (2026-12-02).
 *
 * Owner: "continue on and make a B - 5,000 ; A - 6,000 ; S - 7,000 step boss for the daily. No new drop tables, just pick the
 * ultra rare and rare drops that appear in these respective tiers that aren't occurring. Follow the same drop pattern as their
 * respective tiers exception of no commons." Three one-day steps bosses; each drops its rank's relics that no one-day boss
 * dropped before, on its rank's one-day odds without the commons. Their shadows join the army; nothing already earned moves.
 */
import { test, expect, Page } from '@playwright/test';
import { readFileSync } from 'fs';
import { join } from 'path';

const BACKEND = readFileSync(join(__dirname, '../../backend/src/handlers/public-achievement-events.ts'), 'utf8');

// written before the Holiday Gate opened: its two bosses stand on the steps and flights roads while it runs
test.beforeEach(async ({ page }) => { await page.addInitScript(() => { (window as any).__holidayOff = true; }); });

const NEW = [
  { id: 'the_ashen_courier', name: 'The Ashen Courier', rank: 'B', bar: 5500, pct: 1.5,
    pool: ['the_hollow_crown', 'the_choirmasters_vestment', 'gauntlets_of_ten_thousand_days', 'ember_ledger_of_the_patient_flame',
      'the_monarchs_writ', 'crownpiercer', 'the_discordant_crown', 'the_sundered_grips', 'the_antiphon_striders', 'hammerfall_warmaul', 'boots_of_the_long_road'] },
  { id: 'the_pale_outrider', name: 'The Pale Outrider', rank: 'A', bar: 7000, pct: 1.75,
    pool: ['striders_of_the_tideless_road', 'mantle_of_the_long_vigil', 'wraithwind_bow', 'band_of_the_roadkeeper', 'restplate_of_the_wanderer'] },
  { id: 'the_horizon_eater', name: 'The Horizon Eater', rank: 'S', bar: 8500, pct: 2,
    pool: ['watchkeepers_carapace', 'grips_of_the_third_night', 'striders_of_the_waking_march', 'circlet_of_lucid_sleep', 'shroud_of_the_dreaming_court', 'pendant_of_the_seventh_hour',
      'nightfall_blade', 'reverie_staff', 'vigil_bow'] },   // owner: "S can also drop a mythic as well"
];

async function boot(page: Page, ls: Record<string, string> = {}) {
  await page.addInitScript((extra) => {
    const css = '#aw-notice,#boss-result-overlay,#daily-insight-sheet,#daily-insight-overlay,#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast,#rh-sheet,#rh-scrim{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    if (sessionStorage.getItem('__sb')) return; sessionStorage.setItem('__sb', '1');
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_bosses_engagement_migrated', 'hb_first_completion_bonus_v1',
      'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_asc_nudge_v1', 'hb_v4_letter'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]');
    localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
    localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
    localStorage.setItem('hb_v4', '{"at":1,"fresh":1}');
    { const d = new Date(); localStorage.setItem('hb_daily_insight_last_shown', d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')); }
    Object.entries(extra as Record<string, string>).forEach(([k, v]) => localStorage.setItem(k, v));
  }, ls);
  await page.goto('/');
  await expect(page.locator('#tab-profile')).toBeVisible({ timeout: 15_000 });
}
const key = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const LB = (steps: number) => JSON.stringify({ steps_daily: { [key()]: steps }, flights_daily: {}, workout_daily: {}, sleep_daily: {} });

test.describe('The steps road past the Wraith (2026-12-02)', () => {
  test('three one-day steps bosses: B 5,000, A 6,000, S 7,000, not automatic, wearing their gate until their portraits land', async ({ page }) => {
    await boot(page);
    const got = await page.evaluate((ids) => {
      const w = window as any, B = w.Bosses.BOSSES;
      return ids.map((id: string) => { const c = B[id] || {}; return { name: c.name, rank: c.rank, bar: c.stepThreshold, streak: c.streakTarget, cadence: c.cadence, auto: !!c.autoKill, coop: !!c.coopOnly, art: w.__bossArt.path(id) }; });
    }, NEW.map((n) => n.id));
    for (let i = 0; i < NEW.length; i++) {
      const n = NEW[i], g = got[i];
      expect([g.name, g.rank, g.bar, g.streak, g.cadence, g.auto, g.coop]).toEqual([n.name, n.rank, n.bar, 1, 'daily', false, false]);
      expect(g.art).toBe('assets/gates/gate-' + n.rank.toLowerCase() + '-rank.webp');
      expect((await page.request.get('/' + g.art)).status(), g.art).toBe(200);
    }
  });

  test('drops: each pool is its rank\'s relics no one-day boss dropped before (the S boss adds the three mythics), no commons, and every roll lands inside it', async ({ page }) => {
    await boot(page);
    const r = await page.evaluate((list) => {
      const w = window as any, CARDS = w.Drops.CARDS, out: any = {};
      for (const n of list) {
        const pool: string[] = w.__weekBoss.pool(n.id);
        const rolled = new Set<string>();
        for (let i = 0; i < 600; i++) { const d = w.Drops.rollBossDrop(n.id); if (d && d.card) rolled.add(d.card.id); }
        const solid = pool.filter((x) => CARDS[x] && CARDS[x].rarity !== 'mythic');
        out[n.id] = { pool: pool.slice().sort(), rar: [...new Set(pool.map((x) => CARDS[x] && CARDS[x].rarity))].sort(), tiers: [...new Set(solid.map((x) => CARDS[x] && CARDS[x].tier))], outside: [...rolled].filter((x) => !pool.includes(x)), n: rolled.size };
      }
      return out;
    }, NEW);
    for (const n of NEW) {
      const x = r[n.id];
      expect(x.pool, n.id).toEqual(n.pool.slice().sort());
      expect(x.rar, n.id).toEqual(n.rank === 'S' ? ['mythic', 'ultra_rare'] : ['rare', 'ultra_rare']);   // the game has no S rares
      expect(x.tiers, n.id).toEqual([n.rank]);
      expect(x.outside, n.id).toEqual([]);
      expect(x.n, n.id).toBeGreaterThan(0);
    }
  });

  test('odds: B on its rank rates (5% / 12%), A on the one-day A table (8% / 25%), S at 7% ultra and 1% mythic; never a common', async ({ page }) => {
    await boot(page);
    const sim = await page.evaluate((ids) => { const D = (window as any).Drops; const o: any = {}; ids.forEach((id: string) => { o[id] = D.simulateDrops(id, 20000); }); return o; }, NEW.map((n) => n.id));
    const pct = (t: any, k: string) => (t[k] || 0) / 20000 * 100;
    for (const n of NEW) { expect(sim[n.id].common || 0, n.id).toBe(0); if (n.rank !== 'S') expect(sim[n.id].mythic || 0, n.id).toBe(0); }
    const b = sim.the_ashen_courier, a = sim.the_pale_outrider, s = sim.the_horizon_eater;
    expect(pct(b, 'ultra_rare')).toBeGreaterThan(4); expect(pct(b, 'ultra_rare')).toBeLessThan(9);
    expect(pct(b, 'rare')).toBeGreaterThan(10); expect(pct(b, 'rare')).toBeLessThan(17);
    expect(pct(a, 'ultra_rare')).toBeGreaterThan(6); expect(pct(a, 'rare')).toBeGreaterThan(18);
    expect(pct(s, 'ultra_rare')).toBeGreaterThan(6); expect(pct(s, 'ultra_rare')).toBeLessThan(12);
    expect(s.rare || 0).toBe(0);
    expect(pct(s, 'mythic')).toBeGreaterThan(0.6); expect(pct(s, 'mythic')).toBeLessThan(1.5);   // 1% a kill, like the Calorie Colossus
  });

  test('the steps road: a C hunter ends at the Wraith; an S hunter walks on to 5,000, 6,000 and 7,000', async ({ page }) => {
    await boot(page, { hb_points: '1000', hb_leaderboard: LB(4200) });   // C
    await page.locator('#tab-habits').dispatchEvent('click');
    const steps = page.locator('#hunt-board .r5[data-hl-road="steps"]');
    await expect(steps.locator('.b5[data-hl-id="the_marathon_wraith"]')).toHaveCount(1, { timeout: 10_000 });
    for (const n of NEW.filter((x) => x.rank !== 'B')) await expect(steps.locator('.b5[data-hl-id="' + n.id + '"]')).toHaveCount(0);   // W1499: not opened, not shown
    await expect(steps.locator('.b5[data-hl-id="the_ashen_courier"]')).toHaveClass(/\bs-lock\b/);   // W1578: B, the next rank, waits under a lock
    await expect(steps.locator('.b5[data-hl-id="the_marathon_wraith"] .b5-rk')).toHaveText('C');   // its rank letter
  });
  test('an S hunter sees the six on the steps road, the next one named', async ({ page }) => {
    await boot(page, { hb_points: '13000', hb_leaderboard: LB(4200) });   // S
    await page.locator('#tab-habits').dispatchEvent('click');
    const steps = page.locator('#hunt-board .r5[data-hl-road="steps"]');
    await expect(steps.locator('.b5[data-hl-id]')).toHaveCount(6, { timeout: 10_000 });
    await expect(steps.locator('.b5-pl')).toHaveText(['2,000', '3,000', '4,000', '5,500', '7,000', '8,500'], { useInnerText: true });   // W1478
    await expect(steps.locator('[data-hl-line] .hl-nm')).toHaveText('The Ashen Courier');
    await expect(steps.locator('[data-hl-line]')).toContainText('1,300 to go');
    const over = await steps.evaluate((r) => { const b = r.getBoundingClientRect(); return Array.from(r.querySelectorAll('.b5')).some((p) => p.getBoundingClientRect().right > b.right + 1); });
    expect(over).toBe(false);
  });

  test('shadows: each raises one, worth its rank; the server takes their names', async ({ page }) => {
    await boot(page);
    const r = await page.evaluate((ids) => {
      const w = window as any;
      return { solo: w.__shadowSoloIds(), pct: ids.map((id: string) => w.__shadowPct(id)), slotsS: w.__shadowSlots('S') };
    }, NEW.map((n) => n.id));
    for (const n of NEW) expect(r.solo).toContain(n.id);
    expect(r.pct).toEqual(NEW.map((n) => n.pct));
    expect(r.solo.length).toBe(38);
    expect(r.slotsS).toBe(38);
    for (const n of NEW) expect(BACKEND).toContain(`  ${n.id}: "${n.name}",`);
  });

  test('nothing already earned moves: the weekly pools stay as they were, and the new relics are not in them', async ({ page }) => {
    await boot(page);
    const r = await page.evaluate(() => {
      const w = (window as any).__weekBoss;
      return { b: w.pool('the_seven_league_stalker'), a: w.pool('the_unending_road'), s: w.pool('the_sevenfold_colossus'), bosses: (window as any).Bosses.BOSSES };
    });
    expect(r.b).not.toContain('the_hollow_crown');
    expect(r.s.slice().sort()).toEqual(['grips_of_the_third_night', 'striders_of_the_waking_march', 'watchkeepers_carapace']);   // W1659 — the walking set
    for (const n of NEW) expect(r.bosses[n.id].lateAdd).toBe(true);
  });
});
