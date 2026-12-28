/**
 * Awakened - the guild request banner (W1650, the forge look, approved 2026-12-27).
 * It slides in over any tab. Accept answers it, the X puts it away for good, a tap on it opens Community.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page) {
  await page.addInitScript(() => {
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_quests_v1', 'hb_tour_items_v1',
      'hb_tour_stats_v1', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_v4_letter'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
  });
  await page.goto('/');
  await expect(page.locator('#tab-profile')).toBeVisible({ timeout: 15_000 });
}
const REQS = [{ id: 'r1', alias: 'nightwalker' }, { id: 'r2', alias: 'Bram' }, { id: 'r3', alias: 'Odile' }];
const show = (page: Page, n: number) => page.evaluate(([all, k]) => (window as any).__friendShowRequestBanner((all as any)[0], (all as any).slice(0, k as number)), [REQS, n] as const);
const B = '#friend-req-banner';

for (const [w, h] of [[430, 932], [375, 667]]) {
  test(`one request and several fit the stone banner at ${w}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await boot(page); await show(page, 1);
    await expect(page.locator(B + ' .csb-msg')).toHaveText('nightwalker wants to join your guild');
    await expect(page.locator(B + ' .csb-answer')).toHaveText('Accept');
    await expect(page.locator(B + ' .csb-sub')).toHaveText('Accept to hunt together');
    await page.evaluate(() => (window as any).__friendHideRequestBanner());
    await expect(page.locator(B)).toHaveCount(0);
    await page.evaluate(([all]) => (window as any).__friendShowRequestBanner(all[1], all), [REQS]);
    await expect(page.locator(B + ' .csb-answer')).toHaveText('Accept all 3');
    await expect(page.locator(B)).toHaveClass(/csb-in/);
    await page.waitForTimeout(700);
    const m = await page.evaluate((sel) => {
      const r = (s: string) => document.querySelector(sel + s)!.getBoundingClientRect(), b = r(''), a = r(' .csb-answer'), x = r(' .csb-dismiss'), t = r(' .csb-txt');
      return { l: b.left, r: innerWidth - b.right, a: a.height, x: Math.min(x.width, x.height), clash: !(t.right <= a.left + 1), over: !(x.right <= a.left + 1 || x.left >= a.right - 1 || x.bottom <= a.top + 1), frame: getComputedStyle(document.querySelector(sel)!).borderImageSource };
    }, B);
    expect(m.l).toBeGreaterThanOrEqual(0); expect(m.r).toBeGreaterThanOrEqual(0);
    expect(m.a).toBeGreaterThanOrEqual(44); expect(m.x).toBeGreaterThanOrEqual(34);
    expect(m.clash).toBe(false); expect(m.over).toBe(false);
    expect(m.frame).toContain('big.webp');
  });
}

test('the X puts it away for good; a tap on it opens Community', async ({ page }) => {
  await boot(page); await show(page, 1);
  await page.locator(B + ' .csb-dismiss').click();
  await expect(page.locator(B)).toHaveCount(0);
  await show(page, 1);
  await expect(page.locator(B)).toHaveCount(0);
  await expect(page.locator('#social-panel')).toBeHidden();
  await page.evaluate(([all]) => (window as any).__friendShowRequestBanner(all[1], [all[1]]), [REQS]);
  await page.locator(B + ' .csb-msg').click();
  await expect(page.locator(B)).toHaveCount(0);
  await expect(page.locator('#social-panel')).toBeVisible();
});
