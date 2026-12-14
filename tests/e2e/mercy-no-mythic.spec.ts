/**
 * Awakened -- no mythic from a mercy (W1548).
 *
 * Owner 2026-12-14: "I want to make sure that no mystic [mythic] can be dropped from a mercy". The pity layers in
 * lib/drops.js already never force a mythic (rare mercy, ultra pity and any-drop pity pick ultra, rare or common).
 * The one hole was the Red Gate's second roll: a sealed C-rank-or-better hunt whose first roll came up empty rolled
 * AGAIN in full, mythic band and weekly jackpot included. That second roll now passes noMythic.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page) {
  await page.addInitScript(() => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_tour_items_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
  });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Drops && typeof (window as any).Drops.rollBossDrop === 'function');
}

test('a mercy roll never gives a mythic, even from a table that is all mythic', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(() => {
    const D = (window as any).Drops;
    const rar = (o: any) => { const d = D.rollBossDrop('the_calorie_colossus', o); return d && d.card ? d.card.rarity : null; };
    const plain: (string | null)[] = [], mercy: (string | null)[] = [];
    for (let i = 0; i < 20; i++) plain.push(rar({ dropTable: { mythic: 1 } }));
    for (let i = 0; i < 200; i++) mercy.push(rar({ dropTable: { mythic: 1, ultra_rare: 0.5 }, noMythic: true }));
    return { plain, mercy };
  });
  expect(r.plain.every((x) => x === 'mythic')).toBe(true);        // the table really is all mythic
  expect(r.mercy).not.toContain('mythic');                         // ...but a mercy roll skips the band
  expect(r.mercy.filter((x) => x === 'ultra_rare').length).toBeGreaterThan(50);   // the other bands keep their odds
});

test('a mercy roll never pays the weekly jackpot mythic', async ({ page }) => {
  await boot(page);
  const r = await page.evaluate(() => {
    const w = window as any;
    const roll = (o?: any) => { let i = 0; const dice = [0.005, 0.05, 0]; w.__weekJackpotDice = () => (i < dice.length ? dice[i++] : 1); const c = w.Drops.rollBossDrop('the_footsore_herald', o); w.__weekJackpotDice = undefined; return c && c.card ? c.card : null; };
    const plain = roll();
    const mercy: (string | null)[] = [];
    for (let i = 0; i < 50; i++) { const c = roll({ noMythic: true }); mercy.push(c ? c.rarity : null); }
    return { plain: plain && plain.id, mercy };
  });
  expect(r.plain).toBe('nightfall_blade');   // the dice that pay the jackpot mythic on a normal roll
  expect(r.mercy).not.toContain('mythic');
});

test('every Red Gate second roll passes noMythic', async ({ page }) => {
  const src = await (await page.request.get('/app.js')).text();
  expect(src.match(/rollBossDrop\(id, \{ noMythic: true \}\)/g) || []).toHaveLength(3);
  expect(src).not.toMatch(/&& state\._was_red_gate === true\) \{ try \{ dropped = rollBossDrop\(id\); \}/);
});
