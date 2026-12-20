/**
 * Awakened -- the Ascent's music button (W1549).
 *
 * Owner 2026-12-14: "Sometimes the music doesn't play in the ascent .. there needs to be a button or something that gets the
 * music playing ... gotta close out the entire app and go back in sometimes to just get the music to start".
 *
 * Pinned here:
 *   - a fight carries a music button beside the 1x/2x pill;
 *   - when the sound dies under the fight (iOS leaves the context stuck after another app or a call), the button turns gold;
 *   - one tap makes a new context and the floor's theme plays again, no relaunch.
 *
 * Owner 2026-12-19 (W1557): "Can we make it where if we tap the music button in the ascent...they can mute or turn the music on".
 *   - a tap turns the music off (slashed), the next one on; the Settings switch is the same switch, and the choice is kept;
 *   - it works while a boss is talking, and does not move his lines along.
 */
import { test, expect, Page } from '@playwright/test';

async function boot(page: Page, music = '', beyond = 0) {
  await page.addInitScript(([music, beyond]) => {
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
      localStorage.setItem('hb_arena_v2', JSON.stringify({ rating: 1000, bestRating: 1000, currentFloor: beyond ? 100 : 25, highestCleared: beyond ? 100 : 24, beyondCleared: beyond, wins: 100, losses: 0, streak: 0, bestStreak: 0,
        dailyDate: '', dailyLosses: 0, reclaimDate: '', reclaimFloors: [], reclaimSouls: 0 }));
    } catch (_) { /* noop */ }
  }, [music, beyond] as [string, number]);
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

const sw = (page: Page) => page.evaluate(() => [document.getElementById('music-toggle')!.getAttribute('aria-checked'), localStorage.getItem('hb_music')]);

test('W1557 - a tap turns the music off, the next one on, and Settings agrees', async ({ page }) => {
  test.setTimeout(120_000);
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await boot(page);
  await fight(page);
  const btn = page.locator(B + ' .pkb2-mus'), slash = btn.locator('.slash');
  await expect.poll(() => playing(page), { timeout: 30_000 }).toBe('battle_loop_d');
  await expect(slash).toBeHidden();
  await btn.click();
  await expect.poll(() => playing(page)).toBe(null);
  await expect(slash).toBeVisible();
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  expect(await sw(page)).toEqual(['false', 'off']);
  await page.waitForTimeout(10_000);                         // off on purpose: nothing restarts it, and it never turns gold
  expect(await playing(page)).toBe(null);
  await expect(btn).not.toHaveClass(/need/);
  await btn.click();
  await expect.poll(() => playing(page), { timeout: 15_000 }).toBe('battle_loop_d');
  await expect(slash).toBeHidden();
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  expect(await sw(page)).toEqual(['true', 'on']);
  expect(errs).toEqual([]);
});

test('W1557 - music off in Settings: the button shows it, and a tap starts the theme of this fight', async ({ page }) => {
  test.setTimeout(90_000);
  await boot(page, 'off');
  await fight(page);
  const btn = page.locator(B + ' .pkb2-mus');
  await expect(btn.locator('.slash')).toBeVisible({ timeout: 30_000 });
  expect(await playing(page)).toBe(null);
  await btn.click();
  await expect.poll(() => playing(page), { timeout: 30_000 }).toBe('battle_loop_d');
  expect(await sw(page)).toEqual(['true', 'on']);
});

test('W1557 - floor 105: the button works while the Architect talks, and his line stays', async ({ page }) => {
  test.setTimeout(120_000);
  await boot(page, '', 104);
  await page.evaluate(async () => {
    (document.querySelector('[data-tab="profile"]') as HTMLElement).click();
    await new Promise((r) => setTimeout(r, 400));
    (document.getElementById('sc-arena-btn') as HTMLElement).click();
  });
  await page.locator(B + ' #tw-hero [data-ar="fight"][data-floor="105"]').click();
  await page.locator(B + ' [data-ar="introgo"]').click();
  await page.locator(B + ' .pkb2-intro').click();
  const line = page.locator(B + ' .dlg .dlg-line'), btn = page.locator(B + ' .pkb2-mus');
  await expect(page.locator(B + ' .dlg.ready')).toHaveCount(1, { timeout: 20_000 });
  const said = await line.textContent();
  await expect.poll(() => playing(page), { timeout: 30_000 }).toMatch(/^f105_/);
  const tap = async () => { const r = (await btn.boundingBox())!; await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2); };
  await tap();
  await expect.poll(() => playing(page)).toBe(null);
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/mus-off.png' });
  await tap();
  await expect.poll(() => playing(page), { timeout: 15_000 }).toBe('f105_loop_1');
  expect(await line.textContent()).toBe(said);
  await page.mouse.click(200, 700);                          // anywhere else still moves him along
  await expect(line).not.toHaveText(said!);
});

// W1561 — owner 2026-12-19: "Investigate why the music and sound isn't playing despite my volume on full blast and the music on".
// Silent Mode mutes 'ambient' sound, which is what iOS gives an app that asks for nothing. Chromium has no audioSession: a
// stand-in records what the app asks for.
const fakeSession = (page: Page) => page.addInitScript(() => {
  const log: string[] = (window as any).__sess = []; let t = 'auto';
  Object.defineProperty(navigator, 'audioSession', { configurable: true, value: { get type() { return t; }, set type(v: string) { t = v; log.push(v); } } });
});
const sess = (page: Page) => page.evaluate(() => (navigator as any).audioSession.type as string);

test('W1561 - a song playing asks for playback (heard on Silent); Music off gives it back, on takes it again', async ({ page }) => {
  test.setTimeout(120_000);
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await fakeSession(page);
  await boot(page);
  expect(await sess(page)).toBe('auto');                     // nothing playing: other apps' music is left alone
  await fight(page);
  const btn = page.locator(B + ' .pkb2-mus');
  await expect.poll(() => playing(page), { timeout: 30_000 }).toBe('battle_loop_d');
  expect(await sess(page)).toBe('playback');
  await btn.click();
  await expect.poll(() => sess(page)).toBe('ambient');
  await btn.click();
  await expect.poll(() => playing(page), { timeout: 15_000 }).toBe('battle_loop_d');
  expect(await sess(page)).toBe('playback');
  expect(await page.evaluate(() => (window as any).__sess.filter((v: string, i: number, a: string[]) => v === a[i - 1]).length)).toBe(0);
  // leaving the Ascent gives it back too
  page.on('dialog', (d) => d.accept());                      // EXIT asks to forfeit
  for (let i = 0; i < 4 && await page.locator('#arena-overlay').isVisible(); i++) {
    await page.evaluate(() => (document.getElementById('arena-close') as HTMLElement).click());
    await page.waitForTimeout(700);
  }
  await expect(page.locator('#arena-overlay')).toBeHidden();
  await expect.poll(() => sess(page)).toBe('ambient');
  expect(errs).toEqual([]);
});

test('W1561 - Music off from the start: the app never asks for playback', async ({ page }) => {
  test.setTimeout(90_000);
  await fakeSession(page);
  await boot(page, 'off');
  await fight(page);
  await expect(page.locator(B + ' .pkb2-mus .slash')).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(5000);
  expect(await page.evaluate(() => (window as any).__sess)).toEqual([]);
});
