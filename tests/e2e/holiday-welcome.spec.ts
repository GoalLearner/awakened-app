/**
 * Awakened — the Holiday Gate's welcome (W1480).
 *
 * Owner 2026-12-06: "let the hunters know of this holiday event going on until January 1 ... include a festive message
 * upon opening once updated". Pinned here:
 *   - while the gate is open, the first launch shows the card once (title, both bosses' goals, the end date);
 *   - its button opens the Holiday Gate on the Co-op tab; Later just closes it;
 *   - it never shows again after that, and never once the gate has closed;
 *   - under automation it stays off unless a spec asks (window.__holWelcomeOn), so other suites never meet it.
 */
import { test, expect, Page } from '@playwright/test';

const DEC20 = new Date('2026-12-20T20:00:00Z');   // Dec 20, 12:00 PM PST
const JAN2 = new Date('2027-01-02T20:00:00Z');    // Jan 2, 12:00 PM PST

async function boot(page: Page, at: Date, on = true) {
  await page.clock.install({ time: at });
  await page.addInitScript((on) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => {
      const root = document.head || document.documentElement;
      if (root && !document.getElementById('e2e-splash-kill')) { const st = document.createElement('style'); st.id = 'e2e-splash-kill'; st.textContent = css; root.appendChild(st); }
    };
    inject();
    document.addEventListener('DOMContentLoaded', inject);
    const w = window as any;
    if (on) w.__holWelcomeOn = true;
    w.__holMeMock = async () => ({ ok: true, live: true, owned: [] });
    w.__holClaimMock = async () => ({ ok: true, item: 'his', souls: 0, owned: ['his'] });
    try {
      if (sessionStorage.getItem('__holw')) return; sessionStorage.setItem('__holw', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_bosses_engagement_migrated', 'hb_first_completion_bonus_v1',
        'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_tour_day3_v1', 'hb_tour_day7_v1', 'hb_fg_guide_v1', 'hb_fm_pointer_seen', 'hb_notif_perm_requested',
        'hb_tour_quests_v1', 'hb_tour_items_v1', 'hb_tour_stats_v1', 'hb_healthkit_prompted'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', JSON.stringify([{ id: 'h-a', name: 'First vow', emoji: '-', difficulty: 'easy', type: 'build', custom: true, primaryStat: 'WILL' }]));
      localStorage.setItem('hb_whats_new_seen', '99.99.99'); localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      const d = new Date();
      localStorage.setItem('hb_daily_insight_last_shown', d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'));
    } catch (_) { /* noop */ }
  }, on);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__holWelcome);
}

const card = (page: Page) => page.locator('#hol-welcome');

test.describe('The Holiday Gate welcome (W1480)', () => {
  test('December: shows once on opening, with the two bosses and the end date', async ({ page }) => {
    await boot(page, DEC20);
    await expect(card(page)).toBeVisible({ timeout: 10_000 });
    await expect(card(page).locator('.holw-t')).toHaveText(/^Merry Christmas/);
    await expect(card(page).locator('.holw-eye')).toHaveText('The Holiday Gate is open');
    const txt = await card(page).locator('.holw-in').innerText();
    expect(txt).toContain('January 1');
    expect(txt).toContain('5,000 steps');
    expect(txt).toContain('4 flights');
    expect(txt).toContain('Sleigh Wraith');
    expect(txt).toContain('Chimney Warden');
    await expect(card(page).locator('.holw-gift')).toHaveCount(3);
    expect(await page.evaluate(() => localStorage.getItem('hb_hol_welcome_v1'))).toBe('2026-12-20');
  });

  test('Enter the Holiday Gate opens it on the Co-op tab', async ({ page }) => {
    await boot(page, DEC20);
    await expect(card(page)).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(400);
    await card(page).locator('[data-holw="go"]').click();
    await expect(card(page)).toHaveCount(0);
    await expect(page.locator('#dungeon-header-text')).toHaveText('HOLIDAY GATE', { timeout: 8000 });
    await expect(page.locator('#bosses-list [data-boss="the_sleigh_wraith"]')).toBeVisible();
  });

  test('Later closes it, and it never comes back', async ({ page }) => {
    await boot(page, DEC20);
    await expect(card(page)).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(400);
    await card(page).locator('[data-holw="later"]').click();
    await expect(card(page)).toHaveCount(0);
    await page.reload();
    await page.waitForFunction(() => !!(window as any).__holWelcome);
    await page.waitForTimeout(2500);
    await expect(card(page)).toHaveCount(0);
  });

  test('closed gate (Jan 2): no card', async ({ page }) => {
    await boot(page, JAN2);
    await page.waitForTimeout(2500);
    await expect(card(page)).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('hb_hol_welcome_v1'))).toBeNull();
  });

  test('other suites never meet it: off under automation unless a spec asks', async ({ page }) => {
    await boot(page, DEC20, false);
    await page.waitForTimeout(2500);
    await expect(card(page)).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('hb_hol_welcome_v1'))).toBeNull();
  });
});
