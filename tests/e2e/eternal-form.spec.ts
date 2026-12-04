/**
 * Awakened — Eternal Form, the ultimate for beating floor 103 (W1429).
 *
 * Owner 2026-12-03: "A new ultimate that not only fully heals you but gives you a 25% speed/10% attack buff leading to
 * more crits and dodges ... Can we make this ultimate more unique and dramatic. Build this." Name: Eternal Form.
 *
 * Pinned here:
 *   - sealed until floor 103 is beaten (it never drops): it cannot be worn before; after, it can;
 *   - in a fight: UNLEASH plays its own change (seals, chains, the burst, ETERNAL FORM), every wound closes, the hunter
 *     wears the form (a gold edge and an ETERNAL chip) to the end of the fight, and the next ultimate is the Signature;
 *   - the Items preview plays the change too.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, beyond: number, extra: Record<string, string> = {}) {
  await page.addInitScript(([beyond, extra]) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const root = document.head || document.documentElement; if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__etf')) return; sessionStorage.setItem('__etf', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
        'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1', 'hb_tour_items_v1'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      const st = { pts: 2400 };
      localStorage.setItem('hb_stats', JSON.stringify({ STR: st, VIT: st, INT: st, FOCUS: st, WILL: st, WLT: st }));
      localStorage.setItem('hb_arena_v2', JSON.stringify({ rating: 1000, bestRating: 1000, currentFloor: 100, highestCleared: 100, beyondCleared: beyond, wins: 100, losses: 0, streak: 0, bestStreak: 0,
        dailyDate: '', dailyLosses: 0, reclaimDate: '', reclaimFloors: [], reclaimSouls: 0 }));
      Object.keys(extra).forEach((k) => localStorage.setItem(k, extra[k]));
    } catch (_) { /* noop */ }
  }, [beyond, extra] as [number, Record<string, string>]);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!document.querySelector('[data-tab="profile"]'));
}
const B = '#arena-body';
const ready = (page: Page) => expect(page.locator(B + ' .ar-bmoves:not(.lock) [data-ar="move"]').first()).toBeVisible({ timeout: 30_000 });

test('W1429 — Eternal Form is sealed until floor 103 is beaten, then it can be worn', async ({ page }) => {
  await boot(page, 102, { hb_ult_choice: 'eternal' });
  const st = () => page.evaluate(() => { const b = (window as any).Arena._battle; return [b.ultUnlocked('eternal'), b.ultEquipped()]; });
  expect(await st()).toEqual([false, 'signature']);   // a choice it has not earned is the Signature
  expect(await page.evaluate(() => (window as any).Arena._battle.ultEquip('eternal'))).toBe(false);
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('hb_arena_v2') || '{}'); s.beyondCleared = 103; localStorage.setItem('hb_arena_v2', JSON.stringify(s)); });
  await page.reload();
  await page.waitForFunction(() => !!(window as any).Arena && !!document.querySelector('[data-tab="profile"]'));
  expect(await st()).toEqual([true, 'eternal']);   // retroactive: the climb's own record
});

test('W1429 — in a fight: its own change, every wound closes, the form holds, then the Signature', async ({ page }) => {
  test.setTimeout(120_000);
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await boot(page, 103, { hb_ult_choice: 'eternal' });
  await page.evaluate(async () => {
    (document.querySelector('[data-tab="profile"]') as HTMLElement).click();
    await new Promise((r) => setTimeout(r, 400));
    (document.getElementById('sc-arena-btn') as HTMLElement).click();
  });
  await page.locator(B + ' .tw-band--beyond [data-floor="101"]').click();   // a rematch: no stakes
  await page.locator(B + ' [data-ar="introgo"]').click();
  await page.locator(B + ' .pkb2-intro').click();
  await ready(page);
  // low, the Surge full, the monsters gentle (this is about the ultimate, not the fight)
  await page.evaluate(() => { const s = (window as any).Arena._live.sess(); (s.foes || []).forEach((f: any) => { f.bot.attack = 1; }); s.m.bot.attack = 1; s.pHP = Math.round(s.pMax * 0.2); s._surge = 1; (window as any).Arena._live.paint(); });
  await expect(page.locator(B + ' #pkb-surge .ult .n')).toHaveText('Eternal Form');
  await page.locator(B + ' #pkb-surge[data-move="ultimate"]').click();
  await expect(page.locator(B + ' .pkb2-cutin')).toBeVisible();
  await expect(page.locator(B + ' .pkb2-eternal .et-seals')).toBeVisible({ timeout: 10_000 });
  await expect(page.locator(B + ' .pkb2-eternal.card .et-card .k')).toHaveText('ETERNAL FORM', { timeout: 10_000 });
  await expect(page.locator(B + ' .pkb2-eternal .et-card .st')).toHaveText('+25% SPEED · +10% ATTACK');
  await expect(page.locator(B + ' #pkb-spot-p')).toHaveClass(/eternal/);
  await ready(page);
  const s1 = JSON.parse(await page.evaluate(() => { const s = (window as any).Arena._live.sess(); return JSON.stringify({ e: !!s._eternal, hp: s.pHP / s.pMax, surge: s._surge || 0 }); }));
  expect(s1.e).toBe(true);
  expect(s1.hp).toBeGreaterThan(0.9);   // every wound closed (then a blow or two of 1)
  expect(s1.surge).toBeLessThan(1);
  await expect(page.locator(B + ' #pkb-chips-p .ar-st.et')).toHaveText('ETERNAL');
  await expect(page.locator(B + ' #pkb-spot-p')).toHaveClass(/eternal/);
  // once a fight: the Surge now holds the weapon's Signature
  await page.evaluate(() => { const s = (window as any).Arena._live.sess(); s._surge = 1; (window as any).Arena._live.paint(); });
  await expect(page.locator(B + ' #pkb-surge .ult .n')).not.toHaveText('Eternal Form');
  expect(errs).toEqual([]);
});

test('W1429 — the Items preview plays the change', async ({ page }) => {
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await boot(page, 103);
  await page.evaluate(() => (window as any).__ultPreview.open('eternal'));
  await expect(page.locator('.ult-pv .pkb2-eternal.card .et-card .k')).toHaveText('ETERNAL FORM', { timeout: 10_000 });
  await expect(page.locator('.ult-pv-nm .n')).toHaveText('Eternal Form');
  await page.locator('.ult-pv [data-pv="x"]').click();
  await expect(page.locator('.ult-pv')).toHaveCount(0);
  expect(errs).toEqual([]);
});
