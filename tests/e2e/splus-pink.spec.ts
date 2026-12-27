/**
 * Awakened — S+ is S pink, everywhere (W1351).
 *
 * Owner 2026-11-28: "I want to make sure S+ is just consistently known as pink through the app just like S. S and S+ are
 * the same color". His screenshots: the hunter card's S+ chip was gold, Pact Flames' S+ ring was pink, and the tower's
 * Beyond the Summit tile wore a crimson S.
 *
 * Pinned here: the hunter card chip, the Status rank badge and bar, and the tower tile's S chip all read #e879f9 (the S
 * fuchsia) for an S+ hunter, the same as for S. SPLUS_SHOTS=<dir> saves phone-size screenshots for the owner.
 */
import { test, expect, Page } from '@playwright/test';

const SHOTS = process.env.SPLUS_SHOTS || '';
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: SHOTS + '/' + name + '.png' }); };
const PINK = 'rgb(232, 121, 249)';

async function boot(page: Page, points: number) {
  await page.addInitScript((points) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const root = document.head || document.documentElement; if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__splus')) return; sessionStorage.setItem('__splus', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
        'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      localStorage.setItem('hb_points', String(points));
      const st = { pts: 2400 };
      localStorage.setItem('hb_stats', JSON.stringify({ STR: st, VIT: st, INT: st, FOCUS: st, WILL: st, WLT: st }));
      localStorage.setItem('hb_arena_v2', JSON.stringify({ rating: 1000, bestRating: 1000, currentFloor: 100, highestCleared: 100, beyondCleared: 101, wins: 100, losses: 0, streak: 0, bestStreak: 0,
        dailyDate: '', dailyLosses: 0, reclaimDate: '', reclaimFloors: [], reclaimSouls: 0 }));
    } catch (_) { /* noop */ }
  }, points);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__pcRender && !!document.querySelector('[data-tab="profile"]'));
}
const colorOf = (page: Page, sel: string, prop = 'color') => page.evaluate(([q, p]) => getComputedStyle(document.querySelector(q)!).getPropertyValue(p).trim(), [sel, prop] as [string, string]);
const pcRank = (page: Page) => page.evaluate(() => getComputedStyle(document.querySelector('#pc-body .pcc-plate')!).getPropertyValue('--pc-rank').trim());
const CARD = { alias: 'RenDIESEL', rankLabel: 'S+ RANK', avatarId: 'avatar-skin-shadowborn.png', power: 4991, bossesSlain: 990, avgStepsPerDay: 8041,
  ultraRareDrops: 25, bestFloor: 100, arenaTitle: 'grandmaster', prestige: 1, club100k: { repeatCount: 2, best: 112400 } };

test('W1351 — the hunter card: an S+ chip is the S pink', async ({ page }) => {
  await boot(page, 40000);
  await page.evaluate((d) => (window as any).__pcRender({ ...d, rankTier: 'S' }, false), CARD);
  const s = await pcRank(page);
  await page.evaluate((d) => (window as any).__pcRender({ ...d, rankTier: 'S+' }, false), CARD);
  expect(await pcRank(page)).toBe('#e879f9');
  expect(s).toBe('#e879f9');
  await page.waitForTimeout(600);
  await shot(page, 'splus-1-hunter-card');
});

test('W1351 — Status: the S+ rank badge and its bar are pink, not gold', async ({ page }) => {
  await boot(page, 40000);
  await page.evaluate(() => (document.querySelector('[data-tab="profile"]') as HTMLElement).click());
  await expect(page.locator('#rank-badge')).toHaveText('S+');
  await expect(page.locator('#rank-badge')).toHaveClass(/rank-s-plus/);
  await expect.poll(() => colorOf(page, '#rank-badge', 'background-image')).toContain('crest-sp.webp');   // W1605 — the S+ gem
  await expect(page.locator('#rank-bar')).toHaveClass(/splus-fill/);
  expect(await colorOf(page, '#rank-bar', 'background-image')).toContain(PINK);
  await page.locator('#rank-badge').scrollIntoViewIfNeeded();
  await shot(page, 'splus-2-status');
});

test('W1351 — the tower: Beyond the Summit wears a pink S, like The Summit', async ({ page }) => {
  await boot(page, 40000);
  await page.evaluate(async () => {
    (document.querySelector('[data-tab="profile"]') as HTMLElement).click();
    await new Promise((r) => setTimeout(r, 400));
    (document.getElementById('sc-arena-btn') as HTMLElement).click();
  });
  const beyond = '#arena-body .tw-band--beyond .tw-bhead .tier';
  await expect(page.locator(beyond)).toHaveText('S');
  expect(await colorOf(page, beyond, 'background-image')).toContain('crest-s.webp');   // W1621 — the S gem (pink), its letter white
  expect(await colorOf(page, '#arena-body .tw-band:not(.tw-band--beyond) .tw-bhead .tier', 'background-image')).toContain('crest-s.webp');   // The Summit's S
  await page.locator('#arena-body .tw-band--beyond').scrollIntoViewIfNeeded();
  await shot(page, 'splus-3-tower');
});
