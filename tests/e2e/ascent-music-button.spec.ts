/**
 * Awakened -- the Ascent's music button (W1549).
 *
 * Owner 2026-12-14: "Sometimes the music doesn't play in the ascent .. there needs to be a button or something that gets the
 * music playing ... gotta close out the entire app and go back in sometimes to just get the music to start".
 *
 * Pinned here:
 *   - a fight carries a music button beside the 1x/2x pill (not when music is off in Settings);
 *   - when the sound dies under the fight (iOS leaves the context stuck after another app or a call), the button turns gold;
 *   - one tap makes a new context and the floor's theme plays again, no relaunch.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, music = '') {
  await page.addInitScript((music) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const root = document.head || document.documentElement; if (root && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; root.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__mb')) return; sessionStorage.setItem('__mb', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
        'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1', 'hb_tour_items_v1'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      if (music) localStorage.setItem('hb_music', music);
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      const st = { pts: 2400 };
      localStorage.setItem('hb_stats', JSON.stringify({ STR: st, VIT: st, INT: st, FOCUS: st, WILL: st, WLT: st }));
      localStorage.setItem('hb_arena_v2', JSON.stringify({ rating: 1000, bestRating: 1000, currentFloor: 25, highestCleared: 24, beyondCleared: 0, wins: 100, losses: 0, streak: 0, bestStreak: 0,
        dailyDate: '', dailyLosses: 0, reclaimDate: '', reclaimFloors: [], reclaimSouls: 0 }));
    } catch (_) { /* noop */ }
  }, music);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!document.querySelector('[data-tab="profile"]'));
}
const B = '#arena-body';
async function fight(page: Page) {
  await page.evaluate(async () => {
    (document.querySelector('[data-tab="profile"]') as HTMLElement).click();
    await new Promise((r) => setTimeout(r, 400));
    (document.getElementById('sc-arena-btn') as HTMLElement).click();
  });
  await page.locator(B + ' #tw-hero [data-ar="fight"]').first().click();
  await page.locator(B + ' [data-ar="introgo"]').click();
}
const playing = (page: Page) => page.evaluate(() => { const a = (window as any).__audState(); return a.playing && a.ctx === 'running' ? a.slot : null; });

test('the sound dies under a fight: the music button turns gold, and one tap brings the theme back', async ({ page }) => {
  test.setTimeout(120_000);
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await boot(page);
  await fight(page);
  const btn = page.locator(B + ' .pkb2-mus');
  await expect(btn).toBeVisible();
  await expect.poll(() => playing(page), { timeout: 30_000 }).toBe('battle_loop_d');
  await page.waitForTimeout(9000);
  await expect(btn).not.toHaveClass(/need/);                 // playing fine: the button stays quiet
  // what iOS does after another app takes the sound: the context stops and a tap's resume never brings it back
  await page.evaluate(async () => { const m = (window as any).Arena._battle.music; (window as any).__oldCtx = m.ctx(); await m.ctx().suspend(); m.ctx().resume = () => Promise.resolve(); });
  await expect(btn).toHaveClass(/need/, { timeout: 10_000 });
  await btn.click();
  await expect.poll(() => playing(page), { timeout: 15_000 }).toBe('battle_loop_d');
  expect(await page.evaluate(() => (window as any).Arena._battle.music.ctx() !== (window as any).__oldCtx)).toBe(true);   // a new context, as a relaunch made
  await expect(btn).not.toHaveClass(/need/);
  await page.waitForTimeout(4000);
  await expect(btn).not.toHaveClass(/need/);                 // and it stays healthy
  expect(errs).toEqual([]);
});

test('music off in Settings: no music button', async ({ page }) => {
  test.setTimeout(90_000);
  await boot(page, 'off');
  await fight(page);
  await expect(page.locator(B + ' .pkb2-ff')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(B + ' .pkb2-mus')).toHaveCount(0);
});
