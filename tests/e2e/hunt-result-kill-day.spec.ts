/**
 * W1518 — the result card's count is the day the boss fell (owner 2026-12-10: the Carouser's card said "7 flights" on a day of
 * 4 flights; the 7 was Tuesday's, the best day of the last three). A one-day boss reads the kill's own day; a kill that does
 * not say its day reads as before (the best day of the last three).
 */
import { test, expect } from '@playwright/test';

test('a one-day boss shows the count of the day it fell', async ({ page }) => {
  await page.addInitScript(() => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => {
      const root = document.head || document.documentElement;
      if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); }
    };
    inject();
    document.addEventListener('DOMContentLoaded', inject);
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]');
    localStorage.setItem('hb_whats_new_seen', '99.99.99');
  });
  await page.goto('/');
  await expect(page.locator('#tab-profile')).toBeVisible({ timeout: 15_000 });
  const r = await page.evaluate(() => {
    const day = (back: number) => { const d = new Date(); d.setDate(d.getDate() - back); return d.toLocaleDateString('en-CA'); };
    const lb = JSON.parse(localStorage.getItem('hb_leaderboard') || '{}');
    lb.flights_daily = Object.assign({}, lb.flights_daily, { [day(2)]: 7, [day(1)]: 3, [day(0)]: 4 });
    localStorage.setItem('hb_leaderboard', JSON.stringify(lb));
    const hr = (window as any).__hr;
    const evt = { bossId: 'the_carouser', bossName: 'The Carouser', rank: 'E', kill_count: 48, souls: 60, xp: 3 };
    return {
      withDay: hr.data(Object.assign({ day: day(0) }, evt)).did,
      dayTooLow: hr.data(Object.assign({ day: day(1) }, evt)).did,   // 3 < 4: no count shown rather than a wrong one
      noDay: hr.data(evt).did,
    };
  });
  expect(r.withDay).toBe(4);
  expect(r.dayTooLow).toBeUndefined();
  expect(r.noDay).toBe(7);
});
