/**
 * Awakened -- the tower's music stays in the tower (W1605).
 *
 * Owner 2026-12-26: "investigate why the music plays without entering the ascent tower. It will just play randomly".
 * Leaving the tower stopped the song but kept its name; after a trip to the background, the first tap on any screen
 * revived the sound and the song with it.
 *
 * Pinned here:
 *   - tower, leave, background, back, tap on Hunts: silence, and the phone's own music is not taken over;
 *   - the tower opened after that plays again.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page) {
  await page.addInitScript(() => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const root = document.head || document.documentElement; if (root && !document.getElementById('e2e-k')) { const s = document.createElement('style'); s.id = 'e2e-k'; s.textContent = css; root.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    const log: string[] = (window as any).__sess = []; let t = 'auto';
    Object.defineProperty(navigator, 'audioSession', { configurable: true, value: { get type() { return t; }, set type(v: string) { t = v; log.push(v); } } });
    try {
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
        'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1', 'hb_tour_items_v1'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      const st = { pts: 2400 };
      localStorage.setItem('hb_stats', JSON.stringify({ STR: st, VIT: st, INT: st, FOCUS: st, WILL: st, WLT: st }));
      localStorage.setItem('hb_arena_v2', JSON.stringify({ rating: 1000, bestRating: 1000, currentFloor: 25, highestCleared: 24, wins: 100, losses: 0, streak: 0, bestStreak: 0,
        dailyDate: '', dailyLosses: 0, reclaimDate: '', reclaimFloors: [], reclaimSouls: 0 }));
    } catch (_) { /* noop */ }
  });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!document.querySelector('[data-tab="profile"]'));
}
const slot = (page: Page) => page.evaluate(() => { const a = (window as any).__audState(); return a.playing ? a.slot : null; });
const tower = (page: Page) => page.evaluate(async () => {
  (document.querySelector('[data-tab="profile"]') as HTMLElement).click();
  await new Promise((r) => setTimeout(r, 400));
  (document.getElementById('sc-arena-btn') as HTMLElement).click();
});
const leave = async (page: Page) => {
  for (let i = 0; i < 4 && await page.locator('#arena-overlay').isVisible(); i++) {
    await page.evaluate(() => (document.getElementById('arena-close') as HTMLElement).click());
    await page.waitForTimeout(500);
  }
  await expect(page.locator('#arena-overlay')).toBeHidden();
};
// another app in front, then back: iOS leaves the sound stopped
const away = (page: Page) => page.evaluate(async () => {
  const set = (v: string) => { Object.defineProperty(document, 'visibilityState', { configurable: true, value: v }); Object.defineProperty(document, 'hidden', { configurable: true, value: v === 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); };
  set('hidden');
  const c = (window as any).Arena._battle.music.ctx(); if (c) { await c.suspend(); c.resume = () => Promise.resolve(); }
  await new Promise((r) => setTimeout(r, 300));
  set('visible');
  await new Promise((r) => setTimeout(r, 300));
});

test('W1605 - after the tower, a trip away and a tap on Hunts: no music; the tower still has it', async ({ page }) => {
  test.setTimeout(120_000);
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await boot(page);
  await tower(page);
  await expect.poll(() => slot(page), { timeout: 30_000 }).not.toBe(null);
  await leave(page);
  await expect.poll(() => slot(page)).toBe(null);
  await away(page);
  const asked = await page.evaluate(() => (window as any).__sess.length);
  await page.locator('[data-tab="habits"]').click();
  for (let i = 0; i < 5; i++) { await page.waitForTimeout(500); expect(await slot(page)).toBe(null); }
  expect(await page.evaluate((n) => (window as any).__sess.slice(n), asked)).not.toContain('playback');
  await tower(page);
  await expect.poll(() => page.evaluate(() => { const a = (window as any).__audState(); return a.playing && a.ctx === 'running'; }), { timeout: 30_000 }).toBe(true);
  expect(errs).toEqual([]);
});

test('W1605 - away while in the tower: the song comes back there, and leaving ends it for good', async ({ page }) => {
  test.setTimeout(120_000);
  await boot(page);
  await tower(page);
  await expect.poll(() => slot(page), { timeout: 30_000 }).not.toBe(null);
  await away(page);
  await page.locator('#arena-body').click({ position: { x: 8, y: 60 } });
  await expect.poll(() => page.evaluate(() => { const a = (window as any).__audState(); return a.playing && a.ctx === 'running'; }), { timeout: 30_000 }).toBe(true);
  await leave(page);
  await page.locator('[data-tab="habits"]').click();
  await page.waitForTimeout(2500);
  expect(await slot(page)).toBe(null);
});

test('W1625 - left while the song still loads: it is let go when it lands, and the tower has it again', async ({ page }) => {
  test.setTimeout(120_000);
  await boot(page);
  let late = 0;
  await page.route('**/assets/audio/tower_loop_*', async (r) => { if (!late) { await new Promise((ok) => setTimeout(ok, 4000)); late = 1; } await r.continue(); });
  const held = () => page.evaluate(() => (window as any).Arena._battle.music.bytes().map((x: any) => x[0]).filter((n: string) => /^tower_loop/.test(n)));
  await tower(page);
  await page.waitForTimeout(700);
  await leave(page);
  expect(late).toBe(0);   // still on its way
  await expect.poll(() => late, { timeout: 15_000 }).toBe(1);
  await page.waitForTimeout(2500);
  expect(await held()).toEqual([]);
  expect(await slot(page)).toBe(null);
  await tower(page);
  await expect.poll(() => slot(page), { timeout: 30_000 }).toMatch(/^tower_loop/);
});
