/**
 * Awakened -- no board explains itself in a line at the top (W1365).
 *
 * Owner 2026-11-30, the Highest Floor and Collection Log boards: "Those vibe coded words at the top".
 */
import { test, expect, Page } from '@playwright/test';

test.use({ viewport: { width: 393, height: 852 } });

async function open(page: Page, metric: string) {
  await page.addInitScript(() => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_quests_v1', 'hb_tour_items_v1', 'hb_tour_stats_v1', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
  });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).openLeaderboardRanking && !!(window as any).Auth);
  await page.evaluate((m) => {
    const A = (window as any).Auth, v = (i: number) => (m === 'step_total' ? 60000 - i * 900 : m === 'floor_best' ? 100 - i * 3 : 59 - i * 4);
    const top = Array.from({ length: 8 }, (_, i) => ({ rank: i + 1, alias: 'hunter' + (i + 1), current_value: v(i), rank_tier: 'A', arena_title: null, avatar_id: null }));
    const res = { ok: true, final: false, week: null, top, me: { rank: 12, current_value: 3 } };
    A.fetchLeaderboardTop = async () => res; A.fetchRankBand = async () => res;
    A.fetchLastWeekSteps = async () => ({ ok: true, champion: null, me: null, records: [] });
    A.fetchStep100kClub = async () => ({ ok: true, members: [] });
    A.fetchLeaderboardArchive = async (week: string) => ({ ok: true, week, records: [], me: null, weeksAvailable: [week] });
    (window as any).openLeaderboardRanking(m);
  }, metric);
  await expect(page.locator('#lb-rank-sheet')).toBeVisible();
  await expect(page.locator('#lb-rank-list')).toContainText('hunter2', { timeout: 8000 });
}

for (const m of ['floor_best', 'relics_collected', 'step_total']) {
  test('W1365 -- ' + m + ': the list follows the tabs, with room between them and nothing to read', async ({ page }) => {
    await open(page, m);
    await page.waitForTimeout(700);
    await expect(page.locator('#lb-rank-blurb')).toBeHidden();
    await expect(page.locator('#lb-rank-blurb')).toHaveText('');
    for (const words of ['enters the Hall', 'crowns The King', 'Rares and ultra-rares', 'leaves your log', 'Apple Health is the only source']) await expect(page.locator('#lb-rank-sheet .lb-rank-body')).not.toContainText(words + '.');
    if (m === 'step_total') return;   // its own countdown line sits here
    const gap = await page.evaluate(() => { const s = document.getElementById('lb-rank-metric-switch')!.getBoundingClientRect(), l = document.getElementById('lb-rank-list')!.firstElementChild!.getBoundingClientRect(); return l.top - s.bottom; });
    expect(gap).toBeGreaterThanOrEqual(10); expect(gap).toBeLessThanOrEqual(28);
  });
}
test('W1365 -- one board after another leaves nothing behind', async ({ page }) => {
  await open(page, 'floor_best');
  for (const m of ['relics_collected', 'step_total', 'rank_band', 'floor_best']) {
    await page.evaluate((x) => (window as any).openLeaderboardRanking(x), m);
    await page.waitForTimeout(400);
    await expect(page.locator('#lb-rank-blurb')).toBeHidden();
  }
});
