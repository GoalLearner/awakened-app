/**
 * Awakened — the Ascent's own sound effects (W1431).
 *
 * Owner 2026-12-03: "Also do sound effects when done with music." The audit (Desktop/awakened-ascent-sound-audit.html)
 * found Phase II, ENRAGED and every Juggernaut seal sharing the boss-intro sound, the Surge and dragonfire playing the
 * buff chime, and the result stamp silent.
 *
 * Pinned here:
 *   - the four new one-shots ship (m4a + mp3) and decode when the Arena opens;
 *   - the Surge filling plays its own sound; the result stamp lands with one.
 */
import { test, expect, Page } from '@playwright/test';
import { existsSync } from 'fs';
import { join } from 'path';

async function boot(page: Page, floor: number) {
  await page.addInitScript((floor) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const root = document.head || document.documentElement; if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__sfx')) return; sessionStorage.setItem('__sfx', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
        'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1', 'hb_tour_items_v1'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      const st = { pts: 2400 };
      localStorage.setItem('hb_stats', JSON.stringify({ STR: st, VIT: st, INT: st, FOCUS: st, WILL: st, WLT: st }));
      localStorage.setItem('hb_arena_v2', JSON.stringify({ rating: 1000, bestRating: 1000, currentFloor: floor, highestCleared: floor - 1, beyondCleared: 0, wins: 100, losses: 0, streak: 0, bestStreak: 0,
        dailyDate: '', dailyLosses: 0, reclaimDate: '', reclaimFloors: [], reclaimSouls: 0 }));
    } catch (_) { /* noop */ }
  }, floor);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!document.querySelector('[data-tab="profile"]'));
}
const B = '#arena-body';
const NEW = ['sfx_phase_shift', 'sfx_seal_break', 'sfx_surge_full', 'sfx_stamp'];
const cues = (page: Page) => page.evaluate(() => (window as any).__audState().cues as string[]);
const ready = (page: Page) => expect(page.locator(B + ' .ar-bmoves:not(.lock) [data-ar="move"]').first()).toBeVisible({ timeout: 30_000 });

test('W1431 — the four new one-shots ship and decode with the Arena', async ({ page }) => {
  const dir = join(__dirname, '..', '..', 'assets', 'audio');
  for (const n of NEW) {
    expect(existsSync(join(dir, n + '.m4a')), n + '.m4a').toBe(true);
    expect(existsSync(join(dir, n + '.mp3')), n + '.mp3').toBe(true);
  }
  await boot(page, 25);
  await page.evaluate(async () => {
    (document.querySelector('[data-tab="profile"]') as HTMLElement).click();
    await new Promise((r) => setTimeout(r, 400));
    (document.getElementById('sc-arena-btn') as HTMLElement).click();
  });
  await page.waitForFunction((names) => { const s = (window as any).__audState().status || {}; return names.every((n: string) => /ok/.test(s[n] || '')); }, NEW, { timeout: 30_000 });
});

test('W1431 — the Surge filling has its own sound, and the result stamp lands with one', async ({ page }) => {
  test.setTimeout(90_000);
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await boot(page, 25);
  await page.evaluate(async () => {
    (document.querySelector('[data-tab="profile"]') as HTMLElement).click();
    await new Promise((r) => setTimeout(r, 400));
    (document.getElementById('sc-arena-btn') as HTMLElement).click();
  });
  await page.locator(B + ' #tw-hero [data-ar="fight"]').first().click();
  await page.locator(B + ' [data-ar="introgo"]').click();
  await ready(page);
  await page.evaluate(() => { const s = (window as any).Arena._live.sess(); s._surge = 1; (window as any).Arena._live.paint(); });
  await expect.poll(() => cues(page)).toContain('surge_full');
  await page.evaluate(() => { const s = (window as any).Arena._live.sess(); s.m.bot.attack = 1; s.pHP = s.pMax; s.pS.stun = 0; s.bHP = 1; s.bS.guard = 0; s.bS.dodge = 0; s.bS.mods = []; (window as any).Arena._live.paint(); });
  await page.locator(B + ' .pkb-moves .ar-bmoves:not(.lock) [data-ar="move"]').first().click();
  await expect(page.locator(B + ' .pkb2-stamp')).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => cues(page), { timeout: 5_000 }).toContain('stamp');
  expect(errs).toEqual([]);
});
