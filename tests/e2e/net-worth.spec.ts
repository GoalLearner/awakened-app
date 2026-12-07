/**
 * Awakened — NET WORTH on the hunter card (W1458), in place of ULTRA-RARE DROPS.
 *
 * Owner 2026-12-06: "I want to replace ultra-rare drops to networth meaning how much souls your account has in total that
 * means all weapons/armor, souls, upgrades to weapons/armor, mystic ... 1,100,000 - 1.1M or 555,000 - 555K". The owner's
 * picks: gear at its SHOP price, and nothing without a souls price (shadows, ultimates, skins, titles) counts. Pinned here:
 *   - the sum: souls + every relic copy at its shop price + upgrade souls (once per relic) + 110,000 per Mega-Rare (even the
 *     unsold Signet) + a common at its past-the-cap price + Co-op supplies, in stock or in a bag still out in a fight;
 *   - the figure: 1.1M, 555K, 20K, 1K, 12.4K, and never "1000K";
 *   - the own card counts this phone now; a visitor's card shows the published value, a dash when there is none;
 *   - the heartbeat carries it.
 */
import { test, expect, Page } from '@playwright/test';
test.use({ deviceScaleFactor: process.env.LB_SHOTS ? 3 : 1 });   // pictures at iPhone sharpness

async function boot(page: Page) {
  await page.addInitScript(() => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => {
      const root = document.head || document.documentElement;
      if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); }
    };
    inject();
    document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__nw')) return; sessionStorage.setItem('__nw', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
        'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      localStorage.setItem('hb_souls', JSON.stringify({ balance: 50000, lastDailyBonusDate: null, totalEarned: 50000, totalSpent: 0 }));
      const card = (count: number, lv = 0) => ({ discovered: true, count, first_acquired_date: '2026-11-01', upgrade_level: lv });
      localStorage.setItem('hb_inventory', JSON.stringify({ cards: {
        sleepwalkers_cloak: card(2),                      // rare E, +9 stats: base 690, shop 1,120 → 2,240
        titan_oathblade: card(1, 2),                      // ultra D, +11 stats: base 1,210, shop 1,970; LV 2 = 160 + 320 (W1488)
        gatewarden_helm: card(1),                         // Mega-Rare no shop sells → 110,000
        signet_of_the_second_awakened: card(1, 3),        // W1477: a quest item, counts nothing (not even its levels)
        dream_woven_hood: card(1),                        // common E → 10 (what a drop past its cap pays)
      } }));
      localStorage.setItem('hb_ct_stock_v1', JSON.stringify({ potion: 2, revive: 1 }));   // 500 + 600
      localStorage.setItem('hb_ct_entry_v1', JSON.stringify({
        OUT1: { at: Date.now(), floor: 1, toll: 100, bag: ['food', 'potion'] },             // still out in a fight: 350
        DONE: { at: Date.now(), floor: 1, toll: 100, bag: ['full_revival'], settled: true, won: false, left: [] },   // lost
        OLD: { at: 1, floor: 1, toll: 100, bag: ['full_restore'] },                          // never settled, long ago
      }));
    } catch (_) { /* noop */ }
  });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__pcRender && !!(window as any).__netWorth && !!document.querySelector('[data-tab="profile"]'));
}

const GEAR_AND_SUPPLIES = 2240 + (1970 + 160 + 320) + 110000 + 10 + 1100 + 350;   // 116,150 (W1488: D upgrades 160, 320)
const balance = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('hb_souls') || '{}').balance as number);
const DATA = { alias: 'Ricin', rankTier: 'C', rankLabel: 'C RANK', avatarId: 'avatar-skin-thirdblade.png', power: 4200, bossesSlain: 210, avgStepsPerDay: 8000, ultraRareDrops: 30, bestFloor: 60 };
const render = (page: Page, own: boolean, extra?: Record<string, unknown>) => page.evaluate(([d, o]) => (window as any).__pcRender(d, o), [{ ...DATA, ...(extra || {}) }, own] as [Record<string, unknown>, boolean]);
const cellValue = (page: Page, label: string) => page.locator('#pc-body .pcc-cell').filter({ has: page.locator('.pcc-lbl', { hasText: label }) }).locator('.pcc-v');

test.describe('W1458 — NET WORTH on the hunter card', () => {
  test('the sum counts souls, gear at its shop price, upgrades once, Mega-Rares, commons and Co-op supplies', async ({ page }) => {
    await boot(page);
    const bal = await balance(page);
    expect(bal).toBeGreaterThanOrEqual(50000);   // (a daily bonus may land on boot)
    expect(await page.evaluate(() => (window as any).__netWorth.souls())).toBe(bal + GEAR_AND_SUPPLIES);
  });

  test('the figure reads 1.1M / 555K / 20K / 1K and never 1000K', async ({ page }) => {
    await boot(page);
    const f = await page.evaluate(() => [999, 1000, 12400, 20000, 99949, 99950, 555000, 999499, 999500, 1100000, 12345678, 2400000000].map((n) => (window as any).__netWorth.fmt(n)));
    expect(f).toEqual(['999', '1K', '12.4K', '20K', '99.9K', '100K', '555K', '999K', '1M', '1.1M', '12.3M', '2.4B']);
  });

  test("the own card counts this phone; a visitor's shows what they published, a dash when nothing is", async ({ page }) => {
    await boot(page);
    await render(page, true, { netWorth: 5 });   // a stale published value: the own card ignores it
    await expect(page.locator('#pc-body .pcc-cell')).toHaveCount(4);
    await expect(page.locator('#pc-body')).not.toContainText('ULTRA-RARE');
    const own = await page.evaluate(() => (window as any).__netWorth.fmt((window as any).__netWorth.souls()));
    await expect(cellValue(page, 'NET WORTH')).toHaveText(own);
    if (process.env.LB_SHOTS) await page.screenshot({ path: process.env.LB_SHOTS + '/net-worth-own.png' });
    await render(page, false, { netWorth: 1100000 });
    await expect(cellValue(page, 'NET WORTH')).toHaveText('1.1M');
    if (process.env.LB_SHOTS) await page.screenshot({ path: process.env.LB_SHOTS + '/net-worth-visitor.png' });
    await render(page, false, { netWorth: null });
    await expect(cellValue(page, 'NET WORTH')).toHaveText('—');
    await render(page, false);
    await expect(cellValue(page, 'NET WORTH')).toHaveText('—');
  });

  // W1473 — owner 2026-12-06: "they just need to know that it's from upgrades, items, souls, co-op. Just an explanation"
  test('a tap on NET WORTH says what it counts, on any card; a second tap closes it', async ({ page }) => {
    await boot(page);
    await page.addStyleTag({ content: '#fa-coachmark-overlay{display:none!important;pointer-events:none!important}' });   // a first-visit coach mark
    for (const own of [true, false]) {
      await render(page, own, { netWorth: 1100000 });
      const btn = page.locator('#pc-body [data-pcnw]'), info = page.locator('#pc-body .pcc-nw-info');
      await expect(info).toBeHidden();
      await btn.click();
      await expect(info).toBeVisible();
      await expect(btn).toHaveAttribute('aria-expanded', 'true');
      await expect(info.locator('dt')).toHaveText(['Souls', 'Items', 'Upgrades', 'Co-op']);
      await expect(info).not.toContainText(/\d/);   // an explanation only: no one's figures
      if (process.env.LB_SHOTS) await page.screenshot({ path: process.env.LB_SHOTS + '/net-worth-info-' + (own ? 'own' : 'visitor') + '.png' });
      await btn.click();
      await expect(info).toBeHidden();
      await expect(btn).toHaveAttribute('aria-expanded', 'false');
    }
  });

  // W1459 — owner 2026-12-06: "Purple represents Million+ / Green represents 100K-999K / Yellow represent 0-99K"
  test('the figure wears the tier of money: purple a million and up, green 100K and up, yellow under', async ({ page }) => {
    await boot(page);
    const v = cellValue(page, 'NET WORTH');
    const seen: Array<[string, string, string]> = [];
    for (const n of [1100000, 999600, 555000, 99950, 99949, 20000, 0]) {
      await render(page, false, { netWorth: n });
      seen.push(await v.evaluate((e) => [e.textContent || '', (e.className.match(/nw-\w+/) || [''])[0], getComputedStyle(e).color] as [string, string, string]));
      if (process.env.LB_SHOTS && [1100000, 555000, 20000].includes(n)) await page.screenshot({ path: process.env.LB_SHOTS + '/net-worth-tier-' + n + '.png' });
    }
    const P = 'rgb(185, 140, 255)', G = 'rgb(52, 211, 153)', Y = 'rgb(250, 204, 21)';
    expect(seen).toEqual([['1.1M', 'nw-m', P], ['1M', 'nw-m', P], ['555K', 'nw-k', G], ['100K', 'nw-k', G], ['99.9K', 'nw-low', Y], ['20K', 'nw-low', Y], ['0', 'nw-low', Y]]);
    await render(page, false, { netWorth: null });   // a dash wears no tier
    await expect(v).toHaveText('—');
    expect(await v.evaluate((e) => /nw-/.test(e.className))).toBe(false);
  });

  test('the heartbeat carries the net worth', async ({ page }) => {
    await boot(page);
    await page.evaluate(() => {
      const A = (window as any).Auth; A.getCurrentUser = () => ({ jwt: 'e2e', alias: 'Ricin' });
      A.submitPublicProfileSummary = async (p: unknown) => { (window as any).__sent = p; return { ok: true }; };
      (window as any).__maybeSubmitPublicRankSummary('e2e');
    });
    await expect.poll(() => page.evaluate(() => typeof ((window as any).__sent || {}).netWorth), { timeout: 15000 }).toBe('number');
    // the souls balance can move by a daily bonus while the heartbeat waits out its debounce: the gear is the fixed part
    const sent: number = await page.evaluate(() => (window as any).__sent.netWorth);
    expect(sent).toBeGreaterThanOrEqual(50000 + GEAR_AND_SUPPLIES);
    expect(Math.abs(sent - await page.evaluate(() => (window as any).__netWorth.souls()))).toBeLessThanOrEqual(500);
  });
});
