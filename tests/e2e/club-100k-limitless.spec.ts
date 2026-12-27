/**
 * W1522 — the 100K Club has no cap (owner 2026-12-10: "100K club should be limitless"). The tab asks for every member
 * (no ?limit) and draws every one it gets back.
 */
import { test, expect } from '@playwright/test';

test('the 100K Club lists every member, past 50 and 100', async ({ page }) => {
  await page.addInitScript(() => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => {
      const root = document.head || document.documentElement;
      if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); }
    };
    inject();
    document.addEventListener('DOMContentLoaded', inject);
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_lb_tap_tip_v1',
      'hb_tour_quests_v1', 'hb_tour_items_v1', 'hb_tour_stats_v1', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1',
    ].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]');
    localStorage.setItem('hb_whats_new_seen', '99.99.99');
  });
  await page.goto('/');
  await expect(page.locator('#tab-profile')).toBeVisible({ timeout: 15_000 });
  const asked = await page.evaluate(() => {
    const A = (window as any).Auth;
    const seen: unknown[] = [];
    const members = Array.from({ length: 130 }, (_, i) => ({ rank: i + 1, alias: 'hunter' + i, best_value: 300000 - i * 1000, unlock_week_start: '2026-11-08', repeat_count: 1 }));
    A.fetchStep100kClub = async (lim?: number) => { seen.push(lim); return { ok: true, members, me: null }; };
    A.fetchLeaderboardTop = async () => ({ ok: true, final: false, week: null, me: null, top: [] });
    A.fetchLastWeekSteps = async () => ({ ok: true, champion: null, me: null, records: [] });
    A.fetchLeaderboardArchive = async (week: string) => ({ ok: true, week, records: [], me: null, weeksAvailable: [week] });
    try { localStorage.removeItem('hb_lb_100k_club'); } catch (_) {}
    (window as any).openLeaderboardRanking('step_total');
    (window as any).__club100kAsked = seen;
    return true;
  });
  expect(asked).toBe(true);
  await page.locator('[data-lb-tab="hof"]').click();   // W1632 — the club heads the Hall of Fame
  await expect(page.locator('#lb-rank-list .lb-rank-row--club-100k')).toHaveCount(130);
  const lims = await page.evaluate(() => (window as any).__club100kAsked);
  expect(lims.every((l: unknown) => l === undefined)).toBe(true);   // never a cap
});
