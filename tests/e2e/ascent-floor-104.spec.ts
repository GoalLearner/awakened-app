/**
 * Awakened — Ascent floor 104, the Alchemist (W1525). Engine stage: no rewards yet.
 *
 * Pinned here:
 *   - floor 104 opens once floor 103 is beaten: the tower then leads with it; the matchup says THREE VIALS and CHALLENGE;
 *   - Act I: three plates (the Alchemist and his two Brutes); the Alchemist is the key: when he falls the Brutes collapse
 *     and Act II is one foe (the Venom Form) on a fresh bar;
 *   - a vial waits at the start of an act's second turn: three sealed vials, one tap, it lands at once;
 *   - Act II: the seal at 50% stops the blow and becomes the Many-Armed Form (plate and portrait change);
 *   - Act III: at 0 he rises as the Last Vial Form on a FRESH bar; your health is not refilled;
 *   - beating him: FLOOR CLEARED, "Floor 104 Conquered", the clear kept in beyondCleared (104), never rated; no title, no
 *     ultimate (rewards come in a later stage), and the Highest Floor board never hears more than 103 (the server's cap).
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, beyond: number) {
  await page.addInitScript((beyond) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const root = document.head || document.documentElement; if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__f104')) return; sessionStorage.setItem('__f104', '1');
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
const MOVES = B + ' .pkb-moves .ar-bmoves:not(.lock) [data-ar="move"]';
const tapMove = (page: Page) => page.locator(MOVES).first().click();
const openTower = (page: Page) => page.evaluate(async () => {
  (document.querySelector('[data-tab="profile"]') as HTMLElement).click();
  await new Promise((r) => setTimeout(r, 400));
  (document.getElementById('sc-arena-btn') as HTMLElement).click();
});
// control back: drink any vial offered on the way (the first one), then the moves unlock
const settle = async (page: Page) => {
  for (let i = 0; i < 4; i++) {
    await Promise.race([
      page.locator(MOVES).first().waitFor({ timeout: 30_000 }),
      page.locator(B + ' .pkb2-vials:not(.picked) .pkb2-vial').first().waitFor({ timeout: 30_000 }),
      page.locator(B + ' [data-ar="next"]').waitFor({ timeout: 30_000 }),
      page.locator(B + ' .pkb2-result').waitFor({ timeout: 30_000 }),
    ]).catch(() => {});
    if (await page.locator(B + ' .pkb2-vials:not(.picked) .pkb2-vial').count()) { await page.locator(B + ' .pkb2-vials:not(.picked) .pkb2-vial').first().click(); continue; }
    return;
  }
};
// every foe hits for 1 (the flail and the venom are shares of your health: set it again before each tap)
const calm = (page: Page, hp = 1) => sess(page, `(() => { const s = Arena._live.sess(); s.m.bot.attack = 1; (s.foes || []).forEach((sl) => { if (sl.bot) sl.bot.attack = 1; });
  s.pHP = Math.round(s.pMax * ${hp}); s.pS.stun = 0; Arena._live.paint(); })()`);
// the loaded foe just over a mark (or at 1 HP), nothing up, and one big blow for this tap only
const blow = async (page: Page, frac: number) => {
  await sess(page, `(() => { const s = Arena._live.sess(); s.bHP = ${frac} > 0 ? s.bMax * ${frac} + 1 : 1; s.bS.guard = 0; s.bS.dodge = 0; s.bS.mods = [];
    s.__atk = s.m.player.attack; s.m.player.attack *= 50; Arena._live.paint(); })()`);
  await tapMove(page);
  await sess(page, `(() => { const s = Arena._live.sess(); if (s.__atk) { s.m.player.attack = s.__atk; delete s.__atk; } })()`);
};
const A = (page: Page) => sess(page, 'JSON.stringify((({ _alch: a, _duo, _jugg, bHP, bMax, pHP, pMax, _vialLog }) => ({ act: a.act, duo: !!_duo, stage: _jugg ? _jugg.stage : 0, bHP, bMax, pHP, pMax, vials: (_vialLog || []).length }))(Arena._live.sess()))').then((x) => JSON.parse(x as string));

test('W1525 — floor 104 waits for floor 103: the tower leads with 103 until it is beaten', async ({ page }) => {
  await boot(page, 102);
  await openTower(page);
  await expect(page.locator(B + ' #tw-hero .tw-hl')).toContainText('BEYOND THE SUMMIT · FLOOR 103');
  const locked = await sess(page, 'JSON.stringify([Arena.floorInfo(104).locked, Arena.floorInfo(103).locked, Arena.floorInfo(104).isAlch])');
  expect(JSON.parse(locked as string)).toEqual([true, false, true]);
});

test('W1525 — floor 104: three acts, the key member, the vials, a fresh bar for him only; no rewards yet', async ({ page }) => {
  test.setTimeout(240_000);
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await boot(page, 103);
  await openTower(page);
  await expect(page.locator(B + ' #tw-hero .tw-hl')).toContainText('BEYOND THE SUMMIT · FLOOR 104');
  await expect(page.locator(B + ' #tw-hero .tw-fname')).toHaveText('The Alchemist');
  await page.locator(B + ' #tw-hero [data-ar="fight"][data-floor="104"]').click();
  await expect(page.locator(B + ' .mx-ribbon')).toHaveText('FLOOR 104 · THREE VIALS');
  await expect(page.locator(B + ' [data-ar="introgo"]')).toContainText('CHALLENGE');
  await expect(page.locator(B + ' .mx')).toContainText('Win: the top of the tower');   // no title in this stage
  await page.locator(B + ' [data-ar="introgo"]').click();
  await expect(page.locator(B + ' .pkb2-intro .kick')).toHaveText(/FLOOR 104 · THREE VIALS/);
  await expect(page.locator(B + ' .pkb2-intro .quote')).toContainText('So you are the one breaking my work.');
  await expect(page.locator(B + ' .pkb2-intro .alch-tip')).toHaveText('Bring down the Alchemist to end the act. His Brutes will guard him.');
  await page.locator(B + ' .pkb2-intro').click();
  await settle(page);
  await calm(page);

  // Act I: three plates, the Alchemist first
  await expect(page.locator(B + ' .pkb2-duoplates .pkb-plate')).toHaveCount(3);
  await expect(page.locator(B + ' .pkb2-duoplates .pkb-plate .nm').first()).toHaveText('The Alchemist');
  expect((await A(page)).act).toBe(1);

  // turn 1, then the act's vial at the start of turn 2 (three sealed, one tap, it lands at once)
  await tapMove(page);
  await expect(page.locator(B + ' .pkb2-vials .pkb2-vial')).toHaveCount(3, { timeout: 30_000 });
  await expect(page.locator(B + ' .pkb2-vials .vc')).toHaveText('One cures. Two curse.');
  expect(await sess(page, 'Arena.vialPending(Arena._live.sess())')).toBe(true);
  const turn = await sess(page, 'Arena._live.sess().turn');
  await page.locator(B + ' .pkb2-vials .pkb2-vial').nth(1).click();
  await settle(page);
  expect(await sess(page, 'Arena.vialPending(Arena._live.sess())')).toBe(false);
  expect(await sess(page, 'Arena._live.sess().turn')).toBe(turn);   // no round was spent
  expect((await A(page)).vials).toBe(1);
  await calm(page);

  // the key member: the Alchemist falls, the Brutes collapse, Act II is one foe on a fresh bar
  for (let i = 0; i < 6 && (await A(page)).act === 1; i++) { await blow(page, 0); await settle(page); await calm(page); }
  const a2 = await A(page);
  expect([a2.act, a2.duo, a2.stage]).toEqual([2, false, 1]);
  await expect(page.locator(B + ' .pkb2-duoplates')).toHaveCount(0);
  await expect(page.locator(B + ' #pkb-plate-b .pkb2-tag')).toHaveText('VENOM FORM');
  await expect(page.locator(B + ' #pkb-spot-b .spr img')).toHaveAttribute('src', /boss_104_2\.webp/);

  // Act II: the seal at 50% stops the blow and becomes the Many-Armed Form
  for (let i = 0; i < 6 && (await A(page)).stage === 1; i++) { await blow(page, 0.5); await settle(page); await calm(page); }
  const s2 = await A(page);
  expect(s2.stage).toBe(2);
  expect(Math.abs(s2.bHP - s2.bMax * 0.5)).toBeLessThan(1e-6);
  await expect(page.locator(B + ' #pkb-plate-b .pkb2-tag')).toHaveText('MANY-ARMED FORM');
  await expect(page.locator(B + ' #pkb-spot-b .spr img')).toHaveAttribute('src', /boss_104_3\.webp/);

  // Act III: at 0 he rises on a fresh bar; your health is not refilled
  for (let i = 0; i < 6 && (await A(page)).act === 2; i++) { await calm(page, 0.5); await blow(page, 0); await settle(page); }
  const a3 = await A(page);
  expect(a3.act).toBe(3);
  expect(a3.bHP).toBe(a3.bMax);
  expect(a3.pHP).toBeLessThanOrEqual(Math.round(a3.pMax * 0.5));
  await expect(page.locator(B + ' #pkb-plate-b .pkb2-tag')).toHaveText('LAST VIAL FORM');
  await expect(page.locator(B + ' #pkb-spot-b .spr img')).toHaveAttribute('src', /boss_104_4\.webp/);
  await calm(page);

  // he falls: the top of the tower, kept in beyondCleared; no title, no ultimate; the board never hears more than 103
  await page.evaluate(() => { const w = window as any; w.__lbSent = []; w.Auth.submitLeaderboardSnapshot = async (m: string, v: number) => { w.__lbSent.push([m, v]); return { ok: true, metric: m, current_value: Math.min(v, 100), best_value: Math.min(v, 100), best_beyond: v > 100 ? v : 0 }; }; });
  for (let i = 0; i < 8 && !(await page.locator(B + ' .pkb2-result').count()); i++) {
    if (await page.locator(B + ' [data-ar="next"]').count()) { await page.locator(B + ' [data-ar="next"]').click(); continue; }   // W1501 — the KO waits for CONTINUE
    await blow(page, 0);
    await settle(page);
    if (!(await page.locator(B + ' .pkb2-result').count()) && !(await page.locator(B + ' [data-ar="next"]').count())) await calm(page);
  }
  await expect(page.locator(B + ' .pkb2-result')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(B + ' .pkb2-result')).toContainText('FLOOR CLEARED');
  await expect(page.locator(B + ' .pkb2-result')).toContainText('The Alchemist falls');
  await expect(page.locator(B + ' .pkb2-result .alch-card')).toHaveText('Floor 104 Conquered');
  await expect(page.locator(B + ' .pkb2-result')).not.toContainText('NEW TITLE');
  await expect(page.locator(B + ' .pkb2-result')).not.toContainText('NEW ULTIMATE');
  const st = JSON.parse(await page.evaluate(() => localStorage.getItem('hb_arena_v2') || '{}'));
  expect([st.highestCleared, st.beyondCleared, st.wins]).toEqual([100, 104, 100]);
  await page.waitForTimeout(3000);
  expect(await page.evaluate(() => ((window as any).__lbSent || []).some((x: [string, number]) => x[0] === 'floor_best' && x[1] > 103))).toBe(false);
  expect(errs).toEqual([]);
});
