/**
 * Awakened — every boss its own music (W1530).
 *
 * Owner 2026-12-11: "I want every boss to have their own unique boss music" (Suno, his new account).
 *
 * Pinned here:
 *   - the nine milestone bosses each fight to their own theme (no two share); floor 104's three acts and the Gatewarden have
 *     theirs; every file ships as m4a + mp3;
 *   - a boss KO opens on its own win or loss theme (10-90 share a pair; 100 has its own loss and keeps its finale; 101-104
 *     their own pair), which loops from its loop point and plays on through the celebration and under the result sheet;
 *   - 101-104 open on their entrance under the intro card (the shared boss boom stays out of its way), then their theme;
 *   - the stings and entrances never loop.
 */
import { test, expect, Page } from '@playwright/test';
import { existsSync } from 'fs';
import { join } from 'path';

async function boot(page: Page, floor: number, beyond = 0) {
  await page.addInitScript(([floor, beyond]) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const root = document.head || document.documentElement; if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__bm')) return; sessionStorage.setItem('__bm', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
        'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1', 'hb_tour_items_v1'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      const st = { pts: 2400 };
      localStorage.setItem('hb_stats', JSON.stringify({ STR: st, VIT: st, INT: st, FOCUS: st, WILL: st, WLT: st }));
      localStorage.setItem('hb_arena_v2', JSON.stringify({ rating: 1000, bestRating: 1000, currentFloor: floor, highestCleared: floor - 1, beyondCleared: beyond, wins: 100, losses: 0, streak: 0, bestStreak: 0,
        dailyDate: '', dailyLosses: 0, reclaimDate: '', reclaimFloors: [], reclaimSouls: 0 }));
    } catch (_) { /* noop */ }
  }, [floor, beyond] as [number, number]);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!document.querySelector('[data-tab="profile"]'));
}
const B = '#arena-body';
const openArena = (page: Page) => page.evaluate(async () => {
  (document.querySelector('[data-tab="profile"]') as HTMLElement).click();
  await new Promise((r) => setTimeout(r, 400));
  (document.getElementById('sc-arena-btn') as HTMLElement).click();
});
const now = (page: Page) => page.evaluate(() => (window as any).Arena._battle.music.now());
const cues = (page: Page) => page.evaluate(() => (window as any).__audState().cues as string[]);
const ready = (page: Page) => expect(page.locator(B + ' .ar-bmoves:not(.lock) [data-ar="move"]').first()).toBeVisible({ timeout: 30_000 });
const tapMove = (page: Page) => page.locator(B + ' .pkb-moves .ar-bmoves:not(.lock) [data-ar="move"]').first().click();

test('W1530 — every boss its own theme, win, loss and entrance; every file ships', async ({ page }) => {
  await boot(page, 5);
  const m = await page.evaluate(() => {
    const M = (window as any).Arena._battle.music;
    return {
      boss: [10, 20, 30, 40, 50, 60, 70, 80, 90].map((f) => M.forFloor(f, true)),
      f104: [1, 2, 3].map((a) => M.forFloor(104, true, a)),
      f105: [1, 2, 3].map((a) => M.forFloor(105, true, a)), set105: M.set(105, true), out105: [M.outcome(105, true), M.outcome(105, false)], intro105: M.intro(105),
      sets: [101, 102, 103, 104, 50].map((f) => M.set(f, true)),
      out: [[10, true], [90, false], [100, true], [100, false], [101, true], [101, false], [102, true], [102, false], [103, true], [103, false], [104, true], [104, false]]
        .map(([f, w]) => M.outcome(f, w)),
      intro: [50, 100, 101, 102, 103, 104].map((f) => M.intro(f)),
      loopAt: M.loopAt(), once: M.once(), lazy: M.lazy(),
    };
  });
  expect(m.boss).toEqual(['boss_loop_10', 'boss_loop_20', 'boss_loop_d', 'boss_loop_40', 'boss_loop_c', 'boss_loop_60', 'boss_loop_b', 'boss_loop_80', 'boss_loop_a']);
  expect(new Set(m.boss).size).toBe(9);   // no two bosses share
  expect(m.f104).toEqual(['f104_loop_1', 'f104_loop_2', 'f104_loop_3']);
  // W1546 — floor 105, the Architect: its own six (Suno 2026-12-13)
  expect([m.f105, m.set105, m.out105, m.intro105]).toEqual([['f105_loop_1', 'f105_loop_2', 'f105_loop_3'], ['f105_intro', 'f105_loop_1', 'f105_loop_2'], ['f105_win', 'f105_lose'], 'f105_intro']);
  expect(m.sets).toEqual([['f101_intro', 'f101_loop'], ['f102_intro', 'f102_loop'], ['f103_intro', 'f103_loop_1', 'f103_loop_2'],
    ['f104_intro', 'f104_loop_1', 'f104_loop_2'], ['boss_loop_c']]);
  expect(m.out).toEqual(['boss_win', 'boss_lose', null, 'f100_lose', 'f101_win', 'f101_lose', 'f102_win', 'f102_lose', 'f103_win', 'f103_lose', 'f104_win', 'f104_lose']);
  expect(m.intro).toEqual([null, null, 'f101_intro', 'f102_intro', 'f103_intro', 'f104_intro']);
  const outs = ['boss_win', 'boss_lose', 'f100_lose', 'f101_win', 'f101_lose', 'f102_win', 'f102_lose', 'f103_win', 'f103_lose', 'f104_win', 'f104_lose', 'gate1_win', 'gate1_lose', 'f105_win', 'f105_lose'];
  for (const o of outs) { expect(m.loopAt[o][0], o + ' loops from after its hit').toBeGreaterThan(1); expect(m.loopAt[o][1], o + ' loops at least 20 s').toBeGreaterThan(m.loopAt[o][0] + 20); }
  for (const o of ['f101_intro', 'f102_intro', 'f103_intro', 'f104_intro', 'gate1_intro', 'f105_intro', 'boss_victory_sting']) expect(m.once).toContain(o);
  const dir = join(__dirname, '..', '..', 'assets', 'audio');
  for (const n of m.lazy.filter((n: string) => !/^first_awakened_(loop|win)$/.test(n))) {
    expect(existsSync(join(dir, n + '.m4a')), n + '.m4a').toBe(true);
    expect(existsSync(join(dir, n + '.mp3')), n + '.mp3').toBe(true);
  }
});

test('W1530 — a boss win opens on its own theme, loops from its loop point, and plays on under the result', async ({ page }) => {
  test.setTimeout(120_000);
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await boot(page, 40);
  await openArena(page);
  await page.locator(B + ' #tw-hero [data-ar="fight"]').first().click();
  await page.locator(B + ' [data-ar="introgo"]').click();
  await page.locator(B + ' .pkb2-intro').click();
  await ready(page);
  await expect.poll(async () => (await now(page)).slot, { timeout: 30_000 }).toBe('boss_loop_40');
  // one blow ends it (a tap that lands while a line is still typing only skips the line: tap again)
  for (let i = 0; i < 5 && !(await page.locator(B + ' [data-ar="next"]').count()); i++) {
    await page.evaluate(() => { const s = (window as any).Arena._live.sess(); s.m.bot.attack = 1; s.pHP = s.pMax; s.pS.stun = 0; s.bHP = 1; s.bS.guard = 0; s.bS.dodge = 0; s.bS.mods = []; (window as any).Arena._live.paint(); });
    await tapMove(page).catch(() => {});
    await page.waitForTimeout(2500);
  }
  await expect(page.locator(B + ' [data-ar="next"]')).toBeVisible({ timeout: 30_000 });
  await expect.poll(async () => (await now(page)).slot, { timeout: 15_000 }).toBe('boss_win');
  const at = (await page.evaluate(() => (window as any).Arena._battle.music.loopAt())).boss_win;
  const n = await now(page);
  expect(n.loop).toBe(true);
  expect(n.loopStart).toBeCloseTo(at[0], 2);
  await page.locator(B + ' [data-ar="next"]').click();
  // a first clear: the milestone celebration (it has no sound of its own), then the result sheet; the theme plays through both
  const cel = page.locator(B + ' .bc-cel');
  await expect(cel).toBeVisible({ timeout: 8_000 });
  expect(await now(page)).toMatchObject({ slot: 'boss_win', on: true });
  await cel.click(); await cel.click();
  await expect(page.locator(B + ' .pkb2-result.win')).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(1200);
  expect(await now(page)).toMatchObject({ slot: 'boss_win', on: true });
  // NEXT FLOOR: the next matchup ends it (it never follows the hunter into the next fight's matchup)
  await page.locator(B + ' .pkb2-result [data-ar="fight"][data-floor="41"]').click();
  await expect(page.locator(B + ' [data-ar="introgo"]')).toBeVisible({ timeout: 10_000 });
  await expect.poll(async () => (await now(page)).slot === 'boss_win' && (await now(page)).on, { timeout: 5_000 }).toBe(false);
  expect(errs).toEqual([]);
});

test('W1530 — a boss loss opens on the loss theme', async ({ page }) => {
  test.setTimeout(120_000);
  await boot(page, 20);
  await openArena(page);
  await page.locator(B + ' #tw-hero [data-ar="fight"]').first().click();
  await page.locator(B + ' [data-ar="introgo"]').click();
  await page.locator(B + ' .pkb2-intro').click();
  await ready(page);
  await expect.poll(async () => (await now(page)).slot, { timeout: 30_000 }).toBe('boss_loop_20');
  await page.evaluate(() => { const s = (window as any).Arena._live.sess(); s.pHP = 1; s.pS.mods = []; s.pS.guard = 0; s.pS.dodge = 0; s.m.bot.attack *= 50; (window as any).Arena._live.paint(); });
  for (let i = 0; i < 4 && !(await page.locator(B + ' [data-ar="next"]').count()); i++) {
    await tapMove(page).catch(() => {});
    await page.waitForTimeout(2500);
  }
  await expect(page.locator(B + ' [data-ar="next"]')).toBeVisible({ timeout: 30_000 });
  await expect.poll(async () => (await now(page)).slot, { timeout: 15_000 }).toBe('boss_lose');
  expect((await now(page)).loop).toBe(true);
});

test('W1530 — floor 101 opens on its entrance (no shared boom), then its theme', async ({ page }) => {
  test.setTimeout(120_000);
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await boot(page, 101);
  await openArena(page);
  await page.locator(B + ' #tw-hero [data-ar="fight"][data-floor="101"]').click();
  await expect.poll(async () => (await page.evaluate(() => (window as any).Arena._battle.music.decoded())).includes('f101_intro'), { timeout: 30_000 }).toBe(true);
  await page.locator(B + ' [data-ar="introgo"]').click();
  await expect.poll(async () => (await now(page)).slot, { timeout: 10_000 }).toBe('f101_intro');
  expect((await now(page)).loop).toBe(false);
  expect(await cues(page)).not.toContain('boss_intro');
  await expect.poll(async () => (await now(page)).slot, { timeout: 30_000 }).toBe('f101_loop');
  expect((await now(page)).loop).toBe(true);
  expect(errs).toEqual([]);
});
