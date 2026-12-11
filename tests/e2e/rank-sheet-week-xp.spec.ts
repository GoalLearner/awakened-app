/**
 * W1516 — the rank sheet's "Last 7 days" (owner 2026-12-10: 67 XP today, and the sheet said "Last 7 days: 0 XP · ~0/day").
 * It counted ticked checklist items, which 4.0 no longer has; it now reads the win ledger, the same days and numbers as the
 * header's "XP today" (the day's XP plus what came on top of it). A day older than the week is left out.
 */
import { test, expect } from '@playwright/test';

test('the rank sheet counts the week from the win ledger', async ({ page }) => {
  await page.addInitScript(() => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => {
      const root = document.head || document.documentElement;
      if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); }
    };
    inject();
    document.addEventListener('DOMContentLoaded', inject);
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed',
      'hb_tour_quests_v1', 'hb_tour_items_v1', 'hb_tour_stats_v1', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1',
    ].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]');
    localStorage.setItem('hb_whats_new_seen', '99.99.99');
    const day = (back: number) => { const d = new Date(); d.setDate(d.getDate() - back); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const L: Record<string, unknown> = {};
    L[day(0)] = { raw: 67, co: {} };
    L[day(1)] = { raw: 100, top: 25, co: {} };
    L[day(6)] = { raw: 40, co: {} };
    L[day(7)] = { raw: 100, co: {} };   // a week ago: outside the seven days
    localStorage.setItem('hb_win_ledger', JSON.stringify(L));
  });
  await page.goto('/');
  await expect(page.locator('#tab-profile')).toBeVisible({ timeout: 15_000 });
  await page.locator('.metric-card--rank').first().click();
  // 67 + (100 + 25) + 40 = 232 over seven days, about 33 a day
  await expect(page.locator('#rp-avg')).toHaveText('Last 7 days: 232 XP · ~33/day');
  await expect(page.locator('#rp-eta')).not.toContainText('habit');
});
