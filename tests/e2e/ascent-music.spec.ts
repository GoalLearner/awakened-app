/**
 * Awakened — the Ascent's own music (W1430).
 *
 * Owner 2026-12-03: "Let's do the suno music now ... Create all the music that you want to do, the more music the merrier
 * for the game to give it life then add it to the game."
 *
 * Pinned here:
 *   - every floor picks its theme: floors 1-20 keep the first battle loop, then one per rank band; milestone bosses get one
 *     per pair (10 and 20 keep the first boss loop); 100-103 have their own, and the Juggernaut has one per form;
 *   - every theme named here ships as m4a + mp3;
 *   - LAZY: opening the Arena decodes none of them (the iPhone cannot hold them all); a fight decodes its own and plays it;
 *     a broken seal moves the Juggernaut to its next form's theme and lets the old one go; leaving the Arena frees them.
 *   - W1432 (owner 2026-12-03: "Turn music on by default"): a hunter who never touched the switch hears it; one who
 *     turned it off does not. The boot leaves hb_music unset, so every fight here runs on the default.
 */
import { test, expect, Page } from '@playwright/test';
import { existsSync } from 'fs';
import { join } from 'path';

async function boot(page: Page, floor: number, beyond = 0, music = '') {
  await page.addInitScript(([floor, beyond, music]) => {
    const css = '#awakened-splash,#fri-challenge-overlay,#fri-challenge-modal,#upd-banner{display:none!important;visibility:hidden!important;pointer-events:none!important}';
    const inject = () => { const root = document.head || document.documentElement; if (root && !document.getElementById('e2e-splash-kill')) { const s = document.createElement('style'); s.id = 'e2e-splash-kill'; s.textContent = css; root.appendChild(s); } };
    inject(); document.addEventListener('DOMContentLoaded', inject);
    try {
      if (sessionStorage.getItem('__mus')) return; sessionStorage.setItem('__mus', '1');
      ['hb_onboarding_seen_v2', 'hb_welcomed', 'hb_hunter_name_claimed', 'hb_cloud_restore_dismissed', 'hb_tour_first_vow_v1', 'hb_tour_welcome_back_v1', 'hb_fg_guide_v1',
        'hb_fm_pointer_seen', 'hb_notif_perm_requested', 'hb_healthkit_prompted', 'hb_first_completion_bonus_v1', 'hb_ascent_opening_seen_v1', 'hb_tour_items_v1'].forEach((k) => localStorage.setItem(k, '1'));
      localStorage.setItem('hb_habits', '[]');
      localStorage.setItem('hb_whats_new_seen', '99.99.99');
      if (music) localStorage.setItem('hb_music', music);   // W1432 — unset = the default (on)
      localStorage.setItem('hb_dd_v1', JSON.stringify({ day: 3, sealed: [true, true, true], done: true, startedAt: 1 }));
      localStorage.setItem('hb_onboarding_first_xp_date', '2026-01-01');
      const st = { pts: 2400 };
      localStorage.setItem('hb_stats', JSON.stringify({ STR: st, VIT: st, INT: st, FOCUS: st, WILL: st, WLT: st }));
      localStorage.setItem('hb_arena_v2', JSON.stringify({ rating: 1000, bestRating: 1000, currentFloor: floor, highestCleared: floor - 1, beyondCleared: beyond, wins: 100, losses: 0, streak: 0, bestStreak: 0,
        dailyDate: '', dailyLosses: 0, reclaimDate: '', reclaimFloors: [], reclaimSouls: 0 }));
    } catch (_) { /* noop */ }
  }, [floor, beyond, music] as [number, number, string]);
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).Arena && !!document.querySelector('[data-tab="profile"]'));
}
const B = '#arena-body';
const openArena = (page: Page) => page.evaluate(async () => {
  (document.querySelector('[data-tab="profile"]') as HTMLElement).click();
  await new Promise((r) => setTimeout(r, 400));
  (document.getElementById('sc-arena-btn') as HTMLElement).click();
});
const decoded = (page: Page) => page.evaluate(() => (window as any).Arena._battle.music.decoded() as string[]);
const lazy = (page: Page) => page.evaluate(() => (window as any).Arena._battle.music.lazy() as string[]);
const playing = (page: Page) => page.evaluate(() => { const a = (window as any).__audState(); return a.playing ? a.slot : null; });

test('W1430 — every floor picks its theme, and every theme ships', async ({ page }) => {
  await boot(page, 5);
  const pick = await page.evaluate(() => {
    const m = (window as any).Arena._battle.music;
    const reg = [1, 20, 21, 40, 41, 80, 81, 99].map((f) => [f, m.forFloor(f, false)]);
    const boss = [10, 20, 30, 40, 50, 60, 70, 80, 90].map((f) => [f, m.forFloor(f, true)]);
    const top = [[100, m.forFloor(100, true)], [101, m.forFloor(101, true)], [102, m.forFloor(102, true)], [103, m.forFloor(103, true, 1)], [1033, m.forFloor(103, true, 3)]];
    const f104 = [1, 2, 3].map((a) => m.forFloor(104, true, a));   // W1525 — floor 104's acts · W1530 their own themes
    return { reg, boss, top, f104, set104: m.set(104, true), set103: m.set(103, true), set100: m.set(100, true) };
  });
  expect(pick.reg).toEqual([[1, 'battle_loop'], [20, 'battle_loop'], [21, 'battle_loop_d'], [40, 'battle_loop_d'], [41, 'battle_loop_b'], [80, 'battle_loop_b'], [81, 'battle_loop_s'], [99, 'battle_loop_s']]);
  // W1530 — every milestone boss its own theme (owner 2026-12-11); 30, 50, 70 and 90 keep W1430's
  expect(pick.boss).toEqual([[10, 'boss_loop_10'], [20, 'boss_loop_20'], [30, 'boss_loop_d'], [40, 'boss_loop_40'], [50, 'boss_loop_c'], [60, 'boss_loop_60'],
    [70, 'boss_loop_b'], [80, 'boss_loop_80'], [90, 'boss_loop_a']]);
  expect(pick.top).toEqual([[100, 'first_awakened_loop'], [101, 'f101_loop'], [102, 'f102_loop'], [103, 'f103_loop_1'], [1033, 'f103_loop_3']]);
  expect(pick.set103).toEqual(['f103_intro', 'f103_loop_1', 'f103_loop_2']);   // W1530 — with its entrance
  expect(pick.f104).toEqual(['f104_loop_1', 'f104_loop_2', 'f104_loop_3']);
  expect(pick.set104).toEqual(['f104_intro', 'f104_loop_1', 'f104_loop_2']);
  expect(pick.set100).toEqual(['first_awakened_loop', 'first_awakened_phase2']);
  const dir = join(__dirname, '..', '..', 'assets', 'audio');
  const names = (await lazy(page)).filter((n) => !/^first_awakened_(loop|win)$/.test(n)).concat(['boss_victory_sting', 'boss_defeat_sting']);
  for (const n of names) {
    expect(existsSync(join(dir, n + '.m4a')), n + '.m4a').toBe(true);
    expect(existsSync(join(dir, n + '.mp3')), n + '.mp3').toBe(true);
  }
});

test('W1430 — opening the Arena decodes no fight theme; a fight decodes and plays its own', async ({ page }) => {
  test.setTimeout(90_000);
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await boot(page, 25);
  await openArena(page);
  await page.waitForFunction(() => { const s = (window as any).__audState().status || {}; return !!s.battle_loop && !!s.boss_loop && !!s.arena_menu; }, null, { timeout: 30_000 });
  await expect.poll(() => playing(page), { timeout: 30_000 }).toMatch(/^tower_loop_/);   // W1583 — the tower's own song, one of three
  const lz = await lazy(page), song = await playing(page);
  expect((await decoded(page)).filter((n) => lz.includes(n))).toEqual([song]);
  await page.locator(B + ' #tw-hero [data-ar="fight"]').first().click();
  await page.locator(B + ' [data-ar="introgo"]').click();
  await expect.poll(() => playing(page), { timeout: 30_000 }).toBe('battle_loop_d');
  expect((await decoded(page)).filter((n) => lz.includes(n))).toEqual(['battle_loop_d']);
  expect(errs).toEqual([]);
});

test('W1432 — music is on by default; W1433 — at the quieter default volumes', async ({ page }) => {
  await boot(page, 25);
  expect(await page.locator('#music-toggle').getAttribute('aria-checked')).toBe('true');
  expect(await page.locator('#music-vol').inputValue()).toBe('25');   // W1433 — was 35
  expect(await page.locator('#sfx-vol').inputValue()).toBe('50');     // W1433 — was 70
});

test('W1432 — a hunter who turned music off hears none', async ({ page: off }) => {
  test.setTimeout(90_000);
  await boot(off, 25, 0, 'off');
  expect(await off.locator('#music-toggle').getAttribute('aria-checked')).toBe('false');
  await openArena(off);
  await off.locator(B + ' #tw-hero [data-ar="fight"]').first().click();
  await off.locator(B + ' [data-ar="introgo"]').click();
  await expect(off.locator(B + ' .ar-bmoves:not(.lock) [data-ar="move"]').first()).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => off.evaluate(() => String((window as any).__audState().lastPlay || '')), { timeout: 10_000 }).toMatch(/music-off/);
  expect(await playing(off)).toBe(null);
});

test('W1430 — the matchup loads the floor theme ahead; leaving the Arena frees it', async ({ page }) => {
  test.setTimeout(90_000);
  await boot(page, 25);
  await openArena(page);
  const lz = await lazy(page);
  await page.locator(B + ' #tw-hero [data-ar="fight"]').first().click();
  await expect(page.locator(B + ' [data-ar="introgo"]')).toBeVisible();
  await expect.poll(async () => (await decoded(page)).filter((n) => lz.includes(n) && !n.startsWith('tower_')), { timeout: 30_000 }).toEqual(['battle_loop_d']);   // W1583 — the tower's song plays on
  await page.locator('#arena-close').click();   // back to the tower
  await page.locator('#arena-close').click();   // out of the Arena
  await expect(page.locator('#arena-overlay')).toHaveClass(/hidden/);
  await expect.poll(async () => (await decoded(page)).filter((n) => lz.includes(n)), { timeout: 5_000 }).toEqual([]);
});

test('W1430 — the Juggernaut: the first form\'s theme, then each broken seal moves to the next and lets the old go', async ({ page }) => {
  test.setTimeout(90_000);
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await boot(page, 101, 102);
  await openArena(page);
  await page.locator(B + ' #tw-hero [data-ar="fight"][data-floor="103"]').click();
  await page.locator(B + ' [data-ar="introgo"]').click();
  await page.locator(B + ' .pkb2-intro').click();
  await expect.poll(() => playing(page), { timeout: 30_000 }).toBe('f103_loop_1');
  await page.evaluate(() => (window as any).Arena._battle.music.jugg(3));
  await expect.poll(() => playing(page), { timeout: 30_000 }).toBe('f103_loop_3');
  await expect.poll(async () => (await decoded(page)).filter((n) => n.startsWith('f103_')).sort(), { timeout: 30_000 }).toEqual(['f103_loop_3', 'f103_loop_4']);
  expect(errs).toEqual([]);
});

// W1555 — owner 2026-12-19: "I want the music in here to be unique from both screens"
test('W1555 — an Echo duel plays its own two songs: the matchup, then the fight', async ({ page }) => {
  await boot(page, 25);
  await page.mouse.click(5, 5);   // the first tap unlocks audio
  await page.evaluate(() => (window as any).__pvpVs());
  await expect.poll(() => playing(page), { timeout: 30_000 }).toBe('duel_vs_loop');
  await page.locator('.ed-fight').click();
  await expect.poll(() => playing(page), { timeout: 30_000 }).toBe('duel_loop');
});

// W1583 — owner 2026-12-22: "better default music for the ascent tower... and randomly rotate between 3 songs"
for (const [who, floor, beyond] of [['a climbing hunter', 25, 0], ['past floor 105', 101, 105]] as [string, number, number][]) {
  test('W1583 — the tower plays its three songs at random, never one twice in a row (' + who + ')', async ({ page }) => {
    test.setTimeout(120_000);
    const errs: string[] = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    await boot(page, floor, beyond);
    await page.mouse.click(5, 5);   // the first tap unlocks audio
    await page.evaluate(() => (window as any).Arena._battle.music.towerSecs(3));   // 3 s a song in place of 128
    await openArena(page);
    const heard: string[] = [];
    await expect.poll(async () => {
      const n = await playing(page);
      if (n && heard[heard.length - 1] !== n) heard.push(n);
      return new Set(heard).size;
    }, { timeout: 80_000, intervals: [250] }).toBe(3);
    for (const n of heard) expect(n).toMatch(/^tower_loop_[123]$/);
    const held = (await decoded(page)).filter((n) => n.startsWith('tower_'));
    expect(held.length).toBeLessThanOrEqual(2);   // the one playing and the next, never all three
    expect(errs).toEqual([]);
  });
}

test('W1583 — opening the tower again starts another song', async ({ page }) => {
  test.setTimeout(90_000);
  await boot(page, 25);
  await page.mouse.click(5, 5);
  let last = '';
  const firsts = new Set<string>();
  for (let i = 0; i < 5; i++) {
    await openArena(page);
    await expect.poll(() => playing(page), { timeout: 30_000 }).toMatch(/^tower_loop_/);
    const n = String(await playing(page));
    expect(n).not.toBe(last); last = n; firsts.add(n);
    await page.locator('#arena-close').click();
    await expect(page.locator('#arena-overlay')).toHaveClass(/hidden/);
    await expect.poll(() => playing(page)).toBe(null);
  }
  expect(firsts.size).toBeGreaterThanOrEqual(2);
});
