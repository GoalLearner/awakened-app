/**
 * Awakened — Ascent floor 103, the Eternal Juggernaut (W1428).
 *
 * Owner 2026-12-03: floor 103 "must be stronger than both floor 101 and 102", then his spec "Evolution – The Eternal
 * Juggernaut": a tank that evolves at 75 / 50 / 25% health (Dormant, Awakened, Berserker, Ultimate Evolution), automatic,
 * never skipped by burst damage, with clear feedback on each evolution. Art: his pick A4, then "Yes draw the other three forms".
 *
 * Pinned here:
 *   - floor 103 opens once floor 102 is beaten: the tower then leads with it;
 *   - the Dormant form rests every other turn (a STILL badge);
 *   - each seal breaks in its own beat (the form's name and line), and the plate and the portrait change with it;
 *   - the last form shows Worldbreaker as a HEAVY badge;
 *   - beating it: FLOOR CLEARED, the Juggernaut falls, no summit ending; never rated (highestCleared stays 100), the clear is
 *     kept in beyondCleared (103), and the Highest Floor board hears 103 (W1429: the server's cap, deployed c1216d32);
 *   - W1429 — its rewards: the title "The Forbidden One" (named on the matchup) and the ultimate Eternal Form (a row that
 *     opens its page).
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, beyond: number) {
  await page.addInitScript((beyond) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const root = document.head || document.documentElement; if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__f103')) return; sessionStorage.setItem('__f103', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
        'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      const st = { pts: 2400 };
      localStorage.setItem('hb_stats', JSON.stringify({ STR: st, VIT: st, INT: st, FOCUS: st, WILL: st, WLT: st }));
      localStorage.setItem('hb_arena_v2', JSON.stringify({ rating: 1000, bestRating: 1000, currentFloor: 100, highestCleared: 100, beyondCleared: beyond, wins: 100, losses: 0, streak: 0, bestStreak: 0,
        dailyDate: '', dailyLosses: 0, reclaimDate: '', reclaimFloors: [], reclaimSouls: 0 }));
    } catch (_) { /* noop */ }
  }, beyond);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!document.querySelector('[data-tab="profile"]'));
}
const B = '#arena-body';
const sess = (page: Page, fn: string) => page.evaluate(fn);
const ready = (page: Page) => expect(page.locator(B + ' .ar-bmoves:not(.lock) [data-ar="move"]').first()).toBeVisible({ timeout: 30_000 });
const tapMove = (page: Page) => page.locator(B + ' .pkb-moves .ar-bmoves:not(.lock) [data-ar="move"]').first().click();
const openTower = (page: Page) => page.evaluate(async () => {
  (document.querySelector('[data-tab="profile"]') as HTMLElement).click();
  await new Promise((r) => setTimeout(r, 400));
  (document.getElementById('sc-arena-btn') as HTMLElement).click();
});
// it hits for 1 and you stay at full (the flail is a share of your health: full again before every tap)
const calm = (page: Page) => sess(page, `(() => { const s = Arena._live.sess(); s.m.bot.attack = 1; s.pHP = s.pMax; s.pS.stun = 0; Arena._live.paint(); })()`);
// just over a seal (or at 1 HP in the last form) with nothing up, and one big blow for this tap only
const blow = async (page: Page, frac: number) => {
  await sess(page, `(() => { const s = Arena._live.sess(); s.bHP = ${frac} > 0 ? s.bMax * ${frac} + 1 : 1; s.bS.guard = 0; s.bS.dodge = 0; s.bS.mods = [];
    s.__atk = s.m.player.attack; s.m.player.attack *= 50; s.__rng = s.rng; s.rng = () => 0.5; Arena._live.paint(); })()`);   // W1632 — this blow lands: every move can miss
  await tapMove(page);
  await sess(page, `(() => { const s = Arena._live.sess(); if (s.__atk) { s.m.player.attack = s.__atk; delete s.__atk; } if (s.__rng) { s.rng = s.__rng; delete s.__rng; } })()`);
};
const stage = (page: Page) => sess(page, 'Arena._live.sess()._jugg.stage');

test('W1428 — floor 103 waits for floor 102: the tower leads with 102 until it is beaten', async ({ page }) => {
  await boot(page, 101);
  await openTower(page);
  await expect(page.locator(B + ' #tw-hero .tw-hl')).toContainText('Beyond the Summit · Floor 102');
  const locked = await sess(page, 'JSON.stringify([Arena.floorInfo(103).locked, Arena.floorInfo(102).locked])');
  expect(JSON.parse(locked as string)).toEqual([true, false]);
});

test('W1428 — floor 103: it rests while Dormant, breaks three seals in turn, and beating it clears the top of the tower', async ({ page }) => {
  test.setTimeout(180_000);
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await boot(page, 102);
  await openTower(page);
  await expect(page.locator(B + ' #tw-hero .tw-hl')).toContainText('Beyond the Summit · Floor 103');
  await expect(page.locator(B + ' #tw-hero .tw-fname')).toHaveText('The Eternal Juggernaut');
  await page.locator(B + ' #tw-hero [data-ar="fight"][data-floor="103"]').click();
  await expect(page.locator(B + ' .mx')).toContainText('Win: the title The King');   // W1429 · W1532 · W1535 renamed
  await expect(page.locator(B + ' .mx-ribbon')).toContainText('Four forms');
  await page.locator(B + ' [data-ar="introgo"]').click();
  await expect(page.locator(B + ' .pkb2-intro .kick')).toHaveText(/FLOOR 103 · FOUR FORMS/);
  await page.locator(B + ' .pkb2-intro').click();
  await ready(page);
  await calm(page);

  // Dormant: its plate says so, the first portrait; it acts on turn 1 and rests on turn 2
  await expect(page.locator(B + ' #pkb-plate-b .pkb2-tag')).toHaveText('DORMANT FORM');
  await expect(page.locator(B + ' #pkb-spot-b')).toHaveClass(/jugg jf1/);
  await expect(page.locator(B + ' #pkb-spot-b .spr img')).toHaveAttribute('src', /boss_103\.webp/);
  await expect(page.locator(B + ' #pkb-intent')).not.toHaveClass(/still/);
  await tapMove(page);
  await ready(page);
  await calm(page);
  await expect(page.locator(B + ' #pkb-intent')).toHaveClass(/still/);
  await expect(page.locator(B + ' #pkb-intent')).toHaveText('STILL');

  // the first seal: its own beat, then the plate and the portrait change; its health stops at three quarters
  await blow(page, 0.75);
  await expect(page.locator(B + ' .pkb2-phase.jugg .k')).toHaveText('AWAKENED FORM', { timeout: 30_000 });
  await expect(page.locator(B + ' .pkb2-phase.jugg .q')).toHaveText('The first seal breaks.');
  await ready(page);
  await calm(page);
  expect(await stage(page)).toBe(2);
  expect(await sess(page, 'Math.abs(Arena._live.sess().bHP - Arena._live.sess().bMax * 0.75) < 1e-6')).toBe(true);
  await expect(page.locator(B + ' #pkb-plate-b .pkb2-tag')).toHaveText('AWAKENED FORM');
  await expect(page.locator(B + ' #pkb-spot-b')).toHaveClass(/jf2/);
  await expect(page.locator(B + ' #pkb-spot-b .spr img')).toHaveAttribute('src', /boss_103_2\.webp/);

  // the second and the last: Ultimate Evolution leads with Worldbreaker (HEAVY)
  await blow(page, 0.5);
  await expect(page.locator(B + ' .pkb2-phase.jugg .k')).toHaveText('BERSERKER FORM', { timeout: 30_000 });
  await ready(page);
  await calm(page);
  await blow(page, 0.25);
  await expect(page.locator(B + ' .pkb2-phase.jugg .k')).toHaveText('ULTIMATE EVOLUTION', { timeout: 30_000 });
  await ready(page);
  await calm(page);
  expect(await stage(page)).toBe(4);
  await expect(page.locator(B + ' #pkb-plate-b .pkb2-tag')).toHaveText('ULTIMATE FORM');
  await expect(page.locator(B + ' #pkb-spot-b .spr img')).toHaveAttribute('src', /boss_103_4\.webp/);
  await expect(page.locator(B + ' #pkb-intent')).toHaveText('HEAVY');

  // it falls: the top of the tower; the board hears 103 (W1429) and nothing else moves
  await page.evaluate(() => { const w = window as any; w.__lbSent = []; w.Auth.submitLeaderboardSnapshot = async (m: string, v: number) => { w.__lbSent.push([m, v]); return { ok: true, metric: m, current_value: Math.min(v, 100), best_value: Math.min(v, 100), best_beyond: v > 100 ? v : 0 }; }; });
  for (let i = 0; i < 6 && !(await page.locator(B + ' .pkb2-result').count()); i++) {
    await blow(page, 0);
    await Promise.race([
      page.locator(B + ' .pkb2-result').waitFor({ timeout: 30_000 }),
      page.locator(B + ' .ar-bmoves:not(.lock) [data-ar="move"]').first().waitFor({ timeout: 30_000 }),
      page.locator(B + ' [data-ar="next"]').waitFor({ timeout: 30_000 }),
    ]).catch(() => {});
    if (await page.locator(B + ' [data-ar="next"]').count()) await page.locator(B + ' [data-ar="next"]').click();   // W1501 — the KO waits for CONTINUE
    if (!(await page.locator(B + ' .pkb2-result').count())) await calm(page);
  }
  await expect(page.locator(B + ' .pkb2-result')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(B + ' .pkb2-result')).toContainText('FLOOR CLEARED');
  await expect(page.locator(B + ' .pkb2-result')).toContainText('The Eternal Juggernaut falls');
  await expect(page.locator(B + ' .pkb2-result')).not.toContainText('EXHIBITION');
  await expect(page.locator('.bc-bgfx')).toHaveCount(0);   // the floor-100 ending never plays here
  const st = JSON.parse(await page.evaluate(() => localStorage.getItem('hb_arena_v2') || '{}'));
  expect([st.highestCleared, st.beyondCleared, st.wins]).toEqual([100, 103, 100]);
  // W1429 — the rewards: the title, and Eternal Form (its row opens its page, sealed no more)
  await expect(page.locator(B + ' .pkb2-result')).toContainText('NEW TITLE');
  await expect(page.locator(B + ' .pkb2-result')).toContainText('The King or Queen');   // W1532 · W1535 · W1552 — a pair now
  await expect(page.locator(B + ' .pkb2-result button[data-ult="eternal"]')).toContainText('NEW ULTIMATE');
  await expect(page.locator(B + ' .pkb2-result button[data-ult="eternal"]')).toContainText('Eternal Form');
  expect(await page.evaluate(() => (window as any).Arena._battle.ultUnlocked('eternal'))).toBe(true);
  await expect.poll(() => page.evaluate(() => JSON.stringify(((window as any).__lbSent || []).filter((x: [string, number]) => x[0] === 'floor_best'))), { timeout: 15_000 }).toContain('["floor_best",103]');
  expect(await page.evaluate(() => ((window as any).__lbSent || []).some((x: [string, number]) => x[0] === 'floor_best' && x[1] > 103))).toBe(false);
  await page.locator(B + ' .pkb2-result button[data-ult="eternal"]').click();
  await expect(page.locator('#ult-sheet .us-pg .us-nm')).toHaveText('Eternal Form');
  await expect(page.locator('#ult-sheet .us-pg [data-us="eq"]')).toBeVisible();
  expect(errs).toEqual([]);
});
