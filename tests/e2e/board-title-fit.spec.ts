/**
 * W1524 — owner 2026-12-11: "Dragon slayer has to fit on the display". On the Steps board a long title beside the
 * 100K stamp and the boss emblem was cut to "DRAGON SLAY…". The stamps now take their own line under the title, so the
 * whole title shows and every emblem stays inside its line.
 * W1547 — owner 2026-12-13: the boss emblem left the board rows (it lives on the hunter card) and the one step-club seal
 * sits beside the title again; DRAGON SLAYER still shows whole beside it.
 */
import { test, expect } from '@playwright/test';

const SHOT = process.env.TITLE_FIT_SHOT || '';

test('a long title shows whole, with its step seal beside it and no boss emblem', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner,.habit-toast{display:none!important}';
    const inject = () => { const r = document.head || document.documentElement; if (r && !document.getElementById('k')) { const s = document.createElement('style'); s.id = 'k'; s.textContent = css; r.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_lb_tap_tip_v1'].forEach((k) => localStorage.setItem(k, '1'));
    localStorage.setItem('hb_habits', '[]'); localStorage.setItem('hb_whats_new_seen', '99.99.99');
  });
  await page.goto('/');
  await expect(page.locator('#tab-profile')).toBeVisible({ timeout: 15_000 });
  await page.evaluate(() => {
    const A = (window as any).Auth;
    const top = [
      { rank: 1, alias: 'Techniz', current_value: 107450, arena_title: 'beyond_the_king', bosses_slain: 120 },
      { rank: 2, alias: 'RenDIESEL', current_value: 60991, arena_title: 'beyond_dragon_slayer', bosses_slain: 1200 },
      { rank: 3, alias: 'galilea', current_value: 45976, arena_title: 'beyond_the_king', bosses_slain: 400 },
      { rank: 4, alias: 'emma', current_value: 30000 },
    ];
    A.fetchStep100kClub = async () => ({ ok: true, members: [{ alias: 'RenDIESEL', best_value: 125563 }, { alias: 'Techniz', best_value: 126404 }], me: null });
    A.fetchLeaderboardTop = async () => ({ ok: true, final: false, week: null, me: null, top });
    A.fetchLastWeekSteps = async () => ({ ok: true, champion: null, me: null, records: [] });
    A.fetchLeaderboardArchive = async (week: string) => ({ ok: true, week, records: [], me: null, weeksAvailable: [week] });
    (window as any).openLeaderboardRanking('step_total');
  });
  const row = page.locator('#lb-rank-list [data-profile-alias="RenDIESEL"]').first();
  await expect(row.locator('.lb-rank-class-name')).toHaveText(/dragon slayer/i);
  await expect(row.locator('.lb-rank-stamps .lb-rank-club100k')).toHaveCount(1);
  const m = await row.evaluate((r) => {
    const n = r.querySelector('.lb-rank-class-name') as HTMLElement, st = r.querySelector('.lb-rank-stamps') as HTMLElement;
    const line = r.querySelector('.lb-rank-class') as HTMLElement;
    const a = st.getBoundingClientRect(), nb = n.getBoundingClientRect(), b = line.getBoundingClientRect(), row = r.getBoundingClientRect();
    return { cut: n.scrollWidth > n.clientWidth + 0.5, beside: a.left >= nb.right - 0.5 && a.top < nb.bottom && a.bottom > nb.top,
      sealIn: a.right <= row.right, inRow: b.bottom <= row.bottom, boss: r.querySelectorAll('.lb-rank-boss100').length };
  });
  expect(m).toEqual({ cut: false, beside: true, sealIn: true, inRow: true, boss: 0 });
  await expect(page.locator('#lb-rank-list .lb-rank-boss100')).toHaveCount(0);
  // a hunter with no title and no stamps keeps a clean single line (no empty stamps box)
  await expect(page.locator('#lb-rank-list [data-profile-alias="emma"] .lb-rank-stamps')).toHaveCount(0);
  if (SHOT) { await page.waitForTimeout(800); await page.screenshot({ path: SHOT }); }
});
