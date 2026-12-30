/**
 * Awakened — an S-tier relic costs 100,000 souls in the Market (W1636).
 *
 * Owner 2026-12-27: "Make it 100,000 to purchase S-Tier items". Buy only: selling and the A tier are as they were.
 */
import { test, expect, Page } from '@playwright/test';

const CROWN = 'crown_of_eternal_night';
const S_ULTRAS = ['watchkeepers_carapace', 'grips_of_the_third_night', 'striders_of_the_waking_march', 'circlet_of_lucid_sleep', 'shroud_of_the_dreaming_court',
  'pendant_of_the_seventh_hour', CROWN, 'mantle_of_the_sovereign', 'greaves_of_the_umbral_throne'];

async function boot(page: Page, o: { cleared: number; souls?: number; inv?: string | null }) {
  await page.addInitScript((p: { cleared: number; souls?: number; inv?: string | null }) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const root = document.head || document.documentElement; if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__ring')) return; sessionStorage.setItem('__ring', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
        'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1', 'hb_dev_pdx_open'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      localStorage.setItem('hb_arena_v2_migrated', '1');
      localStorage.setItem('hb_arena_v2', JSON.stringify({ rating: 1000, bestRating: 1000, currentFloor: Math.min(100, p.cleared + 1), highestCleared: p.cleared, wins: p.cleared, losses: 0, streak: 0, bestStreak: 0,
        dailyDate: '', dailyLosses: 0, reclaimDate: '', reclaimFloors: [], reclaimSouls: 0 }));
      if (p.inv !== undefined && p.inv !== null) localStorage.setItem('hb_inventory', p.inv);
      if (p.souls) localStorage.setItem('hb_souls', JSON.stringify({ balance: p.souls, totalEarned: p.souls, totalSpent: 0, history: [] }));
    } catch (_) { /* noop */ }
  }, o);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!(window as any).Drops && !!document.querySelector('[data-tab="profile"]'));
}

test.describe('W1636 — S-tier relics cost 100,000 souls', () => {
  test('every S-tier ultra is 100,000; the A tier, the mythics and the sell price are untouched', async ({ page }) => {
    await boot(page, { cleared: 0, souls: 250000 });
    const r = await page.evaluate((ids) => {
      const w = window as any;
      const own = (id: string) => { w.Drops.state.cards[id] = { discovered: true, count: 1, first_acquired_date: '2027-01-02', upgrade_level: 0 }; };
      const s = ids.map((id) => w.canBuyRelic(id).price);
      const a = w.canBuyRelic('mantle_of_the_long_vigil').price, myth = w.canBuyRelic('nightfall_blade');
      own('mantle_of_the_sovereign');
      return { s, a, myth, sell: w.canSellRelic('mantle_of_the_sovereign').price };
    }, S_ULTRAS);
    expect(r.s).toEqual(S_ULTRAS.map(() => 100000));
    expect(r.a).toBeGreaterThan(32000); expect(r.a).toBeLessThan(34000);
    expect(r.myth.ok).toBe(false);
    expect(r.sell).toBeGreaterThan(2900); expect(r.sell).toBeLessThan(3200);
  });

  test('buying takes exactly 100,000; without enough souls it is refused', async ({ page }) => {
    await boot(page, { cleared: 0, souls: 150000 });
    await page.waitForTimeout(1500);   // the daily bonus lands first
    const r = await page.evaluate((id) => {
      const w = window as any, bal = () => JSON.parse(localStorage.getItem('hb_souls')!).balance;
      const before = bal(), first = w.buyRelic(id), left = bal(), second = w.buyRelic(id);
      return { before, first, left, second, after: bal(), count: w.Drops.state.cards[id].count };
    }, CROWN);
    expect(r.first).toMatchObject({ ok: true, price: 100000 });
    expect(r.before - r.left).toBe(100000);
    expect(r.second).toMatchObject({ ok: false, reason: 'insufficient', price: 100000 });
    expect(r.after).toBe(r.left);
    expect(r.count).toBe(1);
  });

  for (const w of [375, 430]) test('the price fits its button and its sheet at ' + w, async ({ page }) => {
    await page.setViewportSize({ width: w, height: w === 375 ? 667 : 932 });
    await boot(page, { cleared: 0, souls: 250000 });
    await page.evaluate(() => document.getElementById('tab-items')!.click());
    const cell = page.locator('#pokedex-sections .pokedex-cell', { has: page.locator('[data-card-id="' + CROWN + '"]') });
    const chip = cell.locator('.market-trade--buy');
    await chip.scrollIntoViewIfNeeded();
    await expect(chip.locator('.market-trade-amt')).toHaveText(/100,000/);
    expect(await chip.evaluate((e) => { const c = e.getBoundingClientRect(); return e.scrollWidth <= e.clientWidth + 1 && [...e.children].every((k) => { const b = k.getBoundingClientRect(); return b.left >= c.left - 0.5 && b.right <= c.right + 0.5; }); })).toBe(true);
    await page.screenshot({ path: test.info().outputPath('tile-' + w + '.png') });
    await page.evaluate((id) => (window as any).openMarketSheet('buy', id), CROWN);
    await expect(page.locator('.market-ledger')).toContainText('100,000');
    await expect(page.locator('.market-ledger')).toContainText('150,');
    await page.waitForTimeout(500);
    await page.screenshot({ path: test.info().outputPath('sheet-' + w + '.png') });
  });

  // W1693 (owner 2026-12-29: "curious if buy is fine" -> "Looks good. Build those")
  for (const [souls, short] of [[250000, false], [40, true]] as const) test('a price is the soul and the number: ' + (short ? 'grey, and the sheet says how many more' : 'gold when you can pay'), async ({ page }) => {
    await boot(page, { cleared: 0, souls });
    await page.evaluate(() => document.getElementById('tab-items')!.click());
    const chip = page.locator('#pokedex-sections .pokedex-cell', { has: page.locator('[data-card-id="' + CROWN + '"]') }).locator('.market-trade--buy');
    await chip.scrollIntoViewIfNeeded();
    expect((await chip.innerText()).trim()).toBe('100,000');
    await expect(chip.locator('img.mk-soul')).toBeVisible();
    await expect(chip).toHaveAttribute('aria-label', 'Buy for 100,000 souls');
    expect((await chip.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await chip.locator('.market-trade-amt').evaluate((e) => getComputedStyle(e).color)).toBe(short ? 'rgb(154, 148, 136)' : 'rgb(243, 199, 101)');
    await chip.dispatchEvent('click');
    await expect(page.locator('.market-ledger')).toContainText('100,000');
    if (short) await expect(page.locator('.market-warn')).toContainText('more souls');
  });
});
